"""Unified PostgreSQL SQLAlchemy 2.0 schema for Mind Trace AI.

Covers all 20 domain groups across Project A + Project B:
1. Identity & Auth (users, refresh_tokens, identity_vault)
2. User Profile (user_profiles)
3. Roles & Permissions (users.role CHECK constraint)
4. Professional Profiles (professionals, professional_verifications, professional_client_notes)
5. Appointments & Availability (appointments)
6. Consultation Chat 1-1 (consultation_conversations, consultation_conversation_appointments, consultation_messages)
7. Social Messenger (friendships, direct_messages)
8. AI Companion (ai_conversations, ai_messages, ai_chat_usage, ai_gateway_audit)
9. DASS-21 & Screening (screening_results, incomplete_screenings, research_samples)
10. Emotion Check-ins (emotion_checkins with local_day & tz_name)
11. AI Emotion Analyses (ai_analyses)
12. Journals (journal_entries with Fernet field encryption)
13-14. Community & Pre-Moderation (community_posts, community_comments, community_reactions, community_reports)
15. Notifications (notifications, device_tokens)
16. VIP Accounts & Orders (vip_orders + users VIP fields)
17. Tarot (tarot_readings, tarot_daily_usage)
18. Numerology (numerology_records)
19. Audit & Idempotency (audit_logs, idempotency_keys)
20. Privacy & Consent (user_consents, expert_consents, analytics_user_snapshots)
"""

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.models.pg.base import JSONBCompat, PGBase, generate_uuid, utc_now


# ============================================================
# 1-3. IDENTITY, AUTH, ROLES & PROFILE
# ============================================================

class PGUser(PGBase):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "role IN ('USER', 'PROFESSIONAL', 'MODERATOR', 'ADMIN', 'ANALYST')",
            name="ck_users_role_valid",
        ),
        Index("ix_users_role_active", "role", "is_active"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    email = Column(String(255), unique=True, index=True, nullable=False)
    email_blind_index = Column(String(64), unique=True, index=True, nullable=True)
    full_name = Column(String(255), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="USER")
    is_active = Column(Boolean, nullable=False, default=True)
    is_verified = Column(Boolean, nullable=False, default=False)
    is_vip = Column(Boolean, nullable=False, default=False)
    vip_status = Column(String(20), nullable=False, default="free")
    vip_expires_at = Column(DateTime(timezone=True), nullable=True)
    avatar_url = Column(Text, nullable=True)
    legacy_mongo_id = Column(String(36), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)

    profile = relationship("PGUserProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    identity_vault = relationship("PGIdentityVault", back_populates="user", uselist=False, cascade="all, delete-orphan")


class PGUserProfile(PGBase):
    __tablename__ = "user_profiles"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    phone = Column(String(50), nullable=True)
    date_of_birth = Column(String(32), nullable=True)
    age = Column(Integer, nullable=True)
    address = Column(String(500), nullable=True)
    gender = Column(String(32), nullable=True)
    bio = Column(Text, nullable=True)
    avatar_url = Column(Text, nullable=True)
    consent_health_data = Column(Boolean, nullable=False, default=True)
    consent_anonymized_analytics = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)

    user = relationship("PGUser", back_populates="profile")


class PGIdentityVault(PGBase):
    __tablename__ = "identity_vault"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False)
    full_name_encrypted = Column(Text, nullable=True)
    email_encrypted = Column(Text, nullable=True)
    phone_encrypted = Column(Text, nullable=True)
    national_id_encrypted = Column(Text, nullable=True)
    date_of_birth_encrypted = Column(Text, nullable=True)
    address_encrypted = Column(Text, nullable=True)
    key_version = Column(String(20), nullable=False, default="v1")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)

    user = relationship("PGUser", back_populates="identity_vault")


