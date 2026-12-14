
from typing import List, Optional, Dict, Any, Literal
from datetime import datetime, date

from pydantic import (
    BaseModel,
    EmailStr,
    Field,
    ConfigDict,
    field_validator,
    model_validator,
)


# ============================================================
# 1. AUTHENTICATION & USER SCHEMAS
# ============================================================

class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)
    full_name: str = Field(..., min_length=1, max_length=100)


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

    # Thong tin VIP (khong tra birth_date hay address trong API chung/cong khai)
    is_vip: bool = False
    vip_status: str = "free"
    vip_expires_at: Optional[datetime] = None


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ============================================================
# 2. USER PROFILE SCHEMAS
# ============================================================

class ProfileUpdate(BaseModel):
    """
    Nguoi dung chi duoc cap nhat thong tin ca nhan.

    Khong cho phep tu sua:
    - email
    - role
    - is_verified
    - is_vip
    - vip_status
    - vip_expires_at
    """

    model_config = ConfigDict(extra="forbid")

    full_name: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=100
    )

    birth_date: Optional[date] = None

    address: Optional[str] = Field(
        default=None,
        max_length=300
    )

    avatar_url: Optional[str] = None
    remove_avatar: Optional[bool] = False

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value):
        if value is not None:
            value = value.strip()

            if not value:
                raise ValueError("Họ và tên không được để trống.")

        return value

    @field_validator("birth_date")
    @classmethod
    def validate_birth_date(cls, value):
        if value is not None:
            if value > date.today():
                raise ValueError("Ngày sinh không được ở tương lai.")
            if value < date(1900, 1, 1):
                raise ValueError("Năm sinh phải từ năm 1900 trở đi.")

        return value

    @field_validator("address")
    @classmethod
    def validate_address(cls, value):
        if value is not None:
            value = value.strip()

        return value


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    full_name: str

    avatar_url: Optional[str] = None
    birth_date: Optional[str] = None
    address: Optional[str] = None

    role: str = "USER"
    is_verified: bool = False
    is_vip: bool = False
    vip_status: str = "free"
    vip_expires_at: Optional[datetime] = None
    created_at: Optional[datetime] = None






class AvatarUploadResponse(BaseModel):
    avatar_url: Optional[str] = None
    message: str = "Cập nhật ảnh đại diện thành công."


# ============================================================
# 3. VIP SUBSCRIPTION SCHEMAS
# ============================================================

class VIPStatusOut(BaseModel):
    plan: Literal["FREE", "VIP"] = "FREE"

    status: Literal[
        "inactive",
        "active",
        "expired",
        "cancelled"
    ] = "inactive"

    is_vip: bool = False
    is_expired: bool = False
    days_remaining: int = 0

    started_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None
    vip_expires_at: Optional[datetime] = None

    plan_code: str = "VIP_MONTHLY"
    plan_name: str = "Mind Trace VIP"
    plan_price: int = 99000
    plan_currency: str = "VND"
    plan_duration_days: int = 30
    is_demo_price: bool = True
    payment_provider: str = "simulation"
    payment_simulation_enabled: bool = True

    benefits: List[str] = Field(default_factory=list)


class VIPPlanOut(BaseModel):
    code: str
    name: str
    description: str

    price: int = Field(ge=0)
    currency: str = "VND"

    duration_days: int = Field(gt=0)
    is_demo_price: bool = True

    benefits: List[str] = Field(default_factory=list)


class VIPCheckoutRequest(BaseModel):
    plan_code: str = "VIP_MONTHLY"
    idempotency_key: Optional[str] = None


class VIPCheckoutResponse(BaseModel):
    order_id: str
    order_code: str
    plan_code: str
    amount: int
    currency: str = "VND"
    duration_days: int
    status: str

    payment_url: Optional[str] = None
    payment_mode: str = "simulation"
    is_demo: bool = True
    is_demo_price: bool = True

    message: str


class VIPOrderOut(BaseModel):
    id: str
    order_code: str
    plan_code: str
    plan_name: str = "Mind Trace VIP"

    amount: int
    currency: str = "VND"
    duration_days: int = 30

    status: str
    payment_mode: str = "simulation"
    is_demo_price: bool = True

    created_at: datetime
    paid_at: Optional[datetime] = None


class VIPSimulatePaymentRequest(BaseModel):
    order_id: str
    amount: Optional[int] = None
    payment_status: str = "paid"


