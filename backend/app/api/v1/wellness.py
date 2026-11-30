"""Adaptive Wellness Plan API v1 Router."""

from __future__ import annotations

from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, MongoUser
from app.services.wellness_library import list_library_dicts
from app.services.wellness_service import AdaptiveWellnessService

router = APIRouter(prefix="/wellness", tags=["Adaptive Wellness Plan"])


class BaselineIn(BaseModel):
    focus_areas: List[str] = Field(default_factory=lambda: ["calm_mind", "daily_rhythm"])
    daily_time_minutes: int = Field(default=10, ge=3, le=60)
    preferred_pace: Literal["ultra_gentle", "gentle", "moderate"] = "gentle"
    personal_note: Optional[str] = Field(default=None, max_length=500)


class DailyCheckinIn(BaseModel):
    mood_score: int = Field(..., ge=1, le=5)
    mood_label: str = Field(..., min_length=1, max_length=64)
    energy_level: int = Field(..., ge=1, le=5)
    available_minutes: int = Field(default=10, ge=2, le=60)
    note: Optional[str] = Field(default=None, max_length=500)
    wants_adjustment: bool = True


class ResolveAdjustmentIn(BaseModel):
    action: Literal["apply", "swap", "keep_current"]
    swap_activity_id: Optional[str] = None
    replace_index: int = Field(default=0, ge=0, le=5)


class ActivityFeedbackIn(BaseModel):
    outcome: Literal["completed", "swapped", "skipped", "paused"]
    fit_rating: Optional[Literal["helpful", "too_hard", "not_relevant", "neutral"]] = None
    reflection_note: Optional[str] = Field(default=None, max_length=500)
    swap_activity_id: Optional[str] = None


class ReviewProposalIn(BaseModel):
    focus_areas: Optional[List[str]] = None


@router.get("/plan")
def get_wellness_plan(
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AdaptiveWellnessService.get_full_overview(db, current_user.id)


@router.get("/library")
def get_activity_library(current_user: MongoUser = Depends(get_current_user)):
    return {"items": list_library_dicts()}


@router.post("/baseline")
def upsert_baseline_plan(
    payload: BaselineIn,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AdaptiveWellnessService.create_or_update_baseline(
        db,
        current_user.id,
        focus_areas=payload.focus_areas,
        daily_time_minutes=payload.daily_time_minutes,
        preferred_pace=payload.preferred_pace,
        personal_note=payload.personal_note,
    )


@router.post("/daily/checkin")
async def daily_checkin(
    payload: DailyCheckinIn,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await AdaptiveWellnessService.checkin_and_propose_daily(
        db,
        current_user.id,
        mood_score=payload.mood_score,
        mood_label=payload.mood_label,
        energy_level=payload.energy_level,
        available_minutes=payload.available_minutes,
        note=payload.note,
        wants_adjustment=payload.wants_adjustment,
    )


@router.post("/adjustments/{adjustment_id}/resolve")
def resolve_adjustment(
    adjustment_id: str,
    payload: ResolveAdjustmentIn,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    res = AdaptiveWellnessService.resolve_adjustment(
        db,
        current_user.id,
        adjustment_id,
        action=payload.action,
        swap_activity_id=payload.swap_activity_id,
        replace_index=payload.replace_index,
    )
    if res is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy đề xuất điều chỉnh này cho tài khoản của bạn.",
        )
    return res


@router.post("/daily/activities/{activity_id}/feedback")
def record_activity_feedback(
    activity_id: str,
    payload: ActivityFeedbackIn,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AdaptiveWellnessService.record_activity_feedback(
        db,
        current_user.id,
        activity_id,
        outcome=payload.outcome,
        fit_rating=payload.fit_rating,
        reflection_note=payload.reflection_note,
        swap_activity_id=payload.swap_activity_id,
    )


@router.post("/daily/low-energy")
def activate_low_energy_mode(
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AdaptiveWellnessService.activate_low_energy_day(db, current_user.id)


@router.post("/pause")
def pause_wellness_plan(
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AdaptiveWellnessService.set_pause_state(db, current_user.id, paused=True)


@router.post("/resume")
def resume_wellness_plan(
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AdaptiveWellnessService.set_pause_state(db, current_user.id, paused=False)


@router.get("/reviews/weekly")
def get_weekly_review(
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AdaptiveWellnessService.get_weekly_review(db, current_user.id)


@router.post("/reviews/weekly/propose")
def propose_weekly_review(
    payload: ReviewProposalIn,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AdaptiveWellnessService.propose_weekly_adjustment(
        db, current_user.id, focus_areas=payload.focus_areas
    )


@router.get("/reviews/monthly")
def get_monthly_review(
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AdaptiveWellnessService.get_monthly_review(db, current_user.id)


@router.post("/reviews/monthly/propose")
def propose_monthly_review(
    payload: ReviewProposalIn,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AdaptiveWellnessService.propose_monthly_adjustment(
        db, current_user.id, focus_areas=payload.focus_areas
    )


@router.get("/versions")
def list_plan_versions(
    limit: int = Query(20, ge=1, le=50),
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return {"items": AdaptiveWellnessService.list_versions(db, current_user.id, limit=limit)}
