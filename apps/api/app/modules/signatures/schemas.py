from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class SignatureRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    kind: str
    mime_type: str
    size_bytes: int
    width: int
    height: int
    sha256: str
    created_at: datetime


class SignatureList(BaseModel):
    items: list[SignatureRead]
    total: int
