"""Modelos SQLAlchemy.

Importar cada modulo aqui garantiza que Alembic descubra todas las tablas.
"""

from app.models.audit import AuditEvent
from app.models.document import Document, DocumentVersion
from app.models.placement import Placement
from app.models.signature import Signature
from app.models.signing_request import SigningRequest
from app.models.tenant import Tenant
from app.models.user import User

__all__ = [
    "AuditEvent",
    "Document",
    "DocumentVersion",
    "Placement",
    "Signature",
    "SigningRequest",
    "Tenant",
    "User",
]
