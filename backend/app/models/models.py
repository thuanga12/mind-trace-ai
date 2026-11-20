import uuid
from datetime import datetime
from sqlalchemy import (
    Column,
    String,
    Integer,
    Float,
    Boolean,
    DateTime,
    ForeignKey,
    Text,
    Enum,
)
from sqlalchemy.orm import relationship
import enum

from app.core.database import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


class UserRoleEnum(str, enum.Enum):
    USER = "USER"
    PROFESSIONAL = "PROFESSIONAL"
    MODERATOR = "MODERATOR"
    ADMIN = "ADMIN"


# 1. Users
class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(20), default=UserRoleEnum.USER.value, nullable=False)
    is_active = Column(Boolean, default=True)
    is_verified = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    profile = relationship("UserProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    screening_results = relationship("ScreeningResult", back_populates="user", cascade="all, delete-orphan")
    emotion_checkins = relationship("EmotionCheckin", back_populates="user", cascade="all, delete-orphan")
    journal_entries = relationship("JournalEntry", back_populates="user", cascade="all, delete-orphan")
    ai_analyses = relationship("AIAnalysis", back_populates="user", cascade="all, delete-orphan")
    community_posts = relationship("CommunityPost", back_populates="author", cascade="all, delete-orphan")
    professional_profile = relationship("Professional", back_populates="user", uselist=False)
    appointments = relationship("Appointment", back_populates="user")
    conversations = relationship("Conversation", back_populates="user", cascade="all, delete-orphan")
    tarot_readings = relationship("TarotReading", back_populates="user", cascade="all, delete-orphan")
    numerology_profile = relationship("NumerologyProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
    audit_logs = relationship("AuditLog", back_populates="user", cascade="all, delete-orphan")


# 2. User Profiles
class UserProfile(Base):
    __tablename__ = "user_profiles"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    full_name = Column(String(255), nullable=False)
    avatar_url = Column(String(500), nullable=True)
    bio = Column(Text, nullable=True)
    date_of_birth = Column(String(20), nullable=True)
    gender = Column(String(20), nullable=True)
    emergency_contact = Column(String(100), nullable=True)
    consent_health_data = Column(Boolean, default=True)
    consent_anonymized_analytics = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="profile")


# 3. Questionnaires
class Questionnaire(Base):
    __tablename__ = "questionnaires"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    code = Column(String(20), unique=True, nullable=False)  # PHQ-9, GAD-7, PSS-10
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    disclaimer = Column(Text, nullable=False)
    estimated_minutes = Column(Integer, default=3)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    questions = relationship("QuestionnaireQuestion", back_populates="questionnaire", cascade="all, delete-orphan")
    responses = relationship("QuestionnaireResponse", back_populates="questionnaire", cascade="all, delete-orphan")


# 4. Questionnaire Questions
class QuestionnaireQuestion(Base):
    __tablename__ = "questionnaire_questions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    questionnaire_id = Column(String(36), ForeignKey("questionnaires.id", ondelete="CASCADE"), nullable=False)
    order = Column(Integer, nullable=False)
    text = Column(Text, nullable=False)
    subtext = Column(Text, nullable=True)

    questionnaire = relationship("Questionnaire", back_populates="questions")


# 5. Questionnaire Responses
class QuestionnaireResponse(Base):
    __tablename__ = "questionnaire_responses"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    questionnaire_id = Column(String(36), ForeignKey("questionnaires.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    answers_json = Column(Text, nullable=False)  # JSON string of answers
    total_score = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    questionnaire = relationship("Questionnaire", back_populates="responses")


# 6. Screening Results
class ScreeningResult(Base):
    __tablename__ = "screening_results"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    questionnaire_code = Column(String(20), nullable=False)
    score = Column(Integer, nullable=False)
    max_score = Column(Integer, nullable=False)
    severity_level = Column(String(50), nullable=False)
    interpretation = Column(Text, nullable=False)
    recommendations_json = Column(Text, nullable=True)  # JSON list
    is_crisis_signal = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="screening_results")


# 7. Emotion Checkins
class EmotionCheckin(Base):
    __tablename__ = "emotion_checkins"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    mood_score = Column(Integer, nullable=False)  # 1-5
    mood_label = Column(String(50), nullable=False)
    energy_level = Column(Integer, default=3)  # 1-5
    note = Column(Text, nullable=True)
    tags_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="emotion_checkins")


# 8. Journal Entries
class JournalEntry(Base):
    __tablename__ = "journal_entries"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False)
    content = Column(Text, nullable=False)
    mood_score = Column(Integer, default=3)
    mood_tag = Column(String(50), default="Bình thường")
    tags_json = Column(Text, nullable=True)
    is_private = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="journal_entries")


# 9. AI Analyses
class AIAnalysis(Base):
    __tablename__ = "ai_analyses"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    source_type = Column(String(50), default="text_input")
    input_text_hash = Column(String(64), nullable=True)
    sentiment = Column(String(50), nullable=False)
    emotions_json = Column(Text, nullable=False)
    topics_json = Column(Text, nullable=False)
    stress_signals_json = Column(Text, nullable=False)
    summary = Column(Text, nullable=False)
    supportive_response = Column(Text, nullable=False)
    disclaimer = Column(Text, nullable=False)
    is_mock = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="ai_analyses")


