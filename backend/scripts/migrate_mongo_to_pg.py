"""MongoDB Atlas -> PostgreSQL Migration Script for Mind Trace AI.

Safety guarantees:
1. Default mode is --dry-run (reads MongoDB, validates, maps IDs, outputs report, writes NOTHING).
2. Never deletes, modifies, or drops any MongoDB collection or document.
3. Never logs sensitive content (emails, passwords, journals, chat messages, screening answers).
4. Deterministic UUID v5 mapping so re-runs are idempotent and preserve all FK relationships.
5. Encrypts sensitive fields (journal_entries.content, ai_messages.content) via Fernet enc:v1:.
6. Outputs a sanitized JSON reconciliation report with source counts, target counts, and orphan checks.

Usage:
    # Dry-run (default, safe)
    python scripts/migrate_mongo_to_pg.py --dry-run --report-out reports/migration_dry_run.json

    # Apply to PostgreSQL test/staging database
    python scripts/migrate_mongo_to_pg.py --apply --pg-url postgresql://... --report-out reports/migration_apply.json
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Tuple
from zoneinfo import ZoneInfo

# Ensure backend/ is on sys.path when executed as a script
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session, sessionmaker

from app.core.encryption import compute_blind_index, encrypt_field
from app.models.pg.base import PGBase
from app.models.pg.schema import (
    PGAIAnalysis,
    PGAIConversation,
    PGAIMessage,
    PGAppointment,
    PGAuditLog,
    PGCommunityComment,
    PGCommunityPost,
    PGCommunityReport,
    PGConsultationConversation,
    PGConsultationConversationAppointment,
    PGConsultationMessage,
    PGDirectMessage,
    PGEmotionCheckin,
    PGFriendship,
    PGJournalEntry,
    PGNotification,
    PGNumerologyRecord,
    PGProfessional,
    PGScreeningResult,
    PGTarotReading,
    PGUser,
    PGUserProfile,
    PGVipOrder,
)

# Deterministic namespace for Mind Trace AI MongoDB -> UUID v5 conversion
MIND_TRACE_UUID_NAMESPACE = uuid.UUID("7f3b9a10-4c5d-4e82-9a1b-3c4d5e6f7a8b")
try:
    DEFAULT_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
except Exception:
    DEFAULT_TZ = timezone(timedelta(hours=7))

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("mind_trace.migration")


def mongo_id_to_uuid(collection: str, raw_id: Any) -> str:
    """Deterministically map a MongoDB ObjectId / string ID to a UUID v5 string.

    If raw_id is already a valid canonical UUID string, preserve it as-is.
    """
    raw_str = str(raw_id).strip()
    try:
        parsed = uuid.UUID(raw_str)
        return str(parsed)
    except (ValueError, AttributeError):
        return str(uuid.uuid5(MIND_TRACE_UUID_NAMESPACE, f"{collection}:{raw_str}"))


def normalize_datetime(value: Any, fallback: Optional[datetime] = None) -> Optional[datetime]:
    """Convert Mongo datetime / ISO string to timezone-aware UTC datetime."""
    if value is None:
        return fallback
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return fallback
        try:
            dt = datetime.fromisoformat(text.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc)
        except ValueError:
            return fallback
    return fallback


def compute_local_day(dt: Optional[datetime], tz_name: Optional[str] = None) -> Optional[str]:
    if dt is None:
        return None
    try:
        tz = ZoneInfo(tz_name) if tz_name else DEFAULT_TZ
    except Exception:
        tz = DEFAULT_TZ
    return dt.astimezone(tz).strftime("%Y-%m-%d")


def _norm_role(role: Optional[str]) -> str:
    r = (role or "USER").strip().upper()
    if r not in {"USER", "PROFESSIONAL", "MODERATOR", "ADMIN", "ANALYST"}:
        return "USER"
    return r


def _norm_mod_status(status: Optional[str]) -> str:
    s = (status or "APPROVED").strip().upper()
    if s not in {"PENDING", "APPROVED", "REJECTED"}:
        return "PENDING"
    return s


def _make_pair_key(user_a: str, user_b: str) -> str:
    a, b = sorted([str(user_a), str(user_b)])
    return f"{a}__{b}"


def _doc_id(doc: Dict[str, Any]) -> str:
    return str(doc.get("_id") or doc.get("id") or "")


def migrate_dataset(
    collections: Dict[str, List[Dict[str, Any]]],
    db: Optional[Session],
    *,
    dry_run: bool = True,
) -> Dict[str, Any]:
    """Migrate an in-memory or Mongo-loaded dataset into PostgreSQL in strict FK order.

    Returns a sanitized reconciliation report containing ONLY counts, statuses, and orphan metrics.
    """
    now = datetime.now(timezone.utc)
    report: Dict[str, Any] = {
        "mode": "dry_run" if dry_run else "apply",
        "executed_at": now.isoformat(),
        "source_counts": {k: len(v) for k, v in collections.items()},
        "migrated_counts": {},
        "skipped_existing": {},
        "orphans_skipped": {},
        "target_counts": {},
        "errors": [],
    }

    def inc(bucket: str, key: str, amount: int = 1) -> None:
        report[bucket][key] = report[bucket].get(key, 0) + amount

    # Track mapped IDs for FK validation (works identically in dry-run and apply)
    user_id_map: Dict[str, str] = {}
    pro_id_map: Dict[str, str] = {}
    appt_id_map: Dict[str, str] = {}
    consult_conv_map: Dict[str, str] = {}
    consult_pair_to_conv_id: Dict[Tuple[str, str], str] = {}
    ai_conv_map: Dict[str, str] = {}
    post_id_map: Dict[str, str] = {}

    if not dry_run and db is not None:
        # Pre-seed maps with any already-migrated rows so re-runs stay idempotent
        for row in db.execute(select(PGUser.id, PGUser.legacy_mongo_id)).all():
            user_id_map[row.id] = row.id
            if row.legacy_mongo_id:
                user_id_map[row.legacy_mongo_id] = row.id
        for row in db.execute(select(PGProfessional.id, PGProfessional.legacy_mongo_id)).all():
            pro_id_map[row.id] = row.id
            if row.legacy_mongo_id:
                pro_id_map[row.legacy_mongo_id] = row.id
        for row in db.execute(select(PGAppointment.id, PGAppointment.legacy_mongo_id)).all():
            appt_id_map[row.id] = row.id
            if row.legacy_mongo_id:
                appt_id_map[row.legacy_mongo_id] = row.id
        for row in db.execute(
            select(
                PGConsultationConversation.id,
                PGConsultationConversation.legacy_mongo_id,
                PGConsultationConversation.user_id,
                PGConsultationConversation.professional_id,
            )
        ).all():
            consult_conv_map[row.id] = row.id
            if row.legacy_mongo_id:
                consult_conv_map[row.legacy_mongo_id] = row.id
            consult_pair_to_conv_id[(row.user_id, row.professional_id)] = row.id
        for row in db.execute(select(PGAIConversation.id, PGAIConversation.legacy_mongo_id)).all():
            ai_conv_map[row.id] = row.id
            if row.legacy_mongo_id:
                ai_conv_map[row.legacy_mongo_id] = row.id
        for row in db.execute(select(PGCommunityPost.id, PGCommunityPost.legacy_mongo_id)).all():
            post_id_map[row.id] = row.id
            if row.legacy_mongo_id:
                post_id_map[row.legacy_mongo_id] = row.id

    def resolve_user(raw_uid: Any) -> Optional[str]:
        if raw_uid is None:
            return None
        key = str(raw_uid)
        return user_id_map.get(key)

    def resolve_pro(raw_pid: Any) -> Optional[str]:
        if raw_pid is None:
            return None
        key = str(raw_pid)
        return pro_id_map.get(key)

    # 1. USERS + USER PROFILES
    for doc in collections.get("users", []):
        raw_id = _doc_id(doc)
        email = (doc.get("email") or "").strip().lower()
        if not raw_id or not email:
            inc("orphans_skipped", "users")
            continue
        pg_id = mongo_id_to_uuid("users", raw_id)
        user_id_map[raw_id] = pg_id
        user_id_map[pg_id] = pg_id

        if dry_run:
            inc("migrated_counts", "users")
            inc("migrated_counts", "user_profiles")
            continue

        assert db is not None
        existing = db.execute(
            select(PGUser).where((PGUser.id == pg_id) | (PGUser.email == email))
        ).scalar_one_or_none()
        if existing:
            user_id_map[raw_id] = existing.id
            inc("skipped_existing", "users")
            continue

        created_at = normalize_datetime(doc.get("created_at"), now) or now
        updated_at = normalize_datetime(doc.get("updated_at"), created_at) or created_at
        user = PGUser(
            id=pg_id,
            email=email,
            email_blind_index=compute_blind_index(email),
            full_name=str(doc.get("full_name") or doc.get("name") or "Mind Trace User"),
            hashed_password=str(doc.get("hashed_password") or doc.get("password_hash") or ""),
            role=_norm_role(doc.get("role")),
            is_active=bool(doc.get("is_active", True)),
            is_verified=bool(doc.get("is_verified", False)),
            is_vip=bool(doc.get("is_vip", False)),
            vip_status=str(doc.get("vip_status") or ("active" if doc.get("is_vip") else "free")),
            vip_expires_at=normalize_datetime(doc.get("vip_expires_at")),
            avatar_url=doc.get("avatar_url"),
            legacy_mongo_id=raw_id,
            created_at=created_at,
            updated_at=updated_at,
        )
        profile = PGUserProfile(
            id=mongo_id_to_uuid("user_profiles", raw_id),
            user_id=pg_id,
            phone=doc.get("phone"),
            date_of_birth=doc.get("date_of_birth"),
            age=doc.get("age") if isinstance(doc.get("age"), int) else None,
            address=doc.get("address"),
            gender=doc.get("gender"),
            bio=doc.get("bio"),
            avatar_url=doc.get("avatar_url"),
            consent_health_data=bool(doc.get("consent_health_data", True)),
            consent_anonymized_analytics=bool(doc.get("consent_anonymized_analytics", True)),
            created_at=created_at,
            updated_at=updated_at,
        )
        db.add(user)
        db.add(profile)
        inc("migrated_counts", "users")
        inc("migrated_counts", "user_profiles")

    if not dry_run and db is not None:
        db.flush()

    # 2. PROFESSIONALS
    for doc in collections.get("professionals", []):
        raw_id = _doc_id(doc)
        if not raw_id:
            inc("orphans_skipped", "professionals")
            continue
        # Preserve readable pro IDs if present, and map BOTH _id and custom `id` field
        custom_id = str(doc.get("id")).strip() if doc.get("id") else None
        pg_id = custom_id if (custom_id and len(custom_id) <= 64) else mongo_id_to_uuid("professionals", raw_id)
        pro_id_map[raw_id] = pg_id
        pro_id_map[pg_id] = pg_id
        if custom_id:
            pro_id_map[custom_id] = pg_id
        mapped_uid = resolve_user(doc.get("user_id")) if doc.get("user_id") else None

        if dry_run:
            inc("migrated_counts", "professionals")
            continue

        assert db is not None
        existing = db.get(PGProfessional, pg_id)
        if existing:
            inc("skipped_existing", "professionals")
            continue

        created_at = normalize_datetime(doc.get("created_at"), now) or now
        pro = PGProfessional(
            id=pg_id,
            user_id=mapped_uid,
            full_name=str(doc.get("full_name") or doc.get("name") or "Chuyên gia"),
            title=str(doc.get("title") or ""),
            specialty=doc.get("specialty"),
            hospital=doc.get("hospital"),
            bio=str(doc.get("bio") or ""),
            hourly_rate=doc.get("hourly_rate"),
            consultation_fee=doc.get("consultation_fee") if isinstance(doc.get("consultation_fee"), int) else None,
            specializations=doc.get("specializations"),
            available_slots=doc.get("available_slots"),
            experience_years=int(doc.get("experience_years") or 0),
            rating=float(doc.get("rating") or 5.0),
            reviews_count=int(doc.get("reviews_count") or 0),
            avatar_url=doc.get("avatar_url"),
            is_verified=bool(doc.get("is_verified", False)),
            is_demonstration_data=bool(doc.get("is_demonstration_data", False)),
            legacy_mongo_id=raw_id,
            created_at=created_at,
            updated_at=normalize_datetime(doc.get("updated_at"), created_at) or created_at,
        )
        db.add(pro)
        inc("migrated_counts", "professionals")

    if not dry_run and db is not None:
        db.flush()

    # 3. APPOINTMENTS
    for doc in collections.get("appointments", []):
        raw_id = _doc_id(doc)
        uid = resolve_user(doc.get("user_id"))
        pid = resolve_pro(doc.get("professional_id"))
        if not raw_id or not uid or not pid:
            inc("orphans_skipped", "appointments")
            continue
        pg_id = mongo_id_to_uuid("appointments", raw_id)
        appt_id_map[raw_id] = pg_id
        appt_id_map[pg_id] = pg_id

        if dry_run:
            inc("migrated_counts", "appointments")
            continue

        assert db is not None
        if db.get(PGAppointment, pg_id):
            inc("skipped_existing", "appointments")
            continue

        created_at = normalize_datetime(doc.get("created_at"), now) or now
        appt = PGAppointment(
            id=pg_id,
            user_id=uid,
            professional_id=pid,
            scheduled_time=str(doc.get("scheduled_time") or ""),
            scheduled_at=normalize_datetime(doc.get("scheduled_at")),
            format=str(doc.get("format") or "online"),
            status=str(doc.get("status") or "confirmed"),
            notes=doc.get("notes"),
            is_demonstration_data=bool(doc.get("is_demonstration_data", False)),
            legacy_mongo_id=raw_id,
            created_at=created_at,
            updated_at=normalize_datetime(doc.get("updated_at"), created_at) or created_at,
        )
        db.add(appt)
        inc("migrated_counts", "appointments")

    if not dry_run and db is not None:
        db.flush()

    # 4. CONSULTATION CONVERSATIONS (deduplicated by (user_id, professional_id))
    for doc in collections.get("consultation_conversations", []):
        raw_id = _doc_id(doc)
        uid = resolve_user(doc.get("user_id"))
        pid = resolve_pro(doc.get("professional_id"))
        if not raw_id or not uid or not pid:
            inc("orphans_skipped", "consultation_conversations")
            continue
        pair = (uid, pid)
        if pair in consult_pair_to_conv_id:
            # Merge duplicate Mongo conversation into the canonical pair conversation
            canonical_id = consult_pair_to_conv_id[pair]
            consult_conv_map[raw_id] = canonical_id
            inc("skipped_existing", "consultation_conversations")
            continue

        pg_id = mongo_id_to_uuid("consultation_conversations", f"{uid}:{pid}")
        consult_pair_to_conv_id[pair] = pg_id
        consult_conv_map[raw_id] = pg_id
        consult_conv_map[pg_id] = pg_id

        linked_appts = doc.get("appointment_ids") or []
        if doc.get("appointment_id"):
            linked_appts = list(set(list(linked_appts) + [doc.get("appointment_id")]))

        if dry_run:
            inc("migrated_counts", "consultation_conversations")
            continue

        assert db is not None
        created_at = normalize_datetime(doc.get("created_at"), now) or now
        conv = PGConsultationConversation(
            id=pg_id,
            user_id=uid,
            professional_id=pid,
            last_message_at=normalize_datetime(doc.get("last_message_at")),
            legacy_mongo_id=raw_id,
            created_at=created_at,
            updated_at=normalize_datetime(doc.get("updated_at"), created_at) or created_at,
        )
        db.add(conv)
        db.flush()

        for raw_aid in linked_appts:
            mapped_aid = appt_id_map.get(str(raw_aid))
            if mapped_aid:
                db.merge(
                    PGConsultationConversationAppointment(
                        conversation_id=pg_id,
                        appointment_id=mapped_aid,
                        linked_at=created_at,
                    )
                )
        inc("migrated_counts", "consultation_conversations")

    if not dry_run and db is not None:
        db.flush()

    # 5. CONSULTATION MESSAGES
    for doc in collections.get("consultation_messages", []):
        raw_id = _doc_id(doc)
        cid = consult_conv_map.get(str(doc.get("conversation_id") or ""))
        sid = resolve_user(doc.get("sender_id"))
        if not raw_id or not cid or not sid:
            inc("orphans_skipped", "consultation_messages")
            continue
        pg_id = mongo_id_to_uuid("consultation_messages", raw_id)

        if dry_run:
            inc("migrated_counts", "consultation_messages")
            continue

        assert db is not None
        if db.get(PGConsultationMessage, pg_id):
            inc("skipped_existing", "consultation_messages")
            continue

        msg = PGConsultationMessage(
            id=pg_id,
            conversation_id=cid,
            sender_id=sid,
            sender_role=_norm_role(doc.get("sender_role")),
            sender_name=str(doc.get("sender_name") or ""),
            content=str(doc.get("content") or ""),
            is_read=bool(doc.get("is_read", False)),
            read_at=normalize_datetime(doc.get("read_at")),
            legacy_mongo_id=raw_id,
            created_at=normalize_datetime(doc.get("created_at"), now) or now,
        )
        db.add(msg)
        inc("migrated_counts", "consultation_messages")

    # 6. FRIENDSHIPS & DIRECT MESSAGES
    seen_friend_pairs: set[str] = set()
    for doc in collections.get("friendships", []):
        raw_id = _doc_id(doc)
        req_id = resolve_user(doc.get("requester_id"))
        addr_id = resolve_user(doc.get("addressee_id"))
        if not raw_id or not req_id or not addr_id:
            inc("orphans_skipped", "friendships")
            continue
        pair_key = _make_pair_key(req_id, addr_id)
        if pair_key in seen_friend_pairs:
            inc("skipped_existing", "friendships")
            continue
        seen_friend_pairs.add(pair_key)
        pg_id = mongo_id_to_uuid("friendships", pair_key)

        if dry_run:
            inc("migrated_counts", "friendships")
            continue

        assert db is not None
        existing = db.execute(
            select(PGFriendship).where(PGFriendship.pair_key == pair_key)
        ).scalar_one_or_none()
        if existing:
            inc("skipped_existing", "friendships")
            continue

        created_at = normalize_datetime(doc.get("created_at"), now) or now
        db.add(
            PGFriendship(
                id=pg_id,
                pair_key=pair_key,
                requester_id=req_id,
                addressee_id=addr_id,
                status=str(doc.get("status") or "pending"),
                created_at=created_at,
                updated_at=normalize_datetime(doc.get("updated_at"), created_at) or created_at,
            )
        )
        inc("migrated_counts", "friendships")

    for doc in collections.get("direct_messages", []):
        raw_id = _doc_id(doc)
        sid = resolve_user(doc.get("sender_id"))
        rid = resolve_user(doc.get("receiver_id"))
        if not raw_id or not sid or not rid:
            inc("orphans_skipped", "direct_messages")
            continue
        pg_id = mongo_id_to_uuid("direct_messages", raw_id)
        if dry_run:
            inc("migrated_counts", "direct_messages")
            continue
        assert db is not None
        if db.get(PGDirectMessage, pg_id):
            inc("skipped_existing", "direct_messages")
            continue
        db.add(
            PGDirectMessage(
                id=pg_id,
                pair_key=_make_pair_key(sid, rid),
                sender_id=sid,
                receiver_id=rid,
                content=str(doc.get("content") or ""),
                is_read=bool(doc.get("is_read", False)),
                created_at=normalize_datetime(doc.get("created_at"), now) or now,
            )
        )
        inc("migrated_counts", "direct_messages")

    # 7. AI CONVERSATIONS & AI MESSAGES (Fernet encrypted content)
    for doc in collections.get("ai_conversations", []):
        raw_id = _doc_id(doc)
        uid = resolve_user(doc.get("user_id"))
        if not raw_id or not uid:
            inc("orphans_skipped", "ai_conversations")
            continue
        pg_id = mongo_id_to_uuid("ai_conversations", raw_id)
        ai_conv_map[raw_id] = pg_id
        ai_conv_map[pg_id] = pg_id
        if dry_run:
            inc("migrated_counts", "ai_conversations")
            continue
        assert db is not None
        if db.get(PGAIConversation, pg_id):
            inc("skipped_existing", "ai_conversations")
            continue
        created_at = normalize_datetime(doc.get("created_at"), now) or now
        db.add(
            PGAIConversation(
                id=pg_id,
                user_id=uid,
                title=str(doc.get("title") or "Trò chuyện cùng Trợ lý AI"),
                message_count=int(doc.get("message_count") or 0),
                legacy_mongo_id=raw_id,
                created_at=created_at,
                updated_at=normalize_datetime(doc.get("updated_at"), created_at) or created_at,
            )
        )
        inc("migrated_counts", "ai_conversations")

    if not dry_run and db is not None:
        db.flush()

    for doc in collections.get("ai_messages", []):
        raw_id = _doc_id(doc)
        cid = ai_conv_map.get(str(doc.get("conversation_id") or ""))
        uid = resolve_user(doc.get("user_id"))
        if not raw_id or not cid or not uid:
            inc("orphans_skipped", "ai_messages")
            continue
        pg_id = mongo_id_to_uuid("ai_messages", raw_id)
        if dry_run:
            inc("migrated_counts", "ai_messages")
            continue
        assert db is not None
        if db.get(PGAIMessage, pg_id):
            inc("skipped_existing", "ai_messages")
            continue
        raw_content = str(doc.get("content") or "")
        encrypted_content = encrypt_field(raw_content) or ""
        db.add(
            PGAIMessage(
                id=pg_id,
                conversation_id=cid,
                user_id=uid,
                role=str(doc.get("role") or "user"),
                content=encrypted_content,
                is_crisis_signal=bool(doc.get("is_crisis_signal", False)),
                model=doc.get("model"),
                legacy_mongo_id=raw_id,
                created_at=normalize_datetime(doc.get("created_at"), now) or now,
            )
        )
        inc("migrated_counts", "ai_messages")

    # 8. SCREENING RESULTS (DASS-21)
    for doc in collections.get("screening_results", []):
        raw_id = _doc_id(doc)
        uid = resolve_user(doc.get("user_id"))
        if not raw_id or not uid:
            inc("orphans_skipped", "screening_results")
            continue
        pg_id = mongo_id_to_uuid("screening_results", raw_id)
        if dry_run:
            inc("migrated_counts", "screening_results")
            continue
        assert db is not None
        if db.get(PGScreeningResult, pg_id):
            inc("skipped_existing", "screening_results")
            continue
        db.add(
            PGScreeningResult(
                id=pg_id,
                user_id=uid,
                questionnaire_code=str(doc.get("questionnaire_code") or "DASS-21"),
                questionnaire_version=doc.get("questionnaire_version"),
                scoring_version=doc.get("scoring_version"),
                recall_period=doc.get("recall_period"),
                completion_status=str(doc.get("completion_status") or "completed"),
                score=doc.get("score") if isinstance(doc.get("score"), int) else None,
                max_score=int(doc.get("max_score") or 42),
                raw_score=doc.get("raw_score") if isinstance(doc.get("raw_score"), int) else None,
                converted_score=doc.get("converted_score") if isinstance(doc.get("converted_score"), int) else None,
                severity_level=doc.get("severity_level"),
                severity_label_vi=doc.get("severity_label_vi"),
                interpretation_vi=doc.get("interpretation_vi"),
                recommendations_json=doc.get("recommendations") or doc.get("recommendations_json"),
                answers_json=doc.get("answers") or doc.get("answers_json"),
                is_crisis_signal=bool(doc.get("is_crisis_signal", False)),
                is_draft_instrument=bool(doc.get("is_draft_instrument", False)),
                session_id=doc.get("session_id"),
                legacy_mongo_id=raw_id,
                created_at=normalize_datetime(doc.get("created_at"), now) or now,
            )
        )
        inc("migrated_counts", "screening_results")

    # 9. EMOTION CHECK-INS
    for doc in collections.get("emotion_checkins", []):
        raw_id = _doc_id(doc)
        uid = resolve_user(doc.get("user_id"))
        if not raw_id or not uid:
            inc("orphans_skipped", "emotion_checkins")
            continue
        pg_id = mongo_id_to_uuid("emotion_checkins", raw_id)
        if dry_run:
            inc("migrated_counts", "emotion_checkins")
            continue
        assert db is not None
        if db.get(PGEmotionCheckin, pg_id):
            inc("skipped_existing", "emotion_checkins")
            continue
        created_at = normalize_datetime(doc.get("created_at"), now) or now
        mood_score = max(1, min(5, int(doc.get("mood_score") or 3)))
        stress_raw = doc.get("stress_level")
        stress_level = max(1, min(5, int(stress_raw))) if isinstance(stress_raw, int) else None
        tz_name = doc.get("tz_name") or "Asia/Ho_Chi_Minh"
        local_day = doc.get("local_day") or compute_local_day(created_at, tz_name)
        db.add(
            PGEmotionCheckin(
                id=pg_id,
                user_id=uid,
                mood_score=mood_score,
                mood_label=str(doc.get("mood_label") or "Bình thường"),
                energy_level=int(doc.get("energy_level") or 3),
                stress_level=stress_level,
                tz_name=tz_name,
                local_day=local_day,
                tz_source=str(doc.get("tz_source") or "backfilled"),
                note=doc.get("note"),
                tags_json=doc.get("tags") or doc.get("tags_json"),
                legacy_mongo_id=raw_id,
                created_at=created_at,
            )
        )
        inc("migrated_counts", "emotion_checkins")

    # 10. AI ANALYSES
    for doc in collections.get("ai_analyses", []):
        raw_id = _doc_id(doc)
        uid = resolve_user(doc.get("user_id")) if doc.get("user_id") else None
        if not raw_id:
            inc("orphans_skipped", "ai_analyses")
            continue
        pg_id = mongo_id_to_uuid("ai_analyses", raw_id)
        if dry_run:
            inc("migrated_counts", "ai_analyses")
            continue
        assert db is not None
        if db.get(PGAIAnalysis, pg_id):
            inc("skipped_existing", "ai_analyses")
            continue
        db.add(
            PGAIAnalysis(
                id=pg_id,
                user_id=uid,
                source_type=str(doc.get("source_type") or "free_text"),
                input_text=doc.get("input_text"),
                input_text_hash=doc.get("input_text_hash"),
                sentiment=str(doc.get("sentiment") or "neutral"),
                emotions_json=doc.get("emotions") or doc.get("emotions_json") or [],
                topics_json=doc.get("topics") or doc.get("topics_json") or [],
                stress_signals_json=doc.get("stress_signals") or doc.get("stress_signals_json") or [],
                summary=str(doc.get("summary") or ""),
                supportive_response=str(doc.get("supportive_response") or ""),
                disclaimer=str(doc.get("disclaimer") or ""),
                is_mock=bool(doc.get("is_mock", False)),
                legacy_mongo_id=raw_id,
                created_at=normalize_datetime(doc.get("created_at"), now) or now,
            )
        )
        inc("migrated_counts", "ai_analyses")

    # 11. JOURNAL ENTRIES (Fernet encrypted content)
    for doc in collections.get("journal_entries", []):
        raw_id = _doc_id(doc)
        uid = resolve_user(doc.get("user_id"))
        if not raw_id or not uid:
            inc("orphans_skipped", "journal_entries")
            continue
        pg_id = mongo_id_to_uuid("journal_entries", raw_id)
        if dry_run:
            inc("migrated_counts", "journal_entries")
            continue
        assert db is not None
        if db.get(PGJournalEntry, pg_id):
            inc("skipped_existing", "journal_entries")
            continue
        created_at = normalize_datetime(doc.get("created_at"), now) or now
        raw_content = str(doc.get("content") or "")
        db.add(
            PGJournalEntry(
                id=pg_id,
                user_id=uid,
                title=str(doc.get("title") or "Nhật ký"),
                content=encrypt_field(raw_content) or "",
                mood_score=int(doc.get("mood_score") or 3),
                mood_tag=str(doc.get("mood_tag") or "Bình thường"),
                tags_json=doc.get("tags") or doc.get("tags_json"),
                is_private=bool(doc.get("is_private", True)),
                legacy_mongo_id=raw_id,
                created_at=created_at,
                updated_at=normalize_datetime(doc.get("updated_at"), created_at) or created_at,
            )
        )
        inc("migrated_counts", "journal_entries")

    # 12. COMMUNITY POSTS, COMMENTS & REPORTS
    for doc in collections.get("community_posts", []):
        raw_id = _doc_id(doc)
        aid = resolve_user(doc.get("author_id"))
        if not raw_id or not aid:
            inc("orphans_skipped", "community_posts")
            continue
        pg_id = mongo_id_to_uuid("community_posts", raw_id)
        post_id_map[raw_id] = pg_id
        post_id_map[pg_id] = pg_id
        if dry_run:
            inc("migrated_counts", "community_posts")
            continue
        assert db is not None
        if db.get(PGCommunityPost, pg_id):
            inc("skipped_existing", "community_posts")
            continue
        created_at = normalize_datetime(doc.get("created_at"), now) or now
        db.add(
            PGCommunityPost(
                id=pg_id,
                author_id=aid,
                author_name=doc.get("author_name"),
                title=str(doc.get("title") or ""),
                content=str(doc.get("content") or ""),
                category=doc.get("category"),
                tags_json=doc.get("tags") or doc.get("tags_json"),
                images_json=doc.get("images") or doc.get("images_json"),
                is_anonymous=bool(doc.get("is_anonymous", True)),
                likes_count=int(doc.get("likes_count") or 0),
                comments_count=int(doc.get("comments_count") or 0),
                moderation_status=_norm_mod_status(doc.get("moderation_status")),
                is_hidden=bool(doc.get("is_hidden", False)),
                moderated_by=resolve_user(doc.get("moderated_by")) if doc.get("moderated_by") else None,
                moderated_at=normalize_datetime(doc.get("moderated_at")),
                rejected_reason=doc.get("rejected_reason"),
                legacy_mongo_id=raw_id,
                created_at=created_at,
                updated_at=normalize_datetime(doc.get("updated_at"), created_at) or created_at,
            )
        )
        inc("migrated_counts", "community_posts")

    if not dry_run and db is not None:
        db.flush()

    for doc in collections.get("community_comments", []):
        raw_id = _doc_id(doc)
        post_pg_id = post_id_map.get(str(doc.get("post_id") or ""))
        aid = resolve_user(doc.get("author_id"))
        if not raw_id or not post_pg_id or not aid:
            inc("orphans_skipped", "community_comments")
            continue
        pg_id = mongo_id_to_uuid("community_comments", raw_id)
        if dry_run:
            inc("migrated_counts", "community_comments")
            continue
        assert db is not None
        if db.get(PGCommunityComment, pg_id):
            inc("skipped_existing", "community_comments")
            continue
        db.add(
            PGCommunityComment(
                id=pg_id,
                post_id=post_pg_id,
                author_id=aid,
                author_name=doc.get("author_name"),
                content=str(doc.get("content") or ""),
                is_anonymous=bool(doc.get("is_anonymous", False)),
                likes_count=int(doc.get("likes_count") or 0),
                created_at=normalize_datetime(doc.get("created_at"), now) or now,
            )
        )
        inc("migrated_counts", "community_comments")

    for doc in collections.get("community_reports", []):
        raw_id = _doc_id(doc)
        post_pg_id = post_id_map.get(str(doc.get("post_id") or ""))
        rid = resolve_user(doc.get("reporter_id"))
        if not raw_id or not post_pg_id or not rid:
            inc("orphans_skipped", "community_reports")
            continue
        pg_id = mongo_id_to_uuid("community_reports", raw_id)
        if dry_run:
            inc("migrated_counts", "community_reports")
            continue
        assert db is not None
        if db.get(PGCommunityReport, pg_id):
            inc("skipped_existing", "community_reports")
            continue
        db.add(
            PGCommunityReport(
                id=pg_id,
                post_id=post_pg_id,
                reporter_id=rid,
                reason=str(doc.get("reason") or "unspecified"),
                details=doc.get("details"),
                status=str(doc.get("status") or "pending"),
                created_at=normalize_datetime(doc.get("created_at"), now) or now,
            )
        )
        inc("migrated_counts", "community_reports")

    # 13. NOTIFICATIONS, VIP ORDERS, TAROT, NUMEROLOGY, AUDIT LOGS
    for doc in collections.get("notifications", []):
        raw_id = _doc_id(doc)
        uid = resolve_user(doc.get("user_id"))
        if not raw_id or not uid:
            inc("orphans_skipped", "notifications")
            continue
        pg_id = mongo_id_to_uuid("notifications", raw_id)
        if dry_run:
            inc("migrated_counts", "notifications")
            continue
        assert db is not None
        if db.get(PGNotification, pg_id):
            inc("skipped_existing", "notifications")
            continue
        db.add(
            PGNotification(
                id=pg_id,
                user_id=uid,
                title=str(doc.get("title") or "Thông báo"),
                message=str(doc.get("message") or ""),
                notification_type=str(doc.get("notification_type") or doc.get("type") or "system"),
                link=doc.get("link"),
                is_read=bool(doc.get("is_read", False)),
                created_at=normalize_datetime(doc.get("created_at"), now) or now,
            )
        )
        inc("migrated_counts", "notifications")

    for doc in collections.get("vip_orders", []):
        raw_id = _doc_id(doc)
        uid = resolve_user(doc.get("user_id"))
        order_code = str(doc.get("order_code") or "").strip()
        if not raw_id or not uid or not order_code:
            inc("orphans_skipped", "vip_orders")
            continue
        pg_id = mongo_id_to_uuid("vip_orders", raw_id)
        if dry_run:
            inc("migrated_counts", "vip_orders")
            continue
        assert db is not None
        existing = db.execute(
            select(PGVipOrder).where((PGVipOrder.id == pg_id) | (PGVipOrder.order_code == order_code))
        ).scalar_one_or_none()
        if existing:
            inc("skipped_existing", "vip_orders")
            continue
        db.add(
            PGVipOrder(
                id=pg_id,
                order_code=order_code,
                user_id=uid,
                plan_code=str(doc.get("plan_code") or "vip_monthly"),
                plan_name=str(doc.get("plan_name") or "Mind Trace VIP"),
                amount=int(doc.get("amount") or 0),
                currency=str(doc.get("currency") or "VND"),
                status=str(doc.get("status") or "paid"),
                payment_mode=str(doc.get("payment_mode") or "simulation"),
                is_demo_price=bool(doc.get("is_demo_price", True)),
                paid_at=normalize_datetime(doc.get("paid_at")),
                created_at=normalize_datetime(doc.get("created_at"), now) or now,
            )
        )
        inc("migrated_counts", "vip_orders")

    for doc in collections.get("tarot_readings", []):
        raw_id = _doc_id(doc)
        uid = resolve_user(doc.get("user_id"))
        if not raw_id or not uid:
            inc("orphans_skipped", "tarot_readings")
            continue
        pg_id = mongo_id_to_uuid("tarot_readings", raw_id)
        if dry_run:
            inc("migrated_counts", "tarot_readings")
            continue
        assert db is not None
        if db.get(PGTarotReading, pg_id):
            inc("skipped_existing", "tarot_readings")
            continue
        db.add(
            PGTarotReading(
                id=pg_id,
                user_id=uid,
                reading_type=str(doc.get("reading_type") or "daily"),
                question=doc.get("question"),
                cards_drawn_json=doc.get("cards_drawn") or doc.get("cards_drawn_json") or [],
                reflection_guidance=str(doc.get("reflection_guidance") or ""),
                disclaimer=str(doc.get("disclaimer") or ""),
                created_at=normalize_datetime(doc.get("created_at"), now) or now,
            )
        )
        inc("migrated_counts", "tarot_readings")

    for doc in collections.get("numerology_records", []):
        raw_id = _doc_id(doc)
        uid = resolve_user(doc.get("user_id"))
        if not raw_id or not uid:
            inc("orphans_skipped", "numerology_records")
            continue
        pg_id = mongo_id_to_uuid("numerology_records", raw_id)
        if dry_run:
            inc("migrated_counts", "numerology_records")
            continue
        assert db is not None
        if db.get(PGNumerologyRecord, pg_id):
            inc("skipped_existing", "numerology_records")
            continue
        db.add(
            PGNumerologyRecord(
                id=pg_id,
                user_id=uid,
                full_name=str(doc.get("full_name") or ""),
                birth_date=str(doc.get("birth_date") or ""),
                life_path_number=int(doc.get("life_path_number") or 1),
                result_json=doc.get("result") or doc.get("result_json"),
                created_at=normalize_datetime(doc.get("created_at"), now) or now,
            )
        )
        inc("migrated_counts", "numerology_records")

    for doc in collections.get("audit_logs", []):
        raw_id = _doc_id(doc)
        if not raw_id:
            inc("orphans_skipped", "audit_logs")
            continue
        pg_id = mongo_id_to_uuid("audit_logs", raw_id)
        if dry_run:
            inc("migrated_counts", "audit_logs")
            continue
        assert db is not None
        if db.get(PGAuditLog, pg_id):
            inc("skipped_existing", "audit_logs")
            continue
        db.add(
            PGAuditLog(
                id=pg_id,
                admin_id=resolve_user(doc.get("admin_id")) if doc.get("admin_id") else None,
                admin_email=doc.get("admin_email"),
                user_id=resolve_user(doc.get("user_id")) if doc.get("user_id") else None,
                action=str(doc.get("action") or "unknown"),
                target_type=str(doc.get("target_type") or "system"),
                target_id=str(doc.get("target_id")) if doc.get("target_id") is not None else None,
                reason=doc.get("reason"),
                metadata_json=doc.get("metadata") or doc.get("metadata_json"),
                ip_address=doc.get("ip_address"),
                created_at=normalize_datetime(doc.get("created_at"), now) or now,
            )
        )
        inc("migrated_counts", "audit_logs")

    if not dry_run and db is not None:
        db.commit()
        # Post-migration reconciliation counts
        tables = [
            ("users", PGUser),
            ("user_profiles", PGUserProfile),
            ("professionals", PGProfessional),
            ("appointments", PGAppointment),
            ("consultation_conversations", PGConsultationConversation),
            ("consultation_messages", PGConsultationMessage),
            ("friendships", PGFriendship),
            ("direct_messages", PGDirectMessage),
            ("ai_conversations", PGAIConversation),
            ("ai_messages", PGAIMessage),
            ("screening_results", PGScreeningResult),
            ("emotion_checkins", PGEmotionCheckin),
            ("ai_analyses", PGAIAnalysis),
            ("journal_entries", PGJournalEntry),
            ("community_posts", PGCommunityPost),
            ("community_comments", PGCommunityComment),
            ("community_reports", PGCommunityReport),
            ("notifications", PGNotification),
            ("vip_orders", PGVipOrder),
            ("tarot_readings", PGTarotReading),
            ("numerology_records", PGNumerologyRecord),
            ("audit_logs", PGAuditLog),
        ]
        for name, model in tables:
            count = db.execute(select(func.count()).select_from(model)).scalar_one()
            report["target_counts"][name] = int(count)

    return report


MONGO_COLLECTIONS: Tuple[str, ...] = (
    "users",
    "professionals",
    "appointments",
    "consultation_conversations",
    "consultation_messages",
    "friendships",
    "direct_messages",
    "ai_conversations",
    "ai_messages",
    "screening_results",
    "emotion_checkins",
    "ai_analyses",
    "journal_entries",
    "community_posts",
    "community_comments",
    "community_reports",
    "notifications",
    "vip_orders",
    "tarot_readings",
    "numerology_records",
    "audit_logs",
)


def load_mongo_collections(mongo_uri: str, db_name: str) -> Dict[str, List[Dict[str, Any]]]:
    """Read-only snapshot load from MongoDB."""
    import certifi
    from pymongo import MongoClient

    kwargs: Dict[str, Any] = {"serverSelectionTimeoutMS": 10000}
    if "mongodb+srv://" in mongo_uri or "tls=true" in mongo_uri.lower():
        kwargs["tlsCAFile"] = certifi.where()

    client = MongoClient(mongo_uri, **kwargs)
    try:
        mdb = client[db_name]
        data: Dict[str, List[Dict[str, Any]]] = {}
        for coll_name in MONGO_COLLECTIONS:
            docs = list(mdb[coll_name].find({}))
            # Project A stores journals in MongoDB collection 'journals'
            if coll_name == "journal_entries":
                docs = docs + list(mdb["journals"].find({}))
            data[coll_name] = docs
            logger.info("Loaded MongoDB collection '%s': %d documents", coll_name, len(docs))
        return data
    finally:
        client.close()


def main(argv: Optional[Iterable[str]] = None) -> int:
    from app.core.config import settings

    parser = argparse.ArgumentParser(description="Migrate Mind Trace AI data from MongoDB to PostgreSQL/SQLAlchemy.")
    mode_group = parser.add_mutually_exclusive_group()
    mode_group.add_argument("--dry-run", action="store_true", default=True, help="Validate & report only (default).")
    mode_group.add_argument("--apply", action="store_true", default=False, help="Apply migration into SQL database.")
    parser.add_argument(
        "--mongo-uri",
        default=os.getenv("MONGODB_URI") or settings.MONGODB_URI,
        help="MongoDB connection URI (read-only).",
    )
    parser.add_argument(
        "--mongo-db",
        default=os.getenv("MONGODB_DB_NAME") or settings.MONGODB_DB_NAME or "mind_trace_ai",
        help="MongoDB DB name.",
    )
    parser.add_argument(
        "--pg-url",
        default=os.getenv("DATABASE_URL") or settings.DATABASE_URL,
        help="Target PostgreSQL/SQLite SQLAlchemy URL.",
    )
    parser.add_argument("--report-out", default="", help="Optional path to write sanitized JSON reconciliation report.")
    args = parser.parse_args(list(argv) if argv is not None else None)

    is_dry_run = not args.apply
    if not args.mongo_uri:
        logger.error("MONGODB_URI is required (pass --mongo-uri or set MONGODB_URI).")
        return 2

    dataset = load_mongo_collections(args.mongo_uri, args.mongo_db)

    db_session: Optional[Session] = None
    engine = None
    try:
        if not is_dry_run:
            if not args.pg_url:
                logger.error("Target --pg-url or DATABASE_URL is required when using --apply.")
                return 2
            engine = create_engine(args.pg_url, pool_pre_ping=True, future=True)
            PGBase.metadata.create_all(bind=engine)
            SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
            db_session = SessionLocal()

        report = migrate_dataset(dataset, db_session, dry_run=is_dry_run)
        logger.info("Migration completed (mode=%s). Migrated counts: %s", report["mode"], report["migrated_counts"])

        if args.report_out:
            out_path = Path(args.report_out)
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
            logger.info("Sanitized reconciliation report written to %s", out_path)
        else:
            print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0
    finally:
        if db_session is not None:
            db_session.close()
        if engine is not None:
            engine.dispose()


if __name__ == "__main__":
    raise SystemExit(main())
