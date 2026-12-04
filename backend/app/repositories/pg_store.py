"""PostgreSQL SQLAlchemy 2.0 Table-Backed Store for Mind Trace AI.

Maps all 25 backend collections directly to their normalized PostgreSQL tables
in `app.models.pg.schema` (plus `pg_collection_extras` JSONB for dynamic/auxiliary fields),
applying Fernet encryption to `journal_entries.content` and `ai_messages.content`
and HMAC blind-indexing to `users.email_blind_index`.

Allows all 16 FastAPI v1 routers to run 100% on PostgreSQL with zero MongoDB dependency
while preserving the exact flat-JSON API contract expected by the Next.js frontend.
"""

from __future__ import annotations

import asyncio
import copy
import re
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, Iterable, List, Optional, Tuple, Type
from zoneinfo import ZoneInfo

from bson import ObjectId
from pymongo.errors import DuplicateKeyError
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core.encryption import compute_blind_index, decrypt_field, encrypt_field
from app.models.pg.base import PGBase, generate_uuid
from app.models.pg.schema import (
    PGAIAnalysis,
    PGAIChatUsage,
    PGAIConversation,
    PGAIMessage,
    PGAppointment,
    PGAuditLog,
    PGCollectionExtra,
    PGCommunityPost,
    PGCommunityReport,
    PGConsultationConversation,
    PGConsultationMessage,
    PGDirectMessage,
    PGEmotionCheckin,
    PGFriendship,
    PGJournalEntry,
    PGNotification,
    PGNumerologyRecord,
    PGProfessional,
    PGProfessionalClientNote,
    PGProviderReport,
    PGResearchSample,
    PGScreeningResult,
    PGTarotDailyUsage,
    PGTarotReading,
    PGUser,
    PGUserProfile,
    PGVipOrder,
)

try:
    VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
except Exception:
    VN_TZ = timezone(timedelta(hours=7))


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _norm_dt(val: Any) -> Optional[datetime]:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val if val.tzinfo is not None else val.replace(tzinfo=timezone.utc)
    if isinstance(val, str):
        try:
            dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
            return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            return None
    return None


def _to_comparable(val: Any) -> Any:
    if isinstance(val, ObjectId):
        return str(val)
    if isinstance(val, datetime):
        return val.replace(tzinfo=None) if val.tzinfo is not None else val
    return val


def _json_safe(val: Any) -> Any:
    if isinstance(val, ObjectId):
        return str(val)
    if isinstance(val, datetime):
        return val.isoformat()
    if isinstance(val, dict):
        return {str(k): _json_safe(v) for k, v in val.items()}
    if isinstance(val, (list, tuple)):
        return [_json_safe(v) for v in val]
    return val


def _get_nested(doc: Dict[str, Any], path: str) -> Tuple[bool, Any]:
    cur: Any = doc
    for part in path.split("."):
        if isinstance(cur, dict) and part in cur:
            cur = cur[part]
        else:
            return False, None
    return True, cur


def _set_nested(doc: Dict[str, Any], path: str, value: Any) -> None:
    parts = path.split(".")
    cur = doc
    for part in parts[:-1]:
        if part not in cur or not isinstance(cur[part], dict):
            cur[part] = {}
        cur = cur[part]
    cur[parts[-1]] = value


def _match_condition(val: Any, exists: bool, cond: Any) -> bool:
    if isinstance(cond, dict) and any(str(k).startswith("$") for k in cond.keys()):
        for op, target in cond.items():
            if op == "$eq":
                if _to_comparable(val) != _to_comparable(target):
                    return False
            elif op == "$ne":
                if _to_comparable(val) == _to_comparable(target):
                    return False
            elif op == "$in":
                targets = [_to_comparable(t) for t in (target or [])]
                if isinstance(val, list):
                    if not any(_to_comparable(item) in targets for item in val):
                        return False
                elif _to_comparable(val) not in targets:
                    return False
            elif op == "$nin":
                targets = [_to_comparable(t) for t in (target or [])]
                if isinstance(val, list):
                    if any(_to_comparable(item) in targets for item in val):
                        return False
                elif _to_comparable(val) in targets:
                    return False
            elif op in {"$gt", "$gte", "$lt", "$lte"}:
                if val is None or target is None:
                    return False
                lv = _to_comparable(val)
                rv = _to_comparable(target)
                try:
                    if op == "$gt" and not (lv > rv):
                        return False
                    if op == "$gte" and not (lv >= rv):
                        return False
                    if op == "$lt" and not (lv < rv):
                        return False
                    if op == "$lte" and not (lv <= rv):
                        return False
                except TypeError:
                    return False
            elif op == "$regex":
                opts = str(cond.get("$options") or "")
                flags = re.IGNORECASE if "i" in opts else 0
                pattern = re.compile(str(target), flags)
                if isinstance(val, list):
                    if not any(pattern.search(str(item)) for item in val):
                        return False
                elif val is None or not pattern.search(str(val)):
                    return False
            elif op == "$options":
                continue
            elif op == "$exists":
                if bool(target) != exists:
                    return False
        return True

    # Direct equality (with list membership semantics like MongoDB)
    comp_target = _to_comparable(cond)
    if isinstance(val, list) and not isinstance(cond, list):
        return any(_to_comparable(item) == comp_target for item in val)
    return _to_comparable(val) == comp_target


