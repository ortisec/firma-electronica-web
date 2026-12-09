import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.core.config import Settings
from app.core.exceptions import InvalidSigningRequestError
from app.models import Document, Placement, Signature, SigningRequest, User
from app.models.audit import (
    AUDIT_SIGNING_REQUEST_ACCEPTED,
    AUDIT_SIGNING_REQUEST_CANCELLED,
    AUDIT_SIGNING_REQUEST_CREATED,
    AUDIT_SIGNING_REQUEST_EXPIRED,
    AUDIT_SIGNING_REQUEST_REJECTED,
    AUDIT_SIGNING_REQUEST_RESENT,
    AUDIT_SIGNING_REQUEST_VIEWED,
    AUDIT_SIGNING_STARTED,
)
from app.models.document import (
    DOCUMENT_STATUS_PROCESSING,
    DOCUMENT_STATUS_SIGNED,
)
from app.models.signing_request import (
    SIGNING_ACTIVE,
    SIGNING_CANCELLED,
    SIGNING_EXPIRED,
    SIGNING_FAILED,
    SIGNING_INVITED,
    SIGNING_PROCESSING,
    SIGNING_REJECTED,
    SIGNING_SIGNED,
    SIGNING_VIEWED,
)
from app.modules.signing_requests.notifications import build_signing_email
from app.modules.signing_requests.schemas import (
    PublicPlacement,
    PublicSignature,
    PublicSigningRequest,
)
from app.services import audit
from app.services.email import send_email

RESENDABLE = (SIGNING_INVITED, SIGNING_VIEWED, SIGNING_EXPIRED, SIGNING_FAILED)


def create_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def signer_url(settings: Settings, token: str) -> str:
    return f"{settings.public_web_url.rstrip('/')}/sign/{token}"


def _now() -> datetime:
    return datetime.now(UTC)


async def list_requests(session: AsyncSession, *, document_id: uuid.UUID) -> list[SigningRequest]:
    result = await session.scalars(
        select(SigningRequest)
        .where(SigningRequest.document_id == document_id)
        .order_by(SigningRequest.created_at.desc())
    )
    return list(result)


async def get_request(
    session: AsyncSession, *, document_id: uuid.UUID, request_id: uuid.UUID
) -> SigningRequest | None:
    return await session.scalar(
        select(SigningRequest).where(
            SigningRequest.id == request_id,
            SigningRequest.document_id == document_id,
        )
    )


async def active_request(session: AsyncSession, *, document_id: uuid.UUID) -> SigningRequest | None:
    return await session.scalar(
        select(SigningRequest)
        .where(
            SigningRequest.document_id == document_id,
            SigningRequest.status.in_((*SIGNING_ACTIVE, SIGNING_PROCESSING)),
        )
        .order_by(SigningRequest.created_at.desc())
        .limit(1)
    )


async def expire_if_needed(session: AsyncSession, request: SigningRequest) -> bool:
    if request.status not in SIGNING_ACTIVE:
        return request.status == SIGNING_EXPIRED

    if request.expires_at > _now():
        return False

    request.status = SIGNING_EXPIRED
    await audit.append_event(
        session,
        tenant_id=request.tenant_id,
        document_id=request.document_id,
        action=AUDIT_SIGNING_REQUEST_EXPIRED,
        actor_id=None,
        data={"request_id": str(request.id)},
    )
    await session.commit()
    return True


async def create_request(
    session: AsyncSession,
    *,
    document: Document,
    created_by: uuid.UUID,
    recipient_email: str,
    recipient_name: str | None,
    expires_in_days: int,
) -> tuple[SigningRequest, str]:
    if document.status == DOCUMENT_STATUS_SIGNED:
        raise InvalidSigningRequestError("El documento ya esta firmado")
    if document.status == DOCUMENT_STATUS_PROCESSING:
        raise InvalidSigningRequestError("El documento se esta firmando")

    active = await active_request(session, document_id=document.id)
    if active is not None:
        if await expire_if_needed(session, active):
            active = None
        else:
            raise InvalidSigningRequestError(
                "Ya hay una solicitud de firma activa para este documento"
            )

    placements = await session.scalar(
        select(Placement.id).where(Placement.document_id == document.id).limit(1)
    )
    if placements is None:
        raise InvalidSigningRequestError(
            "Coloque al menos una firma sobre el documento antes de enviarlo"
        )

    token = create_token()
    expires_at = _now() + timedelta(days=expires_in_days)
    request = SigningRequest(
        tenant_id=document.tenant_id,
        document_id=document.id,
        created_by=created_by,
        recipient_email=recipient_email.strip().lower(),
        recipient_name=(recipient_name or "").strip() or None,
        token_hash=hash_token(token),
        status=SIGNING_INVITED,
        expires_at=expires_at,
    )
    session.add(request)
    await session.flush()

    await audit.append_event(
        session,
        tenant_id=document.tenant_id,
        document_id=document.id,
        action=AUDIT_SIGNING_REQUEST_CREATED,
        actor_id=created_by,
        data={
            "request_id": str(request.id),
            "recipient_email": request.recipient_email,
            "recipient_name": request.recipient_name,
            "expires_at": expires_at.isoformat(),
        },
    )
    await session.commit()
    await session.refresh(request)
    return request, token


