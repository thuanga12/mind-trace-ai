"""Add Adaptive Wellness Plan tables (plans, versions, daily plans, feedback, adjustments).

Revision ID: 0003_adaptive_wellness_plan
Revises: 0002_pg_collection_extras
Create Date: 2026-11-30
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0003_adaptive_wellness_plan"
down_revision: Union[str, None] = "0002_pg_collection_extras"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

JSONBCompat = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not inspector.has_table("wellness_plans"):
        op.create_table(
            "wellness_plans",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False),
            sa.Column("status", sa.String(24), nullable=False, server_default="active"),
            sa.Column("current_version", sa.Integer, nullable=False, server_default="1"),
            sa.Column("needs_profile_json", JSONBCompat, nullable=False),
            sa.Column("baseline_plan_json", JSONBCompat, nullable=False),
            sa.Column("weekly_goals_json", JSONBCompat, nullable=False),
            sa.Column("monthly_goals_json", JSONBCompat, nullable=False),
            sa.Column("last_weekly_review_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_monthly_review_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("paused_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_wellness_plans_user_status", "wellness_plans", ["user_id", "status"])

    if not inspector.has_table("wellness_plan_versions"):
        op.create_table(
            "wellness_plan_versions",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("plan_id", sa.String(36), sa.ForeignKey("wellness_plans.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("version_number", sa.Integer, nullable=False),
            sa.Column("change_source", sa.String(40), nullable=False, server_default="baseline"),
            sa.Column("summary_vi", sa.Text, nullable=False),
            sa.Column("snapshot_json", JSONBCompat, nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_wellness_plan_versions_user_ver", "wellness_plan_versions", ["user_id", "version_number"])

    if not inspector.has_table("wellness_daily_plans"):
        op.create_table(
            "wellness_daily_plans",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("plan_id", sa.String(36), sa.ForeignKey("wellness_plans.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("local_day", sa.String(10), nullable=False),
            sa.Column("status", sa.String(24), nullable=False, server_default="active"),
            sa.Column("mood_score", sa.Integer, nullable=True),
            sa.Column("mood_label", sa.String(64), nullable=True),
            sa.Column("energy_level", sa.Integer, nullable=True),
            sa.Column("available_minutes", sa.Integer, nullable=True),
            sa.Column("activities_json", JSONBCompat, nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("user_id", "local_day", name="uq_wellness_daily_user_day"),
        )
        op.create_index("ix_wellness_daily_user_day", "wellness_daily_plans", ["user_id", "local_day"])

    if not inspector.has_table("wellness_activity_feedback"):
        op.create_table(
            "wellness_activity_feedback",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("daily_plan_id", sa.String(36), sa.ForeignKey("wellness_daily_plans.id", ondelete="SET NULL"), nullable=True),
            sa.Column("local_day", sa.String(10), nullable=False),
            sa.Column("activity_id", sa.String(64), nullable=False),
            sa.Column("activity_title", sa.String(255), nullable=False),
            sa.Column("outcome", sa.String(24), nullable=False),
            sa.Column("fit_rating", sa.String(24), nullable=True),
            sa.Column("reflection_note", sa.Text, nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_wellness_feedback_user_created", "wellness_activity_feedback", ["user_id", "created_at"])

    if not inspector.has_table("wellness_plan_adjustments"):
        op.create_table(
            "wellness_plan_adjustments",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("plan_id", sa.String(36), sa.ForeignKey("wellness_plans.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("proposal_type", sa.String(32), nullable=False),
            sa.Column("status", sa.String(24), nullable=False, server_default="pending"),
            sa.Column("local_day", sa.String(10), nullable=True),
            sa.Column("reason_vi", sa.Text, nullable=False),
            sa.Column("reflection_prompt_vi", sa.Text, nullable=True),
            sa.Column("proposed_payload_json", JSONBCompat, nullable=False),
            sa.Column("safety_flags_json", JSONBCompat, nullable=True),
            sa.Column("ai_generated", sa.Boolean, nullable=False, server_default=sa.false()),
            sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_wellness_adj_user_status", "wellness_plan_adjustments", ["user_id", "status", "created_at"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for table_name in (
        "wellness_plan_adjustments",
        "wellness_activity_feedback",
        "wellness_daily_plans",
        "wellness_plan_versions",
        "wellness_plans",
    ):
        if inspector.has_table(table_name):
            op.drop_table(table_name)