def _matches_filter(doc: Dict[str, Any], query: Optional[Dict[str, Any]]) -> bool:
    if not query:
        return True
    for key, cond in query.items():
        if key == "$or":
            if not any(_matches_filter(doc, sub) for sub in (cond or [])):
                return False
        elif key == "$and":
            if not all(_matches_filter(doc, sub) for sub in (cond or [])):
                return False
        else:
            exists, val = _get_nested(doc, key)
            if not _match_condition(val, exists, cond):
                return False
    return True


def _apply_update(doc: Dict[str, Any], update: Dict[str, Any], *, is_insert: bool = False) -> Dict[str, Any]:
    out = copy.deepcopy(doc)
    if "$set" in update:
        for k, v in update["$set"].items():
            _set_nested(out, k, v)
    if is_insert and "$setOnInsert" in update:
        for k, v in update["$setOnInsert"].items():
            _set_nested(out, k, v)
    if "$inc" in update:
        for k, delta in update["$inc"].items():
            _, cur = _get_nested(out, k)
            _set_nested(out, k, (cur or 0) + delta)
    if "$push" in update:
        for k, val in update["$push"].items():
            _, cur = _get_nested(out, k)
            arr = list(cur) if isinstance(cur, list) else []
            if isinstance(val, dict) and "$each" in val:
                arr.extend(val["$each"])
            else:
                arr.append(val)
            _set_nested(out, k, arr)
    if "$addToSet" in update:
        for k, val in update["$addToSet"].items():
            _, cur = _get_nested(out, k)
            arr = list(cur) if isinstance(cur, list) else []
            items = val["$each"] if isinstance(val, dict) and "$each" in val else [val]
            for item in items:
                if item not in arr:
                    arr.append(item)
            _set_nested(out, k, arr)
    if "$pull" in update:
        for k, val in update["$pull"].items():
            _, cur = _get_nested(out, k)
            if isinstance(cur, list):
                if isinstance(val, dict):
                    arr = [item for item in cur if not (isinstance(item, dict) and _matches_filter(item, val))]
                else:
                    arr = [item for item in cur if _to_comparable(item) != _to_comparable(val)]
                _set_nested(out, k, arr)
    return out


# ============================================================
# Table Mapper Definitions (Normalized PostgreSQL Tables)
# ============================================================

@dataclass(frozen=True)
class CollectionSpec:
    model: Optional[Type[PGBase]]
    # field_map: dict_key -> column_name
    field_map: Dict[str, str]
    encrypted_fields: Tuple[str, ...] = ()
    defaults: Tuple[Tuple[str, Any], ...] = ()
    # Special status normalization or alias handling
    aliases: Tuple[Tuple[str, str], ...] = ()  # (doc_key, canonical_doc_key)


