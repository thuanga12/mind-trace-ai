import asyncio
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Literal, Optional
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import get_current_user, get_current_user_optional, get_db, is_pg_backend, MongoUser
from app.core.mongodb import MongoDBManager
from app.schemas.schemas import (
    EmotionAnalysisRequest,
    EmotionAnalysisResponse,
    AIAnalysisOut,
)
from app.services.ai_service import AIService, AIServiceError, MAX_CHAT_INPUT_CHARS
from app.services.wellness_service import AdaptiveWellnessService

router = APIRouter(prefix="/ai", tags=["AI Intelligence"])


# ============================================================
# SCHEMAS FOR REAL GEMINI MULTI-TURN AI COMPANION
# ============================================================

class EphemeralTurn(BaseModel):
    role: Literal["user", "assistant", "model"]
    content: str = Field(..., min_length=1, max_length=MAX_CHAT_INPUT_CHARS)


class CompanionChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=MAX_CHAT_INPUT_CHARS)
    conversation_id: Optional[str] = None
    save_history: bool = True
    # Opt-in: only include sanitized DASS-21 & Wellness Plan summary when user explicitly enables it
    include_wellness_context: bool = False
    # Used only when save_history=False so ephemeral sessions still keep multi-turn context
    ephemeral_history: Optional[List[EphemeralTurn]] = Field(default=None, max_length=20)


class CompanionChatResponse(BaseModel):
    reply: str
    conversation_id: Optional[str] = None
    conversation_title: Optional[str] = None
    model: str
    saved: bool
    is_crisis_signal: bool = False
    emergency_contacts: Optional[Dict[str, str]] = None
    created_at: datetime


class AIConversationSummaryOut(BaseModel):
    id: str
    title: str
    message_count: int = 0
    created_at: datetime
    updated_at: datetime


class AIMessageOut(BaseModel):
    id: str
    conversation_id: str
    role: Literal["user", "assistant"]
    content: str
    is_crisis_signal: bool = False
    created_at: datetime


def _conv_id_query(conv_id: str) -> Dict[str, Any]:
    conds: List[Dict[str, Any]] = [{"_id": conv_id}]
    try:
        conds.append({"_id": ObjectId(conv_id)})
    except bson_errors.InvalidId:
        pass
    return {"$or": conds}


# ============================================================
# 1. EMOTION ANALYSIS (PRESERVED)
# ============================================================

@router.post("/analyze-emotion", response_model=EmotionAnalysisResponse)
async def analyze_emotion(
    req: EmotionAnalysisRequest,
    current_user: Optional[MongoUser] = Depends(get_current_user_optional),
):
    try:
        result = await asyncio.to_thread(AIService.analyze_emotion, req.text)
    except AIServiceError as ae:
        raise HTTPException(status_code=ae.status_code, detail=ae.detail)
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Dịch vụ AI phân tích gặp sự cố. Vui lòng thử lại sau.",
        )

    now = datetime.utcnow()
    inserted_id_str = None
    is_mock = result.get("is_mock", False)

    if not is_mock and current_user:
        try:
            mongo_db = MongoDBManager.get_db()
            doc = {
                "user_id": current_user.id,
                "source_type": "free_text",
                "input_text": req.text,
                "sentiment": result["sentiment"],
                "emotions": result["emotions"],
                "topics": result["topics"],
                "stress_signals": result["stress_signals"],
                "summary": result["summary"],
                "supportive_response": result["supportive_response"],
                "disclaimer": result["disclaimer"],
                "is_mock": False,
                "created_at": now,
            }
            res = await mongo_db.ai_analyses.insert_one(doc)
            inserted_id_str = str(res.inserted_id)
        except Exception:
            pass

    return EmotionAnalysisResponse(
        id=inserted_id_str,
        sentiment=result["sentiment"],
        emotions=result["emotions"],
        topics=result["topics"],
        stress_signals=result["stress_signals"],
        summary=result["summary"],
        supportive_response=result["supportive_response"],
        disclaimer=result["disclaimer"],
        is_mock=result.get("is_mock", True),
        created_at=now,
    )


