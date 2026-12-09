"""firmas

Revision ID: b7d41f0a2c93
Revises: 9352d7f9590b
Create Date: 2026-12-09 18:05:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "b7d41f0a2c93"
down_revision: str | None = "9352d7f9590b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "signatures",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("tenant_id", sa.Uuid(), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("kind", sa.String(length=20), server_default="drawn", nullable=False),
        sa.Column("storage_key", sa.String(length=512), nullable=False),
        sa.Column("mime_type", sa.String(length=120), server_default="image/png", nullable=False),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column("sha256", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["owner_id"],
            ["users.id"],
            name=op.f("fk_signatures_owner_id_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["tenant_id"],
            ["tenants.id"],
            name=op.f("fk_signatures_tenant_id_tenants"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_signatures")),
        sa.UniqueConstraint("storage_key", name=op.f("uq_signatures_storage_key")),
    )
    op.create_index(op.f("ix_signatures_owner_id"), "signatures", ["owner_id"], unique=False)
    op.create_index(
        "ix_signatures_tenant_created",
        "signatures",
        ["tenant_id", "created_at"],
        unique=False,
    )
    op.create_index(op.f("ix_signatures_tenant_id"), "signatures", ["tenant_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_signatures_tenant_id"), table_name="signatures")
    op.drop_index("ix_signatures_tenant_created", table_name="signatures")
    op.drop_index(op.f("ix_signatures_owner_id"), table_name="signatures")
    op.drop_table("signatures")
