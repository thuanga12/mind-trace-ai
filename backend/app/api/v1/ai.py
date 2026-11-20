from datetime import datetime
from typing import Optional, List
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from app.core.deps import get_current_user, get_current_user_optional, MongoUser
from app.core.mongodb import MongoDBManager
from app.schemas.schemas import (
    EmotionAnalysisRequest,
    EmotionAnalysisResponse,
    AIAnalysisOut,
    AIChatRequest,
    AIChatResponse,
)
from app.services.ai_service import AIService

router = APIRouter(prefix="/ai", tags=["AI Intelligence"])


@router.post("/analyze-emotion", response_model=EmotionAnalysisResponse)
async def analyze_emotion(
    req: EmotionAnalysisRequest,
    current_user: Optional[MongoUser] = Depends(get_current_user_optional),
):
    try:
        result = AIService.analyze_emotion(req.text)
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(ve),
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Dịch vụ AI phân tích gặp sự cố: {str(e)}",
        )

    # Persist record in MongoDB Atlas 'ai_analyses' only if it is real AI output and user is authenticated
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


@router.post("/chat", response_model=AIChatResponse)
def chat_companion(
    req: AIChatRequest,
    current_user: Optional[MongoUser] = Depends(get_current_user_optional),
):
    chat_result = AIService.chat_companion(req.message)
    conv_id = req.conversation_id or "conv_active"

    return AIChatResponse(
        reply=chat_result["reply"],
        conversation_id=conv_id,
        is_crisis_signal=chat_result["is_crisis_signal"],
        emergency_contacts=chat_result.get("emergency_contacts"),
    )
