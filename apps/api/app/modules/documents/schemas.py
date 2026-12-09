from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class PdfPageMeta(BaseModel):
    number: int
    width: float
    height: float
    rotation: int = 0


class DocumentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    original_filename: str
    mime_type: str
    size_bytes: int
    sha256: str
    page_count: int
    page_meta: list[PdfPageMeta]
    status: str
    created_at: datetime


class DocumentList(BaseModel):
    items: list[DocumentRead]
    total: int


class DocumentVersionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    version: int
    kind: str
    sha256: str
    size_bytes: int
    created_at: datetime


class DocumentVersionList(BaseModel):
    items: list[DocumentVersionRead]
    total: int


class AuditEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    sequence: int
    action: str
    actor_id: UUID | None
    data: dict[str, Any]
    previous_hash: str | None
    hash: str
    created_at: datetime


class AuditEventList(BaseModel):
    items: list[AuditEventRead]
    total: int
    chain_valid: bool