class VIPSimulatePaymentResponse(BaseModel):
    message: str
    already_processed: bool = False
    order: VIPOrderOut
    is_vip: bool
    vip_expires_at: Optional[datetime] = None


# ============================================================
# 4. SCREENING SCHEMAS - EXISTING
# ============================================================

class QuestionnaireSubmit(BaseModel):
    """
    Cau tra loi:
    question_id -> diem tu 0 den 3
    """

    answers: Dict[str, int]

    @field_validator("answers")
    @classmethod
    def validate_answers(cls, answers):
        if not answers:
            raise ValueError(
                "Can co it nhat mot cau tra loi."
            )

        for question_id, score in answers.items():
            if type(score) is not int or not 0 <= score <= 3:
                raise ValueError(
                    f"Diem cau {question_id} phai tu 0 den 3."
                )

        return answers


class ScreeningResultOut(BaseModel):
    id: str
    questionnaire_code: str

    score: Optional[int] = 0
    max_score: int

    severity_level: Optional[str] = None
    severity_label_vi: str

    interpretation_vi: str
    recommendations_vi: List[str] = Field(default_factory=list)

    is_crisis_signal: bool = False
    created_at: datetime

    is_mock: bool = False

    # Truong mo rong 2 tang & pilot Stress
    questionnaire_version: Optional[str] = None
    scoring_version: Optional[str] = None
    completion_status: str = "completed"  # completed | incomplete
    recall_period: Optional[str] = None
    is_draft_instrument: bool = False
    raw_score: Optional[int] = None
    converted_score: Optional[int] = None
    phq2_score: Optional[int] = None
    gad2_score: Optional[int] = None
    phq4_score: Optional[int] = None
    safety_answer: Optional[int] = None
    recommend_phq9: Optional[bool] = None
    recommend_gad7: Optional[bool] = None
    reference_label: Optional[str] = None
    disclaimer: str = (
        "Kết quả chỉ có giá trị tham khảo và sàng lọc, "
        "không phải chẩn đoán y khoa và không thay thế "
        "thăm khám của bác sĩ hoặc chuyên gia tâm lý."
    )


# ============================================================
# 5. QUICK SCREENING - PHQ-4
# ============================================================

class QuickScreeningSubmit(BaseModel):
    """
    Tang 1:
    - 2 cau PHQ-2
    - 2 cau GAD-2
    - 1 cau an toan rieng

    Cau an toan khong cong vao PHQ-4.
    """

    model_config = ConfigDict(extra="forbid")

    answers: Dict[str, int]

    safety_answer: int = Field(ge=0, le=3)

    questionnaire_version: str = "PHQ4-VI-DRAFT-1"
    session_id: Optional[str] = None

    @field_validator("answers")
    @classmethod
    def validate_phq4_answers(cls, answers):
        required = {
            "PHQ2_1",
            "PHQ2_2",
            "GAD2_1",
            "GAD2_2"
        }

        if set(answers.keys()) != required:
            raise ValueError(
                "PHQ-4 cần đúng 4 mã câu hỏi hợp lệ: PHQ2_1, PHQ2_2, GAD2_1, GAD2_2."
            )

        for score in answers.values():
            if type(score) is not int or not 0 <= score <= 3:
                raise ValueError(
                    "Mỗi câu PHQ-4 phải có điểm số nguyên từ 0 đến 3."
                )

        return answers


class QuickScreeningResultOut(BaseModel):
    id: Optional[str] = None

    phq2_score: int
    gad2_score: int
    phq4_score: int
    safety_answer: int = 0

    severity_level: str
    severity_label_vi: str
    interpretation_vi: str = ""
    recommendations_vi: List[str] = Field(default_factory=list)

    recommend_phq9: bool
    recommend_gad7: bool
    offer_stress_module: bool = True

    is_crisis_signal: bool = False
    show_safety_support: bool = False
    emergency_contacts: Optional[Dict[str, str]] = None

    questionnaire_version: str
    scoring_version: str = "PHQ4-SPLIT-PHQ2-GAD2-V1"
    completion_status: str = "completed"
    is_draft_instrument: bool = True
    session_id: Optional[str] = None
    reusable_answers: Dict[str, Dict[str, int]] = Field(default_factory=dict)
    created_at: Optional[datetime] = None





    disclaimer: str = (
        "Kết quả chỉ có giá trị tham khảo và sàng lọc, "
        "không phải chẩn đoán y khoa và không thay thế "
        "thăm khám của bác sĩ hoặc chuyên gia tâm lý."
    )


