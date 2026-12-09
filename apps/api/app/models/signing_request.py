import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import DateTime, ForeignKey, Index, String, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.document import Document

SIGNING_INVITED = "invited"
SIGNING_VIEWED = "viewed"
SIGNING_PROCESSING = "processing"
SIGNING_SIGNED = "signed"
SIGNING_REJECTED = "rejected"
SIGNING_CANCELLED = "cancelled"
SIGNING_EXPIRED = "expired"
SIGNING_FAILED = "failed"

SIGNING_ACTIVE = (SIGNING_INVITED, SIGNING_VIEWED)
SIGNING_FINAL = (
    SIGNING_SIGNED,
    SIGNING_REJECTED,
    SIGNING_CANCELLED,
    SIGNING_EXPIRED,
    SIGNING_FAILED,
)


class SigningRequest(Base):
    """Invitacion a firmar un documento mediante un enlace de un solo uso."""

    __tablename__ = "signing_requests"
    __table_args__ = (Index("ix_signing_requests_document_status", "document_id", "status"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), index=True
    )
    document_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), index=True
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    recipient_email: Mapped[str] = mapped_column(String(320))
    recipient_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    status: Mapped[str] = mapped_column(
        String(20), default=SIGNING_INVITED, server_default=SIGNING_INVITED
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    viewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    rejection_reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    context: Mapped[dict[str, Any]] = mapped_column(
        JSONB, default=dict, server_default=text("'{}'::jsonb"), nullable=False
    )

    document: Mapped["Document"] = relationship(back_populates="signing_requests")
