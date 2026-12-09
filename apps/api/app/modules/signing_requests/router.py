import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.api.deps import Principal, get_principal
from app.core.config import Settings, get_settings
from app.core.exceptions import InvalidSigningRequestError
from app.core.ratelimit import rate_limit
from app.db.session import get_session
from app.modules.documents import service as documents_service
from app.modules.signing.tasks import send_request_email_task
from app.modules.signing_requests import service
from app.modules.signing_requests.schemas import (
    SigningRequestCreate,
    SigningRequestCreated,
    SigningRequestList,
    SigningRequestRead,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/documents", tags=["signing-requests"])


async def _queue_email(request_id: uuid.UUID, token: str) -> None:
    try:
        await run_in_threadpool(send_request_email_task.delay, str(request_id), token)
    except Exception:
        logger.warning(
            "No fue posible encolar el correo de la solicitud %s",
            request_id,
            exc_info=True,
        )


async def _require_document(
    document_id: uuid.UUID,
    principal: Principal,
    session: AsyncSession,
):
    document = await documents_service.get_document(
        session, tenant_id=principal.tenant_id, document_id=document_id
    )
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Documento no encontrado")
    return document


@router.post(
    "/{document_id}/signing-requests",
    response_model=SigningRequestCreated,
    status_code=status.HTTP_201_CREATED,
)
async def create_signing_request(
    document_id: uuid.UUID,
    payload: SigningRequestCreate,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    _: None = Depends(rate_limit("signing", "rate_limit_signing")),
) -> SigningRequestCreated:
    document = await _require_document(document_id, principal, session)

    try:
        request, token = await service.create_request(
            session,
            document=document,
            created_by=principal.user_id,
            recipient_email=payload.recipient_email,
            recipient_name=payload.recipient_name,
            expires_in_days=payload.expires_in_days,
        )
    except InvalidSigningRequestError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc

    await _queue_email(request.id, token)
    return SigningRequestCreated(
        **SigningRequestRead.model_validate(request).model_dump(),
        signer_url=service.signer_url(settings, token),
    )


@router.get("/{document_id}/signing-requests", response_model=SigningRequestList)
async def list_signing_requests(
    document_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
) -> SigningRequestList:
    document = await _require_document(document_id, principal, session)
    requests = await service.list_requests(session, document_id=document.id)

    for item in requests:
        await service.expire_if_needed(session, item)

    return SigningRequestList(
        items=[SigningRequestRead.model_validate(item) for item in requests],
        total=len(requests),
    )


@router.post(
    "/{document_id}/signing-requests/{request_id}/resend",
    response_model=SigningRequestCreated,
)
async def resend_signing_request(
    document_id: uuid.UUID,
    request_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    _: None = Depends(rate_limit("signing", "rate_limit_signing")),
) -> SigningRequestCreated:
    document = await _require_document(document_id, principal, session)
    request = await service.get_request(session, document_id=document.id, request_id=request_id)
    if request is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Solicitud no encontrada")

    try:
        token = await service.resend_request(
            session,
            request=request,
            actor_id=principal.user_id,
            expires_in_days=settings.signing_expires_days,
        )
    except InvalidSigningRequestError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc

    await _queue_email(request.id, token)
    return SigningRequestCreated(
        **SigningRequestRead.model_validate(request).model_dump(),
        signer_url=service.signer_url(settings, token),
    )


@router.delete(
    "/{document_id}/signing-requests/{request_id}",
    response_model=SigningRequestRead,
)
async def cancel_signing_request(
    document_id: uuid.UUID,
    request_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
) -> SigningRequestRead:
    document = await _require_document(document_id, principal, session)
    request = await service.get_request(session, document_id=document.id, request_id=request_id)
    if request is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Solicitud no encontrada")

    try:
        updated = await service.cancel_request(session, request=request, actor_id=principal.user_id)
    except InvalidSigningRequestError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc

    return SigningRequestRead.model_validate(updated)
