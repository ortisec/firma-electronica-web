import uuid
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.core.exceptions import InvalidSigningRequestError
from app.core.ratelimit import rate_limit
from app.db.session import get_session
from app.models import Document, Placement, Signature, SigningRequest
from app.models.document import DOCUMENT_STATUS_PROCESSING, DOCUMENT_STATUS_UPLOADED
from app.models.signing_request import SIGNING_EXPIRED, SIGNING_SIGNED, SIGNING_VIEWED
from app.modules.documents import service as documents_service
from app.modules.signing.tasks import process_signing_request_task
from app.modules.signing_requests import service
from app.modules.signing_requests.schemas import (
    PublicSigningRequest,
    SigningAccept,
    SigningReject,
)
from app.services.storage import Storage, get_storage

router = APIRouter(prefix="/sign", tags=["public-signing"])


def _context(http_request: Request) -> dict[str, str]:
    return {
        "ip": http_request.client.host if http_request.client else "",
        "user_agent": (http_request.headers.get("user-agent") or "")[:300],
    }


async def _require_token(session: AsyncSession, token: str) -> SigningRequest:
    signing = await service.get_by_token(session, token)
    if signing is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Enlace de firma no valido")
    return signing


def _pdf_response(data: bytes, *, filename: str, sha256: str) -> Response:
    encoded = quote(filename)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={
            "Content-Disposition": (
                f"inline; filename=\"documento.pdf\"; filename*=UTF-8''{encoded}"
            ),
            "X-Document-SHA256": sha256,
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/{token}", response_model=PublicSigningRequest)
async def get_public_request(
    token: str,
    session: AsyncSession = Depends(get_session),
    _: None = Depends(rate_limit("public", "rate_limit_public")),
) -> PublicSigningRequest:
    signing = await _require_token(session, token)
    return await service.build_public_info(session, signing)


@router.get("/{token}/file")
async def get_public_document_file(
    token: str,
    session: AsyncSession = Depends(get_session),
    storage: Storage = Depends(get_storage),
    _: None = Depends(rate_limit("public", "rate_limit_public")),
) -> Response:
    signing = await _require_token(session, token)
    document = await session.get(Document, signing.document_id)
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Documento no encontrado")

    version = await documents_service.get_original_version(session, document_id=document.id)
    if version is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Documento sin archivo original")

    data = await run_in_threadpool(storage.read, version.storage_key)
    return _pdf_response(data, filename=document.original_filename, sha256=version.sha256)


@router.get("/{token}/signatures/{signature_id}")
async def get_public_signature_image(
    token: str,
    signature_id: uuid.UUID,
    session: AsyncSession = Depends(get_session),
    storage: Storage = Depends(get_storage),
    _: None = Depends(rate_limit("public", "rate_limit_public")),
) -> Response:
    signing = await _require_token(session, token)

    placement = await session.scalar(
        select(Placement.id)
        .where(
            Placement.document_id == signing.document_id,
            Placement.signature_id == signature_id,
        )
        .limit(1)
    )
    if placement is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Firma no encontrada")

    signature = await session.get(Signature, signature_id)
    if signature is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Firma no encontrada")

    data = await run_in_threadpool(storage.read, signature.storage_key)
    return Response(
        content=data,
        media_type="image/png",
        headers={
            "Content-Disposition": f'inline; filename="signature-{signature.id}.png"',
            "Cache-Control": "private, no-store",
        },
    )


@router.post("/{token}/view", response_model=PublicSigningRequest)
async def view_public_request(
    token: str,
    http_request: Request,
    session: AsyncSession = Depends(get_session),
    _: None = Depends(rate_limit("public", "rate_limit_public")),
) -> PublicSigningRequest:
    signing = await _require_token(session, token)
    signing = await service.mark_viewed(session, request=signing, context=_context(http_request))
    return await service.build_public_info(session, signing)


@router.post(
    "/{token}/accept",
    response_model=PublicSigningRequest,
    status_code=status.HTTP_202_ACCEPTED,
)
async def accept_public_request(
    token: str,
    http_request: Request,
    payload: SigningAccept | None = None,
    session: AsyncSession = Depends(get_session),
    _: None = Depends(rate_limit("signing", "rate_limit_signing")),
) -> PublicSigningRequest:
    signing = await _require_token(session, token)
    if signing.status == SIGNING_EXPIRED:
        raise HTTPException(status.HTTP_410_GONE, "El enlace de firma expiro")

    try:
        signing = await service.accept_request(
            session,
            request=signing,
            full_name=(payload.full_name if payload else None),
            context=_context(http_request),
        )
    except InvalidSigningRequestError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc

    try:
        await run_in_threadpool(process_signing_request_task.delay, str(signing.id))
    except Exception as exc:
        await _revert_accept(session, signing.id)
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "El servicio de firma no esta disponible; intente de nuevo",
        ) from exc

    return await service.build_public_info(session, signing)


@router.post("/{token}/reject", response_model=PublicSigningRequest)
async def reject_public_request(
    token: str,
    http_request: Request,
    payload: SigningReject | None = None,
    session: AsyncSession = Depends(get_session),
    _: None = Depends(rate_limit("signing", "rate_limit_signing")),
) -> PublicSigningRequest:
    signing = await _require_token(session, token)
    if signing.status == SIGNING_EXPIRED:
        raise HTTPException(status.HTTP_410_GONE, "El enlace de firma expiro")

    try:
        signing = await service.reject_request(
            session,
            request=signing,
            reason=(payload.reason if payload else None),
            context=_context(http_request),
        )
    except InvalidSigningRequestError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc

    return await service.build_public_info(session, signing)


@router.get("/{token}/signed")
async def get_public_signed_file(
    token: str,
    session: AsyncSession = Depends(get_session),
    storage: Storage = Depends(get_storage),
    _: None = Depends(rate_limit("public", "rate_limit_public")),
) -> Response:
    signing = await _require_token(session, token)
    if signing.status != SIGNING_SIGNED:
        raise HTTPException(status.HTTP_409_CONFLICT, "El documento aun no esta firmado")

    document = await session.get(Document, signing.document_id)
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Documento no encontrado")

    version = await documents_service.get_signed_version(session, document_id=document.id)
    if version is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "El documento aun no esta firmado")

    data = await run_in_threadpool(storage.read, version.storage_key)
    return _pdf_response(
        data,
        filename=f"firmado-{document.original_filename}",
        sha256=version.sha256,
    )


async def _revert_accept(session: AsyncSession, request_id: uuid.UUID) -> None:
    signing = await session.get(SigningRequest, request_id)
    if signing is None:
        return

    signing.status = SIGNING_VIEWED
    document = await session.get(Document, signing.document_id)
    if document is not None and document.status == DOCUMENT_STATUS_PROCESSING:
        document.status = DOCUMENT_STATUS_UPLOADED
    await session.commit()
