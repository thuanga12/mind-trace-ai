"""Phase 2 Verification Suite: SQLAlchemy 2.0 Schema, Alembic Migrations, Encryption & Data Migration.

NOTE:
- SQLite unit tests verify ORM metadata, Alembic upgrade/downgrade, constraints, Fernet encryption,
  and deterministic MongoDB -> SQL migration logic.
- Live PostgreSQL integration test runs automatically when POSTGRES_TEST_DATABASE_URL is set.
  SQLite passing does NOT substitute for live PostgreSQL integration verification.
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, event, inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.core.encryption import compute_blind_index, decrypt_field, encrypt_field, pseudonymize_user_id
from app.models.pg.base import PGBase
from app.models.pg.schema import (
    PGAIMessage,
    PGAppointment,
    PGConsultationConversation,
    PGConsultationConversationAppointment,
    PGConsultationMessage,
    PGEmotionCheckin,
    PGFriendship,
    PGJournalEntry,
    PGProfessional,
    PGTarotDailyUsage,
    PGUser,
    PGUserConsent,
    PGVipOrder,
)
from scripts.migrate_mongo_to_pg import migrate_dataset, mongo_id_to_uuid

BACKEND_DIR = Path(__file__).resolve().parents[1]
ALEMBIC_INI = BACKEND_DIR / "alembic.ini"

EXPECTED_TABLES = {
    "users",
    "user_profiles",
    "identity_vault",
    "refresh_tokens",
    "professionals",
    "professional_verifications",
    "appointments",
    "professional_client_notes",
    "consultation_conversations",
    "consultation_conversation_appointments",
    "consultation_messages",
    "friendships",
    "direct_messages",
    "ai_conversations",
    "ai_messages",
    "ai_chat_usage",
    "ai_gateway_audit",
    "screening_results",
    "incomplete_screenings",
    "research_samples",
    "emotion_checkins",
    "ai_analyses",
    "journal_entries",
    "community_posts",
    "community_comments",
    "community_reactions",
    "community_reports",
    "notifications",
    "device_tokens",
    "vip_orders",
    "tarot_readings",
    "tarot_daily_usage",
    "numerology_records",
    "audit_logs",
    "idempotency_keys",
    "user_consents",
    "expert_consents",
    "analytics_user_snapshots",
}


def _make_sqlite_engine(db_path: Path):
    engine = create_engine(f"sqlite:///{db_path}", future=True)

    @event.listens_for(engine, "connect")
    def _enable_fk(dbapi_conn, _conn_record):
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.close()

    return engine


def _run_alembic(db_url: str, action: str, revision: str) -> None:
    cfg = Config(str(ALEMBIC_INI))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    prev = os.environ.get("ALEMBIC_DATABASE_URL")
    os.environ["ALEMBIC_DATABASE_URL"] = db_url
    try:
        if action == "upgrade":
            command.upgrade(cfg, revision)
        elif action == "downgrade":
            command.downgrade(cfg, revision)
        else:
            raise ValueError(f"Unsupported alembic action: {action}")
    finally:
        if prev is None:
            os.environ.pop("ALEMBIC_DATABASE_URL", None)
        else:
            os.environ["ALEMBIC_DATABASE_URL"] = prev


def test_alembic_upgrade_downgrade_roundtrip_sqlite(tmp_path: Path):
    db_file = tmp_path / "alembic_roundtrip.db"
    db_url = f"sqlite:///{db_file}"

    _run_alembic(db_url, "upgrade", "head")
    engine = _make_sqlite_engine(db_file)
    try:
        tables = set(inspect(engine).get_table_names())
        assert EXPECTED_TABLES.issubset(tables), f"Missing tables: {EXPECTED_TABLES - tables}"
    finally:
        engine.dispose()

    _run_alembic(db_url, "downgrade", "base")
    engine = _make_sqlite_engine(db_file)
    try:
        tables = set(inspect(engine).get_table_names()) - {"alembic_version"}
        assert tables == set(), f"Tables left behind after downgrade: {tables}"
    finally:
        engine.dispose()

    _run_alembic(db_url, "upgrade", "head")
    engine = _make_sqlite_engine(db_file)
    try:
        tables = set(inspect(engine).get_table_names())
        assert EXPECTED_TABLES.issubset(tables)
    finally:
        engine.dispose()


def test_encryption_and_blind_index_primitives():
    plaintext = "Hôm nay mình cảm thấy nhẹ nhõm hơn sau buổi nói chuyện cùng chuyên gia."
    ciphertext = encrypt_field(plaintext)
    assert ciphertext is not None
    assert ciphertext.startswith("enc:v1:")
    assert plaintext not in ciphertext
    assert decrypt_field(ciphertext) == plaintext

    # Legacy unencrypted passthrough remains readable
    assert decrypt_field("legacy plain text") == "legacy plain text"

    # Blind index is deterministic and case/whitespace-insensitive
    idx1 = compute_blind_index("User@Example.COM ")
    idx2 = compute_blind_index("user@example.com")
    assert idx1 == idx2 and len(idx1) == 64

    # Pseudonymization is deterministic and irreversible
    pseudo1 = pseudonymize_user_id("user-123")
    pseudo2 = pseudonymize_user_id("user-123")
    assert pseudo1 == pseudo2 and "user-123" not in pseudo1


def test_unique_and_check_constraints_sqlite(tmp_path: Path):
    db_file = tmp_path / "constraints.db"
    _run_alembic(f"sqlite:///{db_file}", "upgrade", "head")
    engine = _make_sqlite_engine(db_file)
    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    with SessionLocal() as db:
        u1 = PGUser(id="u-1", email="u1@example.com", full_name="U1", hashed_password="h", role="USER")
        u2 = PGUser(id="u-2", email="u2@example.com", full_name="U2", hashed_password="h", role="PROFESSIONAL")
        db.add_all([u1, u2])
        db.flush()
        p1 = PGProfessional(id="pro-1", user_id="u-2", full_name="Dr. A")
        db.add(p1)
        db.commit()

        # Duplicate email fails
        db.add(PGUser(id="u-dup", email="u1@example.com", full_name="Dup", hashed_password="h", role="USER"))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

        # Invalid role fails CHECK constraint
        db.add(PGUser(id="u-bad", email="bad@example.com", full_name="Bad", hashed_password="h", role="SUPERADMIN"))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

        # Consultation conversation unique (user_id, professional_id)
        db.add(PGConsultationConversation(id="c-1", user_id="u-1", professional_id="pro-1"))
        db.commit()
        db.add(PGConsultationConversation(id="c-2", user_id="u-1", professional_id="pro-1"))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

        # Friendship pair_key unique
        db.add(PGFriendship(id="f-1", pair_key="u-1__u-2", requester_id="u-1", addressee_id="u-2"))
        db.commit()
        db.add(PGFriendship(id="f-2", pair_key="u-1__u-2", requester_id="u-2", addressee_id="u-1"))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

        # VIP order_code unique
        db.add(PGVipOrder(id="v-1", order_code="MT-001", user_id="u-1", plan_code="vip", plan_name="VIP", amount=1000))
        db.commit()
        db.add(PGVipOrder(id="v-2", order_code="MT-001", user_id="u-1", plan_code="vip", plan_name="VIP", amount=1000))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

        # Tarot daily usage unique (subject_key, local_day)
        db.add(PGTarotDailyUsage(id="t-1", subject_key="guest:abc", local_day="2026-11-30", draws_used=1))
        db.commit()
        db.add(PGTarotDailyUsage(id="t-2", subject_key="guest:abc", local_day="2026-11-30", draws_used=2))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

        # User consent unique (user_id, consent_type)
        db.add(PGUserConsent(id="uc-1", user_id="u-1", consent_type="service", accepted=True))
        db.commit()
        db.add(PGUserConsent(id="uc-2", user_id="u-1", consent_type="service", accepted=False))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

        # Mood score range CHECK
        db.add(PGEmotionCheckin(id="ec-bad", user_id="u-1", mood_score=9, mood_label="Invalid"))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

    engine.dispose()


def _sample_mongo_dataset():
    now_iso = datetime(2026, 11, 30, 3, 0, tzinfo=timezone.utc).isoformat()
    return {
        "users": [
            {
                "_id": "65f100000000000000000001",
                "email": "secret.user@example.com",
                "full_name": "Nguyen Van A",
                "hashed_password": "$2b$12$fakehashedpassword",
                "role": "USER",
                "is_vip": True,
                "vip_status": "active",
                "created_at": now_iso,
            },
            {
                "_id": "65f100000000000000000002",
                "email": "dr.tamly@example.com",
                "full_name": "TS. Tran Thi B",
                "hashed_password": "$2b$12$fakehashedpassword2",
                "role": "PROFESSIONAL",
                "created_at": now_iso,
            },
        ],
        "professionals": [
            {
                "_id": "65f200000000000000000001",
                "user_id": "65f100000000000000000002",
                "full_name": "TS. Tran Thi B",
                "title": "Chuyên gia Tâm lý Lâm sàng",
                "is_verified": True,
                "created_at": now_iso,
            }
        ],
        "appointments": [
            {
                "_id": "65f300000000000000000001",
                "user_id": "65f100000000000000000001",
                "professional_id": "65f200000000000000000001",
                "scheduled_time": "2026-12-01 09:00",
                "status": "confirmed",
                "created_at": now_iso,
            },
            # Orphan appointment (non-existent user) -> must be skipped safely
            {
                "_id": "65f300000000000000000999",
                "user_id": "nonexistent-user",
                "professional_id": "65f200000000000000000001",
                "scheduled_time": "2026-12-02 10:00",
            },
        ],
        "consultation_conversations": [
            {
                "_id": "65f400000000000000000001",
                "user_id": "65f100000000000000000001",
                "professional_id": "65f200000000000000000001",
                "appointment_ids": ["65f300000000000000000001"],
                "created_at": now_iso,
            },
            # Duplicate conversation for same (user, pro) -> must deduplicate cleanly
            {
                "_id": "65f400000000000000000002",
                "user_id": "65f100000000000000000001",
                "professional_id": "65f200000000000000000001",
                "created_at": now_iso,
            },
        ],
        "consultation_messages": [
            {
                "_id": "65f500000000000000000001",
                "conversation_id": "65f400000000000000000002",  # points to duplicate conv, must remap!
                "sender_id": "65f100000000000000000001",
                "sender_role": "USER",
                "sender_name": "Nguyen Van A",
                "content": "Em muốn trao đổi riêng về giấc ngủ gần đây.",
                "created_at": now_iso,
            }
        ],
        "ai_conversations": [
            {
                "_id": "65f600000000000000000001",
                "user_id": "65f100000000000000000001",
                "title": "Tâm sự cuối ngày",
                "message_count": 1,
                "created_at": now_iso,
            }
        ],
        "ai_messages": [
            {
                "_id": "65f700000000000000000001",
                "conversation_id": "65f600000000000000000001",
                "user_id": "65f100000000000000000001",
                "role": "user",
                "content": "PRIVATE_AI_MESSAGE_DO_NOT_LEAK",
                "created_at": now_iso,
            }
        ],
        "journal_entries": [
            {
                "_id": "65f800000000000000000001",
                "user_id": "65f100000000000000000001",
                "title": "Nhật ký tối",
                "content": "PRIVATE_JOURNAL_CONTENT_DO_NOT_LEAK",
                "mood_score": 4,
                "created_at": now_iso,
            }
        ],
        "screening_results": [
            {
                "_id": "65f900000000000000000001",
                "user_id": "65f100000000000000000001",
                "questionnaire_code": "DASS-21",
                "score": 14,
                "max_score": 42,
                "severity_level": "mild",
                "answers": {"q1": 1, "q2": 0},
                "created_at": now_iso,
            }
        ],
        "community_posts": [
            {
                "_id": "65fa00000000000000000001",
                "author_id": "65f100000000000000000001",
                "title": "Chia sẻ nhỏ",
                "content": "Hôm nay trời đẹp.",
                "moderation_status": "APPROVED",
                "images": [{"public_id": "mind_trace/post_1", "delivery_type": "authenticated"}],
                "created_at": now_iso,
            }
        ],
    }


def test_deterministic_uuid_v5_and_dry_run_apply_idempotency(tmp_path: Path):
    assert mongo_id_to_uuid("users", "65f100000000000000000001") == mongo_id_to_uuid(
        "users", "65f100000000000000000001"
    )
    assert mongo_id_to_uuid("users", "65f100000000000000000001") != mongo_id_to_uuid(
        "appointments", "65f100000000000000000001"
    )

    dataset = _sample_mongo_dataset()

    # 1. Dry-run writes nothing and produces sanitized report
    dry_report = migrate_dataset(dataset, None, dry_run=True)
    assert dry_report["mode"] == "dry_run"
    assert dry_report["migrated_counts"]["users"] == 2
    assert dry_report["migrated_counts"]["appointments"] == 1
    assert dry_report["orphans_skipped"]["appointments"] == 1
    assert dry_report["migrated_counts"]["consultation_conversations"] == 1
    assert dry_report["skipped_existing"]["consultation_conversations"] == 1

    # Verify zero sensitive strings in report JSON
    serialized = json.dumps(dry_report)
    assert "secret.user@example.com" not in serialized
    assert "PRIVATE_JOURNAL_CONTENT_DO_NOT_LEAK" not in serialized
    assert "PRIVATE_AI_MESSAGE_DO_NOT_LEAK" not in serialized

    # 2. Apply to SQLite DB created via Alembic
    db_file = tmp_path / "migration_apply.db"
    _run_alembic(f"sqlite:///{db_file}", "upgrade", "head")
    engine = _make_sqlite_engine(db_file)
    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    with SessionLocal() as db:
        apply_report = migrate_dataset(dataset, db, dry_run=False)
        assert apply_report["target_counts"]["users"] == 2
        assert apply_report["target_counts"]["professionals"] == 1
        assert apply_report["target_counts"]["appointments"] == 1
        assert apply_report["target_counts"]["consultation_conversations"] == 1
        assert apply_report["target_counts"]["consultation_messages"] == 1
        assert apply_report["target_counts"]["journal_entries"] == 1
        assert apply_report["target_counts"]["ai_messages"] == 1
        assert apply_report["target_counts"]["screening_results"] == 1
        assert apply_report["target_counts"]["community_posts"] == 1

        # Verify journal & AI message are encrypted at rest and decrypt properly
        journal = db.execute(select(PGJournalEntry)).scalar_one()
        assert journal.content.startswith("enc:v1:")
        assert "PRIVATE_JOURNAL_CONTENT_DO_NOT_LEAK" not in journal.content
        assert decrypt_field(journal.content) == "PRIVATE_JOURNAL_CONTENT_DO_NOT_LEAK"

        ai_msg = db.execute(select(PGAIMessage)).scalar_one()
        assert ai_msg.content.startswith("enc:v1:")
        assert decrypt_field(ai_msg.content) == "PRIVATE_AI_MESSAGE_DO_NOT_LEAK"

        # Verify consultation message remapped to canonical deduplicated conversation
        conv = db.execute(select(PGConsultationConversation)).scalar_one()
        cmsg = db.execute(select(PGConsultationMessage)).scalar_one()
        assert cmsg.conversation_id == conv.id
        links = db.execute(select(PGConsultationConversationAppointment)).scalars().all()
        assert len(links) == 1

        # 3. Re-running apply is 100% idempotent
        rerun_report = migrate_dataset(dataset, db, dry_run=False)
        assert rerun_report["target_counts"]["users"] == 2
        assert rerun_report["target_counts"]["consultation_conversations"] == 1
        assert rerun_report["target_counts"]["consultation_messages"] == 1
        assert rerun_report["skipped_existing"]["users"] == 2

    engine.dispose()


@pytest.mark.skipif(
    not os.getenv("POSTGRES_TEST_DATABASE_URL"),
    reason="POSTGRES_TEST_DATABASE_URL not set; live PostgreSQL integration test requires a PostgreSQL test DB.",
)
def test_live_postgresql_alembic_and_migration():
    pg_url = os.environ["POSTGRES_TEST_DATABASE_URL"]
    _run_alembic(pg_url, "upgrade", "head")
    engine = create_engine(pg_url, pool_pre_ping=True, future=True)
    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    try:
        tables = set(inspect(engine).get_table_names())
        assert EXPECTED_TABLES.issubset(tables)
        with SessionLocal() as db:
            report = migrate_dataset(_sample_mongo_dataset(), db, dry_run=False)
            assert report["target_counts"]["users"] >= 2
            assert report["target_counts"]["consultation_conversations"] >= 1
    finally:
        engine.dispose()
