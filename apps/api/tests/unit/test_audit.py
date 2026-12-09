import uuid
from datetime import UTC, datetime, timedelta

from app.models import AuditEvent
from app.services.audit import compute_hash, verify_chain


def build_event(
    *,
    sequence: int,
    previous_hash: str | None,
    action: str = "document.created",
    data: dict | None = None,
    created_at: datetime | None = None,
) -> AuditEvent:
    document_id = uuid.UUID("11111111-1111-1111-1111-111111111111")
    actor_id = uuid.UUID("22222222-2222-2222-2222-222222222222")
    payload = data or {"filename": "contrato.pdf"}
    moment = created_at or datetime(2026, 12, 9, 10, 0, tzinfo=UTC)

    return AuditEvent(
        tenant_id=uuid.UUID("33333333-3333-3333-3333-333333333333"),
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
            created_at=moment,
        ),
        created_at=moment,
    )


def chain() -> list[AuditEvent]:
    first = build_event(sequence=1, previous_hash=None)
    second = build_event(
        sequence=2,
        previous_hash=first.hash,
        action="document.signed",
        data={"signed_sha256": "c" * 64},
        created_at=first.created_at + timedelta(minutes=1),
    )
    return [first, second]


def test_valid_chain() -> None:
    assert verify_chain(chain()) is True


def test_tampered_data_breaks_chain() -> None:
    events = chain()
    events[1].data = {"signed_sha256": "d" * 64}

    assert verify_chain(events) is False


def test_tampered_sequence_breaks_chain() -> None:
    events = chain()
    events[1].sequence = 5

    assert verify_chain(events) is False


def test_removed_event_breaks_chain() -> None:
    events = chain()

    assert verify_chain([events[1]]) is False
