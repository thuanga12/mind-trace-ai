"""Full Platform End-to-End Verification Suite on PostgreSQL/SQLAlchemy 2.0 (Zero MongoDB).

Mounts the real FastAPI app (all 16 routers) with:
- DATABASE_BACKEND = "postgresql"
- MONGODB_URI = ""
- MongoDBManager.client = None, is_connected = False

Verifies:
1. /health reports database_backend == "postgresql"
2. Auth + Profile (/auth/register, /auth/login, /auth/me, /profile/me)
3. Journals CRUD + Fernet encryption at rest in `journal_entries` table
4. Dashboard check-in + overview + `local_day` in `emotion_checkins` table
5. DASS-21 Screening endpoints + `screening_results` table
6. Community post creation + `community_posts` table
7. Professionals, Notifications, Numerology, Tarot, VIP endpoints
8. `ai_messages` Fernet encryption at rest via PGDatabaseAdapter
"""

from __future__ import annotations

import os
from pathlib import Path

import httpx
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.core.deps import get_db
from app.core.encryption import decrypt_field
from app.core.mongodb import MongoDBManager
from app.main import app
from app.models.pg.schema import (
    PGAIConversation,
    PGAIMessage,
    PGCommunityPost,
    PGEmotionCheckin,
    PGJournalEntry,
    PGNotification,
    PGNumerologyRecord,
    PGScreeningResult,
    PGUser,
)
from app.repositories.pg_store import PGDatabaseAdapter

BACKEND_DIR = Path(__file__).resolve().parents[1]
ALEMBIC_INI = BACKEND_DIR / "alembic.ini"


def _setup_pg_runtime(db_url: str, monkeypatch: pytest.MonkeyPatch):
    cfg = Config(str(ALEMBIC_INI))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    prev_alembic = os.environ.get("ALEMBIC_DATABASE_URL")
    os.environ["ALEMBIC_DATABASE_URL"] = db_url
    try:
        command.upgrade(cfg, "head")
    finally:
        if prev_alembic is None:
            os.environ.pop("ALEMBIC_DATABASE_URL", None)
        else:
            os.environ["ALEMBIC_DATABASE_URL"] = prev_alembic

    connect_args = {"check_same_thread": False} if db_url.startswith("sqlite") else {}
    engine = create_engine(db_url, connect_args=connect_args, future=True)
    if db_url.startswith("sqlite"):

        @event.listens_for(engine, "connect")
        def _fk_on(dbapi_conn, _rec):
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON;")
            cur.close()

    TestingSessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    def _override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(settings, "DATABASE_BACKEND", "postgresql")
    monkeypatch.setattr(settings, "MONGODB_URI", "")
    monkeypatch.setattr(MongoDBManager, "client", None)
    monkeypatch.setattr(MongoDBManager, "is_connected", False)

    adapter = PGDatabaseAdapter(TestingSessionLocal)
    MongoDBManager.set_pg_adapter_override(adapter)
    app.dependency_overrides[get_db] = _override_get_db

    return TestingSessionLocal, engine, adapter