@router.get("/user/results", response_model=List[AIAnalysisOut])
async def get_user_ai_results(
    limit: int = 50,
    current_user: MongoUser = Depends(get_current_user),
):
    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    cursor = mongo_db.ai_analyses.find({"user_id": current_user.id}).sort("created_at", -1).limit(limit)
    docs = await cursor.to_list(length=limit)

    return [
        AIAnalysisOut(
            id=str(d["_id"]),
            sentiment=d.get("sentiment", "neutral"),
            emotions=d.get("emotions", []),
            topics=d.get("topics", []),
            stress_signals=d.get("stress_signals", []),
            summary=d.get("summary", ""),
            supportive_response=d.get("supportive_response", ""),
            disclaimer=d.get("disclaimer", ""),
            is_mock=d.get("is_mock", True),
            created_at=d.get("created_at") or datetime.utcnow(),
            input_text=d.get("input_text"),
        )
        for d in docs
    ]


# ============================================================
# 2. REAL GEMINI AI COMPANION CHAT & CONVERSATIONS
#    (Completely isolated from USER <-> PROFESSIONAL chat)
# ============================================================

def _build_wellness_context_summary(sql_db: Session, user_id: str) -> Optional[str]:
    """Build a sanitized, non-PII summary of latest DASS-21 + today's Adaptive Wellness Plan."""
    try:
        overview = AdaptiveWellnessService.get_full_overview(sql_db, user_id)
    except Exception:
        return None

    parts: List[str] = []
    dass_list = (overview.get("monthly_review") or {}).get("dass_history") or []
    if dass_list:
        latest = dass_list[0]
        code = latest.get("questionnaire_code") or "DASS-21"
        score = latest.get("score")
        max_score = latest.get("max_score")
        label = latest.get("severity_label_vi") or latest.get("severity_level") or "Đã ghi nhận"
        score_str = f"{score}/{max_score}" if score is not None and max_score else "N/A"
        parts.append(f"- Kết quả sàng lọc gần nhất ({code}): mức '{label}' (điểm tham khảo: {score_str}).")
    else:
        parts.append("- Chưa có kết quả bài sàng lọc DASS-21 gần đây.")

    daily = overview.get("daily_plan") or {}
    acts = daily.get("activities") or []
    if acts:
        act_lines = [
            f"  * {a.get('title')} ({a.get('duration_minutes')} phút, trạng thái: {a.get('status', 'pending')})"
            for a in acts[:5]
        ]
        parts.append(
            f"- Lộ trình hôm nay ({daily.get('local_day')}, trạng thái: {daily.get('status')}, "
            f"năng lượng: {daily.get('energy_level', 3)}/5, quỹ thời gian: {daily.get('available_minutes', 10)} phút):\n"
            + "\n".join(act_lines)
        )

    weekly_goals = (overview.get("plan") or {}).get("weekly_goals") or []
    if weekly_goals:
        parts.append("- Mục tiêu tuần này: " + "; ".join(str(g.get("title") or "") for g in weekly_goals[:3]))

    return "\n".join(parts) if parts else None


