import uuid
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.api.deps import Principal, get_principal
from app.core.config import Settings, get_settings
from app.core.exceptions import (
    FileTooLargeError,
    InvalidPdfError,
    UnsupportedFileTypeError,
)
from app.db.session import get_session
from app.modules.documents import service
from app.modules.documents.schemas import DocumentList, DocumentRead
from app.services.storage import Storage, get_storage

router = APIRouter(prefix="/documents", tags=["documents"])


@router.post("", response_model=DocumentRead, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(..., description="Archivo PDF a firmar"),
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
    storage: Storage = Depends(get_storage),
    settings: Settings = Depends(get_settings),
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
    filename = quote(document.original_filename)
    content_disposition = (
        f'inline; filename="document.pdf"; filename*=UTF-8\'\'{filename}'
    )

    return Response(
        content=data,
        media_type="application/pdf",
        headers={
            "Content-Disposition": content_disposition,
            "X-Document-SHA256": version.sha256,
            "Cache-Control": "private, no-store",
        },
    )
