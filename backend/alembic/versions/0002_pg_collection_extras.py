"""Add pg_collection_extras table for extended JSONB attributes & auxiliary metadata.

Revision ID: 0002_pg_collection_extras
Revises: 0001_unified_postgresql_schema
Create Date: 2026-11-30
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0002_pg_collection_extras"
down_revision: Union[str, None] = "0001_unified_postgresql_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

JSONBCompat = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("pg_collection_extras"):
        op.create_table(
            "pg_collection_extras",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("collection_name", sa.String(64), nullable=False),
            sa.Column("doc_id", sa.String(64), nullable=False),
            sa.Column("extra_json", JSONBCompat, nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("collection_name", "doc_id", name="uq_pg_extra_coll_doc"),
        )
        op.create_index("ix_pg_extra_coll", "pg_collection_extras", ["collection_name"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if inspector.has_table("pg_collection_extras"):
        op.drop_index("ix_pg_extra_coll", table_name="pg_collection_extras")
        op.drop_table("pg_collection_extras")