@router.post("/chat", response_model=CompanionChatResponse)
async def chat_companion(
    req: CompanionChatRequest,
    current_user: MongoUser = Depends(get_current_user),
    sql_db: Session = Depends(get_db),
):
    """
    Send a message to the real Gemini AI Companion.
    - Supports multi-turn context.
    - Enforces per-user rate limiting.
    - Supports opt-out `save_history=False` (nothing written to ai_conversations / ai_messages).
    - Supports opt-in `include_wellness_context=True` to reference latest DASS-21 & Wellness Plan.
    - Never falls back to mock if Gemini fails.
    """
    clean_message = req.message.strip()
    if not clean_message:
        raise HTTPException(status_code=400, detail="Nội dung tin nhắn không được để trống.")

    db = MongoDBManager.get_db()
    now = datetime.now(timezone.utc)

    # Rate-limit check per user (windowed count in ai_chat_usage)
    window_start = now - timedelta(minutes=settings.AI_CHAT_RATE_LIMIT_WINDOW_MINUTES)
    recent_calls = await db.ai_chat_usage.count_documents({
        "user_id": current_user.id,
        "created_at": {"$gte": window_start},
    })
    if recent_calls >= settings.AI_CHAT_RATE_LIMIT_MAX:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"Bạn đã gửi quá {settings.AI_CHAT_RATE_LIMIT_MAX} tin nhắn trong "
                f"{settings.AI_CHAT_RATE_LIMIT_WINDOW_MINUTES} phút qua. Vui lòng nghỉ ngơi một chút rồi thử lại."
            ),
        )

    # Prepare multi-turn history
    conv_doc = None
    conv_id: Optional[str] = None
    conv_title: Optional[str] = None
    context_history: List[Dict[str, str]] = []

    if req.save_history:
        if req.conversation_id:
            conv_doc = await db.ai_conversations.find_one(_conv_id_query(req.conversation_id))
            if not conv_doc:
                raise HTTPException(status_code=404, detail="Không tìm thấy cuộc trò chuyện AI.")
            if str(conv_doc.get("user_id")) != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Bạn không có quyền truy cập cuộc trò chuyện của người dùng khác.",
                )
            conv_id = str(conv_doc["_id"])
            conv_title = conv_doc.get("title")
            prev_msgs = (
                await db.ai_messages.find({"conversation_id": conv_id})
                .sort("created_at", -1)
                .limit(16)
                .to_list(length=16)
            )
            prev_msgs.reverse()
            context_history = [
                {"role": m.get("role", "user"), "content": m.get("content", "")}
                for m in prev_msgs
            ]
    else:
        if req.ephemeral_history:
            context_history = [
                {"role": t.role, "content": t.content}
                for t in req.ephemeral_history[-16:]
            ]

    # Record usage timestamp (no sensitive prompt text stored in usage table)
    await db.ai_chat_usage.insert_one({"user_id": current_user.id, "created_at": now})

    # Build sanitized opt-in wellness context ONLY when user explicitly opted in
    wellness_ctx: Optional[str] = None
    if req.include_wellness_context and is_pg_backend():
        wellness_ctx = _build_wellness_context_summary(sql_db, current_user.id)

    # Call real Gemini AI Service (never silently falls back to mock!)
    try:
        chat_result = await AIService.chat_companion_async(
            message=clean_message,
            conversation_history=context_history,
            wellness_context=wellness_ctx,
        )
    except AIServiceError as ai_err:
        raise HTTPException(status_code=ai_err.status_code, detail=ai_err.detail)

    reply_text = chat_result["reply"]
    is_crisis = bool(chat_result.get("is_crisis_signal", False))
    emergency_contacts = chat_result.get("emergency_contacts")
    model_used = chat_result.get("model", AIService.get_active_gemini_model())

    # Persist ONLY when save_history=True
    if req.save_history:
        if conv_doc is None:
            conv_title = clean_message if len(clean_message) <= 60 else f"{clean_message[:57]}..."
            res = await db.ai_conversations.insert_one({
                "user_id": current_user.id,
                "title": conv_title,
                "message_count": 0,
                "created_at": now,
                "updated_at": now,
            })
            conv_id = str(res.inserted_id)

        user_msg_time = now
        ai_msg_time = now + timedelta(milliseconds=5)
        await db.ai_messages.insert_many([
            {
                "conversation_id": conv_id,
                "user_id": current_user.id,
                "role": "user",
                "content": clean_message,
                "is_crisis_signal": is_crisis,
                "created_at": user_msg_time,
            },
            {
                "conversation_id": conv_id,
                "user_id": current_user.id,
                "role": "assistant",
                "content": reply_text,
                "is_crisis_signal": is_crisis,
                "model": model_used,
                "created_at": ai_msg_time,
            },
        ])
        await db.ai_conversations.update_one(
            _conv_id_query(conv_id),
            {"$inc": {"message_count": 2}, "$set": {"updated_at": ai_msg_time}},
        )

    return CompanionChatResponse(
        reply=reply_text,
        conversation_id=conv_id if req.save_history else None,
        conversation_title=conv_title if req.save_history else None,
        model=model_used,
        saved=req.save_history,
        is_crisis_signal=is_crisis,
        emergency_contacts=emergency_contacts,
        created_at=now,
    )


