import asyncio
import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from starlette.concurrency import run_in_threadpool

from app.core.config import get_settings
from app.core.exceptions import SigningError
from app.models import (
    Document,
    DocumentVersion,
    Placement,
    Signature,
    SigningRequest,
    User,
)
from app.models.audit import (
    AUDIT_DOCUMENT_SIGNED,
    AUDIT_SIGNING_FAILED,
    AUDIT_SIGNING_REQUEST_FAILED,
    AUDIT_SIGNING_REQUEST_SIGNED,
)
from app.models.document import (
    DOCUMENT_STATUS_FAILED,
    DOCUMENT_STATUS_SIGNED,
)
from app.models.signing_request import (
    SIGNING_FAILED,
    SIGNING_PROCESSING,
    SIGNING_SIGNED,
)
from app.services import audit
from app.services.stamping import (
    EvidenceData,
    StampedPdf,
    StampedSignature,
    stamp_pdf,
)
from app.services.storage import Storage

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Signer:
    name: str
    email: str
    request_id: uuid.UUID | None = None


@dataclass
class Prepared:
    stamped: StampedPdf
    version: int
    storage_key: str
    placements: list[Placement]
    original: DocumentVersion


async def _lock_document(session: AsyncSession, document_id: uuid.UUID) -> Document | None:
    return await session.scalar(
        select(Document).where(Document.id == document_id).with_for_update()
    )


