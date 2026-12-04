"""Initial unified PostgreSQL schema (Project A + Project B).

Revision ID: 0001_unified_postgresql_schema
Revises:
Create Date: 2026-11-30
"""

from typing import Sequence, Union
from alembic import op

from app.models.pg import PGBase

revision: str = "0001_unified_postgresql_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    PGBase.metadata.create_all(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    PGBase.metadata.drop_all(bind=bind, checkfirst=True)