@router.get("/conversations", response_model=List[AIConversationSummaryOut])
async def list_ai_conversations(
    limit: int = Query(50, ge=1, le=100),
    current_user: MongoUser = Depends(get_current_user),
):
    """List only the authenticated user's own AI Companion conversations."""
    db = MongoDBManager.get_db()
    docs = (
        await db.ai_conversations.find({"user_id": current_user.id})
        .sort("updated_at", -1)
        .limit(limit)
        .to_list(length=limit)
    )
    return [
        AIConversationSummaryOut(
            id=str(d["_id"]),
            title=d.get("title") or "Cuộc trò chuyện mới",
            message_count=int(d.get("message_count", 0)),
            created_at=d.get("created_at") or datetime.utcnow(),
            updated_at=d.get("updated_at") or d.get("created_at") or datetime.utcnow(),
        )
        for d in docs
    ]


@router.get("/conversations/{conversation_id}/messages", response_model=List[AIMessageOut])
async def get_ai_conversation_messages(
    conversation_id: str,
    limit: int = Query(100, ge=1, le=200),
    current_user: MongoUser = Depends(get_current_user),
):
    """Retrieve messages for an AI Companion conversation. Strict ownership enforced."""
    db = MongoDBManager.get_db()
    conv = await db.ai_conversations.find_one(_conv_id_query(conversation_id))
    if not conv:
        raise HTTPException(status_code=404, detail="Không tìm thấy cuộc trò chuyện AI.")

    if str(conv.get("user_id")) != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền xem lịch sử trò chuyện AI của người dùng khác.",
        )

    canonical_id = str(conv["_id"])
    docs = (
        await db.ai_messages.find({"conversation_id": canonical_id})
        .sort("created_at", 1)
        .limit(limit)
        .to_list(length=limit)
    )
    return [
        AIMessageOut(
            id=str(d["_id"]),
            conversation_id=canonical_id,
            role="assistant" if d.get("role") == "assistant" else "user",
            content=d.get("content", ""),
            is_crisis_signal=bool(d.get("is_crisis_signal", False)),
            created_at=d.get("created_at") or datetime.utcnow(),
        )
        for d in docs
    ]


@router.delete("/conversations/{conversation_id}")
async def delete_ai_conversation(
    conversation_id: str,
    current_user: MongoUser = Depends(get_current_user),
):
    """Delete an AI Companion conversation and all its messages. Strict ownership enforced."""
    db = MongoDBManager.get_db()
    conv = await db.ai_conversations.find_one(_conv_id_query(conversation_id))
    if not conv:
        raise HTTPException(status_code=404, detail="Không tìm thấy cuộc trò chuyện AI.")

    if str(conv.get("user_id")) != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền xóa cuộc trò chuyện AI của người dùng khác.",
        )

    canonical_id = str(conv["_id"])
    await db.ai_messages.delete_many({"conversation_id": canonical_id})
    await db.ai_conversations.delete_one({"_id": conv["_id"]})
    return {"message": "Đã xóa cuộc trò chuyện AI thành công.", "conversation_id": canonical_id}
