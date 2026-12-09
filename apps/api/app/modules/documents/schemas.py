from datetime import datetime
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