COLLECTION_SPECS: Dict[str, CollectionSpec] = {
    "users": CollectionSpec(
        model=PGUser,
        field_map={
            "_id": "id",
            "email": "email",
            "full_name": "full_name",
            "hashed_password": "hashed_password",
            "role": "role",
            "is_active": "is_active",
            "is_verified": "is_verified",
            "is_vip": "is_vip",
            "vip_status": "vip_status",
            "vip_expires_at": "vip_expires_at",
            "avatar_url": "avatar_url",
            "created_at": "created_at",
            "updated_at": "updated_at",
        },
        aliases=(("password_hash", "hashed_password"),),
    ),
    "professionals": CollectionSpec(
        model=PGProfessional,
        field_map={
            "_id": "id",
            "user_id": "user_id",
            "full_name": "full_name",
            "title": "title",
            "provider_type": "provider_type",
            "specialty": "specialty",
            "hospital": "hospital",
            "bio": "bio",
            "hourly_rate": "hourly_rate",
            "consultation_fee": "consultation_fee",
            "session_duration_minutes": "session_duration_minutes",
            "specializations": "specializations",
            "available_slots": "available_slots",
            "experience_years": "experience_years",
            "rating": "rating",
            "reviews_count": "reviews_count",
            "avatar_url": "avatar_url",
            "is_verified": "is_verified",
            "moderation_status": "moderation_status",
            "moderation_reason": "moderation_reason",
            "is_hidden": "is_hidden",
            "is_demonstration_data": "is_demonstration_data",
            "created_at": "created_at",
            "updated_at": "updated_at",
        },
        aliases=(("name", "full_name"),),
    ),
    "appointments": CollectionSpec(
        model=PGAppointment,
        field_map={
            "_id": "id",
            "user_id": "user_id",
            "professional_id": "professional_id",
            "scheduled_time": "scheduled_time",
            "scheduled_at": "scheduled_at",
            "format": "format",
            "service_category": "service_category",
            "service_type": "service_type",
            "status": "status",
            "notes": "notes",
            "is_demonstration_data": "is_demonstration_data",
            "created_at": "created_at",
            "updated_at": "updated_at",
        },
    ),
    "provider_reports": CollectionSpec(
        model=PGProviderReport,
        field_map={
            "_id": "id",
            "provider_id": "provider_id",
            "reporter_user_id": "reporter_user_id",
            "reason_code": "reason_code",
            "description": "description",
            "status": "status",
            "admin_note": "admin_note",
            "resolved_by": "resolved_by",
            "resolved_at": "resolved_at",
            "created_at": "created_at",
            "updated_at": "updated_at",
        },
    ),
    "consultation_conversations": CollectionSpec(
        model=PGConsultationConversation,
        field_map={
            "_id": "id",
            "user_id": "user_id",
            "professional_id": "professional_id",
            "last_message_at": "last_message_at",
            "created_at": "created_at",
            "updated_at": "updated_at",
        },
    ),
    "consultation_messages": CollectionSpec(
        model=PGConsultationMessage,
        field_map={
            "_id": "id",
            "conversation_id": "conversation_id",
            "sender_id": "sender_id",
            "sender_role": "sender_role",
            "sender_name": "sender_name",
            "content": "content",
            "is_read": "is_read",
            "read_at": "read_at",
            "created_at": "created_at",
        },
    ),
    "consultation_notes": CollectionSpec(
        model=PGProfessionalClientNote,
        field_map={
            "_id": "id",
            "professional_id": "professional_id",
            "client_id": "client_user_id",
            "note": "note",
            "created_at": "created_at",
        },
    ),
    "friendships": CollectionSpec(
        model=PGFriendship,
        field_map={
            "_id": "id",
            "pair_key": "pair_key",
            "requester_id": "requester_id",
            "addressee_id": "addressee_id",
            "status": "status",
            "created_at": "created_at",
            "updated_at": "updated_at",
        },
    ),
    "direct_messages": CollectionSpec(
        model=PGDirectMessage,
        field_map={
            "_id": "id",
            "pair_key": "pair_key",
            "sender_id": "sender_id",
            "recipient_id": "receiver_id",
            "content": "content",
            "is_read": "is_read",
            "created_at": "created_at",
        },
        aliases=(("receiver_id", "recipient_id"),),
    ),
    "ai_conversations": CollectionSpec(
        model=PGAIConversation,
        field_map={
            "_id": "id",
            "user_id": "user_id",
            "title": "title",
            "message_count": "message_count",
            "created_at": "created_at",
            "updated_at": "updated_at",
        },
    ),
    "ai_messages": CollectionSpec(
        model=PGAIMessage,
        field_map={
            "_id": "id",
            "conversation_id": "conversation_id",
            "user_id": "user_id",
            "role": "role",
            "content": "content",
            "is_crisis_signal": "is_crisis_signal",
            "model": "model",
            "created_at": "created_at",
        },
        encrypted_fields=("content",),
    ),
    "ai_chat_usage": CollectionSpec(
        model=PGAIChatUsage,
        field_map={
            "_id": "id",
            "user_id": "user_id",
            "created_at": "created_at",
        },
    ),
    "ai_analyses": CollectionSpec(
        model=PGAIAnalysis,
        field_map={
            "_id": "id",
            "user_id": "user_id",
            "source_type": "source_type",
            "input_text": "input_text",
            "input_text_hash": "input_text_hash",
            "sentiment": "sentiment",
            "emotions": "emotions_json",
            "topics": "topics_json",
            "stress_signals": "stress_signals_json",
            "summary": "summary",
            "supportive_response": "supportive_response",
            "disclaimer": "disclaimer",
            "is_mock": "is_mock",
            "created_at": "created_at",
        },
    ),
    "screening_results": CollectionSpec(
        model=PGScreeningResult,
        field_map={
            "_id": "id",
            "user_id": "user_id",
            "questionnaire_code": "questionnaire_code",
            "questionnaire_version": "questionnaire_version",
            "scoring_version": "scoring_version",
            "recall_period": "recall_period",
            "completion_status": "completion_status",
            "score": "score",
            "max_score": "max_score",
            "raw_score": "raw_score",
            "converted_score": "converted_score",
            "severity_level": "severity_level",
            "severity_label_vi": "severity_label_vi",
            "interpretation_vi": "interpretation_vi",
            "recommendations": "recommendations_json",
            "answers": "answers_json",
            "is_crisis_signal": "is_crisis_signal",
            "is_draft_instrument": "is_draft_instrument",
            "session_id": "session_id",
            "created_at": "created_at",
        },
    ),
    "research_text_samples": CollectionSpec(
        model=PGResearchSample,
        field_map={
            "_id": "id",
            "participant_code": "participant_code",
            "screening_result_id": "screening_result_id",
            "questionnaire_code": "questionnaire_code",
            "raw_score": "raw_score",
            "converted_score": "converted_score",
            "reflection_text": "reflection_text",
            "created_at": "created_at",
        },
        aliases=(("text", "reflection_text"),),
    ),
    "emotion_checkins": CollectionSpec(
        model=PGEmotionCheckin,
        field_map={
            "_id": "id",
            "user_id": "user_id",
            "mood_score": "mood_score",
            "mood_label": "mood_label",
            "energy_level": "energy_level",
            "stress_level": "stress_level",
            "tz_name": "tz_name",
            "local_day": "local_day",
            "tz_source": "tz_source",
            "note": "note",
            "tags": "tags_json",
            "created_at": "created_at",
        },
    ),
    "journals": CollectionSpec(
        model=PGJournalEntry,
        field_map={
            "_id": "id",
            "user_id": "user_id",
            "title": "title",
            "content": "content",
            "mood_score": "mood_score",
            "mood_tag": "mood_tag",
            "tags": "tags_json",
            "is_private": "is_private",
            "created_at": "created_at",
            "updated_at": "updated_at",
        },
        encrypted_fields=("content",),
    ),
    "community_posts": CollectionSpec(
        model=PGCommunityPost,
        field_map={
            "_id": "id",
            "author_id": "author_id",
            "author_name": "author_name",
            "title": "title",
            "content": "content",
            "category": "category",
            "tags": "tags_json",
            "images": "images_json",
            "is_anonymous": "is_anonymous",
            "likes_count": "likes_count",
            "comments_count": "comments_count",
            "moderation_status": "moderation_status",
            "is_hidden": "is_hidden",
            "moderated_by": "moderated_by",
            "moderated_at": "moderated_at",
            "rejected_reason": "rejected_reason",
            "created_at": "created_at",
            "updated_at": "updated_at",
        },
    ),
    "community_reports": CollectionSpec(
        model=PGCommunityReport,
        field_map={
            "_id": "id",
            "post_id": "post_id",
            "reporter_id": "reporter_id",
            "reason": "reason",
            "details": "details",
            "status": "status",
            "created_at": "created_at",
        },
    ),
    "notifications": CollectionSpec(
        model=PGNotification,
        field_map={
            "_id": "id",
            "user_id": "user_id",
            "title": "title",
            "message": "message",
            "type": "notification_type",
            "link": "link",
            "is_read": "is_read",
            "created_at": "created_at",
        },
        aliases=(("notification_type", "type"),),
    ),
    "vip_orders": CollectionSpec(
        model=PGVipOrder,
        field_map={
            "_id": "id",
            "order_code": "order_code",
            "user_id": "user_id",
            "plan_code": "plan_code",
            "plan_name": "plan_name",
            "amount": "amount",
            "currency": "currency",
            "status": "status",
            "payment_mode": "payment_mode",
            "is_demo_price": "is_demo_price",
            "paid_at": "paid_at",
            "created_at": "created_at",
        },
    ),
    "tarot_readings": CollectionSpec(
        model=PGTarotReading,
        field_map={
            "_id": "id",
            "user_id": "user_id",
            "reading_type": "reading_type",
            "question": "question",
            "cards_drawn": "cards_drawn_json",
            "reflection_guidance": "reflection_guidance",
            "disclaimer": "disclaimer",
            "created_at": "created_at",
        },
    ),
    "guest_tarot_usage": CollectionSpec(
        model=PGTarotDailyUsage,
        field_map={
            "_id": "id",
            "session_id": "subject_key",
            "date_vn": "local_day",
            "draws_used": "draws_used",
            "updated_at": "updated_at",
        },
    ),
    "numerology_records": CollectionSpec(
        model=PGNumerologyRecord,
        field_map={
            "_id": "id",
            "user_id": "user_id",
            "full_name": "full_name",
            "birth_date": "birth_date",
            "life_path_number": "life_path_number",
            "result": "result_json",
            "created_at": "created_at",
        },
    ),
    "audit_logs": CollectionSpec(
        model=PGAuditLog,
        field_map={
            "_id": "id",
            "admin_id": "admin_id",
            "admin_email": "admin_email",
            "user_id": "user_id",
            "action": "action",
            "target_type": "target_type",
            "target_id": "target_id",
            "reason": "reason",
            "metadata": "metadata_json",
            "ip_address": "ip_address",
            "created_at": "created_at",
        },
    ),
    # Auxiliary collections stored cleanly in pg_collection_extras JSONB
    "community_media_uploads": CollectionSpec(model=None, field_map={"_id": "id"}),
}


