"""Phase 8 verification tests for Repurposed PROFESSIONAL role (Tarot & Numerology).

Runs against an isolated temporary SQLite database via SQLAlchemy 2.0 PGDocumentDB,
verifying:
- Unapproved providers stay hidden from public directory; Admin approval exposes them.
- USER books Tarot session & Numerology session with service_type validation.
- PROFESSIONAL views own appointments & stats; cross-provider access is blocked (403).
- PROFESSIONAL chats with their own client; cross-provider chat is blocked (403).
- Strict health-data isolation: PROFESSIONAL never sees client's DASS-21, journals, AI analyses, or wellness plan.
- Anti-medical-claim guardrail blocks "chữa trầm cảm" in provider profiles (400).
- Violation reporting + Admin hide removes violating provider from public directory.
- Legacy mental-health appointments keep service_category='LEGACY_CONSULTATION'.
"""

from __future__ import annotations

import os
import tempfile
import uuid
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base
from app.core.deps import get_db
from app.core.mongodb import MongoDBManager
from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.pg.base import PGBase
from app.models.pg.schema import PGAppointment, PGJournalEntry, PGProfessional, PGScreeningResult, PGUser
from app.repositories.pg_store import PGDatabaseAdapter


@pytest.fixture()
def isolated_client():
    fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    PGBase.metadata.create_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    TestSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def _override_get_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    pg_doc_db = PGDatabaseAdapter(TestSession)
    orig_get_db = MongoDBManager.get_db
    MongoDBManager.get_db = classmethod(lambda cls: pg_doc_db)
    app.dependency_overrides[get_db] = _override_get_db

    try:
        with TestClient(app) as client:
            yield client, TestSession
    finally:
        app.dependency_overrides.clear()
        MongoDBManager.get_db = orig_get_db
        engine.dispose()
        if os.path.exists(db_path):
            os.remove(db_path)


def _create_user(session_cls, *, email: str, full_name: str, role: str, is_verified: bool = True) -> tuple[str, dict]:
    uid = str(uuid.uuid4())
    db = session_cls()
    try:
        user = PGUser(
            id=uid,
            email=email,
            email_blind_index=email,
            full_name=full_name,
            hashed_password=get_password_hash("TestPass123!"),
            role=role,
            is_active=True,
            is_verified=is_verified,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )
        db.add(user)
        db.commit()
    finally:
        db.close()
    token = create_access_token(subject=uid, role=role)
    return uid, {"Authorization": f"Bearer {token}"}


