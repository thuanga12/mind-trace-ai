from datetime import datetime, timedelta
from typing import Dict, Any, List, Optional
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, is_pg_backend, MongoUser
from app.core.mongodb import MongoDBManager
from app.repositories.dashboard_repository import PGDashboardRepository
from app.schemas.schemas import EmotionCheckinCreate, EmotionCheckinOut

router = APIRouter(prefix="/dashboard", tags=["Dashboard Analytics"])


@router.get("/overview")
async def get_overview(
    days: int = Query(7, ge=1, le=90),
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if is_pg_backend():
        return PGDashboardRepository.get_overview(db, current_user.id, days=days)
    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    # 1. Total real check-ins count for current user
    checkins_count = await mongo_db.emotion_checkins.count_documents({"user_id": current_user.id})

    # 2. Last screening result
    last_screening = await mongo_db.screening_results.find_one(
        {"user_id": current_user.id},
        sort=[("created_at", -1)],
    )

    last_screening_data = None
    if last_screening:
        last_screening_data = {
            "id": str(last_screening["_id"]),
            "questionnaire_code": last_screening.get("questionnaire_code", "PHQ-9"),
            "questionnaire_title": f"Sàng lọc {last_screening.get('questionnaire_code', 'PHQ-9')}",
            "score": last_screening.get("score", 0),
            "max_score": last_screening.get("max_score", 27),
            "severity_level": last_screening.get("severity_level", "minimal"),
            "severity_label_vi": last_screening.get("severity_label_vi", ""),
            "interpretation_vi": last_screening.get("interpretation_vi", ""),
            "is_crisis_signal": last_screening.get("is_crisis_signal", False),
            "created_at": last_screening.get("created_at", datetime.utcnow()).isoformat(),
        }

    # 3. Check-ins within the selected timeframe (7 days or 30 days)
    cutoff = datetime.utcnow() - timedelta(days=days)
    cursor = mongo_db.emotion_checkins.find({
        "user_id": current_user.id,
        "created_at": {"$gte": cutoff},
    }).sort("created_at", 1)
    timeframe_checkins = await cursor.to_list(length=100)

    mood_trends = []
    weekly_mood_avg = 0.0
    energy_avg = 0.0

    if timeframe_checkins:
        mood_scores = [c.get("mood_score", 3) for c in timeframe_checkins]
        energy_scores = [c.get("energy_level", 3) for c in timeframe_checkins]
        weekly_mood_avg = round(sum(mood_scores) / len(mood_scores), 1)
        energy_avg = round(sum(energy_scores) / len(energy_scores), 1)

        day_labels = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
        for c in timeframe_checkins:
            c_date = c.get("created_at") or datetime.utcnow()
            day_name = day_labels[c_date.weekday()]
            mood_trends.append({
                "day": f"{day_name} ({c_date.strftime('%d/%m')})",
                "mood": float(c.get("mood_score", 3)),
                "energy": float(c.get("energy_level", 3)),
            })

    # 4. Real Emotion Distribution from check-ins in the timeframe
    emotion_distribution = []
    if timeframe_checkins:
        mood_counts: Dict[str, int] = {}
        color_map = {
            "tuyệt vời": "#6457E8",
            "tốt": "#49C8DC",
            "bình thường": "#FFCB24",
            "buồn": "#9D4EDD",
            "rất tệ": "#FF4D8D",
        }
        for c in timeframe_checkins:
            lbl = (c.get("mood_label") or "bình thường").lower().strip()
            mood_counts[lbl] = mood_counts.get(lbl, 0) + 1

        total_cnt = len(timeframe_checkins)
        for lbl, cnt in mood_counts.items():
            pct = round((cnt / total_cnt) * 100)
            emotion_distribution.append({
                "name": lbl.capitalize(),
                "value": pct,
                "color": color_map.get(lbl, "#6457E8"),
            })

    # 5. Total journals count
    journals_count = await mongo_db.journals.count_documents({"user_id": current_user.id})

    return {
        "weekly_mood_average": weekly_mood_avg,
        "energy_average": energy_avg,
        "checkins_count": checkins_count,
        "journals_count": journals_count,
        "last_screening": last_screening_data,
        "mood_trends": mood_trends,
        "emotion_distribution": emotion_distribution,
        "days": days,
    }


@router.get("/checkin-status")
async def get_checkin_status(
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return PGDashboardRepository.get_today_checkin_quota(db, current_user.id)


@router.post("/checkin", response_model=EmotionCheckinOut, status_code=status.HTTP_201_CREATED)
async def record_checkin(
    checkin_in: EmotionCheckinCreate,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if is_pg_backend():
        quota = PGDashboardRepository.get_today_checkin_quota(db, current_user.id)
        if not quota["can_checkin_now"]:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=quota["reason_vi"] or "Bạn đã điểm danh trong khung giờ này rồi.",
            )
        row = PGDashboardRepository.record_checkin(
            db,
            user_id=current_user.id,
            mood_score=checkin_in.mood_score,
            mood_label=checkin_in.mood_label,
            energy_level=checkin_in.energy_level,
            note=checkin_in.note,
            tags=checkin_in.tags,
        )
        return EmotionCheckinOut(
            id=row.id,
            mood_score=row.mood_score,
            mood_label=row.mood_label,
            energy_level=row.energy_level,
            note=row.note,
            created_at=row.created_at,
        )

    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    now = datetime.utcnow()
    doc = {
        "user_id": current_user.id,
        "mood_score": checkin_in.mood_score,
        "mood_label": checkin_in.mood_label.strip(),
        "energy_level": checkin_in.energy_level,
        "note": checkin_in.note.strip() if checkin_in.note else None,
        "tags": checkin_in.tags or [],
        "created_at": now,
    }

    try:
        result = await mongo_db.emotion_checkins.insert_one(doc)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Lỗi lưu điểm danh cảm xúc vào MongoDB Atlas.",
        )

    return EmotionCheckinOut(
        id=str(result.inserted_id),
        mood_score=doc["mood_score"],
        mood_label=doc["mood_label"],
        energy_level=doc["energy_level"],
        note=doc["note"],
        created_at=doc["created_at"],
    )


@router.get("/checkins", response_model=List[EmotionCheckinOut])
async def list_checkins(
    limit: int = 30,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if is_pg_backend():
        rows = PGDashboardRepository.list_checkins(db, current_user.id, limit=limit)
        return [
            EmotionCheckinOut(
                id=r.id,
                mood_score=r.mood_score,
                mood_label=r.mood_label,
                energy_level=r.energy_level,
                note=r.note,
                created_at=r.created_at,
            )
            for r in rows
        ]
    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    cursor = mongo_db.emotion_checkins.find({"user_id": current_user.id}).sort("created_at", -1).limit(limit)
    docs = await cursor.to_list(length=limit)

    return [
        EmotionCheckinOut(
            id=str(d["_id"]),
            mood_score=d.get("mood_score", 3),
            mood_label=d.get("mood_label", "bình thường"),
            energy_level=d.get("energy_level", 3),
            note=d.get("note"),
            created_at=d.get("created_at") or datetime.utcnow(),
        )
        for d in docs
    ]
