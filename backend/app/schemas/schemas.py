from typing import List, Optional, Dict, Any
from pydantic import BaseModel, EmailStr, Field, ConfigDict
from datetime import datetime


# Auth Schemas
class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)
    full_name: str


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    email: str
    full_name: str
    role: str
    avatar_url: Optional[str] = None
    is_verified: bool = False
    created_at: datetime


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# Screening Schemas
class QuestionnaireSubmit(BaseModel):
    answers: Dict[str, int]  # question_id -> score (0-3)


class ScreeningResultOut(BaseModel):
    id: str
    questionnaire_code: str
    score: int
    max_score: int
    severity_level: str
    severity_label_vi: str
    interpretation_vi: str
    recommendations_vi: List[str]
    is_crisis_signal: bool
    created_at: datetime
    is_mock: bool = False


# AI Emotion Schemas
class EmotionItem(BaseModel):
    name: str
    confidence: float


class EmotionAnalysisRequest(BaseModel):
    text: str = Field(..., min_length=2)


class EmotionAnalysisResponse(BaseModel):
    id: Optional[str] = None
    sentiment: str
    emotions: List[EmotionItem]
    topics: List[str]
    stress_signals: List[str]
    summary: str
    supportive_response: str
    disclaimer: str
    is_mock: bool = False
    created_at: Optional[datetime] = None


class AIAnalysisOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    sentiment: str
    emotions: List[EmotionItem]
    topics: List[str]
    stress_signals: List[str]
    summary: str
    supportive_response: str
    disclaimer: str
    is_mock: bool = False
    created_at: datetime
    input_text: Optional[str] = None


class AIChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    conversation_id: Optional[str] = None


class AIChatResponse(BaseModel):
    reply: str
    conversation_id: str
    is_crisis_signal: bool = False
    emergency_contacts: Optional[Dict[str, str]] = None


# Journal Schemas
class JournalCreate(BaseModel):
    title: str
    content: str
    mood_score: int = Field(default=3, ge=1, le=5)
    mood_tag: str = "Bình thường"
    tags: List[str] = []
    is_private: bool = True


class JournalUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    mood_score: Optional[int] = None
    mood_tag: Optional[str] = None
    tags: Optional[List[str]] = None


class JournalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    title: str
    content: str
    mood_score: int
    mood_tag: str
    tags: List[str]
    is_private: bool
    created_at: datetime
    updated_at: datetime


# Check-in Schemas
class EmotionCheckinCreate(BaseModel):
    mood_score: int = Field(..., ge=1, le=5)
    mood_label: str
    energy_level: int = Field(default=3, ge=1, le=5)
    note: Optional[str] = None
    tags: List[str] = []


class EmotionCheckinOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    mood_score: int
    mood_label: str
    energy_level: int
    note: Optional[str] = None
    created_at: datetime


# Community Schemas
class CommunityPostCreate(BaseModel):
    title: str
    content: str
    tags: List[str] = []
    is_anonymous: bool = True


class CommunityCommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    author_id: Optional[str] = None
    author_name: str
    is_author_anonymous: bool = False
    content: str
    created_at: datetime
    likes_count: int = 0


class CommunityPostOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    author_id: str
    author_name: str
    is_anonymous: bool
    title: str
    content: str
    tags: List[str] = []
    likes_count: int = 0
    comments_count: int = 0
    is_liked_by_user: bool = False
    created_at: datetime
    comments: List[CommunityCommentOut] = []


class CommentCreate(BaseModel):
    content: str
    is_anonymous: bool = False


class ReportCreate(BaseModel):
    reason: str
    details: Optional[str] = None


# Professional & Appointment Schemas
class AppointmentCreate(BaseModel):
    professional_id: str
    scheduled_time: str
    format: str = "online_video"
    notes: Optional[str] = None


class AppointmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    professional_id: str
    professional_name: str
    professional_title: Optional[str] = None
    scheduled_time: str
    format: str = "online_video"
    status: str = "confirmed"
    notes: Optional[str] = None
    is_demonstration_data: bool = True
    created_at: datetime


class ProfessionalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    full_name: str
    avatar_url: str = ""
    title: str
    bio: str
    hourly_rate: str
    specializations: List[str] = []
    experience_years: int = 5
    rating: float = 5.0
    reviews_count: int = 0
    is_verified: bool = False
    is_demonstration_data: bool = True
    credentials: List[str] = []
    available_slots: List[str] = []
    booked_slots: List[str] = []


# Tarot Schemas
class TarotReadingRequest(BaseModel):
    reading_type: str = "single"  # daily, single, three
    question: Optional[str] = None


class TarotSaveRequest(BaseModel):
    reading_type: str = "single"
    question: Optional[str] = None
    cards: List[Dict[str, Any]]
    reflection_guidance: Optional[str] = None


class TarotReadingResponse(BaseModel):
    id: str
    reading_type: str
    question: Optional[str] = None
    cards: List[Dict[str, Any]]
    reflection_guidance: str
    disclaimer: str
    created_at: datetime


# Numerology Schemas
class NumerologyCalculateRequest(BaseModel):
    birth_date: str
    full_name: Optional[str] = None


class NumerologySaveRequest(BaseModel):
    birth_date: str
    full_name: Optional[str] = None
    life_path_number: int
    calculation_steps: List[str] = []
    life_path_meaning_vi: str
    strengths_vi: List[str] = []
    growth_areas_vi: List[str] = []
    reflection_questions_vi: List[str] = []


class NumerologyCalculateResponse(BaseModel):
    id: Optional[str] = None
    birth_date: str
    full_name: Optional[str] = None
    life_path_number: int
    calculation_steps: List[str] = []
    life_path_meaning_vi: str
    strengths_vi: List[str] = []
    growth_areas_vi: List[str] = []
    reflection_questions_vi: List[str] = []
    disclaimer: str
    created_at: Optional[datetime] = None
