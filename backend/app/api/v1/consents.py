"""Router quản lý quyền riêng tư, Consent & Xuất dữ liệu cá nhân — ported from Project B."""

from datetime import datetime, timezone
from typing import Dict, Optional

from fastapi import APIRouter, Depends
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, MongoUser
from app.models.pg.base import generate_uuid
from app.models.pg.schema import PGExpertConsent, PGUserConsent

router = APIRouter(prefix="/me", tags=["Privacy & Consents"])

CONSENT_TYPES = ("service", "analytics", "ai_sharing")


class ConsentsUpdateIn(BaseModel):
    service: Optional[bool] = None
    analytics: Optional[bool] = None
    ai_sharing: Optional[bool] = None
    policy_version: str = "2026-11-01"


def _get_consents_map(db: Session, user_id: str) -> Dict[str, bool]:
    rows = db.execute(select(PGUserConsent).where(PGUserConsent.user_id == user_id)).scalars().all()
    by_type = {r.consent_type: bool(r.accepted) for r in rows}
    return {
        "service": by_type.get("service", True),
        "analytics": by_type.get("analytics", True),
        "ai_sharing": by_type.get("ai_sharing", True),
    }


@router.get("/consents")
def get_my_consents(
    db: Session = Depends(get_db),
    current_user: MongoUser = Depends(get_current_user),
):
    return _get_consents_map(db, current_user.id)


@router.put("/consents")
def update_my_consents(
    payload: ConsentsUpdateIn,
    db: Session = Depends(get_db),
    current_user: MongoUser = Depends(get_current_user),
):
    now = datetime.now(timezone.utc)
    for ctype in CONSENT_TYPES:
        val = getattr(payload, ctype)
        if val is None:
            continue
        existing = db.execute(
            select(PGUserConsent).where(
                PGUserConsent.user_id == current_user.id,
                PGUserConsent.consent_type == ctype,
            )
        ).scalar_one_or_none()
        if existing:
            existing.accepted = bool(val)
            existing.policy_version = payload.policy_version
            existing.updated_at = now
        else:
            db.add(
                PGUserConsent(
                    id=generate_uuid(),
                    user_id=current_user.id,
                    consent_type=ctype,
                    accepted=bool(val),
                    policy_version=payload.policy_version,
                    created_at=now,
                    updated_at=now,
                )
            )
    db.commit()
    return _get_consents_map(db, current_user.id)


@router.get("/export")
def export_my_data(
    db: Session = Depends(get_db),
    current_user: MongoUser = Depends(get_current_user),
):
    """Xuất dữ liệu cá nhân dạng JSON (không chứa password hash hay dữ liệu nhạy cảm của người khác)."""
    payload = {
        "user": {
            "id": str(current_user.id),
            "email": current_user.email,
            "full_name": current_user.full_name,
            "role": current_user.role,
        },
        "consents": _get_consents_map(db, current_user.id),
    }
    return JSONResponse(
        content=jsonable_encoder(payload),
        headers={"Content-Disposition": 'attachment; filename="mindtrace-export.json"'},
    )


@router.post("/expert-consents/{professional_id}")
def grant_expert_consent(
    professional_id: str,
    db: Session = Depends(get_db),
    current_user: MongoUser = Depends(get_current_user),
):
    existing = db.execute(
        select(PGExpertConsent).where(
            PGExpertConsent.user_id == current_user.id,
            PGExpertConsent.professional_id == professional_id,
            PGExpertConsent.revoked_at.is_(None),
        )
    ).scalar_one_or_none()
    if not existing:
        db.add(
            PGExpertConsent(
                id=generate_uuid(),
                user_id=current_user.id,
                professional_id=professional_id,
                granted_at=datetime.now(timezone.utc),
            )
        )
        db.commit()
    return {"professional_id": professional_id, "granted": True}


@router.delete("/expert-consents/{professional_id}")
def revoke_expert_consent(
    professional_id: str,
    db: Session = Depends(get_db),
    current_user: MongoUser = Depends(get_current_user),
):
    active = db.execute(
        select(PGExpertConsent).where(
            PGExpertConsent.user_id == current_user.id,
            PGExpertConsent.professional_id == professional_id,
            PGExpertConsent.revoked_at.is_(None),
        )
    ).scalar_one_or_none()
    if active:
        active.revoked_at = datetime.now(timezone.utc)
        db.commit()
    return {"professional_id": professional_id, "granted": False}
