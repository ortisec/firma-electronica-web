import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class AuditEvent(Base):
    """Evento de auditoria encadenado por documento.

    Cada evento guarda el hash del anterior, de modo que alterar o eliminar un
    evento rompe la cadena y se puede detectar al verificar.
    """

    __tablename__ = "audit_events"
    __table_args__ = (
        UniqueConstraint("document_id", "sequence", name="uq_audit_events_document_sequence"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), index=True
    )
    document_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), index=True
    )
    sequence: Mapped[int] = mapped_column(Integer)
    action: Mapped[str] = mapped_column(String(60))
    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    data: Mapped[dict[str, Any]] = mapped_column(
        JSONB, default=dict, server_default="'{}'::jsonb", nullable=False
    )
    previous_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


AUDIT_DOCUMENT_CREATED = "document.created"
AUDIT_PLACEMENTS_UPDATED = "placements.updated"
AUDIT_SIGNING_STARTED = "document.signing_started"
AUDIT_DOCUMENT_SIGNED = "document.signed"
AUDIT_SIGNING_FAILED = "document.signing_failed"
AUDIT_SIGNING_REQUEST_CREATED = "signing_request.created"
AUDIT_SIGNING_REQUEST_RESENT = "signing_request.resent"
AUDIT_SIGNING_REQUEST_VIEWED = "signing_request.viewed"
AUDIT_SIGNING_REQUEST_ACCEPTED = "signing_request.accepted"
AUDIT_SIGNING_REQUEST_SIGNED = "signing_request.signed"
AUDIT_SIGNING_REQUEST_REJECTED = "signing_request.rejected"
AUDIT_SIGNING_REQUEST_CANCELLED = "signing_request.cancelled"
AUDIT_SIGNING_REQUEST_EXPIRED = "signing_request.expired"
AUDIT_SIGNING_REQUEST_FAILED = "signing_request.failed"
