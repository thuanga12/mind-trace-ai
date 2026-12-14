"""Repurpose PROFESSIONAL role for Tarot & Numerology services (zero data loss).

Revision ID: 0005_repurpose_professional
Revises: 0004_avatar_url_text
Create Date: 2026-12-02 14:46:00

- Adds provider_type, session_duration_minutes, moderation_status, moderation_reason,
  is_hidden to `professionals` without deleting any existing records.
- Adds service_category, service_type to `appointments` and backfills all pre-existing
  appointments as LEGACY_CONSULTATION / LEGACY_MENTAL_HEALTH (never auto-converted to Tarot).
- Creates `provider_reports` table for reporting provider violations (e.g. medical claims).
"""

from alembic import op
import sqlalchemy as sa


revision = "0005_repurpose_professional"
down_revision = "0004_avatar_url_text"
branch_labels = None
depends_on = None


def _col_names(insp, table_name: str) -> set[str]:
    return {c["name"] for c in insp.get_columns(table_name)}


def _index_names(insp, table_name: str) -> set[str]:
    return {idx["name"] for idx in insp.get_indexes(table_name)}


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())

    # 1. Extend `professionals` table safely with defaults
    pro_cols = _col_names(insp, "professionals")
    if "provider_type" not in pro_cols:
        op.add_column(
            "professionals",
            sa.Column("provider_type", sa.String(length=32), nullable=False, server_default="BOTH"),
        )
    if "session_duration_minutes" not in pro_cols:
        op.add_column(
            "professionals",
            sa.Column("session_duration_minutes", sa.Integer(), nullable=False, server_default="45"),
        )
    if "moderation_status" not in pro_cols:
        op.add_column(
            "professionals",
            sa.Column("moderation_status", sa.String(length=32), nullable=False, server_default="pending"),
        )
    if "moderation_reason" not in pro_cols:
        op.add_column(
            "professionals",
            sa.Column("moderation_reason", sa.Text(), nullable=True),
        )
    if "is_hidden" not in pro_cols:
        op.add_column(
            "professionals",
            sa.Column("is_hidden", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        )
    if "ix_professionals_provider_type_mod" not in _index_names(insp, "professionals"):
        op.create_index(
            "ix_professionals_provider_type_mod",
            "professionals",
            ["provider_type", "moderation_status", "is_hidden"],
        )

    # Backfill moderation_status for existing rows without deleting anything:
    op.execute(
        """
        UPDATE professionals
        SET moderation_status = 'approved'
        WHERE is_verified = true
        """
    )
    op.execute(
        """
        UPDATE professionals
        SET moderation_status = 'hidden',
            is_hidden = true,
            moderation_reason = 'Hồ sơ demo tư vấn tâm lý cũ — lưu trữ lịch sử, không hiển thị trong danh bạ Tarot & Thần số học'
        WHERE is_demonstration_data = true
          AND id IN ('pro_01', 'pro_02', 'pro_03')
        """
    )

    # 2. Extend `appointments` table safely and preserve historical clinical appointments
    apt_cols = _col_names(insp, "appointments")
    if "service_category" not in apt_cols:
        op.add_column(
            "appointments",
            sa.Column("service_category", sa.String(length=32), nullable=False, server_default="TAROT_NUMEROLOGY"),
        )
    if "service_type" not in apt_cols:
        op.add_column(
            "appointments",
            sa.Column("service_type", sa.String(length=32), nullable=False, server_default="TAROT"),
        )
    if "ix_appointments_service_category" not in _index_names(insp, "appointments"):
        op.create_index("ix_appointments_service_category", "appointments", ["service_category"])

    # Mark ALL pre-existing appointments as legacy mental-health consultations (NEVER convert to Tarot)
    op.execute(
        """
        UPDATE appointments
        SET service_category = 'LEGACY_CONSULTATION',
            service_type = 'LEGACY_MENTAL_HEALTH'
        """
    )

    # 3. Create `provider_reports` table if not already present
    if "provider_reports" not in tables:
        op.create_table(
            "provider_reports",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column(
                "provider_id",
                sa.String(length=64),
                sa.ForeignKey("professionals.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "reporter_user_id",
                sa.String(length=36),
                sa.ForeignKey("users.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column("reason_code", sa.String(length=64), nullable=False, server_default="other"),
            sa.Column("description", sa.Text(), nullable=False, server_default=""),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="pending"),
            sa.Column("admin_note", sa.Text(), nullable=True),
            sa.Column("resolved_by", sa.String(length=36), nullable=True),
            sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_provider_reports_status_created", "provider_reports", ["status", "created_at"])
        op.create_index("ix_provider_reports_provider", "provider_reports", ["provider_id"])


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())

    if "provider_reports" in tables:
        op.drop_table("provider_reports")

    apt_cols = _col_names(insp, "appointments")
    if "ix_appointments_service_category" in _index_names(insp, "appointments"):
        op.drop_index("ix_appointments_service_category", table_name="appointments")
    if "service_type" in apt_cols:
        op.drop_column("appointments", "service_type")
    if "service_category" in apt_cols:
        op.drop_column("appointments", "service_category")

    pro_cols = _col_names(insp, "professionals")
    if "ix_professionals_provider_type_mod" in _index_names(insp, "professionals"):
        op.drop_index("ix_professionals_provider_type_mod", table_name="professionals")
    for col in ("is_hidden", "moderation_reason", "moderation_status", "session_duration_minutes", "provider_type"):
        if col in pro_cols:
            op.drop_column("professionals", col)