async def resend_request(
    session: AsyncSession,
    *,
    request: SigningRequest,
    actor_id: uuid.UUID,
    expires_in_days: int,
) -> str:
    if request.status not in RESENDABLE:
        raise InvalidSigningRequestError("La solicitud ya fue respondida y no se puede reenviar")

    token = create_token()
    request.token_hash = hash_token(token)
    request.status = SIGNING_INVITED
    request.expires_at = _now() + timedelta(days=expires_in_days)
    request.viewed_at = None
    request.responded_at = None
    request.rejection_reason = None

    await audit.append_event(
        session,
        tenant_id=request.tenant_id,
        document_id=request.document_id,
        action=AUDIT_SIGNING_REQUEST_RESENT,
        actor_id=actor_id,
        data={
            "request_id": str(request.id),
            "expires_at": request.expires_at.isoformat(),
        },
    )
    await session.commit()
    await session.refresh(request)
    return token


async def cancel_request(
    session: AsyncSession,
    *,
    request: SigningRequest,
    actor_id: uuid.UUID,
) -> SigningRequest:
    if request.status not in SIGNING_ACTIVE:
        raise InvalidSigningRequestError("Solo se pueden cancelar solicitudes pendientes")

    request.status = SIGNING_CANCELLED
    request.responded_at = _now()
    await audit.append_event(
        session,
        tenant_id=request.tenant_id,
        document_id=request.document_id,
        action=AUDIT_SIGNING_REQUEST_CANCELLED,
        actor_id=actor_id,
        data={"request_id": str(request.id)},
    )
    await session.commit()
    await session.refresh(request)
    return request


async def cancel_active_for_document(
    session: AsyncSession, *, document_id: uuid.UUID, actor_id: uuid.UUID
) -> None:
    active = await active_request(session, document_id=document_id)
    if active is None or active.status == SIGNING_PROCESSING:
        return

    active.status = SIGNING_CANCELLED
    active.responded_at = _now()
    await audit.append_event(
        session,
        tenant_id=active.tenant_id,
        document_id=active.document_id,
        action=AUDIT_SIGNING_REQUEST_CANCELLED,
        actor_id=actor_id,
        data={"request_id": str(active.id), "reason": "firma directa del propietario"},
    )


async def get_by_token(session: AsyncSession, token: str) -> SigningRequest | None:
    if not token:
        return None

    request = await session.scalar(
        select(SigningRequest).where(SigningRequest.token_hash == hash_token(token))
    )
    if request is None:
        return None

    await expire_if_needed(session, request)
    return request


async def build_public_info(session: AsyncSession, request: SigningRequest) -> PublicSigningRequest:
    document = await session.get(Document, request.document_id)
    if document is None:
        raise InvalidSigningRequestError("El documento de la solicitud no existe")

    placements = list(
        await session.scalars(
            select(Placement)
            .where(Placement.document_id == document.id)
            .order_by(Placement.page_number.asc(), Placement.created_at.asc())
        )
    )
    signature_ids = {placement.signature_id for placement in placements}
    signatures = (
        list(await session.scalars(select(Signature).where(Signature.id.in_(signature_ids))))
        if signature_ids
        else []
    )

    return PublicSigningRequest(
        status=request.status,
        expires_at=request.expires_at,
        recipient_name=request.recipient_name,
        recipient_email=request.recipient_email,
        document_filename=document.original_filename,
        page_count=document.page_count,
        created_at=request.created_at,
        rejection_reason=request.rejection_reason,
        placements=[
            PublicPlacement(
                signature_id=placement.signature_id,
                page_number=placement.page_number,
                x=placement.x,
                y=placement.y,
                width=placement.width,
                height=placement.height,
                rotation=placement.rotation,
            )
            for placement in placements
        ],
        signatures=[
            PublicSignature(
                id=signature.id,
                name=signature.name,
                width=signature.width,
                height=signature.height,
            )
            for signature in signatures
        ],
    )