class PGRefreshToken(PGBase):
    __tablename__ = "refresh_tokens"
    __table_args__ = (
        Index("ix_refresh_tokens_user_expires", "user_id", "expires_at"),
        Index("ix_refresh_tokens_family", "family_id"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token_hash = Column(String(128), unique=True, index=True, nullable=False)
    family_id = Column(String(36), nullable=False)
    platform = Column(String(20), nullable=False, default="web")
    is_revoked = Column(Boolean, nullable=False, default=False)
    replaced_by_id = Column(String(36), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 4-5. PROFESSIONALS, VERIFICATIONS, APPOINTMENTS & NOTES
# ============================================================

class PGProfessional(PGBase):
    __tablename__ = "professionals"
    __table_args__ = (
        Index("ix_professionals_verified", "is_verified"),
        Index("ix_professionals_provider_type_mod", "provider_type", "moderation_status", "is_hidden"),
    )

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), unique=True, nullable=True)
    full_name = Column(String(255), nullable=False)
    title = Column(String(255), nullable=False, default="")
    provider_type = Column(String(32), nullable=False, default="BOTH")  # TAROT_READER | NUMEROLOGY_READER | BOTH
    specialty = Column(String(255), nullable=True)
    hospital = Column(String(255), nullable=True)
    bio = Column(Text, nullable=False, default="")
    hourly_rate = Column(String(100), nullable=True)
    consultation_fee = Column(Integer, nullable=True)
    session_duration_minutes = Column(Integer, nullable=False, default=45)
    specializations = Column(JSONBCompat, nullable=True)
    available_slots = Column(JSONBCompat, nullable=True)
    experience_years = Column(Integer, nullable=False, default=0)
    rating = Column(Float, nullable=False, default=5.0)
    reviews_count = Column(Integer, nullable=False, default=0)
    avatar_url = Column(Text, nullable=True)
    is_verified = Column(Boolean, nullable=False, default=False)
    moderation_status = Column(String(32), nullable=False, default="pending")  # pending | approved | rejected | hidden
    moderation_reason = Column(Text, nullable=True)
    is_hidden = Column(Boolean, nullable=False, default=False)
    is_demonstration_data = Column(Boolean, nullable=False, default=False)
    legacy_mongo_id = Column(String(64), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGProfessionalVerification(PGBase):
    __tablename__ = "professional_verifications"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    professional_id = Column(String(64), ForeignKey("professionals.id", ondelete="CASCADE"), unique=True, nullable=False)
    license_number = Column(String(120), nullable=False)
    issuing_authority = Column(String(255), nullable=False)
    verification_status = Column(String(32), nullable=False, default="pending")
    reviewed_by = Column(String(36), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGAppointment(PGBase):
    __tablename__ = "appointments"
    __table_args__ = (
        Index("ix_appointments_user_status_created", "user_id", "status", "created_at"),
        Index("ix_appointments_pro_status", "professional_id", "status"),
        Index("ix_appointments_service_category", "service_category"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    professional_id = Column(String(64), ForeignKey("professionals.id", ondelete="CASCADE"), nullable=False)
    scheduled_time = Column(String(100), nullable=False)
    scheduled_at = Column(DateTime(timezone=True), nullable=True)
    format = Column(String(50), nullable=False, default="online")
    service_category = Column(String(32), nullable=False, default="TAROT_NUMEROLOGY")  # TAROT_NUMEROLOGY | LEGACY_CONSULTATION
    service_type = Column(String(32), nullable=False, default="TAROT")  # TAROT | NUMEROLOGY | BOTH | LEGACY_MENTAL_HEALTH
    status = Column(String(32), nullable=False, default="confirmed")
    notes = Column(Text, nullable=True)
    is_demonstration_data = Column(Boolean, nullable=False, default=False)
    legacy_mongo_id = Column(String(36), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGProviderReport(PGBase):
    """Violation reports submitted by users against Tarot / Numerology providers."""

    __tablename__ = "provider_reports"
    __table_args__ = (
        Index("ix_provider_reports_status_created", "status", "created_at"),
        Index("ix_provider_reports_provider", "provider_id"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    provider_id = Column(String(64), ForeignKey("professionals.id", ondelete="CASCADE"), nullable=False)
    reporter_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reason_code = Column(String(64), nullable=False, default="other")
    description = Column(Text, nullable=False, default="")
    status = Column(String(32), nullable=False, default="pending")  # pending | reviewed | action_taken | dismissed
    admin_note = Column(Text, nullable=True)
    resolved_by = Column(String(36), nullable=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGProfessionalClientNote(PGBase):
    __tablename__ = "professional_client_notes"
    __table_args__ = (
        Index("ix_pro_client_notes_pro_client", "professional_id", "client_user_id"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    professional_id = Column(String(64), ForeignKey("professionals.id", ondelete="CASCADE"), nullable=False)
    client_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    note = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 6. CONSULTATION CHAT (1-ON-1 DEDUPLICATED)
# ============================================================

class PGConsultationConversation(PGBase):
    __tablename__ = "consultation_conversations"
    __table_args__ = (
        UniqueConstraint("user_id", "professional_id", name="uq_consultation_conv_user_pro"),
        Index("ix_consult_conv_last_msg", "last_message_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    professional_id = Column(String(64), ForeignKey("professionals.id", ondelete="CASCADE"), nullable=False)
    last_message_at = Column(DateTime(timezone=True), nullable=True)
    legacy_mongo_id = Column(String(36), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGConsultationConversationAppointment(PGBase):
    __tablename__ = "consultation_conversation_appointments"

    conversation_id = Column(
        String(36), ForeignKey("consultation_conversations.id", ondelete="CASCADE"), primary_key=True
    )
    appointment_id = Column(
        String(36), ForeignKey("appointments.id", ondelete="CASCADE"), primary_key=True
    )
    linked_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGConsultationMessage(PGBase):
    __tablename__ = "consultation_messages"
    __table_args__ = (
        Index("ix_consult_msgs_conv_created", "conversation_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    conversation_id = Column(
        String(36), ForeignKey("consultation_conversations.id", ondelete="CASCADE"), nullable=False
    )
    sender_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    sender_role = Column(String(20), nullable=False, default="USER")
    sender_name = Column(String(255), nullable=False, default="")
    content = Column(Text, nullable=False)
    message_type = Column(String(32), nullable=False, default="TEXT", server_default="TEXT")
    metadata_json = Column(JSONBCompat, nullable=True)
    is_read = Column(Boolean, nullable=False, default=False)
    read_at = Column(DateTime(timezone=True), nullable=True)
    legacy_mongo_id = Column(String(36), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 7. SOCIAL MESSENGER & FRIENDSHIPS
# ============================================================

class PGFriendship(PGBase):
    __tablename__ = "friendships"
    __table_args__ = (
        UniqueConstraint("pair_key", name="uq_friendship_pair_key"),
        Index("ix_friendships_requester", "requester_id", "status"),
        Index("ix_friendships_addressee", "addressee_id", "status"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    pair_key = Column(String(80), nullable=False)
    requester_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    addressee_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    status = Column(String(20), nullable=False, default="pending")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGDirectMessage(PGBase):
    __tablename__ = "direct_messages"
    __table_args__ = (
        Index("ix_direct_messages_pair_created", "pair_key", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    pair_key = Column(String(80), nullable=False)
    sender_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    receiver_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    content = Column(Text, nullable=False)
    message_type = Column(String(32), nullable=False, default="TEXT", server_default="TEXT")
    metadata_json = Column(JSONBCompat, nullable=True)
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 8. AI COMPANION (GEMINI — ISOLATED FROM CONSULTATION CHAT)
# ============================================================

class PGAIConversation(PGBase):
    __tablename__ = "ai_conversations"
    __table_args__ = (
        Index("ix_ai_conversations_user_updated", "user_id", "updated_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False, default="Trò chuyện cùng Trợ lý AI")
    message_count = Column(Integer, nullable=False, default=0)
    legacy_mongo_id = Column(String(36), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGAIMessage(PGBase):
    __tablename__ = "ai_messages"
    __table_args__ = (
        Index("ix_ai_messages_conv_created", "conversation_id", "created_at"),
        Index("ix_ai_messages_crisis", "is_crisis_signal"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    conversation_id = Column(String(36), ForeignKey("ai_conversations.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    role = Column(String(20), nullable=False)  # "user" | "assistant"
    content = Column(Text, nullable=False)  # Fernet encrypted enc:v1:
    is_crisis_signal = Column(Boolean, nullable=False, default=False)
    model = Column(String(64), nullable=True)
    legacy_mongo_id = Column(String(36), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGAIChatUsage(PGBase):
    __tablename__ = "ai_chat_usage"
    __table_args__ = (
        Index("ix_ai_chat_usage_user_created", "user_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGAIGatewayAudit(PGBase):
    __tablename__ = "ai_gateway_audit"
    __table_args__ = (
        Index("ix_ai_gateway_audit_created", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    request_id = Column(String(64), nullable=True)
    user_id_hash = Column(String(64), nullable=True)
    task_type = Column(String(32), nullable=False)
    provider = Column(String(32), nullable=False)
    status = Column(String(32), nullable=False)
    detected_types = Column(JSONBCompat, nullable=True)
    sent_fields = Column(JSONBCompat, nullable=True)
    retention_until = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 9. DASS-21 & SCREENING
# ============================================================

class PGScreeningResult(PGBase):
    __tablename__ = "screening_results"
    __table_args__ = (
        Index("ix_screening_results_user_created", "user_id", "created_at"),
        Index("ix_screening_results_code", "questionnaire_code"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    questionnaire_code = Column(String(32), nullable=False)
    questionnaire_version = Column(String(64), nullable=True)
    scoring_version = Column(String(64), nullable=True)
    recall_period = Column(String(64), nullable=True)
    completion_status = Column(String(32), nullable=False, default="completed")
    score = Column(Integer, nullable=True)
    max_score = Column(Integer, nullable=False, default=42)
    raw_score = Column(Integer, nullable=True)
    converted_score = Column(Integer, nullable=True)
    phq2_score = Column(Integer, nullable=True)
    gad2_score = Column(Integer, nullable=True)
    phq4_score = Column(Integer, nullable=True)
    safety_answer = Column(Integer, nullable=True)
    severity_level = Column(String(50), nullable=True)
    severity_label_vi = Column(String(255), nullable=True)
    interpretation_vi = Column(Text, nullable=True)
    recommendations_json = Column(JSONBCompat, nullable=True)
    answers_json = Column(JSONBCompat, nullable=True)
    is_crisis_signal = Column(Boolean, nullable=False, default=False)
    is_draft_instrument = Column(Boolean, nullable=False, default=False)
    session_id = Column(String(64), nullable=True)
    legacy_mongo_id = Column(String(36), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGIncompleteScreening(PGBase):
    __tablename__ = "incomplete_screenings"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    questionnaire_code = Column(String(32), nullable=False)
    questionnaire_version = Column(String(64), nullable=True)
    answers_json = Column(JSONBCompat, nullable=True)
    safety_answer = Column(Integer, nullable=True)
    reason = Column(String(64), nullable=False, default="incomplete")
    session_id = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGResearchSample(PGBase):
    __tablename__ = "research_samples"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    participant_code = Column(String(32), index=True, nullable=False)
    screening_result_id = Column(String(36), ForeignKey("screening_results.id", ondelete="SET NULL"), nullable=True)
    questionnaire_code = Column(String(32), nullable=False)
    raw_score = Column(Integer, nullable=True)
    converted_score = Column(Integer, nullable=True)
    reflection_text = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 10-12. EMOTION CHECK-INS, AI ANALYSES & JOURNALS
# ============================================================

class PGEmotionCheckin(PGBase):
    __tablename__ = "emotion_checkins"
    __table_args__ = (
        Index("ix_emotion_checkins_user_created", "user_id", "created_at"),
        Index("ix_emotion_checkins_user_local_day", "user_id", "local_day"),
        CheckConstraint("mood_score >= 1 AND mood_score <= 5", name="ck_checkin_mood_range"),
        CheckConstraint(
            "stress_level IS NULL OR (stress_level >= 1 AND stress_level <= 5)",
            name="ck_checkin_stress_range",
        ),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    mood_score = Column(Integer, nullable=False)
    mood_label = Column(String(64), nullable=False)
    energy_level = Column(Integer, nullable=False, default=3)
    stress_level = Column(Integer, nullable=True)
    tz_name = Column(String(64), nullable=True)
    local_day = Column(String(10), nullable=True)  # YYYY-MM-DD
    tz_source = Column(String(24), nullable=False, default="recorded")
    note = Column(Text, nullable=True)
    tags_json = Column(JSONBCompat, nullable=True)
    legacy_mongo_id = Column(String(36), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGAIAnalysis(PGBase):
    __tablename__ = "ai_analyses"
    __table_args__ = (
        Index("ix_ai_analyses_user_created", "user_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    source_type = Column(String(50), nullable=False, default="free_text")
    input_text = Column(Text, nullable=True)
    input_text_hash = Column(String(64), nullable=True)
    sentiment = Column(String(50), nullable=False)
    emotions_json = Column(JSONBCompat, nullable=False)
    topics_json = Column(JSONBCompat, nullable=False)
    stress_signals_json = Column(JSONBCompat, nullable=False)
    summary = Column(Text, nullable=False)
    supportive_response = Column(Text, nullable=False)
    disclaimer = Column(Text, nullable=False)
    is_mock = Column(Boolean, nullable=False, default=False)
    legacy_mongo_id = Column(String(36), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGJournalEntry(PGBase):
    __tablename__ = "journal_entries"
    __table_args__ = (
        Index("ix_journal_entries_user_created", "user_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False)
    content = Column(Text, nullable=False)  # Fernet encrypted enc:v1:
    mood_score = Column(Integer, nullable=False, default=3)
    mood_tag = Column(String(64), nullable=False, default="Bình thường")
    tags_json = Column(JSONBCompat, nullable=True)
    is_private = Column(Boolean, nullable=False, default=True)
    legacy_mongo_id = Column(String(36), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


# ============================================================
# 13-14. COMMUNITY & MANDATORY PRE-MODERATION (CLOUDINARY METADATA)
# ============================================================

class PGCommunityPost(PGBase):
    __tablename__ = "community_posts"
    __table_args__ = (
        Index("ix_community_posts_mod_created", "moderation_status", "is_hidden", "created_at"),
        CheckConstraint(
            "moderation_status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name="ck_community_posts_mod_status",
        ),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    author_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    author_name = Column(String(255), nullable=True)
    title = Column(String(255), nullable=False)
    content = Column(Text, nullable=False)
    category = Column(String(64), nullable=True)
    tags_json = Column(JSONBCompat, nullable=True)
    # Cloudinary metadata only (public_id, delivery_type, url, width, height, bytes, format)
    images_json = Column(JSONBCompat, nullable=True)
    is_anonymous = Column(Boolean, nullable=False, default=True)
    likes_count = Column(Integer, nullable=False, default=0)
    comments_count = Column(Integer, nullable=False, default=0)
    moderation_status = Column(String(20), nullable=False, default="PENDING")
    is_hidden = Column(Boolean, nullable=False, default=False)
    moderated_by = Column(String(36), nullable=True)
    moderated_at = Column(DateTime(timezone=True), nullable=True)
    rejected_reason = Column(Text, nullable=True)
    legacy_mongo_id = Column(String(36), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGCommunityComment(PGBase):
    __tablename__ = "community_comments"
    __table_args__ = (
        Index("ix_community_comments_post_created", "post_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    post_id = Column(String(36), ForeignKey("community_posts.id", ondelete="CASCADE"), nullable=False)
    author_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    author_name = Column(String(255), nullable=True)
    content = Column(Text, nullable=False)
    is_anonymous = Column(Boolean, nullable=False, default=False)
    likes_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGCommunityReaction(PGBase):
    __tablename__ = "community_reactions"
    __table_args__ = (
        UniqueConstraint("post_id", "user_id", name="uq_community_reaction_post_user"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    post_id = Column(String(36), ForeignKey("community_posts.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    reaction_type = Column(String(20), nullable=False, default="heart")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGCommunityReport(PGBase):
    __tablename__ = "community_reports"
    __table_args__ = (
        Index("ix_community_reports_status_created", "status", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    post_id = Column(String(36), ForeignKey("community_posts.id", ondelete="CASCADE"), nullable=False)
    reporter_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    reason = Column(String(255), nullable=False)
    details = Column(Text, nullable=True)
    status = Column(String(20), nullable=False, default="pending")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 15-18. NOTIFICATIONS, VIP, TAROT & NUMEROLOGY
# ============================================================

class PGNotification(PGBase):
    __tablename__ = "notifications"
    __table_args__ = (
        Index("ix_notifications_user_read_created", "user_id", "is_read", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    notification_type = Column(String(50), nullable=False, default="system")
    link = Column(String(500), nullable=True)
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGDeviceToken(PGBase):
    __tablename__ = "device_tokens"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    platform = Column(String(20), nullable=False)
    push_token = Column(String(512), unique=True, nullable=False)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGVipOrder(PGBase):
    __tablename__ = "vip_orders"
    __table_args__ = (
        Index("ix_vip_orders_user_created", "user_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    order_code = Column(String(64), unique=True, index=True, nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    plan_code = Column(String(64), nullable=False)
    plan_name = Column(String(120), nullable=False)
    amount = Column(Integer, nullable=False)
    currency = Column(String(10), nullable=False, default="VND")
    status = Column(String(32), nullable=False, default="paid")
    payment_mode = Column(String(32), nullable=False, default="simulation")
    is_demo_price = Column(Boolean, nullable=False, default=True)
    paid_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGTarotReading(PGBase):
    __tablename__ = "tarot_readings"
    __table_args__ = (
        Index("ix_tarot_readings_user_created", "user_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    reading_type = Column(String(50), nullable=False)
    question = Column(String(500), nullable=True)
    cards_drawn_json = Column(JSONBCompat, nullable=False)
    reflection_guidance = Column(Text, nullable=False)
    disclaimer = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGTarotDailyUsage(PGBase):
    __tablename__ = "tarot_daily_usage"
    __table_args__ = (
        UniqueConstraint("subject_key", "local_day", name="uq_tarot_daily_subject_day"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    subject_key = Column(String(128), nullable=False)
    local_day = Column(String(10), nullable=False)  # YYYY-MM-DD (Asia/Ho_Chi_Minh)
    draws_used = Column(Integer, nullable=False, default=0)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGNumerologyRecord(PGBase):
    __tablename__ = "numerology_records"
    __table_args__ = (
        Index("ix_numerology_records_user_created", "user_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    full_name = Column(String(255), nullable=False)
    birth_date = Column(String(20), nullable=False)
    life_path_number = Column(Integer, nullable=False)
    result_json = Column(JSONBCompat, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 19-20. AUDIT LOGS, IDEMPOTENCY, CONSENT & PRIVACY
# ============================================================

class PGAuditLog(PGBase):
    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("ix_audit_logs_action_created", "action", "created_at"),
        Index("ix_audit_logs_admin_created", "admin_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    admin_id = Column(String(36), nullable=True)
    admin_email = Column(String(255), nullable=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    action = Column(String(100), nullable=False)
    target_type = Column(String(64), nullable=False)
    target_id = Column(String(64), nullable=True)
    reason = Column(Text, nullable=True)
    metadata_json = Column(JSONBCompat, nullable=True)
    ip_address = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGIdempotencyKey(PGBase):
    __tablename__ = "idempotency_keys"
    __table_args__ = (
        UniqueConstraint("user_id", "endpoint", "key", name="uq_idempotency_user_endpoint_key"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    endpoint = Column(String(120), nullable=False)
    key = Column(String(128), nullable=False)
    request_hash = Column(String(64), nullable=False)
    resource_id = Column(String(64), nullable=True)
    status_code = Column(Integer, nullable=False, default=200)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGUserConsent(PGBase):
    __tablename__ = "user_consents"
    __table_args__ = (
        UniqueConstraint("user_id", "consent_type", name="uq_user_consent_type"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    consent_type = Column(String(32), nullable=False)  # service | analytics | ai_sharing
    accepted = Column(Boolean, nullable=False, default=False)
    policy_version = Column(String(32), nullable=False, default="2026-11-01")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGExpertConsent(PGBase):
    __tablename__ = "expert_consents"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    professional_id = Column(String(64), ForeignKey("professionals.id", ondelete="CASCADE"), nullable=False)
    scope = Column(String(64), nullable=False, default="summary_12")
    granted_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    revoked_at = Column(DateTime(timezone=True), nullable=True)


class PGAnalyticsUserSnapshot(PGBase):
    __tablename__ = "analytics_user_snapshots"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    subject_id = Column(String(64), unique=True, index=True, nullable=False)
    age_range = Column(String(20), nullable=True)
    province = Column(String(100), nullable=True)
    weekly_mood_average = Column(Float, nullable=True)
    checkins_count = Column(Integer, nullable=False, default=0)
    screening_severity_band = Column(String(32), nullable=True)
    journal_count = Column(Integer, nullable=False, default=0)
    policy_version = Column(String(32), nullable=True)
    synced_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGCollectionExtra(PGBase):
    """Stores auxiliary/extended JSONB attributes and media upload metadata alongside normalized PG tables."""

    __tablename__ = "pg_collection_extras"
    __table_args__ = (
        UniqueConstraint("collection_name", "doc_id", name="uq_pg_extra_coll_doc"),
        Index("ix_pg_extra_coll", "collection_name"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    collection_name = Column(String(64), nullable=False)
    doc_id = Column(String(64), nullable=False)
    extra_json = Column(JSONBCompat, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


# ============================================================
# 21. ADAPTIVE WELLNESS PLAN (BASELINE, DAILY, WEEKLY, MONTHLY, VERSIONS)
# ============================================================

class PGWellnessPlan(PGBase):
    """User's adaptive baseline plan with weekly & monthly goals (non-diagnostic)."""

    __tablename__ = "wellness_plans"
    __table_args__ = (
        Index("ix_wellness_plans_user_status", "user_id", "status"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    status = Column(String(24), nullable=False, default="active")  # active | paused
    current_version = Column(Integer, nullable=False, default=1)
    needs_profile_json = Column(JSONBCompat, nullable=False, default=dict)
    baseline_plan_json = Column(JSONBCompat, nullable=False, default=dict)
    weekly_goals_json = Column(JSONBCompat, nullable=False, default=list)
    monthly_goals_json = Column(JSONBCompat, nullable=False, default=list)
    last_weekly_review_at = Column(DateTime(timezone=True), nullable=True)
    last_monthly_review_at = Column(DateTime(timezone=True), nullable=True)
    paused_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGWellnessPlanVersion(PGBase):
    """Immutable version history snapshots so swapping or adjusting never loses history."""

    __tablename__ = "wellness_plan_versions"
    __table_args__ = (
        Index("ix_wellness_plan_versions_user_ver", "user_id", "version_number"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    plan_id = Column(String(36), ForeignKey("wellness_plans.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    version_number = Column(Integer, nullable=False)
    change_source = Column(String(40), nullable=False, default="baseline")
    summary_vi = Column(Text, nullable=False, default="")
    snapshot_json = Column(JSONBCompat, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGWellnessDailyPlan(PGBase):
    """Dynamic daily plan adapted to user's self-reported mood, energy & available time."""

    __tablename__ = "wellness_daily_plans"
    __table_args__ = (
        UniqueConstraint("user_id", "local_day", name="uq_wellness_daily_user_day"),
        Index("ix_wellness_daily_user_day", "user_id", "local_day"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    plan_id = Column(String(36), ForeignKey("wellness_plans.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    local_day = Column(String(10), nullable=False)  # YYYY-MM-DD (Asia/Ho_Chi_Minh)
    status = Column(String(24), nullable=False, default="active")  # active | low_energy_rest | paused
    mood_score = Column(Integer, nullable=True)
    mood_label = Column(String(64), nullable=True)
    energy_level = Column(Integer, nullable=True)  # 1..5
    available_minutes = Column(Integer, nullable=True)
    activities_json = Column(JSONBCompat, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGWellnessActivityFeedback(PGBase):
    """Records user feedback on each activity (completed, swapped, skipped, paused & fit rating)."""

    __tablename__ = "wellness_activity_feedback"
    __table_args__ = (
        Index("ix_wellness_feedback_user_created", "user_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    daily_plan_id = Column(String(36), ForeignKey("wellness_daily_plans.id", ondelete="SET NULL"), nullable=True)
    local_day = Column(String(10), nullable=False)
    activity_id = Column(String(64), nullable=False)
    activity_title = Column(String(255), nullable=False)
    outcome = Column(String(24), nullable=False)  # completed | swapped | skipped | paused
    fit_rating = Column(String(24), nullable=True)  # helpful | too_hard | not_relevant | neutral
    reflection_note = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGWellnessPlanAdjustment(PGBase):
    """Pending or resolved adjustment proposals — never mutates active plan without user confirmation."""

    __tablename__ = "wellness_plan_adjustments"
    __table_args__ = (
        Index("ix_wellness_adj_user_status", "user_id", "status", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    plan_id = Column(String(36), ForeignKey("wellness_plans.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    proposal_type = Column(String(32), nullable=False)  # daily_adapt | weekly_review | monthly_review
    status = Column(String(24), nullable=False, default="pending")  # pending | applied | swapped | kept_current
    local_day = Column(String(10), nullable=True)
    reason_vi = Column(Text, nullable=False)
    reflection_prompt_vi = Column(Text, nullable=True)
    proposed_payload_json = Column(JSONBCompat, nullable=False, default=dict)
    safety_flags_json = Column(JSONBCompat, nullable=True)
    ai_generated = Column(Boolean, nullable=False, default=False)
    confirmed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 16. NEWS & EDITORIAL ARTICLES (SEPARATE FROM COMMUNITY)
# ============================================================

class PGArticleCategory(PGBase):
    __tablename__ = "article_categories"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(120), nullable=False)
    slug = Column(String(120), unique=True, index=True, nullable=False)
    description = Column(Text, nullable=True)
    display_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGArticle(PGBase):
    __tablename__ = "articles"
    __table_args__ = (
        Index("ix_articles_status_published", "status", "published_at"),
        Index("ix_articles_category_status", "category_id", "status"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    title = Column(String(255), nullable=False)
    slug = Column(String(255), unique=True, index=True, nullable=False)
    excerpt = Column(Text, nullable=False, default="")
    content = Column(Text, nullable=False, default="")
    cover_image_url = Column(Text, nullable=True)
    category_id = Column(String(36), ForeignKey("article_categories.id", ondelete="SET NULL"), nullable=True)
    author_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    author_name = Column(String(160), nullable=False, default="Ban Biên Tập Mind Trace AI")
    status = Column(String(24), nullable=False, default="DRAFT")  # DRAFT | SCHEDULED | PUBLISHED
    seo_title = Column(String(255), nullable=True)
    meta_description = Column(String(320), nullable=True)
    canonical_url = Column(String(500), nullable=True)
    published_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)
    deleted_at = Column(DateTime(timezone=True), nullable=True)


class PGArticleBookmark(PGBase):
    __tablename__ = "article_bookmarks"
    __table_args__ = (
        UniqueConstraint("article_id", "user_id", name="uq_article_bookmark_user"),
        Index("ix_article_bookmarks_user", "user_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    article_id = Column(String(36), ForeignKey("articles.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 17. READER APPLICATIONS & ADMIN REVIEW WORKFLOW
# ============================================================

class PGReaderApplication(PGBase):
    __tablename__ = "reader_applications"
    __table_args__ = (
        Index("ix_reader_apps_user_status", "user_id", "status"),
        Index("ix_reader_apps_status_created", "status", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    provider_type = Column(String(32), nullable=False, default="BOTH")  # TAROT_READER | NUMEROLOGY_READER | BOTH
    display_name = Column(String(160), nullable=False, default="")
    avatar_url = Column(Text, nullable=True)
    bio = Column(Text, nullable=False, default="")
    specializations_json = Column(JSONBCompat, nullable=False, default=list)
    experience_years = Column(Integer, nullable=False, default=0)
    skills_json = Column(JSONBCompat, nullable=False, default=list)
    services_json = Column(JSONBCompat, nullable=False, default=list)
    hourly_rate = Column(String(120), nullable=False, default="300.000 đ / phiên")
    session_duration_minutes = Column(Integer, nullable=False, default=45)
    available_slots_json = Column(JSONBCompat, nullable=False, default=list)
    status = Column(String(24), nullable=False, default="DRAFT")  # DRAFT | PENDING | NEEDS_CHANGES | APPROVED | REJECTED
    review_notes = Column(Text, nullable=True)
    reviewed_by = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGReaderApplicationDocument(PGBase):
    __tablename__ = "reader_application_documents"
    __table_args__ = (
        Index("ix_reader_app_docs_app", "application_id"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    application_id = Column(String(36), ForeignKey("reader_applications.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    file_name = Column(String(255), nullable=False)
    cloudinary_public_id = Column(String(255), nullable=False)
    cloudinary_version = Column(String(64), nullable=True)
    mime_type = Column(String(64), nullable=False, default="image/webp")
    file_size = Column(Integer, nullable=False, default=0)
    document_type = Column(String(48), nullable=False, default="portfolio")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGReaderReviewLog(PGBase):
    __tablename__ = "reader_review_logs"
    __table_args__ = (
        Index("ix_reader_review_logs_app", "application_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    application_id = Column(String(36), ForeignKey("reader_applications.id", ondelete="CASCADE"), nullable=False)
    actor_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    actor_role = Column(String(32), nullable=False, default="ADMIN")
    from_status = Column(String(24), nullable=False)
    to_status = Column(String(24), nullable=False)
    note = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 18. COMPLETE 78-CARD TAROT ENGINE & IN-CHAT SPREADS
# ============================================================

class PGTarotDeck(PGBase):
    __tablename__ = "tarot_decks"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    code = Column(String(64), unique=True, nullable=False)
    name = Column(String(160), nullable=False)
    description = Column(Text, nullable=True)
    license_info = Column(String(255), nullable=False, default="Rider-Waite-Smith (1909 Public Domain)")
    card_count = Column(Integer, nullable=False, default=78)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGTarotCard(PGBase):
    __tablename__ = "tarot_cards"
    __table_args__ = (
        Index("ix_tarot_cards_deck_arcana", "deck_id", "arcana_type", "suit"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    deck_id = Column(String(36), ForeignKey("tarot_decks.id", ondelete="CASCADE"), nullable=False)
    code = Column(String(64), unique=True, index=True, nullable=False)
    name = Column(String(120), nullable=False)
    name_vi = Column(String(120), nullable=False)
    arcana_type = Column(String(16), nullable=False)  # MAJOR | MINOR
    suit = Column(String(24), nullable=True)  # WANDS | CUPS | SWORDS | PENTACLES | None
    rank_number = Column(Integer, nullable=False)
    rank_label = Column(String(32), nullable=False)
    image_key = Column(String(160), nullable=False)
    keywords_json = Column(JSONBCompat, nullable=False, default=list)
    upright_meaning = Column(Text, nullable=False)
    reversed_meaning = Column(Text, nullable=False)


class PGTarotSpread(PGBase):
    __tablename__ = "tarot_spreads"
    __table_args__ = (
        Index("ix_tarot_spreads_conv_created", "conversation_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    conversation_id = Column(String(36), ForeignKey("consultation_conversations.id", ondelete="CASCADE"), nullable=True)
    initiator_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    initiator_role = Column(String(24), nullable=False, default="PROFESSIONAL")
    target_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    spread_type = Column(String(24), nullable=False, default="THREE_CARD")  # ONE_CARD | THREE_CARD | FIVE_CARD | CUSTOM
    title = Column(String(180), nullable=False, default="Trải bài Tarot 3 lá")
    question = Column(Text, nullable=True)
    positions_json = Column(JSONBCompat, nullable=False, default=list)
    allow_user_draw = Column(Boolean, nullable=False, default=True)
    status = Column(String(24), nullable=False, default="AWAITING_DRAW")  # SHUFFLING | AWAITING_DRAW | REVEALED | COMPLETED
    interpretation = Column(Text, nullable=True)
    message_id = Column(String(36), ForeignKey("consultation_messages.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)


class PGTarotSpreadCard(PGBase):
    __tablename__ = "tarot_spread_cards"
    __table_args__ = (
        UniqueConstraint("spread_id", "position_index", name="uq_tarot_spread_pos"),
        UniqueConstraint("spread_id", "card_code", name="uq_tarot_spread_card"),
        Index("ix_tarot_spread_cards_spread", "spread_id", "position_index"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    spread_id = Column(String(36), ForeignKey("tarot_spreads.id", ondelete="CASCADE"), nullable=False)
    position_index = Column(Integer, nullable=False)
    position_label = Column(String(120), nullable=False)
    card_code = Column(String(64), nullable=False)
    is_reversed = Column(Boolean, nullable=False, default=False)
    drawn_by_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    drawn_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 19. IN-CHAT NUMEROLOGY REPORTS (WITH EXPLICIT CONSENT)
# ============================================================

class PGChatNumerologyReport(PGBase):
    __tablename__ = "chat_numerology_reports"
    __table_args__ = (
        Index("ix_chat_num_reports_conv", "conversation_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    conversation_id = Column(String(36), ForeignKey("consultation_conversations.id", ondelete="CASCADE"), nullable=False)
    requester_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    subject_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    consent_granted = Column(Boolean, nullable=False, default=True)
    full_name_used = Column(String(160), nullable=False)
    birth_date_used = Column(String(16), nullable=False)  # YYYY-MM-DD
    target_year = Column(Integer, nullable=False)
    result_json = Column(JSONBCompat, nullable=False, default=dict)
    interpretation = Column(Text, nullable=True)
    message_id = Column(String(36), ForeignKey("consultation_messages.id", ondelete="SET NULL"), nullable=True)
    deleted_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


# ============================================================
# 20. PROFESSIONAL CHAT UPGRADES (ATTACHMENTS, REACTIONS, RECEIPTS)
# ============================================================

class PGMessageAttachment(PGBase):
    __tablename__ = "message_attachments"
    __table_args__ = (
        Index("ix_msg_attachments_message", "message_id"),
        Index("ix_msg_attachments_conv_created", "conversation_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    message_id = Column(String(36), ForeignKey("consultation_messages.id", ondelete="CASCADE"), nullable=True)
    conversation_id = Column(String(36), ForeignKey("consultation_conversations.id", ondelete="CASCADE"), nullable=False)
    uploader_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    cloudinary_public_id = Column(String(255), nullable=False)
    cloudinary_version = Column(String(64), nullable=True)
    resource_type = Column(String(32), nullable=False, default="image")
    mime_type = Column(String(64), nullable=False, default="image/webp")
    file_size = Column(Integer, nullable=False, default=0)
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGMessageReaction(PGBase):
    __tablename__ = "message_reactions"
    __table_args__ = (
        UniqueConstraint("message_id", "user_id", "reaction_type", name="uq_msg_reaction_user_type"),
        Index("ix_msg_reactions_message", "message_id"),
    )

    id = Column(String(36), primary_key=True, default=generate_uuid)
    message_id = Column(String(36), ForeignKey("consultation_messages.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    reaction_type = Column(String(24), nullable=False, default="HEART")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class PGConversationReadReceipt(PGBase):
    __tablename__ = "conversation_read_receipts"
    __table_args__ = (
        Index("ix_conv_read_receipts_conv", "conversation_id"),
    )

    conversation_id = Column(
        String(36), ForeignKey("consultation_conversations.id", ondelete="CASCADE"), primary_key=True
    )
    user_id = Column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    last_read_message_id = Column(String(36), nullable=True)
    last_read_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
