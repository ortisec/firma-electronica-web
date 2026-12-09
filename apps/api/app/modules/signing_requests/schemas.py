from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class SigningRequestCreate(BaseModel):
    recipient_email: str = Field(min_length=3, max_length=320, pattern=EMAIL_PATTERN)
    recipient_name: str | None = Field(default=None, max_length=200)
    expires_in_days: int = Field(default=7, ge=1, le=30)


class SigningRequestRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    recipient_email: str
    recipient_name: str | None
    status: str
    expires_at: datetime
    created_at: datetime
    viewed_at: datetime | None
    responded_at: datetime | None
    rejection_reason: str | None


class SigningRequestCreated(SigningRequestRead):
    signer_url: str


class SigningRequestList(BaseModel):
    items: list[SigningRequestRead]
    total: int


class PublicSignature(BaseModel):
    id: UUID
    name: str
    width: int
    height: int


class PublicPlacement(BaseModel):
    signature_id: UUID
    page_number: int
    x: float
    y: float
    width: float
    height: float
    rotation: float


class PublicSigningRequest(BaseModel):
    status: str
    expires_at: datetime
    recipient_name: str | None
    recipient_email: str
    document_filename: str
    page_count: int
    created_at: datetime
    rejection_reason: str | None = None
    placements: list[PublicPlacement]
    signatures: list[PublicSignature]


class SigningAccept(BaseModel):
    full_name: str | None = Field(default=None, max_length=200)


class SigningReject(BaseModel):
    reason: str | None = Field(default=None, max_length=500)