# ============================================================
# 6. DASS-21 STRESS SCHEMAS
# ============================================================

class DASSStressSubmit(BaseModel):
    """
    Cho phep nop 7 muc Stress cua DASS-21 hoac du 21 muc DASS-21.
    Backend luon tinh diem Stress tu dung 7 muc Stress:
    DASS_01, DASS_06, DASS_08, DASS_11, DASS_12, DASS_14, DASS_18.
    """

    model_config = ConfigDict(extra="forbid")

    answers: Dict[str, int]

    questionnaire_version: str = "DASS21-VI-DRAFT-1"
    session_id: Optional[str] = None
    consent_for_research: bool = False
    reflection_text: Optional[str] = Field(default=None, max_length=3000)

    @field_validator("answers")
    @classmethod
    def validate_dass_answers(cls, answers):
        stress_ids = {
            "DASS_01",
            "DASS_06",
            "DASS_08",
            "DASS_11",
            "DASS_12",
            "DASS_14",
            "DASS_18",
        }
        all_dass21_ids = {f"DASS_{i:02d}" for i in range(1, 22)}

        keys = set(answers.keys())
        if keys != stress_ids and keys != all_dass21_ids:
            raise ValueError(
                "Cần nộp đúng 7 mục Stress của DASS-21 (DASS_01, DASS_06, DASS_08, DASS_11, DASS_12, DASS_14, DASS_18) hoặc đủ 21 mục DASS-21."
            )

        for score in answers.values():
            if type(score) is not int or not 0 <= score <= 3:
                raise ValueError(
                    "Điểm mỗi câu DASS-21 phải là số nguyên từ 0 đến 3."
                )

        return answers


class DASSStressResultOut(BaseModel):
    id: Optional[str] = None

    raw_score: int = Field(ge=0, le=21)
    converted_score: int = Field(ge=0, le=42)

    severity_level: Optional[str] = None
    severity_label_vi: Optional[str] = None
    interpretation_vi: str = ""
    recommendations_vi: List[str] = Field(default_factory=list)

    questionnaire_version: str
    scoring_version: str = "DASS21-STRESS-X2"
    completion_status: str = "completed"
    reference_label: Optional[str] = None
    recall_period: str = "1 tuần qua"
    is_draft_instrument: bool = True

    research_sample_saved: bool = False
    participant_code: Optional[str] = None

    created_at: Optional[datetime] = None





    disclaimer: str = (
        "Kết quả chỉ có giá trị tham khảo và sàng lọc, "
        "không phải chẩn đoán y khoa và không thay thế "
        "thăm khám của bác sĩ hoặc chuyên gia tâm lý."
    )

    @model_validator(mode="after")
    def validate_score_consistency(self):
        if self.converted_score != self.raw_score * 2:
            raise ValueError(
                "Điểm quy đổi phải bằng điểm thô nhân 2."
            )

        return self


class IncompleteScreeningSubmit(BaseModel):
    """Luu bai dang do / tam dung do tin hieu an toan (khong gan nhan tham chieu)."""
    model_config = ConfigDict(extra="forbid")

    questionnaire_code: str
    questionnaire_version: Optional[str] = None
    answers: Dict[str, int] = Field(default_factory=dict)
    safety_answer: Optional[int] = Field(default=None, ge=0, le=3)
    reason: str = "incomplete"  # incomplete | safety_paused
    session_id: Optional[str] = None

    @field_validator("answers")
    @classmethod
    def validate_partial_scores(cls, answers):
        for qk, score in answers.items():
            if type(score) is not int or not 0 <= score <= 3:
                raise ValueError(f"Điểm câu {qk} phải là số nguyên từ 0 đến 3.")
        return answers


class ResearchSampleSubmit(BaseModel):
    """Dong y rieng de ghep diem sang loc da hoan thanh voi doan van nguoi dung tu viet."""
    model_config = ConfigDict(extra="forbid")

    screening_result_id: str
    text: str = Field(..., min_length=10, max_length=3000)
    consent_for_research: bool


# ============================================================
# 7. RESEARCH DATA / AI LABEL SCHEMAS
# ============================================================

class ScreeningResearchLabel(BaseModel):
    """
    Nhan tham chieu tu diem tu bao cao.

    Khong phai chan doan lam sang.
    """

    participant_code: str

    questionnaire_code: str
    questionnaire_version: str

    scoring_version: str

    raw_score: int
    converted_score: Optional[int] = None

    reference_label: Optional[str] = None

    consent_for_research: bool = False

    completed_at: datetime


