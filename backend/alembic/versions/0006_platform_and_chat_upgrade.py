"""Platform & Professional Chat Upgrade (Additive, zero data loss).

Revision ID: 0006_platform_chat_upgrade
Revises: 0005_repurpose_professional
Create Date: 2026-12-09 13:15:00

Adds:
- consultation_messages.message_type & metadata_json
- article_categories, articles, article_bookmarks
- reader_applications, reader_application_documents, reader_review_logs
- tarot_decks, tarot_cards, tarot_spreads, tarot_spread_cards
- chat_numerology_reports
- message_attachments, message_reactions, conversation_read_receipts
"""

from alembic import op
import sqlalchemy as sa


revision = "0006_platform_chat_upgrade"
down_revision = "0005_repurpose_professional"
branch_labels = None
depends_on = None


def _col_names(insp, table_name: str) -> set[str]:
    return {c["name"] for c in insp.get_columns(table_name)}


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())

    # 1. Extend consultation_messages safely
    if "consultation_messages" in tables:
        cm_cols = _col_names(insp, "consultation_messages")
        if "message_type" not in cm_cols:
            op.add_column(
                "consultation_messages",
                sa.Column("message_type", sa.String(length=32), nullable=False, server_default="TEXT"),
            )
        if "metadata_json" not in cm_cols:
            op.add_column(
                "consultation_messages",
                sa.Column("metadata_json", sa.JSON(), nullable=True),
            )

    # 2. News / Articles tables
    if "article_categories" not in tables:
        op.create_table(
            "article_categories",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("name", sa.String(length=120), nullable=False),
            sa.Column("slug", sa.String(length=120), nullable=False, unique=True),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "articles" not in tables:
        op.create_table(
            "articles",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("slug", sa.String(length=255), nullable=False, unique=True),
            sa.Column("excerpt", sa.Text(), nullable=False, server_default=""),
            sa.Column("content", sa.Text(), nullable=False, server_default=""),
            sa.Column("cover_image_url", sa.Text(), nullable=True),
            sa.Column("category_id", sa.String(length=36), sa.ForeignKey("article_categories.id", ondelete="SET NULL"), nullable=True),
            sa.Column("author_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("author_name", sa.String(length=160), nullable=False, server_default="Ban Biên Tập Mind Trace AI"),
            sa.Column("status", sa.String(length=24), nullable=False, server_default="DRAFT"),
            sa.Column("seo_title", sa.String(length=255), nullable=True),
            sa.Column("meta_description", sa.String(length=320), nullable=True),
            sa.Column("canonical_url", sa.String(length=500), nullable=True),
            sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_articles_status_published", "articles", ["status", "published_at"])
        op.create_index("ix_articles_category_status", "articles", ["category_id", "status"])

    if "article_bookmarks" not in tables:
        op.create_table(
            "article_bookmarks",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("article_id", sa.String(length=36), sa.ForeignKey("articles.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.UniqueConstraint("article_id", "user_id", name="uq_article_bookmark_user"),
        )
        op.create_index("ix_article_bookmarks_user", "article_bookmarks", ["user_id", "created_at"])

    # 3. Reader Applications tables
    if "reader_applications" not in tables:
        op.create_table(
            "reader_applications",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("provider_type", sa.String(length=32), nullable=False, server_default="BOTH"),
            sa.Column("display_name", sa.String(length=160), nullable=False, server_default=""),
            sa.Column("avatar_url", sa.Text(), nullable=True),
            sa.Column("bio", sa.Text(), nullable=False, server_default=""),
            sa.Column("specializations_json", sa.JSON(), nullable=False),
            sa.Column("experience_years", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("skills_json", sa.JSON(), nullable=False),
            sa.Column("services_json", sa.JSON(), nullable=False),
            sa.Column("hourly_rate", sa.String(length=120), nullable=False, server_default="300.000 đ / phiên"),
            sa.Column("session_duration_minutes", sa.Integer(), nullable=False, server_default="45"),
            sa.Column("available_slots_json", sa.JSON(), nullable=False),
            sa.Column("status", sa.String(length=24), nullable=False, server_default="DRAFT"),
            sa.Column("review_notes", sa.Text(), nullable=True),
            sa.Column("reviewed_by", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_reader_apps_user_status", "reader_applications", ["user_id", "status"])
        op.create_index("ix_reader_apps_status_created", "reader_applications", ["status", "created_at"])

    if "reader_application_documents" not in tables:
        op.create_table(
            "reader_application_documents",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("application_id", sa.String(length=36), sa.ForeignKey("reader_applications.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("file_name", sa.String(length=255), nullable=False),
            sa.Column("cloudinary_public_id", sa.String(length=255), nullable=False),
            sa.Column("cloudinary_version", sa.String(length=64), nullable=True),
            sa.Column("mime_type", sa.String(length=64), nullable=False, server_default="image/webp"),
            sa.Column("file_size", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("document_type", sa.String(length=48), nullable=False, server_default="portfolio"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_reader_app_docs_app", "reader_application_documents", ["application_id"])

    if "reader_review_logs" not in tables:
        op.create_table(
            "reader_review_logs",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("application_id", sa.String(length=36), sa.ForeignKey("reader_applications.id", ondelete="CASCADE"), nullable=False),
            sa.Column("actor_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("actor_role", sa.String(length=32), nullable=False, server_default="ADMIN"),
            sa.Column("from_status", sa.String(length=24), nullable=False),
            sa.Column("to_status", sa.String(length=24), nullable=False),
            sa.Column("note", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_reader_review_logs_app", "reader_review_logs", ["application_id", "created_at"])

    # 4. 78-Card Tarot Engine tables
    if "tarot_decks" not in tables:
        op.create_table(
            "tarot_decks",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("code", sa.String(length=64), nullable=False, unique=True),
            sa.Column("name", sa.String(length=160), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("license_info", sa.String(length=255), nullable=False, server_default="Rider-Waite-Smith (1909 Public Domain)"),
            sa.Column("card_count", sa.Integer(), nullable=False, server_default="78"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "tarot_cards" not in tables:
        op.create_table(
            "tarot_cards",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("deck_id", sa.String(length=36), sa.ForeignKey("tarot_decks.id", ondelete="CASCADE"), nullable=False),
            sa.Column("code", sa.String(length=64), nullable=False, unique=True),
            sa.Column("name", sa.String(length=120), nullable=False),
            sa.Column("name_vi", sa.String(length=120), nullable=False),
            sa.Column("arcana_type", sa.String(length=16), nullable=False),
            sa.Column("suit", sa.String(length=24), nullable=True),
            sa.Column("rank_number", sa.Integer(), nullable=False),
            sa.Column("rank_label", sa.String(length=32), nullable=False),
            sa.Column("image_key", sa.String(length=160), nullable=False),
            sa.Column("keywords_json", sa.JSON(), nullable=False),
            sa.Column("upright_meaning", sa.Text(), nullable=False),
            sa.Column("reversed_meaning", sa.Text(), nullable=False),
        )
        op.create_index("ix_tarot_cards_deck_arcana", "tarot_cards", ["deck_id", "arcana_type", "suit"])

    if "tarot_spreads" not in tables:
        op.create_table(
            "tarot_spreads",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("conversation_id", sa.String(length=36), sa.ForeignKey("consultation_conversations.id", ondelete="CASCADE"), nullable=True),
            sa.Column("initiator_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("initiator_role", sa.String(length=24), nullable=False, server_default="PROFESSIONAL"),
            sa.Column("target_user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("spread_type", sa.String(length=24), nullable=False, server_default="THREE_CARD"),
            sa.Column("title", sa.String(length=180), nullable=False, server_default="Trải bài Tarot 3 lá"),
            sa.Column("question", sa.Text(), nullable=True),
            sa.Column("positions_json", sa.JSON(), nullable=False),
            sa.Column("allow_user_draw", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("status", sa.String(length=24), nullable=False, server_default="AWAITING_DRAW"),
            sa.Column("interpretation", sa.Text(), nullable=True),
            sa.Column("message_id", sa.String(length=36), sa.ForeignKey("consultation_messages.id", ondelete="SET NULL"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_tarot_spreads_conv_created", "tarot_spreads", ["conversation_id", "created_at"])

    if "tarot_spread_cards" not in tables:
        op.create_table(
            "tarot_spread_cards",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("spread_id", sa.String(length=36), sa.ForeignKey("tarot_spreads.id", ondelete="CASCADE"), nullable=False),
            sa.Column("position_index", sa.Integer(), nullable=False),
            sa.Column("position_label", sa.String(length=120), nullable=False),
            sa.Column("card_code", sa.String(length=64), nullable=False),
            sa.Column("is_reversed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("drawn_by_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("drawn_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.UniqueConstraint("spread_id", "position_index", name="uq_tarot_spread_pos"),
            sa.UniqueConstraint("spread_id", "card_code", name="uq_tarot_spread_card"),
        )
        op.create_index("ix_tarot_spread_cards_spread", "tarot_spread_cards", ["spread_id", "position_index"])

    # 5. In-Chat Numerology Reports
    if "chat_numerology_reports" not in tables:
        op.create_table(
            "chat_numerology_reports",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("conversation_id", sa.String(length=36), sa.ForeignKey("consultation_conversations.id", ondelete="CASCADE"), nullable=False),
            sa.Column("requester_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("subject_user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("consent_granted", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("full_name_used", sa.String(length=160), nullable=False),
            sa.Column("birth_date_used", sa.String(length=16), nullable=False),
            sa.Column("target_year", sa.Integer(), nullable=False),
            sa.Column("result_json", sa.JSON(), nullable=False),
            sa.Column("interpretation", sa.Text(), nullable=True),
            sa.Column("message_id", sa.String(length=36), sa.ForeignKey("consultation_messages.id", ondelete="SET NULL"), nullable=True),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_chat_num_reports_conv", "chat_numerology_reports", ["conversation_id", "created_at"])

    # 6. Professional Chat Upgrades (Attachments, Reactions, Read Receipts)
    if "message_attachments" not in tables:
        op.create_table(
            "message_attachments",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("message_id", sa.String(length=36), sa.ForeignKey("consultation_messages.id", ondelete="CASCADE"), nullable=True),
            sa.Column("conversation_id", sa.String(length=36), sa.ForeignKey("consultation_conversations.id", ondelete="CASCADE"), nullable=False),
            sa.Column("uploader_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("cloudinary_public_id", sa.String(length=255), nullable=False),
            sa.Column("cloudinary_version", sa.String(length=64), nullable=True),
            sa.Column("resource_type", sa.String(length=32), nullable=False, server_default="image"),
            sa.Column("mime_type", sa.String(length=64), nullable=False, server_default="image/webp"),
            sa.Column("file_size", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("width", sa.Integer(), nullable=True),
            sa.Column("height", sa.Integer(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_msg_attachments_message", "message_attachments", ["message_id"])
        op.create_index("ix_msg_attachments_conv_created", "message_attachments", ["conversation_id", "created_at"])

    if "message_reactions" not in tables:
        op.create_table(
            "message_reactions",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("message_id", sa.String(length=36), sa.ForeignKey("consultation_messages.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("reaction_type", sa.String(length=24), nullable=False, server_default="HEART"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.UniqueConstraint("message_id", "user_id", "reaction_type", name="uq_msg_reaction_user_type"),
        )
        op.create_index("ix_msg_reactions_message", "message_reactions", ["message_id"])

    if "conversation_read_receipts" not in tables:
        op.create_table(
            "conversation_read_receipts",
            sa.Column("conversation_id", sa.String(length=36), sa.ForeignKey("consultation_conversations.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("last_read_message_id", sa.String(length=36), nullable=True),
            sa.Column("last_read_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_conv_read_receipts_conv", "conversation_read_receipts", ["conversation_id"])


def downgrade() -> None:
    # Safe additive rollback of newly introduced tables only (never touches existing user data)
    for tbl in (
        "conversation_read_receipts",
        "message_reactions",
        "message_attachments",
        "chat_numerology_reports",
        "tarot_spread_cards",
        "tarot_spreads",
        "tarot_cards",
        "tarot_decks",
        "reader_review_logs",
        "reader_application_documents",
        "reader_applications",
        "article_bookmarks",
        "articles",
        "article_categories",
    ):
        op.drop_table(tbl)
