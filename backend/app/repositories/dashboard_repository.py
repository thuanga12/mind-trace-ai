"""PostgreSQL Dashboard & Emotion Check-in Repository (SQLAlchemy 2.0)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from sqlalchemy import asc, desc, func, select
from sqlalchemy.orm import Session

from app.models.pg.base import generate_uuid
from app.models.pg.schema import PGEmotionCheckin, PGJournalEntry, PGScreeningResult

try:
    VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
except Exception:
    VN_TZ = timezone(timedelta(hours=7))


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class PGDashboardRepository:
    """Data-access layer for dashboard overview and emotion check-ins on PostgreSQL."""

    @staticmethod
    def record_checkin(
        db: Session,
        *,
        user_id: str,
        mood_score: int,
        mood_label: str,
        energy_level: int = 3,
        note: Optional[str] = None,
        tags: Optional[List[str]] = None,
        stress_level: Optional[int] = None,
        tz_name: str = "Asia/Ho_Chi_Minh",
    ) -> PGEmotionCheckin:
        now = _utc_now()
        try:
            tz = ZoneInfo(tz_name)
        except Exception:
            tz = VN_TZ
        local_day = now.astimezone(tz).strftime("%Y-%m-%d")

        row = PGEmotionCheckin(
            id=generate_uuid(),
            user_id=user_id,
            mood_score=max(1, min(5, int(mood_score))),
            mood_label=mood_label.strip(),
            energy_level=int(energy_level),
            stress_level=stress_level,
            tz_name=tz_name,
            local_day=local_day,
            tz_source="recorded",
            note=note.strip() if note else None,
            tags_json=list(tags or []),
            created_at=now,
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return row

    @staticmethod
    def list_checkins(db: Session, user_id: str, limit: int = 30) -> List[PGEmotionCheckin]:
        stmt = (
            select(PGEmotionCheckin)
            .where(PGEmotionCheckin.user_id == user_id)
            .order_by(desc(PGEmotionCheckin.created_at))
            .limit(limit)
        )
        return list(db.execute(stmt).scalars().all())

    @staticmethod
    def get_overview(db: Session, user_id: str, days: int = 7) -> Dict[str, Any]:
        checkins_count = int(
            db.execute(
                select(func.count()).select_from(PGEmotionCheckin).where(PGEmotionCheckin.user_id == user_id)
            ).scalar_one()
        )

        last_screening = db.execute(
            select(PGScreeningResult)
            .where(PGScreeningResult.user_id == user_id)
            .order_by(desc(PGScreeningResult.created_at))
            .limit(1)
        ).scalar_one_or_none()

        last_screening_data = None
        if last_screening:
            code = last_screening.questionnaire_code or "DASS-21"
            last_screening_data = {
                "id": last_screening.id,
                "questionnaire_code": code,
                "questionnaire_title": f"Sàng lọc {code}",
                "score": last_screening.score or 0,
                "max_score": last_screening.max_score or 42,
                "severity_level": last_screening.severity_level or "minimal",
                "severity_label_vi": last_screening.severity_label_vi or "",
                "interpretation_vi": last_screening.interpretation_vi or "",
                "is_crisis_signal": bool(last_screening.is_crisis_signal),
                "created_at": (last_screening.created_at or _utc_now()).isoformat(),
            }

        cutoff = _utc_now() - timedelta(days=days)
        timeframe_checkins = list(
            db.execute(
                select(PGEmotionCheckin)
                .where(
                    PGEmotionCheckin.user_id == user_id,
                    PGEmotionCheckin.created_at >= cutoff,
                )
                .order_by(asc(PGEmotionCheckin.created_at))
                .limit(100)
            )
            .scalars()
            .all()
        )

        mood_trends: List[Dict[str, Any]] = []
        weekly_mood_avg = 0.0
        energy_avg = 0.0

        if timeframe_checkins:
            mood_scores = [c.mood_score for c in timeframe_checkins]
            energy_scores = [c.energy_level for c in timeframe_checkins]
            weekly_mood_avg = round(sum(mood_scores) / len(mood_scores), 1)
            energy_avg = round(sum(energy_scores) / len(energy_scores), 1)

            day_labels = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
            for c in timeframe_checkins:
                c_date = c.created_at or _utc_now()
                day_name = day_labels[c_date.weekday()]
                mood_trends.append(
                    {
                        "day": f"{day_name} ({c_date.strftime('%d/%m')})",
                        "mood": float(c.mood_score),
                        "energy": float(c.energy_level),
                    }
                )

        emotion_distribution: List[Dict[str, Any]] = []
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
                lbl = (c.mood_label or "bình thường").lower().strip()
                mood_counts[lbl] = mood_counts.get(lbl, 0) + 1

            total_cnt = len(timeframe_checkins)
            for lbl, cnt in mood_counts.items():
                pct = round((cnt / total_cnt) * 100)
                emotion_distribution.append(
                    {
                        "name": lbl.capitalize(),
                        "value": pct,
                        "color": color_map.get(lbl, "#6457E8"),
                    }
                )

        journals_count = int(
            db.execute(
                select(func.count()).select_from(PGJournalEntry).where(PGJournalEntry.user_id == user_id)
            ).scalar_one()
        )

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
