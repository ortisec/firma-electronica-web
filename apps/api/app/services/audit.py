import hashlib
import json
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditEvent, Document


def _iso(value: datetime) -> str:
    moment = value if value.tzinfo is not None else value.replace(tzinfo=UTC)
    return moment.astimezone(UTC).isoformat(timespec="microseconds")


def event_payload(
    *,
    action: str,
    document_id: uuid.UUID,
    sequence: int,
    actor_id: uuid.UUID | None,
    data: dict[str, Any],
    previous_hash: str | None,
    created_at: datetime,
) -> str:
    """Representacion canonica del evento que se firma con SHA-256."""

    return json.dumps(
        {
            "action": action,
            "actor_id": str(actor_id) if actor_id else None,
            "created_at": _iso(created_at),
            "data": data,
            "document_id": str(document_id),
            "previous_hash": previous_hash,
            "sequence": sequence,
        },
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
        default=str,
    )


def compute_hash(
    *,
    action: str,
    document_id: uuid.UUID,
    sequence: int,
    actor_id: uuid.UUID | None,
    data: dict[str, Any],
    previous_hash: str | None,
    created_at: datetime,
) -> str:
    payload = event_payload(
        action=action,
        document_id=document_id,
        sequence=sequence,
        actor_id=actor_id,
        data=data,
        previous_hash=previous_hash,
        created_at=created_at,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def verify_chain(events: list[AuditEvent]) -> bool:
    """Recompute la cadena completa y detecta huecos o ediciones."""

    previous_hash: str | None = None
    expected_sequence = 1

    for event in events:
        if event.sequence != expected_sequence:
            return False
        if event.previous_hash != previous_hash:
            return False

        expected = compute_hash(
            action=event.action,
            document_id=event.document_id,
            sequence=event.sequence,
            actor_id=event.actor_id,
            data=event.data or {},
            previous_hash=event.previous_hash,
            created_at=event.created_at,
        )
        if expected != event.hash:
            return False

        previous_hash = event.hash
        expected_sequence += 1

    return True


async def list_events(session: AsyncSession, *, document_id: uuid.UUID) -> list[AuditEvent]:
    result = await session.scalars(
        select(AuditEvent)
        .where(AuditEvent.document_id == document_id)
        .order_by(AuditEvent.sequence.asc())
    )
    return list(result)


async def last_event(session: AsyncSession, *, document_id: uuid.UUID) -> AuditEvent | None:
    return await session.scalar(
        select(AuditEvent)
        .where(AuditEvent.document_id == document_id)
        .order_by(AuditEvent.sequence.desc())
        .limit(1)
    )


async def append_event(
    session: AsyncSession,
    *,
    tenant_id: uuid.UUID,
    document_id: uuid.UUID,
    action: str,
    data: dict[str, Any] | None = None,
    actor_id: uuid.UUID | None = None,
) -> AuditEvent:
    """Agrega un evento al final de la cadena del documento.

    Bloquea la fila del documento para que dos transacciones no calculen el
    mismo numero de secuencia ni el mismo eslabon anterior.
    """

    await session.execute(select(Document.id).where(Document.id == document_id).with_for_update())

    previous = await last_event(session, document_id=document_id)
    sequence = (previous.sequence if previous else 0) + 1
    previous_hash = previous.hash if previous else None
    created_at = datetime.now(UTC)
    payload = data or {}

    event = AuditEvent(
        tenant_id=tenant_id,
        document_id=document_id,
        sequence=sequence,
        action=action,
        actor_id=actor_id,
        data=payload,
        previous_hash=previous_hash,
        hash=compute_hash(
            action=action,
            document_id=document_id,
            sequence=sequence,
            actor_id=actor_id,
            data=payload,
            previous_hash=previous_hash,
            created_at=created_at,
        ),
        created_at=created_at,
    )
    session.add(event)
    await session.flush()
    return event
