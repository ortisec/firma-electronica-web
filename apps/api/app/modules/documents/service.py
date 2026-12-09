import uuid

from fastapi import UploadFile
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.api.deps import Principal
from app.core.config import Settings
from app.core.exceptions import (
    FileTooLargeError,
    InvalidPdfError,
    UnsupportedFileTypeError,
)
from app.models import Document, DocumentVersion
from app.models.audit import AUDIT_DOCUMENT_CREATED
from app.services import audit
from app.services.antivirus import scan_bytes
from app.services.pdf import inspect_pdf
from app.services.storage import Storage

CHUNK_SIZE = 1024 * 1024


def _clean_filename(filename: str | None) -> str:
    if not filename:
        raise UnsupportedFileTypeError("El archivo no tiene nombre")

    clean = filename.replace("\\", "/").split("/")[-1].strip()
    if not clean.lower().endswith(".pdf"):
        raise UnsupportedFileTypeError("Solo se permiten archivos PDF")

    return clean[:255]


async def _read_limited(file: UploadFile, max_bytes: int) -> bytes:
    chunks: list[bytes] = []
    total = 0

    while chunk := await file.read(CHUNK_SIZE):
        total += len(chunk)
        if total > max_bytes:
            raise FileTooLargeError(
                f"El archivo supera el limite de {max_bytes // (1024 * 1024)} MB"
            )
        chunks.append(chunk)

    if total == 0:
        raise InvalidPdfError("El archivo esta vacio")

    return b"".join(chunks)


async def create_document(
    session: AsyncSession,
    *,
    principal: Principal,
    file: UploadFile,
    storage: Storage,
    settings: Settings,
) -> Document:
    filename = _clean_filename(file.filename)
    data = await _read_limited(file, settings.max_upload_mb * 1024 * 1024)
    await run_in_threadpool(scan_bytes, data, settings=settings)
    info = await run_in_threadpool(inspect_pdf, data)

    document_id = uuid.uuid4()
    storage_key = f"tenants/{principal.tenant_id}/documents/{document_id}/v1/original.pdf"
    await run_in_threadpool(storage.save, storage_key, data, "application/pdf")

    document = Document(
        id=document_id,
        tenant_id=principal.tenant_id,
        owner_id=principal.user_id,
        original_filename=filename,
        mime_type="application/pdf",
        size_bytes=len(data),
        sha256=info.sha256,
        page_count=info.page_count,
        page_meta=[page.as_dict() for page in info.pages],
    )
    version = DocumentVersion(
        document_id=document_id,
        version=1,
        kind="original",
        storage_key=storage_key,
        sha256=info.sha256,
        size_bytes=len(data),
        created_by=principal.user_id,
    )

    session.add(document)
    session.add(version)

    try:
        await session.flush()
        await audit.append_event(
            session,
            tenant_id=principal.tenant_id,
            document_id=document_id,
            action=AUDIT_DOCUMENT_CREATED,
            actor_id=principal.user_id,
            data={
                "filename": filename,
                "sha256": info.sha256,
                "pages": info.page_count,
                "size_bytes": len(data),
            },
        )
        await session.commit()
    except Exception:
        await session.rollback()
        await run_in_threadpool(storage.delete, storage_key)
        raise

    await session.refresh(document)
    return document


async def list_documents(
    session: AsyncSession,
    *,
    tenant_id: uuid.UUID,
    limit: int,
    offset: int,
) -> tuple[list[Document], int]:
    total = await session.scalar(
        select(func.count()).select_from(Document).where(Document.tenant_id == tenant_id)
    )
    result = await session.scalars(
        select(Document)
        .where(Document.tenant_id == tenant_id)
        .order_by(Document.created_at.desc(), Document.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(result), int(total or 0)


async def get_document(
    session: AsyncSession, *, tenant_id: uuid.UUID, document_id: uuid.UUID
) -> Document | None:
    return await session.scalar(
        select(Document).where(
            Document.id == document_id,
            Document.tenant_id == tenant_id,
        )
    )


async def get_original_version(
    session: AsyncSession, *, document_id: uuid.UUID
) -> DocumentVersion | None:
    return await session.scalar(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == document_id)
        .order_by(DocumentVersion.version.asc())
        .limit(1)
    )


async def get_signed_version(
    session: AsyncSession, *, document_id: uuid.UUID
) -> DocumentVersion | None:
    return await session.scalar(
        select(DocumentVersion)
        .where(
            DocumentVersion.document_id == document_id,
            DocumentVersion.kind == "signed",
        )
        .order_by(DocumentVersion.version.desc())
        .limit(1)
    )


async def list_versions(session: AsyncSession, *, document_id: uuid.UUID) -> list[DocumentVersion]:
    result = await session.scalars(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == document_id)
        .order_by(DocumentVersion.version.asc())
    )
    return list(result)


async def get_version(
    session: AsyncSession, *, document_id: uuid.UUID, version_id: uuid.UUID
) -> DocumentVersion | None:
    return await session.scalar(
        select(DocumentVersion).where(
            DocumentVersion.id == version_id,
            DocumentVersion.document_id == document_id,
        )
    )
