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


DAILY_CHECKIN_SLOTS = (
    {"key": "morning", "label": "Sáng", "full_label": "buổi sáng", "range": "05:00 - 11:59", "next_time": "12:00", "next_label": "buổi trưa"},
    {"key": "noon", "label": "Trưa", "full_label": "buổi trưa", "range": "12:00 - 13:59", "next_time": "14:00", "next_label": "buổi chiều"},
    {"key": "afternoon", "label": "Chiều", "full_label": "buổi chiều", "range": "14:00 - 17:59", "next_time": "18:00", "next_label": "buổi tối"},
    {"key": "evening", "label": "Tối", "full_label": "buổi tối", "range": "18:00 - 23:59", "next_time": "05:00 ngày mai", "next_label": "sáng mai"},
)
MAX_DAILY_CHECKINS = 4


def _slot_key_for_dt(dt: datetime, tz=VN_TZ) -> str:
    aware = dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    hour = aware.astimezone(tz).hour
    if 5 <= hour < 12:
        return "morning"
    if 12 <= hour < 14:
        return "noon"
    if 14 <= hour < 18:
        return "afternoon"
    return "evening"


class PGDashboardRepository:
    """Data-access layer for dashboard overview and emotion check-ins on PostgreSQL."""

    @staticmethod
    def get_today_checkin_quota(db: Session, user_id: str, tz_name: str = "Asia/Ho_Chi_Minh") -> Dict[str, Any]:
        now = _utc_now()
        try:
            tz = ZoneInfo(tz_name)
        except Exception:
            tz = VN_TZ
        today_str = now.astimezone(tz).strftime("%Y-%m-%d")
        current_slot_key = _slot_key_for_dt(now, tz)
        current_slot_meta = next(s for s in DAILY_CHECKIN_SLOTS if s["key"] == current_slot_key)

        today_rows = list(
            db.execute(
                select(PGEmotionCheckin).where(
                    PGEmotionCheckin.user_id == user_id,
                    PGEmotionCheckin.local_day == today_str,
                )
            )
            .scalars()
            .all()
        )
        # Only count regular dashboard check-ins (exclude wellness_checkin internal tags if any, or count all per slot)
        completed_slots: set[str] = set()
        used_today = 0
        for row in today_rows:
            tags = list(row.tags_json or [])
            if "wellness_checkin" in tags:
                continue
            used_today += 1
            tagged_slot = next((t.split("slot:", 1)[1] for t in tags if isinstance(t, str) and t.startswith("slot:")), None)
            slot_k = tagged_slot or _slot_key_for_dt(row.created_at or now, tz)
            completed_slots.add(slot_k)

        reached_daily_max = used_today >= MAX_DAILY_CHECKINS
        already_done_this_slot = current_slot_key in completed_slots
        can_checkin_now = (not reached_daily_max) and (not already_done_this_slot)

        reason_vi = ""
        if reached_daily_max:
            reason_vi = f"Bạn đã hoàn thành đủ {MAX_DAILY_CHECKINS}/{MAX_DAILY_CHECKINS} lần điểm danh cảm xúc hôm nay. Hẹn gặp lại bạn vào sáng mai nhé!"
        elif already_done_this_slot:
            reason_vi = (
                f"Bạn đã điểm danh cảm xúc {current_slot_meta['full_label']} rồi. "
                f"Hãy quay lại vào {current_slot_meta['next_label']} ({current_slot_meta['next_time']}) để tiếp tục ghi nhận nhé!"
            )

        return {
            "local_day": today_str,
            "used_today": used_today,
            "max_per_day": MAX_DAILY_CHECKINS,
            "current_slot": current_slot_key,
            "current_slot_label": current_slot_meta["full_label"],
            "can_checkin_now": can_checkin_now,
            "next_slot_label": current_slot_meta["next_label"],
            "next_slot_time": current_slot_meta["next_time"],
            "reason_vi": reason_vi,
            "slots": [
                {
                    "key": s["key"],
                    "label": s["label"],
                    "range": s["range"],
                    "completed": s["key"] in completed_slots,
                    "is_current": s["key"] == current_slot_key,
                }
                for s in DAILY_CHECKIN_SLOTS
            ],
        }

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
        slot_key = _slot_key_for_dt(now, tz)
        final_tags = list(tags or [])
        if f"slot:{slot_key}" not in final_tags:
            final_tags.append(f"slot:{slot_key}")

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
            tags_json=final_tags,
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

        now = _utc_now()
        cutoff = now - timedelta(days=days)
        prev_cutoff = now - timedelta(days=days * 2)

        # Single query covering both current window & previous window (0 extra DB round-trips)
        window_checkins = list(
            db.execute(
                select(PGEmotionCheckin)
                .where(
                    PGEmotionCheckin.user_id == user_id,
                    PGEmotionCheckin.created_at >= prev_cutoff,
                )
                .order_by(asc(PGEmotionCheckin.created_at))
                .limit(200)
            )
            .scalars()
            .all()
        )

        def _aware_dt(dt: Optional[datetime]) -> datetime:
            if dt is None:
                return now
            return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)

        timeframe_checkins = [c for c in window_checkins if _aware_dt(c.created_at) >= cutoff]
        prev_checkins = [c for c in window_checkins if _aware_dt(c.created_at) < cutoff]

        def _compute_calm_index(rows: List[PGEmotionCheckin]) -> Optional[int]:
            if not rows:
                return None
            avg_mood = sum(max(1, min(5, int(c.mood_score or 3))) for c in rows) / len(rows)
            avg_energy = sum(max(1, min(5, int(c.energy_level or 3))) for c in rows) / len(rows)
            mood_pct = ((avg_mood - 1.0) / 4.0) * 100.0
            energy_pct = ((avg_energy - 1.0) / 4.0) * 100.0
            consistency_pct = min(len(rows) / float(max(1, days)), 1.0) * 100.0
            score = round(0.60 * mood_pct + 0.30 * energy_pct + 0.10 * consistency_pct)
            return max(0, min(100, int(score)))

        weekly_calm_index = _compute_calm_index(timeframe_checkins)
        prev_calm_index = _compute_calm_index(prev_checkins)
        weekly_calm_delta: Optional[int] = (
            weekly_calm_index - prev_calm_index
            if weekly_calm_index is not None and prev_calm_index is not None
            else None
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
            "weekly_calm_index": weekly_calm_index,
            "prev_calm_index": prev_calm_index,
            "weekly_calm_delta": weekly_calm_delta,
            "weekly_checkins_count": len(timeframe_checkins),
            "checkins_count": checkins_count,
            "journals_count": journals_count,
            "last_screening": last_screening_data,
            "mood_trends": mood_trends,
            "emotion_distribution": emotion_distribution,
            "days": days,
        }