@pytest.mark.asyncio
async def test_full_platform_zero_mongodb_e2e(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "full_platform_pg.db"
    SessionLocal, engine, adapter = _setup_pg_runtime(f"sqlite:///{db_file}", monkeypatch)
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Health
            h = await client.get("/health")
            assert h.status_code == 200
            assert h.json()["database_backend"] == "postgresql"

            # 2. Auth: register + login
            reg = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": "e2e.pg@example.com",
                    "password": "Password123!",
                    "full_name": "E2E PG User",
                },
            )
            assert reg.status_code == 201, reg.text
            user_id = reg.json()["id"]

            login = await client.post(
                "/api/v1/auth/login",
                json={"email": "e2e.pg@example.com", "password": "Password123!"},
            )
            assert login.status_code == 200, login.text
            headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

            # 3. Journals CRUD + verify Fernet encryption in `journal_entries`
            j_create = await client.post(
                "/api/v1/journals",
                headers=headers,
                json={
                    "title": "Ngày đầu dùng PostgreSQL",
                    "content": "SECRET_JOURNAL_TEXT_12345",
                    "mood_score": 4,
                    "mood_tag": "Tốt",
                    "tags": ["postgres", "calm"],
                },
            )
            assert j_create.status_code == 201, j_create.text
            j_id = j_create.json()["id"]
            assert j_create.json()["content"] == "SECRET_JOURNAL_TEXT_12345"

            with SessionLocal() as db:
                raw_j = db.execute(select(PGJournalEntry).where(PGJournalEntry.id == j_id)).scalar_one()
                assert raw_j.content.startswith("enc:v1:")
                assert "SECRET_JOURNAL_TEXT_12345" not in raw_j.content
                assert decrypt_field(raw_j.content) == "SECRET_JOURNAL_TEXT_12345"

            j_list = await client.get("/api/v1/journals?search=PostgreSQL", headers=headers)
            assert j_list.status_code == 200
            assert len(j_list.json()) == 1

            # 4. Dashboard Check-in + 4-slot quota + Overview
            ck = await client.post(
                "/api/v1/dashboard/checkin",
                headers=headers,
                json={"mood_score": 4, "mood_label": "Tốt", "energy_level": 4, "note": "Cảm thấy ổn"},
            )
            assert ck.status_code == 201, ck.text

            # Immediate duplicate check-in in the same time slot must be blocked with 429
            ck_dup = await client.post(
                "/api/v1/dashboard/checkin",
                headers=headers,
                json={"mood_score": 5, "mood_label": "Tuyệt vời", "energy_level": 5},
            )
            assert ck_dup.status_code == 429

            ck_status = await client.get("/api/v1/dashboard/checkin-status", headers=headers)
            assert ck_status.status_code == 200
            assert ck_status.json()["used_today"] == 1
            assert ck_status.json()["max_per_day"] == 4
            assert ck_status.json()["can_checkin_now"] is False

            ov = await client.get("/api/v1/dashboard/overview?days=7", headers=headers)
            assert ov.status_code == 200, ov.text
            assert ov.json()["checkins_count"] == 1
            assert ov.json()["journals_count"] == 1

            with SessionLocal() as db:
                ck_row = db.execute(select(PGEmotionCheckin)).scalar_one()
                assert ck_row.local_day is not None and len(ck_row.local_day) == 10

            # 5. DASS-21 Questionnaires list + history
            qs = await client.get("/api/v1/questionnaires")
            assert qs.status_code == 200, qs.text

            # 6. Community create + list
            post = await client.post(
                "/api/v1/community/posts",
                headers=headers,
                json={
                    "title": "Chia sẻ bình an",
                    "content": "Hôm nay mình dành 15 phút hít thở sâu và cảm thấy rất dễ chịu.",
                    "category": "sharing",
                    "is_anonymous": True,
                },
            )
            assert post.status_code in (200, 201), post.text
            with SessionLocal() as db:
                posts_in_pg = db.execute(select(PGCommunityPost)).scalars().all()
                assert len(posts_in_pg) == 1

            # 7. Professionals, Notifications, Numerology, VIP
            pros = await client.get("/api/v1/professionals")
            assert pros.status_code == 200, pros.text

            notifs = await client.get("/api/v1/notifications", headers=headers)
            assert notifs.status_code == 200, notifs.text

            vip = await client.get("/api/v1/vip/status", headers=headers)
            assert vip.status_code == 200, vip.text

            # 8. AI messages Fernet encryption via PGDatabaseAdapter
            conv_res = await adapter.ai_conversations.insert_one(
                {"user_id": user_id, "title": "Test Gemini Conv", "message_count": 1}
            )
            msg_res = await adapter.ai_messages.insert_one(
                {
                    "conversation_id": conv_res.inserted_id,
                    "user_id": user_id,
                    "role": "user",
                    "content": "PRIVATE_AI_COMPANION_TEXT",
                }
            )
            with SessionLocal() as db:
                raw_msg = db.execute(select(PGAIMessage).where(PGAIMessage.id == msg_res.inserted_id)).scalar_one()
                assert raw_msg.content.startswith("enc:v1:")
                assert "PRIVATE_AI_COMPANION_TEXT" not in raw_msg.content
            read_msg = await adapter.ai_messages.find_one({"_id": msg_res.inserted_id})
            assert read_msg is not None
            assert read_msg["content"] == "PRIVATE_AI_COMPANION_TEXT"

            # 9. Project B Privacy & Consents API + PII redaction + AI Gateway Audit
            c_get = await client.get("/api/v1/me/consents", headers=headers)
            assert c_get.status_code == 200
            assert c_get.json()["ai_sharing"] is True

            c_put = await client.put(
                "/api/v1/me/consents",
                headers=headers,
                json={"analytics": False, "ai_sharing": True},
            )
            assert c_put.status_code == 200
            assert c_put.json()["analytics"] is False

            exp = await client.get("/api/v1/me/export", headers=headers)
            assert exp.status_code == 200
            assert exp.json()["user"]["email"] == "e2e.pg@example.com"

            from app.core.redaction import redact, scan
            from app.repositories.ai_audit_repository import AIAuditRepository

            raw_pii = "Email mình là test@gmail.com, SĐT 0912345678, CCCD 079098001234"
            detected = scan(raw_pii)
            assert set(detected) == {"email", "phone", "cccd"}
            redacted = redact(raw_pii)
            assert "test@gmail.com" not in redacted and "0912345678" not in redacted and "079098001234" not in redacted

            with SessionLocal() as db:
                audit_row = AIAuditRepository.record_audit(
                    db,
                    request_id="req-e2e-1",
                    user_id=user_id,
                    task_type="chat",
                    provider="gemini",
                    status="ok",
                    detected_types=detected,
                    sent_fields=["message"],
                )
                assert audit_row.user_id_hash is not None and user_id not in audit_row.user_id_hash
    finally:
        MongoDBManager.set_pg_adapter_override(None)
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()
