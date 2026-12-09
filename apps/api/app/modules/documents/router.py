import uuid
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.api.deps import Principal, get_principal
from app.core.config import Settings, get_settings
from app.core.exceptions import (
    AntivirusUnavailableError,
    FileTooLargeError,
    InfectedFileError,
    InvalidPdfError,
    UnsupportedFileTypeError,
)
from app.core.ratelimit import rate_limit
from app.db.session import get_session
from app.models.audit import AUDIT_SIGNING_FAILED, AUDIT_SIGNING_STARTED
from app.models.document import (
    DOCUMENT_STATUS_FAILED,
    DOCUMENT_STATUS_PROCESSING,
    DOCUMENT_STATUS_SIGNED,
)
from app.modules.documents import service
from app.modules.documents.schemas import (
    AuditEventList,
    AuditEventRead,
    DocumentList,
    DocumentRead,
    DocumentVersionList,
    DocumentVersionRead,
)
from app.modules.placements import service as placements_service
from app.modules.signing.tasks import process_document_task
from app.modules.signing_requests import service as signing_requests_service
from app.services import audit
from app.services.storage import Storage, get_storage

router = APIRouter(prefix="/documents", tags=["documents"])


def _file_response(data: bytes, *, filename: str, sha256: str) -> Response:
    encoded = quote(filename)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={
            "Content-Disposition": (
                f"inline; filename=\"document.pdf\"; filename*=UTF-8''{encoded}"
            ),
            "X-Document-SHA256": sha256,
            "Cache-Control": "private, no-store",
        },
    )


@router.post("", response_model=DocumentRead, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(..., description="Archivo PDF a firmar"),
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
    storage: Storage = Depends(get_storage),
    settings: Settings = Depends(get_settings),
    _: None = Depends(rate_limit("upload", "rate_limit_upload")),
) -> DocumentRead:
    try:
        document = await service.create_document(
            session,
            principal=principal,
            file=file,
            storage=storage,
            settings=settings,
        )
    except FileTooLargeError as exc:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, str(exc)) from exc
    except UnsupportedFileTypeError as exc:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, str(exc)) from exc
    except InfectedFileError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    except AntivirusUnavailableError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from exc
    except InvalidPdfError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc

    return DocumentRead.model_validate(document)


@router.get("", response_model=DocumentList)
async def list_documents(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
) -> DocumentList:
    documents, total = await service.list_documents(
        session,
        tenant_id=principal.tenant_id,
        limit=limit,
        offset=offset,
    )
    return DocumentList(
        items=[DocumentRead.model_validate(document) for document in documents],
        total=total,
    )


@router.get("/{document_id}", response_model=DocumentRead)
async def get_document(
    document_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
) -> DocumentRead:
    document = await service.get_document(
        session, tenant_id=principal.tenant_id, document_id=document_id
    )
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Documento no encontrado")

    return DocumentRead.model_validate(document)


@router.get("/{document_id}/file")
async def get_document_file(
    document_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
    storage: Storage = Depends(get_storage),
) -> Response:
    document = await service.get_document(
        session, tenant_id=principal.tenant_id, document_id=document_id
    )
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Documento no encontrado")

    version = await service.get_original_version(session, document_id=document_id)
    if version is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "El documento no tiene archivo original")

    data = await run_in_threadpool(storage.read, version.storage_key)
    return _file_response(data, filename=document.original_filename, sha256=version.sha256)


@router.get("/{document_id}/signed")
async def get_signed_file(
    document_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
    storage: Storage = Depends(get_storage),
) -> Response:
    document = await service.get_document(
        session, tenant_id=principal.tenant_id, document_id=document_id
    )
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Documento no encontrado")

    version = await service.get_signed_version(session, document_id=document_id)
    if version is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "El documento aun no esta firmado")

    data = await run_in_threadpool(storage.read, version.storage_key)
    filename = f"firmado-{document.original_filename}"
    return _file_response(data, filename=filename, sha256=version.sha256)


@router.post(
    "/{document_id}/sign", response_model=DocumentRead, status_code=status.HTTP_202_ACCEPTED
)
async def sign_document(
    document_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
    _: None = Depends(rate_limit("signing", "rate_limit_signing")),
) -> DocumentRead:
    document = await service.get_document(
        session, tenant_id=principal.tenant_id, document_id=document_id
    )
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Documento no encontrado")

    if document.status == DOCUMENT_STATUS_SIGNED:
        raise HTTPException(status.HTTP_409_CONFLICT, "El documento ya esta firmado")
    if document.status == DOCUMENT_STATUS_PROCESSING:
        raise HTTPException(status.HTTP_409_CONFLICT, "El documento se esta firmando")

    placements = await placements_service.list_placements(session, document_id=document_id)
    if not placements:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Coloque al menos una firma sobre el documento antes de finalizar",
        )

    document.status = DOCUMENT_STATUS_PROCESSING
    await signing_requests_service.cancel_active_for_document(
        session, document_id=document.id, actor_id=principal.user_id
    )
    await audit.append_event(
        session,
        tenant_id=principal.tenant_id,
        document_id=document.id,
        action=AUDIT_SIGNING_STARTED,
        actor_id=principal.user_id,
        data={
            "signatures": len(placements),
            "pages": sorted({placement.page_number for placement in placements}),
        },
    )
    await session.commit()

    try:
        await run_in_threadpool(process_document_task.delay, str(document.id))
    except Exception as exc:
        document.status = DOCUMENT_STATUS_FAILED
        await audit.append_event(
            session,
            tenant_id=principal.tenant_id,
            document_id=document.id,
            action=AUDIT_SIGNING_FAILED,
            actor_id=principal.user_id,
            data={"error": "No fue posible encolar el trabajo de firma"},
        )
        await session.commit()
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "El servicio de firma no esta disponible; intente de nuevo",
        ) from exc

    await session.refresh(document)
    return DocumentRead.model_validate(document)


@router.get("/{document_id}/versions", response_model=DocumentVersionList)
async def list_document_versions(
    document_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
) -> DocumentVersionList:
    document = await service.get_document(
        session, tenant_id=principal.tenant_id, document_id=document_id
    )
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Documento no encontrado")

    versions = await service.list_versions(session, document_id=document_id)
    return DocumentVersionList(
        items=[DocumentVersionRead.model_validate(version) for version in versions],
        total=len(versions),
    )


@router.get("/{document_id}/versions/{version_id}/file")
async def get_version_file(
    document_id: uuid.UUID,
    version_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
    storage: Storage = Depends(get_storage),
) -> Response:
    document = await service.get_document(
        session, tenant_id=principal.tenant_id, document_id=document_id
    )
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Documento no encontrado")

    version = await service.get_version(session, document_id=document_id, version_id=version_id)
    if version is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Version no encontrada")

    data = await run_in_threadpool(storage.read, version.storage_key)
    return _file_response(data, filename=document.original_filename, sha256=version.sha256)


@router.get("/{document_id}/audit", response_model=AuditEventList)
async def get_document_audit(
    document_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
) -> AuditEventList:
    document = await service.get_document(
        session, tenant_id=principal.tenant_id, document_id=document_id
    )
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Documento no encontrado")

    events = await audit.list_events(session, document_id=document_id)
    return AuditEventList(
        items=[AuditEventRead.model_validate(event) for event in events],
        total=len(events),
        chain_valid=audit.verify_chain(events),
    )
