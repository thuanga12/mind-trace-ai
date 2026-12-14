"""PostgreSQL Journal Repository (SQLAlchemy 2.0 + Fernet field encryption)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session

from app.core.encryption import decrypt_field, encrypt_field
from app.models.pg.base import generate_uuid
from app.models.pg.schema import PGJournalEntry


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class PGJournalRepository:
    """Data-access layer for journal_entries on PostgreSQL with Fernet content encryption."""

    @staticmethod
    def to_dict(row: PGJournalEntry) -> Dict[str, Any]:
        return {
            "_id": row.id,
            "id": row.id,
            "user_id": row.user_id,
            "title": row.title,
            "content": decrypt_field(row.content) or "",
            "mood_score": row.mood_score,
            "mood_tag": row.mood_tag,
            "tags": list(row.tags_json or []),
            "is_private": bool(row.is_private),
            "created_at": row.created_at,
            "updated_at": row.updated_at,
        }

    @staticmethod
    def list_for_user(
        db: Session,
        user_id: str,
        *,
        search: Optional[str] = None,
        skip: int = 0,
        limit: int = 20,
    ) -> List[Dict[str, Any]]:
        stmt = (
            select(PGJournalEntry)
            .where(PGJournalEntry.user_id == user_id)
            .order_by(desc(PGJournalEntry.created_at))
        )
        rows = db.execute(stmt).scalars().all()
        docs = [PGJournalRepository.to_dict(r) for r in rows]

        if search and search.strip():
            needle = search.strip().lower()
            filtered = []
            for d in docs:
                tags_joined = " ".join(str(t) for t in (d.get("tags") or [])).lower()
                if (
                    needle in (d.get("title") or "").lower()
                    or needle in (d.get("content") or "").lower()
                    or needle in tags_joined
                ):
                    filtered.append(d)
            docs = filtered

        return docs[skip : skip + limit]

    @staticmethod
    def create(
        db: Session,
        *,
        user_id: str,
        title: str,
        content: str,
        mood_score: int = 3,
        mood_tag: str = "Bình thường",
        tags: Optional[List[str]] = None,
        is_private: bool = True,
    ) -> Dict[str, Any]:
        now = _utc_now()
        row = PGJournalEntry(
            id=generate_uuid(),
            user_id=user_id,
            title=title.strip(),
            content=encrypt_field(content.strip()) or "",
            mood_score=mood_score,
            mood_tag=mood_tag.strip(),
            tags_json=list(tags or []),
            is_private=bool(is_private),
            created_at=now,
            updated_at=now,
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return PGJournalRepository.to_dict(row)

    @staticmethod
    def update(
        db: Session,
        *,
        journal_id: str,
        user_id: str,
        title: Optional[str] = None,
        content: Optional[str] = None,
        mood_score: Optional[int] = None,
        mood_tag: Optional[str] = None,
        tags: Optional[List[str]] = None,
    ) -> Optional[Dict[str, Any]]:
        stmt = select(PGJournalEntry).where(
            PGJournalEntry.user_id == user_id,
            or_(PGJournalEntry.id == journal_id, PGJournalEntry.legacy_mongo_id == journal_id),
        )
        row = db.execute(stmt).scalar_one_or_none()
        if not row:
            return None

        if title is not None:
            row.title = title.strip()
        if content is not None:
            row.content = encrypt_field(content.strip()) or ""
        if mood_score is not None:
            row.mood_score = mood_score
        if mood_tag is not None:
            row.mood_tag = mood_tag.strip()
        if tags is not None:
            row.tags_json = list(tags)
        row.updated_at = _utc_now()

        db.commit()
        db.refresh(row)
        return PGJournalRepository.to_dict(row)

    @staticmethod
    def delete(db: Session, *, journal_id: str, user_id: str) -> bool:
        stmt = select(PGJournalEntry).where(
            PGJournalEntry.user_id == user_id,
            or_(PGJournalEntry.id == journal_id, PGJournalEntry.legacy_mongo_id == journal_id),
        )
        row = db.execute(stmt).scalar_one_or_none()
        if not row:
            return False
        db.delete(row)
        db.commit()
        return True
