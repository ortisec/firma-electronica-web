import asyncio
import logging
import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from starlette.concurrency import run_in_threadpool

from app.core.config import get_settings
from app.core.exceptions import SigningError
from app.models import Document, DocumentVersion, Placement, Signature, User
from app.models.audit import AUDIT_DOCUMENT_SIGNED, AUDIT_SIGNING_FAILED
from app.models.document import DOCUMENT_STATUS_FAILED, DOCUMENT_STATUS_SIGNED
from app.services import audit
from app.services.stamping import (
    EvidenceData,
    StampedSignature,
    stamp_pdf,
)
from app.services.storage import Storage

logger = logging.getLogger(__name__)


async def _load_document(session: AsyncSession, document_id: uuid.UUID) -> Document | None:
    return await session.scalar(
        select(Document).where(Document.id == document_id).with_for_update()
    )


async def _original_version(
    session: AsyncSession, document_id: uuid.UUID
) -> DocumentVersion | None:
    return await session.scalar(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == document_id)
        .order_by(DocumentVersion.version.asc())
        .limit(1)
    )


async def _next_version(session: AsyncSession, document_id: uuid.UUID) -> int:
    current = await session.scalar(
        select(func.max(DocumentVersion.version)).where(DocumentVersion.document_id == document_id)
    )
    return int(current or 0) + 1


async def _placements(session: AsyncSession, document_id: uuid.UUID) -> list[Placement]:
    result = await session.scalars(
        select(Placement)
        .where(Placement.document_id == document_id)
        .order_by(Placement.page_number.asc(), Placement.created_at.asc())
    )
    return list(result)


async def _signatures(
    session: AsyncSession, *, signature_ids: set[uuid.UUID]
) -> dict[uuid.UUID, Signature]:
    result = await session.scalars(select(Signature).where(Signature.id.in_(signature_ids)))
    return {signature.id: signature for signature in result}


async def _process(
    session: AsyncSession,
    *,
    document: Document,
    storage: Storage,
) -> None:
    placements = await _placements(session, document.id)
    if not placements:
        raise SigningError("El documento no tiene firmas colocadas")

    original = await _original_version(session, document.id)
    if original is None:
        raise SigningError("El documento no tiene version original")

    signatures = await _signatures(
        session, signature_ids={placement.signature_id for placement in placements}
    )
    missing = [placement for placement in placements if placement.signature_id not in signatures]
    if missing:
        raise SigningError("Alguna de las firmas ya no esta disponible")

    owner = await session.get(User, document.owner_id)
    previous = await audit.last_event(session, document_id=document.id)
    created_at = datetime.now(UTC)

    original_data = await run_in_threadpool(storage.read, original.storage_key)

    stamped_signatures: list[StampedSignature] = []
    for placement in placements:
        signature = signatures[placement.signature_id]
        image = await run_in_threadpool(storage.read, signature.storage_key)
        stamped_signatures.append(
            StampedSignature(
                page_number=placement.page_number,
                x=placement.x,
                y=placement.y,
                width=placement.width,
                height=placement.height,
                rotation=placement.rotation,
                image=image,
                image_width=signature.width,
                image_height=signature.height,
            )
        )

    evidence = EvidenceData(
        document_id=str(document.id),
        filename=document.original_filename,
        page_count=document.page_count,
        original_sha256=original.sha256,
        signed_sha256="",
        signer_name=(owner.full_name if owner and owner.full_name else "Usuario"),
        signer_email=(owner.email if owner else "sin-correo"),
        signature_count=len(placements),
        placements=[
            {
                "page_number": placement.page_number,
                "signature_id": str(placement.signature_id),
                "x": placement.x,
                "y": placement.y,
                "width": placement.width,
                "height": placement.height,
                "rotation": placement.rotation,
            }
            for placement in placements
        ],
        audit_sequence=previous.sequence if previous else None,
        audit_hash=previous.hash if previous else None,
        created_at=created_at,
    )

    stamped = await run_in_threadpool(
        stamp_pdf,
        original_data,
        signatures=stamped_signatures,
        evidence=evidence,
    )

    version = await _next_version(session, document.id)
    storage_key = f"tenants/{document.tenant_id}/documents/{document.id}/v{version}/signed.pdf"
    await run_in_threadpool(storage.save, storage_key, stamped.data, "application/pdf")

    try:
        session.add(
            DocumentVersion(
                document_id=document.id,
                version=version,
                kind="signed",
                storage_key=storage_key,
                sha256=stamped.sha256,
                size_bytes=len(stamped.data),
                created_by=document.owner_id,
            )
        )
        document.status = DOCUMENT_STATUS_SIGNED

        await audit.append_event(
            session,
            tenant_id=document.tenant_id,
            document_id=document.id,
            action=AUDIT_DOCUMENT_SIGNED,
            actor_id=document.owner_id,
            data={
                "version": version,
                "signed_sha256": stamped.sha256,
                "content_sha256": stamped.content_sha256,
                "original_sha256": original.sha256,
                "signatures": len(placements),
                "pages": sorted({placement.page_number for placement in placements}),
            },
        )
        await session.commit()
    except Exception:
        await session.rollback()
        await run_in_threadpool(storage.delete, storage_key)
        raise


async def process_document(
    session: AsyncSession,
    *,
    document_id: uuid.UUID,
    storage: Storage,
) -> None:
    """Estampa las firmas y registra la version firmada.

    Es idempotente: si el documento ya esta firmado no hace nada.
    """

    document = await _load_document(session, document_id)
    if document is None:
        logger.warning("Documento %s inexistente para firmar", document_id)
        return
    if document.status == DOCUMENT_STATUS_SIGNED:
        return

    try:
        await _process(session, document=document, storage=storage)
    except Exception as exc:
        await session.rollback()
        await _mark_failed(session, document_id=document_id, error=str(exc))
        raise


async def _mark_failed(session: AsyncSession, *, document_id: uuid.UUID, error: str) -> None:
    document = await session.scalar(
        select(Document).where(Document.id == document_id).with_for_update()
    )
    if document is None:
        return

    document.status = DOCUMENT_STATUS_FAILED
    try:
        await audit.append_event(
            session,
            tenant_id=document.tenant_id,
            document_id=document.id,
            action=AUDIT_SIGNING_FAILED,
            actor_id=document.owner_id,
            data={"error": error[:400]},
        )
        await session.commit()
    except Exception:
        await session.rollback()
        logger.exception("No fue posible registrar el fallo de firma")


def run_task(document_id: uuid.UUID, storage: Storage) -> None:
    """Entrada sincrona usada por el worker de Celery."""

    settings = get_settings()

    async def runner() -> None:
        engine = create_async_engine(settings.database_url, pool_pre_ping=True)
        factory = async_sessionmaker(bind=engine, expire_on_commit=False)
        try:
            async with factory() as session:
                await process_document(session, document_id=document_id, storage=storage)
        finally:
            await engine.dispose()

    asyncio.run(runner())