class ResearchTextSample(BaseModel):
    """
    Mau van ban de doi chieu voi ket qua sang loc.

    Khong dua thong tin dinh danh truc tiep vao
    bo du lieu huan luyen/xuat nghien cuu.
    """

    participant_code: str

    text: str = Field(min_length=1)

    questionnaire_code: str
    questionnaire_version: str

    reference_score: int
    reference_label: Optional[str] = None

    consent_for_research: bool

    created_at: datetime


# ============================================================
# 8. AI EMOTION SCHEMAS
# ============================================================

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


# ============================================================
# 9. JOURNAL SCHEMAS
# ============================================================

class JournalCreate(BaseModel):
    title: str
    content: str

    mood_score: int = Field(default=3, ge=1, le=5)
    mood_tag: str = "Bình thường"

    tags: List[str] = Field(default_factory=list)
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


# ============================================================
# 10. EMOTION CHECK-IN SCHEMAS
# ============================================================

class EmotionCheckinCreate(BaseModel):
    mood_score: int = Field(..., ge=1, le=5)

    mood_label: str

    energy_level: int = Field(default=3, ge=1, le=5)

    note: Optional[str] = None

    tags: List[str] = Field(default_factory=list)


class EmotionCheckinOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str

    mood_score: int
    mood_label: str
    energy_level: int

    note: Optional[str] = None
    created_at: datetime


# ============================================================
# 11. COMMUNITY SCHEMAS
# ============================================================

class CommunityImageOut(BaseModel):
    public_id: str
    url: str
    width: Optional[int] = None
    height: Optional[int] = None
    format: Optional[str] = None
    bytes: Optional[int] = None
    delivery_type: str = "authenticated"


