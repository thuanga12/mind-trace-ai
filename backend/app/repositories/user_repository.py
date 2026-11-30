"""PostgreSQL User & Profile Repository (SQLAlchemy 2.0)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Optional

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.encryption import compute_blind_index
from app.models.pg.base import generate_uuid
from app.models.pg.schema import PGUser, PGUserProfile


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class PGUserRepository:
    """Data-access layer for users and user_profiles on PostgreSQL."""

    @staticmethod
    def get_by_id(db: Session, user_id: str) -> Optional[PGUser]:
        stmt = (
            select(PGUser)
            .options(selectinload(PGUser.profile))
            .where(or_(PGUser.id == user_id, PGUser.legacy_mongo_id == user_id))
        )
        return db.execute(stmt).scalar_one_or_none()

    @staticmethod
    def get_by_email(db: Session, email: str) -> Optional[PGUser]:
        normalized = email.strip().lower()
        blind = compute_blind_index(normalized)
        stmt = (
            select(PGUser)
            .options(selectinload(PGUser.profile))
            .where(or_(PGUser.email == normalized, PGUser.email_blind_index == blind))
        )
        return db.execute(stmt).scalar_one_or_none()

    @staticmethod
    def create_user(
        db: Session,
        *,
        email: str,
        hashed_password: str,
        full_name: str,
        role: str = "USER",
    ) -> PGUser:
        normalized_email = email.strip().lower()
        now = _utc_now()
        user_id = generate_uuid()
        user = PGUser(
            id=user_id,
            email=normalized_email,
            email_blind_index=compute_blind_index(normalized_email),
            full_name=full_name.strip(),
            hashed_password=hashed_password,
            role=role,
            is_active=True,
            is_verified=False,
            is_vip=False,
            vip_status="free",
            vip_expires_at=None,
            avatar_url=None,
            created_at=now,
            updated_at=now,
        )
        profile = PGUserProfile(
            id=generate_uuid(),
            user_id=user_id,
            avatar_url=None,
            created_at=now,
            updated_at=now,
        )
        db.add(user)
        db.flush()
        db.add(profile)
        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    def update_profile(
        db: Session,
        user_id: str,
        *,
        full_name: Any = ...,
        birth_date: Any = ...,
        address: Any = ...,
        avatar_url: Any = ...,
    ) -> Optional[PGUser]:
        """Update strictly allow-listed profile fields only.

        Sentinel `...` means field was not provided in request payload.
        """
        user = PGUserRepository.get_by_id(db, user_id)
        if not user:
            return None

        now = _utc_now()
        profile = user.profile
        if profile is None:
            profile = PGUserProfile(
                id=generate_uuid(),
                user_id=user.id,
                created_at=now,
                updated_at=now,
            )
            db.add(profile)
            user.profile = profile

        if full_name is not ... and full_name is not None:
            user.full_name = str(full_name).strip()

        if birth_date is not ...:
            profile.date_of_birth = birth_date

        if address is not ...:
            profile.address = address

        if avatar_url is not ...:
            user.avatar_url = avatar_url
            profile.avatar_url = avatar_url

        user.updated_at = now
        profile.updated_at = now
        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    def remove_avatar(db: Session, user_id: str) -> Optional[PGUser]:
        return PGUserRepository.update_profile(db, user_id, avatar_url=None)

    @staticmethod
    def to_profile_dict(user: PGUser) -> Dict[str, Any]:
        profile = user.profile
        return {
            "_id": user.id,
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "avatar_url": user.avatar_url or (profile.avatar_url if profile else None),
            "birth_date": profile.date_of_birth if profile else None,
            "address": profile.address if profile else None,
            "role": user.role,
            "is_verified": bool(user.is_verified),
            "is_vip": bool(user.is_vip),
            "vip_status": user.vip_status,
            "vip_expires_at": user.vip_expires_at,
            "created_at": user.created_at,
        }
