"""Change avatar_url columns to TEXT to support base64 data URIs on PostgreSQL.

Revision ID: 0004_avatar_url_text
Revises: 0003_adaptive_wellness_plan
Create Date: 2026-12-02
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0004_avatar_url_text"
down_revision: Union[str, None] = "0003_adaptive_wellness_plan"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.alter_column("users", "avatar_url", existing_type=sa.String(500), type_=sa.Text(), existing_nullable=True)
        op.alter_column("user_profiles", "avatar_url", existing_type=sa.String(500), type_=sa.Text(), existing_nullable=True)
        op.alter_column("professionals", "avatar_url", existing_type=sa.String(500), type_=sa.Text(), existing_nullable=True)


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.alter_column("professionals", "avatar_url", existing_type=sa.Text(), type_=sa.String(500), existing_nullable=True)
        op.alter_column("user_profiles", "avatar_url", existing_type=sa.Text(), type_=sa.String(500), existing_nullable=True)
        op.alter_column("users", "avatar_url", existing_type=sa.Text(), type_=sa.String(500), existing_nullable=True)