async def _lock_request(session: AsyncSession, request_id: uuid.UUID) -> SigningRequest | None:
    return await session.scalar(
        select(SigningRequest).where(SigningRequest.id == request_id).with_for_update()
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


async def _prepare(
    session: AsyncSession,
    *,
    document: Document,
    storage: Storage,
    signer: Signer,
) -> Prepared:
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
        signer_name=signer.name,
        signer_email=signer.email,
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

    return Prepared(
        stamped=stamped,
        version=version,
        storage_key=storage_key,
        placements=placements,
        original=original,
    )


async def _record_signed(
    session: AsyncSession,
    *,
    document: Document,
    prepared: Prepared,
    signer: Signer,
) -> None:
    session.add(
        DocumentVersion(
            document_id=document.id,
            version=prepared.version,
            kind="signed",
            storage_key=prepared.storage_key,
            sha256=prepared.stamped.sha256,
            size_bytes=len(prepared.stamped.data),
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
            "version": prepared.version,
            "signed_sha256": prepared.stamped.sha256,
            "content_sha256": prepared.stamped.content_sha256,
            "original_sha256": prepared.original.sha256,
            "signatures": len(prepared.placements),
            "pages": sorted({placement.page_number for placement in prepared.placements}),
            "signer_email": signer.email,
            "signing_request_id": (str(signer.request_id) if signer.request_id else None),
        },
    )


async def _owner_signer(session: AsyncSession, document: Document) -> Signer:
    owner = await session.get(User, document.owner_id)
    return Signer(
        name=(owner.full_name if owner and owner.full_name else "Usuario"),
        email=(owner.email if owner else "sin-correo"),
    )


async def process_document(
    session: AsyncSession,
    *,
    document_id: uuid.UUID,
    storage: Storage,
) -> None:
    """Estampa las firmas y registra la version firmada.

    Es idempotente: si el documento ya esta firmado no hace nada.
    """

    document = await _lock_document(session, document_id)
    if document is None:
        logger.warning("Documento %s inexistente para firmar", document_id)
        return
    if document.status == DOCUMENT_STATUS_SIGNED:
        return

    signer = await _owner_signer(session, document)
    prepared: Prepared | None = None

    try:
        prepared = await _prepare(session, document=document, storage=storage, signer=signer)
        await _record_signed(session, document=document, prepared=prepared, signer=signer)
        await session.commit()
    except Exception as exc:
        await session.rollback()
        if prepared is not None:
            await run_in_threadpool(storage.delete, prepared.storage_key)
        await _mark_failed(session, document_id=document_id, error=str(exc))
        raise


async def process_signing_request(
    session: AsyncSession,
    *,
    request_id: uuid.UUID,
    storage: Storage,
) -> None:
    """Firma el documento a partir de una solicitud aceptada."""

    request = await _lock_request(session, request_id)
    if request is None:
        logger.warning("Solicitud %s inexistente", request_id)
        return
    if request.status != SIGNING_PROCESSING:
        return

    document = await _lock_document(session, request.document_id)
    if document is None or document.status == DOCUMENT_STATUS_SIGNED:
        await _fail_request(
            session,
            request=request,
            document=document,
            error="El documento ya no esta disponible para firmar",
        )
        return

    signer = Signer(
        name=request.recipient_name or "Firmante",
        email=request.recipient_email,
        request_id=request.id,
    )
    prepared: Prepared | None = None

    try:
        prepared = await _prepare(session, document=document, storage=storage, signer=signer)
        await _record_signed(session, document=document, prepared=prepared, signer=signer)

        request.status = SIGNING_SIGNED
        request.responded_at = datetime.now(UTC)
        await audit.append_event(
            session,
            tenant_id=document.tenant_id,
            document_id=document.id,
            action=AUDIT_SIGNING_REQUEST_SIGNED,
            actor_id=None,
            data={
                "request_id": str(request.id),
                "recipient_email": request.recipient_email,
                "version": prepared.version,
                "signed_sha256": prepared.stamped.sha256,
            },
        )
        await session.commit()
    except Exception as exc:
        await session.rollback()
        if prepared is not None:
            await run_in_threadpool(storage.delete, prepared.storage_key)
        await _mark_failed(
            session,
            document_id=document.id,
            error=str(exc),
            request_id=request.id,
        )
        raise


async def _fail_request(
    session: AsyncSession,
    *,
    request: SigningRequest,
    document: Document | None,
    error: str,
) -> None:
    request.status = SIGNING_FAILED
    request.responded_at = datetime.now(UTC)
    if document is not None:
        document.status = DOCUMENT_STATUS_FAILED
        await audit.append_event(
            session,
            tenant_id=document.tenant_id,
            document_id=document.id,
            action=AUDIT_SIGNING_FAILED,
            actor_id=document.owner_id,
            data={"error": error[:400], "request_id": str(request.id)},
        )
        await audit.append_event(
            session,
            tenant_id=document.tenant_id,
            document_id=document.id,
            action=AUDIT_SIGNING_REQUEST_FAILED,
            actor_id=None,
            data={"request_id": str(request.id), "error": error[:400]},
        )
    await session.commit()


async def _mark_failed(
    session: AsyncSession,
    *,
    document_id: uuid.UUID,
    error: str,
    request_id: uuid.UUID | None = None,
) -> None:
    document = await _lock_document(session, document_id)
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
        if request_id is not None:
            request = await _lock_request(session, request_id)
            if request is not None:
                request.status = SIGNING_FAILED
                request.responded_at = datetime.now(UTC)
                await audit.append_event(
                    session,
                    tenant_id=document.tenant_id,
                    document_id=document.id,
                    action=AUDIT_SIGNING_REQUEST_FAILED,
                    actor_id=None,
                    data={"request_id": str(request.id), "error": error[:400]},
                )
        await session.commit()
    except Exception:
        await session.rollback()
        logger.exception("No fue posible registrar el fallo de firma")


async def _run(
    *,
    storage: Storage,
    document_id: uuid.UUID | None = None,
    request_id: uuid.UUID | None = None,
) -> None:
    settings = get_settings()
    engine = create_async_engine(settings.database_url, pool_pre_ping=True)
    factory = async_sessionmaker(bind=engine, expire_on_commit=False)
    try:
        async with factory() as session:
            if request_id is not None:
                await process_signing_request(session, request_id=request_id, storage=storage)
            elif document_id is not None:
                await process_document(session, document_id=document_id, storage=storage)
    finally:
        await engine.dispose()


def run_task(document_id: uuid.UUID, storage: Storage) -> None:
    asyncio.run(_run(storage=storage, document_id=document_id))


def run_request_task(request_id: uuid.UUID, storage: Storage) -> None:
    asyncio.run(_run(storage=storage, request_id=request_id))