async def mark_viewed(
    session: AsyncSession,
    *,
    request: SigningRequest,
    context: dict[str, Any],
) -> SigningRequest:
    if request.status == SIGNING_INVITED:
        request.status = SIGNING_VIEWED
        request.viewed_at = _now()
        request.context = {**(request.context or {}), **context}
        await audit.append_event(
            session,
            tenant_id=request.tenant_id,
            document_id=request.document_id,
            action=AUDIT_SIGNING_REQUEST_VIEWED,
            actor_id=None,
            data={"request_id": str(request.id), "ip": context.get("ip")},
        )
        await session.commit()
        await session.refresh(request)
    return request


async def accept_request(
    session: AsyncSession,
    *,
    request: SigningRequest,
    full_name: str | None,
    context: dict[str, Any],
) -> SigningRequest:
    if request.status not in SIGNING_ACTIVE:
        raise InvalidSigningRequestError(
            "Este enlace ya fue utilizado o la solicitud no esta vigente"
        )

    document = await session.get(Document, request.document_id)
    if document is None:
        raise InvalidSigningRequestError("El documento de la solicitud no existe")
    if document.status == DOCUMENT_STATUS_SIGNED:
        raise InvalidSigningRequestError("El documento ya esta firmado")
    if document.status == DOCUMENT_STATUS_PROCESSING:
        raise InvalidSigningRequestError("El documento se esta firmando")

    name = (full_name or "").strip() or request.recipient_name
    if name:
        request.recipient_name = name[:200]

    request.status = SIGNING_PROCESSING
    request.context = {**(request.context or {}), **context}
    document.status = DOCUMENT_STATUS_PROCESSING

    await audit.append_event(
        session,
        tenant_id=document.tenant_id,
        document_id=document.id,
        action=AUDIT_SIGNING_REQUEST_ACCEPTED,
        actor_id=None,
        data={"request_id": str(request.id), "ip": context.get("ip")},
    )
    await audit.append_event(
        session,
        tenant_id=document.tenant_id,
        document_id=document.id,
        action=AUDIT_SIGNING_STARTED,
        actor_id=None,
        data={
            "request_id": str(request.id),
            "signer_email": request.recipient_email,
        },
    )
    await session.commit()
    await session.refresh(request)
    return request


async def reject_request(
    session: AsyncSession,
    *,
    request: SigningRequest,
    reason: str | None,
    context: dict[str, Any],
) -> SigningRequest:
    if request.status not in SIGNING_ACTIVE:
        raise InvalidSigningRequestError(
            "Este enlace ya fue utilizado o la solicitud no esta vigente"
        )

    request.status = SIGNING_REJECTED
    request.responded_at = _now()
    request.rejection_reason = (reason or "").strip()[:500] or None
    request.context = {**(request.context or {}), **context}

    await audit.append_event(
        session,
        tenant_id=request.tenant_id,
        document_id=request.document_id,
        action=AUDIT_SIGNING_REQUEST_REJECTED,
        actor_id=None,
        data={
            "request_id": str(request.id),
            "reason": request.rejection_reason,
            "ip": context.get("ip"),
        },
    )
    await session.commit()
    await session.refresh(request)
    return request


async def send_request_email(
    session: AsyncSession,
    *,
    request_id: uuid.UUID,
    token: str,
    settings: Settings,
) -> bool:
    request = await session.get(SigningRequest, request_id)
    if request is None or request.status in (
        SIGNING_SIGNED,
        SIGNING_REJECTED,
        SIGNING_CANCELLED,
        SIGNING_EXPIRED,
        SIGNING_FAILED,
    ):
        return False

    document = await session.get(Document, request.document_id)
    if document is None:
        return False

    owner = await session.get(User, request.created_by) if request.created_by is not None else None
    sender_name = (owner.full_name or owner.email) if owner is not None else "El equipo de firma"

    email = build_signing_email(
        recipient_email=request.recipient_email,
        document_filename=document.original_filename,
        page_count=document.page_count,
        recipient_name=request.recipient_name,
        signer_url=signer_url(settings, token),
        expires_at=request.expires_at.strftime("%d/%m/%Y %H:%M UTC"),
        sender_name=sender_name,
    )
    return await run_in_threadpool(send_email, email, settings=settings)