class CommunityPostCreate(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: str
    content: str

    tags: List[str] = Field(default_factory=list)
    is_anonymous: bool = True
    image_public_ids: List[str] = Field(default_factory=list, max_length=3)


class CommunityPostUpdate(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: Optional[str] = None
    content: Optional[str] = None
    tags: Optional[List[str]] = None
    is_anonymous: Optional[bool] = None
    image_public_ids: Optional[List[str]] = Field(default=None, max_length=3)


class CommunityModerationDecision(BaseModel):
    action: Literal["APPROVE", "REJECT"]
    reason: Optional[str] = Field(default=None, max_length=1000)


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

    tags: List[str] = Field(default_factory=list)
    images: List[CommunityImageOut] = Field(default_factory=list)

    status: str = "APPROVED"
    rejection_reason: Optional[str] = None
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[datetime] = None

    likes_count: int = 0
    comments_count: int = 0

    is_liked_by_user: bool = False

    created_at: datetime
    updated_at: Optional[datetime] = None

    comments: List[CommunityCommentOut] = Field(
        default_factory=list
    )


class CommentCreate(BaseModel):
    content: str
    is_anonymous: bool = False


class ReportCreate(BaseModel):
    reason: str
    details: Optional[str] = None


# ============================================================
# 12. PROFESSIONAL & APPOINTMENT SCHEMAS
# ============================================================

ProviderType = Literal["TAROT_READER", "NUMEROLOGY_READER", "BOTH"]
ProviderModerationStatus = Literal["pending", "approved", "rejected", "hidden"]
BookingServiceType = Literal["TAROT", "NUMEROLOGY", "BOTH"]
ProviderReportReason = Literal["medical_claim", "misleading_ads", "inappropriate_behavior", "scam", "other"]


class AppointmentCreate(BaseModel):
    professional_id: str

    scheduled_time: str

    format: str = "online_video"

    service_type: BookingServiceType = "TAROT"

    notes: Optional[str] = None


class AppointmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    professional_id: str
    professional_name: str

    professional_title: Optional[str] = None

    scheduled_time: str

    format: str = "online_video"
    service_category: str = "TAROT_NUMEROLOGY"
    service_type: str = "TAROT"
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
    provider_type: str = "BOTH"
    bio: str
    hourly_rate: str
    session_duration_minutes: int = 45

    specializations: List[str] = Field(default_factory=list)

    experience_years: int = 2

    rating: float = 5.0
    reviews_count: int = 0

    is_verified: bool = False
    moderation_status: str = "pending"
    is_hidden: bool = False
    is_demonstration_data: bool = False

    credentials: List[str] = Field(default_factory=list)

    available_slots: List[str] = Field(default_factory=list)
    booked_slots: List[str] = Field(default_factory=list)


class ProviderReportCreate(BaseModel):
    reason_code: ProviderReportReason
    description: str = Field(..., min_length=5, max_length=1500)


class ProviderReportResolveIn(BaseModel):
    status: Literal["reviewed", "action_taken", "dismissed"]
    admin_note: Optional[str] = Field(None, max_length=1000)
    hide_provider: bool = False


class AdminProviderModerationIn(BaseModel):
    moderation_status: ProviderModerationStatus
    reason: Optional[str] = Field(None, max_length=500)
    provider_type: Optional[ProviderType] = None


# ============================================================
# 13. TAROT SCHEMAS
# ============================================================

TarotReadingType = Literal[
    "daily",
    "single",
    "three",
    "five"
]


class TarotReadingRequest(BaseModel):
    reading_type: TarotReadingType = "single"

    question: Optional[str] = None

    # Chu de cho trai bai VIP
    topic: Optional[str] = None


class TarotSaveRequest(BaseModel):
    reading_type: TarotReadingType = "single"

    question: Optional[str] = None
    topic: Optional[str] = None

    cards: List[Dict[str, Any]]

    reflection_guidance: Optional[str] = None
    synthesis: Optional[str] = None
    advanced_interpretation: Optional[str] = None

    @model_validator(mode="after")
    def validate_card_count(self):
        expected_count = {
            "daily": 1,
            "single": 1,
            "three": 3,
            "five": 5,
        }

        expected = expected_count[self.reading_type]

        if len(self.cards) != expected:
            raise ValueError(
                f"Chế độ {self.reading_type} cần đúng {expected} lá bài."
            )

        return self


class TarotReadingResponse(BaseModel):
    id: str

    reading_type: str
    question: Optional[str] = None

    cards: List[Dict[str, Any]]

    reflection_guidance: str
    disclaimer: str

    created_at: datetime

    # VIP fields
    is_premium: bool = False

    topic: Optional[str] = None
    topic_label_vi: Optional[str] = None
    synthesis: Optional[str] = None
    advanced_interpretation: Optional[str] = None


# ============================================================
# 14. NUMEROLOGY SCHEMAS
# ============================================================

class NumerologyCalculateRequest(BaseModel):
    birth_date: str
    full_name: Optional[str] = None


class NumerologySaveRequest(BaseModel):
    birth_date: str
    full_name: Optional[str] = None

    life_path_number: int

    calculation_steps: List[str] = Field(
        default_factory=list
    )

    life_path_meaning_vi: str

    strengths_vi: List[str] = Field(default_factory=list)

    growth_areas_vi: List[str] = Field(
        default_factory=list
    )

    reflection_questions_vi: List[str] = Field(
        default_factory=list
    )


class NumerologyCalculateResponse(BaseModel):
    id: Optional[str] = None

    birth_date: str
    full_name: Optional[str] = None

    life_path_number: int

    calculation_steps: List[str] = Field(
        default_factory=list
    )

    life_path_meaning_vi: str

    strengths_vi: List[str] = Field(
        default_factory=list
    )

    growth_areas_vi: List[str] = Field(
        default_factory=list
    )

    reflection_questions_vi: List[str] = Field(
        default_factory=list
    )

    disclaimer: str

    created_at: Optional[datetime] = None






# ============================================================
# 15. NUMEROLOGY VIP SCHEMAS
# ============================================================

class NumerologyAdvancedRequest(BaseModel):
    birth_date: str

    full_name: Optional[str] = None

    analysis_year: Optional[int] = Field(
        default=None,
        ge=1900,
        le=2200
    )


class NumerologyAdvancedResponse(BaseModel):
    id: Optional[str] = None

    birth_date: str
    full_name: Optional[str] = None

    life_path_number: int
    birth_day_number: int

    personal_year_number: int
    analysis_year: int

    calculation_steps: List[str] = Field(
        default_factory=list
    )
    life_path_steps: List[str] = Field(default_factory=list)
    birth_day_steps: List[str] = Field(default_factory=list)
    personal_year_steps: List[str] = Field(default_factory=list)

    life_path_meaning_vi: str = ""
    birth_day_meaning_vi: str = ""
    personal_year_meaning_vi: str = ""

    synthesis_vi: str = ""
    advanced_interpretation: str

    strengths_vi: List[str] = Field(
        default_factory=list
    )

    growth_areas_vi: List[str] = Field(
        default_factory=list
    )

    reflection_questions_vi: List[str] = Field(
        default_factory=list
    )

    is_premium: bool = True

    disclaimer: str = (
        "Thần số học chỉ phục vụ mục đích giải trí "
        "và tự suy ngẫm, không phải công cụ đánh giá "
        "tâm lý hay chẩn đoán y khoa."
    )

    created_at: Optional[datetime] = None


# ============================================================
# 16. NOTIFICATION SCHEMAS
# ============================================================

class NotificationBase(BaseModel):
    title: str = Field(..., max_length=255)
    message: str
    notification_type: str = Field("info", max_length=50)
    link: Optional[str] = None


class NotificationCreate(NotificationBase):
    pass


class NotificationOut(NotificationBase):
    id: str
    user_id: str
    is_read: bool = False
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NotificationListResponse(BaseModel):
    items: List[NotificationOut]
    unread_count: int
    total: int


# ============================================================
# 17. ADMIN PORTAL SCHEMAS
# ============================================================

class AdminUserOut(BaseModel):
    id: str
    email: str
    full_name: str
    role: str
    is_active: bool
    is_verified: bool
    is_vip: bool = False
    vip_status: str = "free"
    vip_expires_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class AdminUserListResponse(BaseModel):
    items: List[AdminUserOut]
    total: int
    page: int
    limit: int


class AdminUserStatusUpdate(BaseModel):
    is_active: bool
    reason: str = Field(..., min_length=3, max_length=500)


class AdminUserRoleUpdate(BaseModel):
    role: Literal["USER", "PROFESSIONAL", "MODERATOR", "ADMIN"]
    reason: str = Field(..., min_length=3, max_length=500)


class AdminDashboardStatsOut(BaseModel):
    total_users: int
    new_users_today: int
    new_users_this_week: int
    completed_screenings: int
    total_appointments: int
    pending_reports: int
    active_vip_users: int
    total_community_posts: int


class AdminReportOut(BaseModel):
    id: str
    post_id: str
    reporter_id: str
    reporter_email: Optional[str] = None
    reason: str
    status: str = "pending"  # pending, reviewed, dismissed, hidden
    notes: Optional[str] = None
    created_at: datetime
    post_title: Optional[str] = None
    post_content: Optional[str] = None
    post_author_name: Optional[str] = None
    post_is_hidden: Optional[bool] = None


class AdminModerationAction(BaseModel):
    action: Literal["hide_post", "unhide_post", "dismiss"]
    reason: str = Field(..., min_length=3, max_length=500)


class AdminAuditLogOut(BaseModel):
    id: str
    admin_id: str
    admin_email: str
    action: str
    target_type: str
    target_id: str
    reason: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None
    ip_address: Optional[str] = None
    created_at: datetime


# ============================================================
# 18. PROFESSIONAL PORTAL SCHEMAS
# ============================================================

class ProfessionalProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=1, max_length=100)
    title: Optional[str] = Field(None, max_length=150)
    provider_type: Optional[ProviderType] = None
    avatar_url: Optional[str] = None
    bio: Optional[str] = None
    specializations: Optional[List[str]] = None
    experience_years: Optional[int] = Field(None, ge=0, le=70)
    hourly_rate: Optional[str] = Field(None, max_length=100)
    session_duration_minutes: Optional[int] = Field(None, ge=15, le=180)
    consultation_formats: Optional[List[str]] = None


class ProfessionalScheduleSlotCreate(BaseModel):
    slot: str = Field(..., min_length=3, max_length=100)


class ProfessionalScheduleSlotDelete(BaseModel):
    slot: str = Field(..., min_length=3, max_length=100)


class ProfessionalDaysOffUpdate(BaseModel):
    days_off: List[str] = Field(default_factory=list)


class ProfessionalAppointmentStatusUpdate(BaseModel):
    status: Literal["confirmed", "rejected", "completed", "cancelled"]
    reason: Optional[str] = Field(None, max_length=500)


class ConsultationNoteCreate(BaseModel):
    client_id: str
    appointment_id: Optional[str] = None
    title: str = Field(..., min_length=1, max_length=200)
    content: str = Field(..., min_length=1)
    tags: List[str] = Field(default_factory=list)


class ConsultationNoteOut(BaseModel):
    id: str
    professional_id: str
    client_id: str
    appointment_id: Optional[str] = None
    title: str
    content: str
    tags: List[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)