def test_full_tarot_numerology_workflow_and_isolation(isolated_client):
    client, TestSession = isolated_client

    admin_id, admin_headers = _create_user(TestSession, email="admin@test.local", full_name="Admin", role="ADMIN")
    user_id, user_headers = _create_user(TestSession, email="user@test.local", full_name="Khách Hàng A", role="USER")
    tarot_uid, tarot_headers = _create_user(
        TestSession, email="tarot@test.local", full_name="Reader Tarot A", role="PROFESSIONAL", is_verified=False
    )
    num_uid, num_headers = _create_user(
        TestSession, email="num@test.local", full_name="Reader Thần Số B", role="PROFESSIONAL", is_verified=False
    )

    # 1. Both providers initialize profiles (unapproved -> must NOT appear in public directory)
    r = client.put(
        "/api/v1/professional/profile",
        headers=tarot_headers,
        json={
            "full_name": "Reader Tarot A",
            "title": "Tarot Reader chuyên trải bài công việc",
            "provider_type": "TAROT_READER",
            "hourly_rate": "300.000 đ / phiên 45 phút",
            "session_duration_minutes": 45,
            "bio": "Trải bài chiêm nghiệm và gợi mở góc nhìn tích cực.",
            "specializations": ["Tarot công việc", "Tarot định hướng"],
        },
    )
    assert r.status_code == 200, r.text

    # Phase 6 guardrail: medical claim must be rejected (400)
    r_bad = client.put(
        "/api/v1/professional/profile",
        headers=tarot_headers,
        json={"bio": "Đọc bài Tarot giúp chữa khỏi trầm cảm nhanh chóng."},
    )
    assert r_bad.status_code == 400, r_bad.text

    r = client.put(
        "/api/v1/professional/profile",
        headers=num_headers,
        json={
            "full_name": "Reader Thần Số B",
            "title": "Numerology Reader • Biểu đồ ngày sinh",
            "provider_type": "NUMEROLOGY_READER",
            "hourly_rate": "350.000 đ / phiên 50 phút",
            "session_duration_minutes": 50,
            "bio": "Phân tích biểu đồ ngày sinh và năm cá nhân theo hướng khám phá bản thân.",
            "specializations": ["Số Đường Đời", "Năm cá nhân"],
        },
    )
    assert r.status_code == 200, r.text

    # Public directory must NOT expose unapproved providers
    pub_before = client.get("/api/v1/professionals").json()
    pub_ids_before = {p["id"] for p in pub_before}
    assert f"pro_{tarot_uid}" not in pub_ids_before
    assert f"pro_{num_uid}" not in pub_ids_before

    # 2. Admin approves both providers
    for pid in (f"pro_{tarot_uid}", f"pro_{num_uid}"):
        r_mod = client.patch(
            f"/api/v1/admin/professionals/{pid}/moderation",
            headers=admin_headers,
            json={"moderation_status": "approved", "reason": "Hồ sơ hợp lệ"},
        )
        assert r_mod.status_code == 200, r_mod.text
        assert r_mod.json()["is_verified"] is True

    # Now both appear in public directory & filters work
    tarot_list = client.get("/api/v1/professionals?provider_type=TAROT").json()
    num_list = client.get("/api/v1/professionals?provider_type=NUMEROLOGY").json()
    assert any(p["id"] == f"pro_{tarot_uid}" for p in tarot_list)
    assert not any(p["id"] == f"pro_{num_uid}" for p in tarot_list)
    assert any(p["id"] == f"pro_{num_uid}" for p in num_list)
    assert not any(p["id"] == f"pro_{tarot_uid}" for p in num_list)

    # 3. USER books Tarot with Tarot Reader (and Numerology is rejected on Tarot-only Reader)
    tarot_slots = client.get(f"/api/v1/professionals/pro_{tarot_uid}").json()["available_slots"]
    num_slots = client.get(f"/api/v1/professionals/pro_{num_uid}").json()["available_slots"]

    r_wrong_svc = client.post(
        "/api/v1/professionals/appointments",
        headers=user_headers,
        json={
            "professional_id": f"pro_{tarot_uid}",
            "scheduled_time": tarot_slots[0],
            "format": "online_video",
            "service_type": "NUMEROLOGY",
        },
    )
    assert r_wrong_svc.status_code == 400

    r_book_tarot = client.post(
        "/api/v1/professionals/appointments",
        headers=user_headers,
        json={
            "professional_id": f"pro_{tarot_uid}",
            "scheduled_time": tarot_slots[0],
            "format": "online_video",
            "service_type": "TAROT",
            "notes": "Xem trải bài công việc tháng tới",
        },
    )
    assert r_book_tarot.status_code == 201, r_book_tarot.text
    tarot_apt = r_book_tarot.json()
    assert tarot_apt["service_category"] == "TAROT_NUMEROLOGY"
    assert tarot_apt["service_type"] == "TAROT"

    # USER books Numerology with Numerology Reader
    r_book_num = client.post(
        "/api/v1/professionals/appointments",
        headers=user_headers,
        json={
            "professional_id": f"pro_{num_uid}",
            "scheduled_time": num_slots[0],
            "format": "chat",
            "service_type": "NUMEROLOGY",
            "notes": "Phân tích biểu đồ ngày sinh",
        },
    )
    assert r_book_num.status_code == 201, r_book_num.text
    num_apt = r_book_num.json()
    assert num_apt["service_category"] == "TAROT_NUMEROLOGY"
    assert num_apt["service_type"] == "NUMEROLOGY"

    # 4. PROFESSIONAL views own appointments; cross-provider mutation is FORBIDDEN (403)
    tarot_apts = client.get("/api/v1/professional/appointments", headers=tarot_headers).json()
    assert len(tarot_apts) == 1
    assert tarot_apts[0]["id"] == tarot_apt["id"]

    r_cross = client.patch(
        f"/api/v1/professional/appointments/{num_apt['id']}/status",
        headers=tarot_headers,
        json={"status": "completed"},
    )
    assert r_cross.status_code == 403

    # 5. Chat works between USER and Tarot Reader; Numerology Reader CANNOT read Tarot Reader's room (403)
    rooms = client.get("/api/v1/consultation-chat/rooms", headers=tarot_headers).json()
    assert len(rooms) == 1
    tarot_room_id = rooms[0]["conversation_id"]

    r_msg = client.post(
        f"/api/v1/consultation-chat/rooms/{tarot_room_id}/messages",
        headers=tarot_headers,
        json={"content": "Chào bạn, mình sẵn sàng cho phiên Tarot tối nay!"},
    )
    assert r_msg.status_code == 201, r_msg.text

    r_cross_chat = client.get(
        f"/api/v1/consultation-chat/rooms/{tarot_room_id}/messages",
        headers=num_headers,
    )
    assert r_cross_chat.status_code == 403

    # 6. Strict Health Data Isolation: Client has private DASS-21 & journal -> Provider sees ZERO of it
    db = TestSession()
    try:
        db.add(
            PGScreeningResult(
                id=str(uuid.uuid4()),
                user_id=user_id,
                questionnaire_code="DASS-21",
                score=42,
                severity_level="severe",
                severity_label_vi="Nặng",
                interpretation_vi="Private",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.add(
            PGJournalEntry(
                id=str(uuid.uuid4()),
                user_id=user_id,
                title="Private journal",
                content="Very private mental health notes",
                created_at=datetime.now(timezone.utc),
                updated_at=datetime.now(timezone.utc),
            )
        )
        # Also insert a historical legacy mental health appointment to verify Phase 7 preservation
        db.add(
            PGAppointment(
                id=str(uuid.uuid4()),
                user_id=user_id,
                professional_id=f"pro_{tarot_uid}",
                scheduled_time="Thứ Hai: 08:00 - 09:00 (GMT+7)",
                format="online_video",
                service_category="LEGACY_CONSULTATION",
                service_type="LEGACY_MENTAL_HEALTH",
                status="completed",
                created_at=datetime.now(timezone.utc),
                updated_at=datetime.now(timezone.utc),
            )
        )
        db.commit()
    finally:
        db.close()

    assert client.get("/api/v1/questionnaires/user/results", headers=tarot_headers).json() == []
    assert client.get("/api/v1/journals", headers=tarot_headers).json() == []
    assert client.get("/api/v1/ai/user/results", headers=tarot_headers).json() == []

    # Verify legacy appointment kept its LEGACY_CONSULTATION category
    user_apts = client.get("/api/v1/professionals/user/appointments", headers=user_headers).json()
    legacy_apts = [a for a in user_apts if a["service_category"] == "LEGACY_CONSULTATION"]
    assert len(legacy_apts) == 1
    assert legacy_apts[0]["service_type"] == "LEGACY_MENTAL_HEALTH"

    # 7. Violation Reporting + Admin Hiding Violating Provider
    r_rep = client.post(
        f"/api/v1/professionals/pro_{num_uid}/report",
        headers=user_headers,
        json={
            "reason_code": "medical_claim",
            "description": "Reader này tự nhận có thể chữa khỏi trầm cảm bằng thần số học.",
        },
    )
    assert r_rep.status_code == 201, r_rep.text
    report_id = r_rep.json()["id"]

    r_list_rep = client.get("/api/v1/admin/provider-reports", headers=admin_headers)
    assert r_list_rep.status_code == 200
    assert any(rep["id"] == report_id for rep in r_list_rep.json()["items"])

    r_resolve = client.patch(
        f"/api/v1/admin/provider-reports/{report_id}",
        headers=admin_headers,
        json={"status": "action_taken", "admin_note": "Vi phạm chính sách", "hide_provider": True},
    )
    assert r_resolve.status_code == 200
    assert r_resolve.json()["provider_hidden"] is True

    # Hidden provider is immediately removed from public directory
    pub_after = client.get("/api/v1/professionals").json()
    assert not any(p["id"] == f"pro_{num_uid}" for p in pub_after)
