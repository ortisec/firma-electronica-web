"""posiciones de firma

Revision ID: d8a5c2f10b47
Revises: b7d41f0a2c93
Create Date: 2026-12-09 19:10:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d8a5c2f10b47"
down_revision: str | None = "b7d41f0a2c93"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "placements",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("document_id", sa.Uuid(), nullable=False),
        sa.Column("signature_id", sa.Uuid(), nullable=False),
        sa.Column("page_number", sa.Integer(), nullable=False),
        sa.Column("x", sa.Float(), nullable=False),
        sa.Column("y", sa.Float(), nullable=False),
        sa.Column("width", sa.Float(), nullable=False),
        sa.Column("height", sa.Float(), nullable=False),
        sa.Column("rotation", sa.Float(), server_default="0", nullable=False),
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
            ["document_id"],
            ["documents.id"],
            name=op.f("fk_placements_document_id_documents"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["signature_id"],
            ["signatures.id"],
            name=op.f("fk_placements_signature_id_signatures"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_placements")),
    )
    op.create_index(
        "ix_placements_document_page",
        "placements",
        ["document_id", "page_number"],
        unique=False,
    )
    op.create_index(op.f("ix_placements_document_id"), "placements", ["document_id"], unique=False)
    op.create_index(
        op.f("ix_placements_signature_id"), "placements", ["signature_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_placements_signature_id"), table_name="placements")
    op.drop_index(op.f("ix_placements_document_id"), table_name="placements")
    op.drop_index("ix_placements_document_page", table_name="placements")
    op.drop_table("placements")