# ============================================================
# Result & Cursor Wrappers
# ============================================================

@dataclass
class PGInsertOneResult:
    inserted_id: str


@dataclass
class PGUpdateResult:
    matched_count: int
    modified_count: int
    upserted_id: Optional[str] = None


@dataclass
class PGDeleteResult:
    deleted_count: int


class PGAsyncCursor:
    def __init__(self, loader: Callable[[], List[Dict[str, Any]]]):
        self._loader = loader
        self._sorts: List[Tuple[str, int]] = []
        self._skip: int = 0
        self._limit: Optional[int] = None
        self._cache: Optional[List[Dict[str, Any]]] = None

    def sort(self, key_or_list: Any, direction: int = 1) -> "PGAsyncCursor":
        if isinstance(key_or_list, list):
            for k, d in key_or_list:
                self._sorts.append((str(k), int(d)))
        else:
            self._sorts.append((str(key_or_list), int(direction)))
        return self

    def skip(self, n: int) -> "PGAsyncCursor":
        self._skip = max(0, int(n))
        return self

    def limit(self, n: int) -> "PGAsyncCursor":
        self._limit = int(n) if n is not None and n > 0 else None
        return self

    def _materialize(self) -> List[Dict[str, Any]]:
        if self._cache is not None:
            return self._cache
        docs = self._loader()
        for key, direction in reversed(self._sorts):
            reverse = direction < 0
            docs.sort(
                key=lambda d: (
                    _get_nested(d, key)[1] is None,
                    _to_comparable(_get_nested(d, key)[1]) if _get_nested(d, key)[1] is not None else "",
                ),
                reverse=reverse,
            )
        if self._skip:
            docs = docs[self._skip :]
        if self._limit is not None:
            docs = docs[: self._limit]
        self._cache = docs
        return docs

    async def to_list(self, length: Optional[int] = None) -> List[Dict[str, Any]]:
        docs = await asyncio.to_thread(self._materialize)
        if length is not None and length >= 0:
            return docs[:length]
        return docs

    def __aiter__(self):
        self._iter_items = iter(self._materialize())
        return self

    async def __anext__(self):
        try:
            return next(self._iter_items)
        except StopIteration:
            raise StopAsyncIteration


