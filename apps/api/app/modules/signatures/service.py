import uuid
from pathlib import PurePath

from fastapi import UploadFile
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.api.deps import Principal
from app.core.config import Settings
from app.core.exceptions import FileTooLargeError, InvalidImageError
from app.models import Signature
from app.services.images import process_signature
from app.services.storage import Storage

CHUNK_SIZE = 1024 * 1024
DEFAULT_NAME = "Firma"


def _clean_name(name: str | None, filename: str | None) -> str:
    candidate = (name or "").strip()
    if not candidate and filename:
        candidate = PurePath(filename.replace("\\", "/")).stem.strip()
    return (candidate or DEFAULT_NAME)[:160]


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
        raise InvalidImageError("El archivo esta vacio")

    return b"".join(chunks)


async def create_signature(
    session: AsyncSession,
    *,
    principal: Principal,
    file: UploadFile,
    name: str | None,
    kind: str,
    remove_background: bool,
    storage: Storage,
    settings: Settings,
) -> Signature:
    data = await _read_limited(file, settings.max_upload_mb * 1024 * 1024)
    processed = await run_in_threadpool(
        process_signature, data, remove_background=remove_background
    )

    signature_id = uuid.uuid4()
    storage_key = f"tenants/{principal.tenant_id}/signatures/{signature_id}/signature.png"
    await run_in_threadpool(storage.save, storage_key, processed.data, "image/png")

    signature = Signature(
        id=signature_id,
        tenant_id=principal.tenant_id,
        owner_id=principal.user_id,
        name=_clean_name(name, file.filename),
        kind=kind,
        storage_key=storage_key,
        mime_type="image/png",
        size_bytes=len(processed.data),
        width=processed.width,
        height=processed.height,
        sha256=processed.sha256,
    )
    session.add(signature)

    try:
        await session.commit()
    except Exception:
        await session.rollback()
        await run_in_threadpool(storage.delete, storage_key)
        raise

    await session.refresh(signature)
    return signature


async def list_signatures(
    session: AsyncSession,
    *,
    tenant_id: uuid.UUID,
    limit: int,
    offset: int,
) -> tuple[list[Signature], int]:
    total = await session.scalar(
        select(func.count()).select_from(Signature).where(Signature.tenant_id == tenant_id)
    )
    result = await session.scalars(
        select(Signature)
        .where(Signature.tenant_id == tenant_id)
        .order_by(Signature.created_at.desc(), Signature.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(result), int(total or 0)


async def get_signature(
    session: AsyncSession, *, tenant_id: uuid.UUID, signature_id: uuid.UUID
) -> Signature | None:
    return await session.scalar(
        select(Signature).where(
            Signature.id == signature_id,
            Signature.tenant_id == tenant_id,
        )
    )


async def delete_signature(
    session: AsyncSession,
    *,
    tenant_id: uuid.UUID,
    signature_id: uuid.UUID,
    storage: Storage,
) -> bool:
    signature = await get_signature(session, tenant_id=tenant_id, signature_id=signature_id)
    if signature is None:
        return False

    storage_key = signature.storage_key
    await session.delete(signature)
    await session.commit()
    await run_in_threadpool(storage.delete, storage_key)
    return True