# 10. Community Posts
class CommunityPost(Base):
    __tablename__ = "community_posts"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    author_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False)
    content = Column(Text, nullable=False)
    tags_json = Column(Text, nullable=True)
    is_anonymous = Column(Boolean, default=True)
    likes_count = Column(Integer, default=0)
    comments_count = Column(Integer, default=0)
    is_flagged = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    author = relationship("User", back_populates="community_posts")
    comments = relationship("CommunityComment", back_populates="post", cascade="all, delete-orphan")
    reactions = relationship("CommunityReaction", back_populates="post", cascade="all, delete-orphan")
    reports = relationship("CommunityReport", back_populates="post", cascade="all, delete-orphan")


# 11. Community Comments
class CommunityComment(Base):
    __tablename__ = "community_comments"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    post_id = Column(String(36), ForeignKey("community_posts.id", ondelete="CASCADE"), nullable=False)
    author_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    content = Column(Text, nullable=False)
    is_anonymous = Column(Boolean, default=False)
    likes_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    post = relationship("CommunityPost", back_populates="comments")


# 12. Community Reactions
class CommunityReaction(Base):
    __tablename__ = "community_reactions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    post_id = Column(String(36), ForeignKey("community_posts.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    reaction_type = Column(String(20), default="heart")
    created_at = Column(DateTime, default=datetime.utcnow)

    post = relationship("CommunityPost", back_populates="reactions")


# 13. Community Reports
class CommunityReport(Base):
    __tablename__ = "community_reports"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    post_id = Column(String(36), ForeignKey("community_posts.id", ondelete="CASCADE"), nullable=False)
    reporter_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    reason = Column(String(255), nullable=False)
    details = Column(Text, nullable=True)
    status = Column(String(20), default="pending")  # pending, reviewed, dismissed
    created_at = Column(DateTime, default=datetime.utcnow)

    post = relationship("CommunityPost", back_populates="reports")


# 14. Professionals
class Professional(Base):
    __tablename__ = "professionals"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    title = Column(String(255), nullable=False)
    bio = Column(Text, nullable=False)
    hourly_rate = Column(String(100), nullable=False)
    specializations_json = Column(Text, nullable=False)
    experience_years = Column(Integer, default=5)
    rating = Column(Float, default=5.0)
    reviews_count = Column(Integer, default=0)
    is_verified = Column(Boolean, default=False)
    is_demonstration_data = Column(Boolean, default=True)
    available_slots_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="professional_profile")
    verification = relationship("ProfessionalVerification", back_populates="professional", uselist=False)
    appointments = relationship("Appointment", back_populates="professional")


# 15. Professional Verifications
class ProfessionalVerification(Base):
    __tablename__ = "professional_verifications"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    professional_id = Column(String(36), ForeignKey("professionals.id", ondelete="CASCADE"), nullable=False, unique=True)
    license_number = Column(String(100), nullable=False)
    issuing_authority = Column(String(255), nullable=False)
    verification_status = Column(String(50), default="pending")
    reviewed_by = Column(String(36), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    professional = relationship("Professional", back_populates="verification")


# 16. Appointments
class Appointment(Base):
    __tablename__ = "appointments"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    professional_id = Column(String(36), ForeignKey("professionals.id", ondelete="CASCADE"), nullable=False)
    scheduled_time = Column(String(100), nullable=False)
    format = Column(String(50), default="online_video")
    status = Column(String(50), default="pending")  # pending, confirmed, completed, cancelled
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="appointments")
    professional = relationship("Professional", back_populates="appointments")


# 17. Conversations
class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), default="Trò chuyện cảm xúc")
    companion_type = Column(String(50), default="supportive_ai")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="conversations")
    messages = relationship("Message", back_populates="conversation", cascade="all, delete-orphan")


# 18. Messages
class Message(Base):
    __tablename__ = "messages"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    conversation_id = Column(String(36), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False)
    sender_type = Column(String(20), nullable=False)  # "user" or "companion"
    content = Column(Text, nullable=False)
    is_crisis_flag = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    conversation = relationship("Conversation", back_populates="messages")


# 19. Tarot Readings
class TarotReading(Base):
    __tablename__ = "tarot_readings"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    reading_type = Column(String(50), nullable=False)  # daily, single, three
    question = Column(String(500), nullable=True)
    cards_drawn_json = Column(Text, nullable=False)
    reflection_guidance = Column(Text, nullable=False)
    disclaimer = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="tarot_readings")


# 20. Numerology Profiles
class NumerologyProfile(Base):
    __tablename__ = "numerology_profiles"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    full_name = Column(String(255), nullable=False)
    birth_date = Column(String(20), nullable=False)
    life_path_number = Column(Integer, nullable=False)
    strengths_json = Column(Text, nullable=True)
    reflection_prompts_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="numerology_profile")


# 21. Notifications
class Notification(Base):
    __tablename__ = "notifications"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    notification_type = Column(String(50), default="info")
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="notifications")


# 22. Audit Logs
class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    action = Column(String(100), nullable=False)
    resource = Column(String(100), nullable=False)
    details_json = Column(Text, nullable=True)
    ip_address = Column(String(50), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="audit_logs")