# ============================================================
# Table-Backed Collection Adapter
# ============================================================

# Strictly limit shared in-memory caching to PUBLIC non-sensitive directory data only.
# NEVER cache private user health data, journals, AI chat, screenings, notifications, or messages.
PUBLIC_CACHEABLE_COLLECTIONS = {"professionals"}


class PGCollectionAdapter:
    def __init__(self, name: str, session_factory: sessionmaker):
        self.name = name
        self._session_factory = session_factory
        self._spec = COLLECTION_SPECS.get(name, CollectionSpec(model=None, field_map={"_id": "id"}))
        self._has_extras: Optional[bool] = None
        self._cache_docs: Optional[List[Dict[str, Any]]] = None
        self._cache_ts: float = 0.0
        # Short read cache ONLY for public non-sensitive collections on remote PostgreSQL
        bind_url = str(getattr(getattr(session_factory, "kw", {}).get("bind"), "url", ""))
        is_remote_pg = bind_url.startswith("postgres")
        self._cache_ttl: float = 10.0 if (is_remote_pg and name in PUBLIC_CACHEABLE_COLLECTIONS) else 0.0

    def _invalidate_cache(self) -> None:
        self._cache_docs = None
        self._cache_ts = 0.0

    def _row_to_doc(self, row: Any, extra: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        doc: Dict[str, Any] = copy.deepcopy(extra) if extra else {}
        if self._spec.model is None:
            return doc

        for doc_key, col_name in self._spec.field_map.items():
            val = getattr(row, col_name, None)
            if doc_key in self._spec.encrypted_fields and isinstance(val, str):
                val = decrypt_field(val)
            elif isinstance(val, datetime) and val.tzinfo is None:
                val = val.replace(tzinfo=timezone.utc)
            doc[doc_key] = val

        # Preserve aliases so readers checking either name work seamlessly
        for alias_key, canonical_key in self._spec.aliases:
            if canonical_key in doc and alias_key not in doc:
                doc[alias_key] = doc[canonical_key]

        if self.name == "community_posts" and "status" not in doc and "moderation_status" in doc:
            doc["status"] = doc["moderation_status"]
        if self.name == "professionals" and "id" not in doc and "_id" in doc:
            doc["id"] = doc["_id"]
        return doc

    def _doc_to_row_and_extra(self, doc: Dict[str, Any]) -> Tuple[str, Dict[str, Any], Dict[str, Any]]:
        work = copy.deepcopy(doc)
        raw_id = work.get("_id") or work.get("id")
        doc_id = str(raw_id) if raw_id else generate_uuid()
        work["_id"] = doc_id

        # Normalize aliases into canonical fields before mapping to columns
        for alias_key, canonical_key in self._spec.aliases:
            if alias_key in work and canonical_key not in work:
                work[canonical_key] = work[alias_key]

        if self.name == "community_posts":
            raw_mod = work.get("moderation_status") or work.get("status") or "PENDING"
            mod_norm = str(raw_mod).strip().upper()
            if mod_norm not in {"PENDING", "APPROVED", "REJECTED"}:
                mod_norm = "PENDING"
            work["moderation_status"] = mod_norm
            work.setdefault("status", mod_norm)

        if self._spec.model is None:
            return doc_id, {}, _json_safe(work)

        col_values: Dict[str, Any] = {}
        extra: Dict[str, Any] = {}
        mapped_keys = set(self._spec.field_map.keys())
        now = _utc_now()

        for doc_key, col_name in self._spec.field_map.items():
            if doc_key in work:
                val = work[doc_key]
                if doc_key in self._spec.encrypted_fields and val is not None:
                    val = encrypt_field(str(val))
                elif col_name.endswith("_at") and val is not None:
                    val = _norm_dt(val) or now
                elif col_name == "id":
                    val = doc_id
                col_values[col_name] = val

        # Ensure required defaults for NOT NULL columns
        col_values.setdefault("id", doc_id)
        model_cols = {c.name: c for c in self._spec.model.__table__.columns}
        if "created_at" in model_cols and col_values.get("created_at") is None:
            col_values["created_at"] = now
        if "updated_at" in model_cols and col_values.get("updated_at") is None:
            col_values["updated_at"] = now

        if self.name == "users":
            email = str(col_values.get("email") or "").strip().lower()
            col_values["email"] = email
            col_values["email_blind_index"] = compute_blind_index(email) if email else None
            col_values.setdefault("full_name", "Mind Trace User")
            col_values.setdefault("hashed_password", "")
            col_values.setdefault("role", "USER")
        elif self.name == "emotion_checkins":
            col_values.setdefault("mood_score", 3)
            col_values.setdefault("mood_label", "Bình thường")
            col_values.setdefault("energy_level", 3)
            dt = col_values.get("created_at") or now
            col_values.setdefault("tz_name", "Asia/Ho_Chi_Minh")
            col_values.setdefault("local_day", dt.astimezone(VN_TZ).strftime("%Y-%m-%d"))
        elif self.name == "ai_analyses":
            col_values.setdefault("sentiment", "neutral")
            col_values.setdefault("emotions_json", [])
            col_values.setdefault("topics_json", [])
            col_values.setdefault("stress_signals_json", [])
            col_values.setdefault("summary", "")
            col_values.setdefault("supportive_response", "")
            col_values.setdefault("disclaimer", "")
        elif self.name == "tarot_readings":
            col_values.setdefault("cards_drawn_json", [])
            col_values.setdefault("reflection_guidance", "")
            col_values.setdefault("disclaimer", "")
            col_values.setdefault("reading_type", "daily")
        elif self.name == "guest_tarot_usage":
            col_values.setdefault("subject_key", doc_id)
            col_values.setdefault("local_day", now.astimezone(VN_TZ).strftime("%Y-%m-%d"))
            col_values.setdefault("draws_used", 0)
        elif self.name == "community_posts":
            col_values.setdefault("title", "")
            col_values.setdefault("content", "")
            col_values.setdefault("moderation_status", "PENDING")
        elif self.name == "appointments":
            col_values.setdefault("scheduled_time", "")
        elif self.name == "vip_orders":
            col_values.setdefault("order_code", f"MT-{doc_id[:8]}")
            col_values.setdefault("plan_code", "vip_monthly")
            col_values.setdefault("plan_name", "Mind Trace VIP")
            col_values.setdefault("amount", 0)
        elif self.name == "numerology_records":
            col_values.setdefault("full_name", "")
            col_values.setdefault("birth_date", "")
            col_values.setdefault("life_path_number", 1)
        elif self.name == "research_text_samples":
            col_values["participant_code"] = str(col_values.get("participant_code") or f"P-{doc_id[:12].upper()}")
            col_values["questionnaire_code"] = str(col_values.get("questionnaire_code") or "DASS-21")
            col_values["reflection_text"] = str(col_values.get("reflection_text") or "")

        for k, v in work.items():
            if k not in mapped_keys:
                extra[k] = _json_safe(v)

        return doc_id, col_values, extra

    def _build_sql_filters(self, query: Optional[Dict[str, Any]]) -> list[Any]:
        """Push simple top-level equality/IN filters on mapped columns down to PostgreSQL WHERE."""
        if not query or self._spec.model is None:
            return []
        clauses: list[Any] = []
        for k, v in query.items():
            if str(k).startswith("$") or "." in str(k):
                continue
            col_name = self._spec.field_map.get(k)
            if not col_name or k in self._spec.encrypted_fields:
                continue
            col = getattr(self._spec.model, col_name, None)
            if col is None:
                continue
            if isinstance(v, dict):
                if set(v.keys()) == {"$in"} and isinstance(v["$in"], (list, tuple, set)):
                    vals = [str(x) if col_name == "id" else x for x in v["$in"]]
                    clauses.append(col.in_(vals))
            else:
                val = str(v) if col_name == "id" and v is not None else v
                clauses.append(col == val)
        return clauses

    def _load_all_docs(
        self,
        db: Session,
        *,
        bypass_cache: bool = False,
        query: Optional[Dict[str, Any]] = None,
    ) -> List[Dict[str, Any]]:
        now_mono = time.monotonic()
        use_cache = (
            not bypass_cache
            and self._cache_ttl > 0
            and self._cache_docs is not None
            and (now_mono - self._cache_ts) < self._cache_ttl
        )
        if use_cache:
            return copy.deepcopy(self._cache_docs)

        # Fast-path SQL pushdown for non-cached collections (prevents full table scans on user tables)
        sql_clauses = [] if self._cache_ttl > 0 else self._build_sql_filters(query)
        if self._spec.model is not None and sql_clauses:
            stmt = select(self._spec.model).where(*sql_clauses)
            rows = db.execute(stmt).scalars().all()
            if not rows:
                return []
            extras_map: Dict[str, Dict[str, Any]] = {}
            if self._has_extras is not False:
                row_ids = [str(r.id) for r in rows]
                extras_rows = db.execute(
                    select(PGCollectionExtra).where(
                        PGCollectionExtra.collection_name == self.name,
                        PGCollectionExtra.doc_id.in_(row_ids),
                    )
                ).scalars().all()
                extras_map = {e.doc_id: (e.extra_json or {}) for e in extras_rows}
            return [self._row_to_doc(r, extras_map.get(str(r.id))) for r in rows]

        extras_map = {}
        if self._spec.model is None or self._has_extras is not False:
            extras_rows = db.execute(
                select(PGCollectionExtra).where(PGCollectionExtra.collection_name == self.name)
            ).scalars().all()
            if self._spec.model is not None:
                self._has_extras = len(extras_rows) > 0
            extras_map = {e.doc_id: (e.extra_json or {}) for e in extras_rows}

        if self._spec.model is None:
            docs = []
            for doc_id, extra_json in extras_map.items():
                d = copy.deepcopy(extra_json)
                d.setdefault("_id", doc_id)
                docs.append(d)
            if self._cache_ttl > 0:
                self._cache_docs = copy.deepcopy(docs)
                self._cache_ts = now_mono
            return docs

        rows = db.execute(select(self._spec.model)).scalars().all()
        docs = [self._row_to_doc(r, extras_map.get(str(r.id))) for r in rows]
        if self._cache_ttl > 0:
            self._cache_docs = copy.deepcopy(docs)
            self._cache_ts = now_mono
        return docs

    def _save_doc(self, db: Session, doc: Dict[str, Any], *, is_new: bool) -> str:
        doc_id, col_values, extra = self._doc_to_row_and_extra(doc)
        now = _utc_now()

        if self._spec.model is not None:
            if is_new:
                row = self._spec.model(**col_values)
                db.add(row)
                if self.name == "users":
                    db.flush()
                    if not db.execute(select(PGUserProfile).where(PGUserProfile.user_id == doc_id)).scalar_one_or_none():
                        db.add(PGUserProfile(id=generate_uuid(), user_id=doc_id, created_at=now, updated_at=now))
            else:
                row = db.get(self._spec.model, doc_id)
                if row is None:
                    row = self._spec.model(**col_values)
                    db.add(row)
                else:
                    for k, v in col_values.items():
                        if k != "id":
                            setattr(row, k, v)

        if self._spec.model is None or extra:
            self._has_extras = True
            extra_row = db.execute(
                select(PGCollectionExtra).where(
                    PGCollectionExtra.collection_name == self.name,
                    PGCollectionExtra.doc_id == doc_id,
                )
            ).scalar_one_or_none()
            if extra_row is None:
                db.add(
                    PGCollectionExtra(
                        id=generate_uuid(),
                        collection_name=self.name,
                        doc_id=doc_id,
                        extra_json=extra,
                        created_at=now,
                        updated_at=now,
                    )
                )
            else:
                extra_row.extra_json = extra
                extra_row.updated_at = now
        return doc_id

    # ---- Public Async CRUD API ----

    def find(self, query: Optional[Dict[str, Any]] = None, projection: Optional[Dict[str, Any]] = None) -> PGAsyncCursor:
        def _load() -> List[Dict[str, Any]]:
            with self._session_factory() as db:
                docs = self._load_all_docs(db, query=query)
            matched = [d for d in docs if _matches_filter(d, query)]
            if projection:
                include_keys = {k for k, v in projection.items() if v}
                exclude_keys = {k for k, v in projection.items() if not v}
                projected = []
                for d in matched:
                    if include_keys:
                        nd = {k: v for k, v in d.items() if k in include_keys or k == "_id"}
                    else:
                        nd = {k: v for k, v in d.items() if k not in exclude_keys}
                    projected.append(nd)
                return projected
            return matched

        return PGAsyncCursor(_load)

    async def find_one(
        self,
        query: Optional[Dict[str, Any]] = None,
        projection: Optional[Dict[str, Any]] = None,
        sort: Optional[List[Tuple[str, int]]] = None,
    ) -> Optional[Dict[str, Any]]:
        cursor = self.find(query, projection)
        if sort:
            cursor.sort(sort)
        items = await cursor.limit(1).to_list(length=1)
        return items[0] if items else None

    async def count_documents(self, query: Optional[Dict[str, Any]] = None) -> int:
        def _run() -> int:
            with self._session_factory() as db:
                docs = self._load_all_docs(db, query=query)
            return sum(1 for d in docs if _matches_filter(d, query))

        return await asyncio.to_thread(_run)

    async def insert_one(self, doc: Dict[str, Any]) -> PGInsertOneResult:
        def _run() -> PGInsertOneResult:
            with self._session_factory() as db:
                try:
                    doc_id = self._save_doc(db, doc, is_new=True)
                    db.commit()
                    self._invalidate_cache()
                    return PGInsertOneResult(inserted_id=doc_id)
                except IntegrityError as exc:
                    db.rollback()
                    raise DuplicateKeyError(str(exc)) from exc

        return await asyncio.to_thread(_run)

    async def insert_many(self, docs: Iterable[Dict[str, Any]]) -> List[str]:
        docs_list = list(docs)

        def _run() -> List[str]:
            ids: List[str] = []
            with self._session_factory() as db:
                try:
                    for d in docs_list:
                        ids.append(self._save_doc(db, d, is_new=True))
                    db.commit()
                    self._invalidate_cache()
                    return ids
                except IntegrityError as exc:
                    db.rollback()
                    raise DuplicateKeyError(str(exc)) from exc

        return await asyncio.to_thread(_run)

    async def update_one(
        self,
        query: Dict[str, Any],
        update: Dict[str, Any],
        upsert: bool = False,
    ) -> PGUpdateResult:
        def _run() -> PGUpdateResult:
            with self._session_factory() as db:
                docs = self._load_all_docs(db, bypass_cache=True)
                target = next((d for d in docs if _matches_filter(d, query)), None)
                if target is None:
                    if not upsert:
                        return PGUpdateResult(matched_count=0, modified_count=0)
                    base_doc = {k: v for k, v in query.items() if not str(k).startswith("$") and not isinstance(v, dict)}
                    new_doc = _apply_update(base_doc, update, is_insert=True)
                    try:
                        upserted_id = self._save_doc(db, new_doc, is_new=True)
                        db.commit()
                        self._invalidate_cache()
                        return PGUpdateResult(matched_count=0, modified_count=0, upserted_id=upserted_id)
                    except IntegrityError as exc:
                        db.rollback()
                        raise DuplicateKeyError(str(exc)) from exc

                updated_doc = _apply_update(target, update, is_insert=False)
                try:
                    self._save_doc(db, updated_doc, is_new=False)
                    db.commit()
                    self._invalidate_cache()
                    return PGUpdateResult(matched_count=1, modified_count=1)
                except IntegrityError as exc:
                    db.rollback()
                    raise DuplicateKeyError(str(exc)) from exc

        return await asyncio.to_thread(_run)

    async def update_many(self, query: Dict[str, Any], update: Dict[str, Any]) -> PGUpdateResult:
        def _run() -> PGUpdateResult:
            with self._session_factory() as db:
                docs = self._load_all_docs(db, bypass_cache=True)
                matched = [d for d in docs if _matches_filter(d, query)]
                if not matched:
                    return PGUpdateResult(matched_count=0, modified_count=0)
                for d in matched:
                    updated_doc = _apply_update(d, update, is_insert=False)
                    self._save_doc(db, updated_doc, is_new=False)
                db.commit()
                self._invalidate_cache()
                return PGUpdateResult(matched_count=len(matched), modified_count=len(matched))

        return await asyncio.to_thread(_run)

    async def find_one_and_update(
        self,
        query: Dict[str, Any],
        update: Dict[str, Any],
        upsert: bool = False,
        return_document: Any = None,
    ) -> Optional[Dict[str, Any]]:
        before = await self.find_one(query)
        res = await self.update_one(query, update, upsert=upsert)
        if res.upserted_id:
            return await self.find_one({"_id": res.upserted_id})
        if before is None:
            return None
        return await self.find_one({"_id": before["_id"]})

    async def delete_one(self, query: Dict[str, Any]) -> PGDeleteResult:
        def _run() -> PGDeleteResult:
            with self._session_factory() as db:
                docs = self._load_all_docs(db, bypass_cache=True)
                target = next((d for d in docs if _matches_filter(d, query)), None)
                if target is None:
                    return PGDeleteResult(deleted_count=0)
                doc_id = str(target["_id"])
                if self._spec.model is not None:
                    row = db.get(self._spec.model, doc_id)
                    if row is not None:
                        db.delete(row)
                db.execute(
                    delete(PGCollectionExtra).where(
                        PGCollectionExtra.collection_name == self.name,
                        PGCollectionExtra.doc_id == doc_id,
                    )
                )
                db.commit()
                self._invalidate_cache()
                return PGDeleteResult(deleted_count=1)

        return await asyncio.to_thread(_run)

    async def delete_many(self, query: Dict[str, Any]) -> PGDeleteResult:
        def _run() -> PGDeleteResult:
            with self._session_factory() as db:
                docs = self._load_all_docs(db)
                matched = [d for d in docs if _matches_filter(d, query)]
                if not matched:
                    return PGDeleteResult(deleted_count=0)
                for d in matched:
                    doc_id = str(d["_id"])
                    if self._spec.model is not None:
                        row = db.get(self._spec.model, doc_id)
                        if row is not None:
                            db.delete(row)
                    db.execute(
                        delete(PGCollectionExtra).where(
                            PGCollectionExtra.collection_name == self.name,
                            PGCollectionExtra.doc_id == doc_id,
                        )
                    )
                db.commit()
                self._invalidate_cache()
                return PGDeleteResult(deleted_count=len(matched))

        return await asyncio.to_thread(_run)

    async def aggregate(self, pipeline: List[Dict[str, Any]]) -> PGAsyncCursor:
        def _run() -> List[Dict[str, Any]]:
            with self._session_factory() as db:
                docs = self._load_all_docs(db)

            for stage in pipeline:
                if "$match" in stage:
                    docs = [d for d in docs if _matches_filter(d, stage["$match"])]
                elif "$group" in stage:
                    spec = stage["$group"]
                    id_expr = spec.get("_id")
                    groups: Dict[Any, Dict[str, Any]] = {}
                    for d in docs:
                        if isinstance(id_expr, str) and id_expr.startswith("$"):
                            _, gkey = _get_nested(d, id_expr[1:])
                        else:
                            gkey = id_expr
                        if gkey not in groups:
                            groups[gkey] = {"_id": gkey}
                            for field, agg_expr in spec.items():
                                if field != "_id":
                                    groups[gkey][field] = 0
                        for field, agg_expr in spec.items():
                            if field == "_id":
                                continue
                            if isinstance(agg_expr, dict) and "$sum" in agg_expr:
                                inc = agg_expr["$sum"]
                                if isinstance(inc, (int, float)):
                                    groups[gkey][field] += inc
                                elif isinstance(inc, str) and inc.startswith("$"):
                                    _, fv = _get_nested(d, inc[1:])
                                    groups[gkey][field] += fv or 0
                    docs = list(groups.values())
                elif "$sort" in stage:
                    for key, direction in reversed(list(stage["$sort"].items())):
                        docs.sort(
                            key=lambda d: (
                                _get_nested(d, key)[1] is None,
                                _to_comparable(_get_nested(d, key)[1]) if _get_nested(d, key)[1] is not None else "",
                            ),
                            reverse=int(direction) < 0,
                        )
                elif "$limit" in stage:
                    docs = docs[: int(stage["$limit"])]
            return docs

        return PGAsyncCursor(_run)


class PGDatabaseAdapter:
    """Drop-in async database handle backed by PostgreSQL SQLAlchemy 2.0 tables."""

    def __init__(self, session_factory: sessionmaker):
        self._session_factory = session_factory
        self._collections: Dict[str, PGCollectionAdapter] = {}

    def __getattr__(self, name: str) -> PGCollectionAdapter:
        if name.startswith("_"):
            raise AttributeError(name)
        if name not in self._collections:
            self._collections[name] = PGCollectionAdapter(name, self._session_factory)
        return self._collections[name]

    def __getitem__(self, name: str) -> PGCollectionAdapter:
        return getattr(self, name)
