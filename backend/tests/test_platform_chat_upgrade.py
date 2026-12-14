"""Comprehensive Backend Test Suite for Mind Trace AI Platform & Professional Chat Upgrade.

Tests run against an isolated in-memory/temp SQLite database (zero impact on live Neon PostgreSQL!)
covering:
1. News / Articles (CMS, HTML XSS sanitization, DRAFT/SCHEDULED/PUBLISHED visibility, bookmarks, RBAC)
2. Reader Application (draft, submit, duplicate pending guard, needs_changes, admin approve preserving USER data, RBAC)
3. Full 78-Card Tarot Deck & In-Chat Spreads (78 total, 22 Major, 56 Minor, 14/suit, no duplicates, immutable reveal)
4. Pythagorean Numerology Engine (Life Path, Expression, Soul Urge, Personality, Personal Year, Vietnamese, Masters 11/22/33, consent, privacy delete)
5. Professional Chat Upgrades (authenticated image attachments, idempotent Heart reactions, Read Receipts, conversation isolation)
"""

from datetime import datetime, timedelta, timezone
import io
import os
import tempfile
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.deps import get_db
from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.pg.base import PGBase
from app.models.pg.schema import (
    PGConsultationConversation,
    PGJournalEntry,
    PGProfessional,
    PGUser,
)
from app.services.html_sanitizer import sanitize_article_html
from app.services.numerology_engine import (
    calculate_life_path,
    compute_full_numerology_report,
    normalize_vietnamese_name,
    reduce_number,
)
from app.services.tarot_deck_78 import FULL_78_CARDS, draw_unique_cards


@pytest.fixture(scope="module")
def test_env():
    fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    PGBase.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    # Seed users: ADMIN, USER1, USER2 (outsider), READER
    db = TestingSession()
    pw = get_password_hash("TestPass123!")
    admin_u = PGUser(id="u_admin", email="admin_t@test.local", hashed_password=pw, full_name="Admin Test", role="ADMIN", is_active=True, is_verified=True)
    user1 = PGUser(id="u_user1", email="user1_t@test.local", hashed_password=pw, full_name="Nguyễn Minh Thuận", role="USER", is_active=True, is_verified=True)
    user2 = PGUser(id="u_user2", email="user2_t@test.local", hashed_password=pw, full_name="Outsider User", role="USER", is_active=True, is_verified=True)
    reader_u = PGUser(id="u_reader", email="reader_t@test.local", hashed_password=pw, full_name="Minh Anh Reader", role="PROFESSIONAL", is_active=True, is_verified=True)
    db.add_all([admin_u, user1, user2, reader_u])
    db.flush()

    # Existing USER1 journal (to prove approval to PROFESSIONAL preserves USER data)
    db.add(PGJournalEntry(id="j_keep_1", user_id="u_user1", title="Nhật ký cũ", content="Giữ nguyên dữ liệu cá nhân", mood_score=4))

    pro = PGProfessional(
        id="pro_test_1",
        user_id="u_reader",
        full_name="Minh Anh Reader",
        title="Tarot & Numerology Reader",
        provider_type="BOTH",
        is_verified=True,
        moderation_status="approved",
        is_hidden=False,
    )
    db.add(pro)
    db.flush()

    conv = PGConsultationConversation(id="conv_test_1", user_id="u_user1", professional_id="pro_test_1")
    db.add(conv)
    db.commit()
    db.close()

    tokens = {
        "admin": {"Authorization": f"Bearer {create_access_token('u_admin', 'ADMIN')}"},
        "user1": {"Authorization": f"Bearer {create_access_token('u_user1', 'USER')}"},
        "user2": {"Authorization": f"Bearer {create_access_token('u_user2', 'USER')}"},
        "reader": {"Authorization": f"Bearer {create_access_token('u_reader', 'PROFESSIONAL')}"},
    }

    with TestClient(app) as client:
        yield client, tokens, TestingSession

    app.dependency_overrides.pop(get_db, None)
    engine.dispose()
    if os.path.exists(db_path):
        os.remove(db_path)


def _make_sample_png_bytes() -> bytes:
    img = Image.new("RGB", (64, 64), color=(84, 142, 132))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


# ============================================================
# 1. TAROT 78-CARD DECK UNIT TESTS
# ============================================================

def test_tarot_78_deck_completeness():
    assert len(FULL_78_CARDS) == 78
    majors = [c for c in FULL_78_CARDS if c["arcana_type"] == "MAJOR"]
    minors = [c for c in FULL_78_CARDS if c["arcana_type"] == "MINOR"]
    assert len(majors) == 22
    assert len(minors) == 56

    for suit in ("WANDS", "CUPS", "SWORDS", "PENTACLES"):
        suit_cards = [c for c in minors if c["suit"] == suit]
        assert len(suit_cards) == 14, f"Suit {suit} expected 14, got {len(suit_cards)}"

    codes = [c["code"] for c in FULL_78_CARDS]
    assert len(set(codes)) == 78
    for c in FULL_78_CARDS:
        assert c["image_key"]
        assert c["upright_meaning"]
        assert c["reversed_meaning"]
        assert len(c["keywords"]) >= 2

    drawn5 = draw_unique_cards(5)
    assert len(drawn5) == 5
    assert len({c["code"] for c in drawn5}) == 5


# ============================================================
# 2. PYTHAGOREAN NUMEROLOGY ENGINE UNIT TESTS
# ============================================================

def test_numerology_engine_rules_and_vietnamese():
    assert normalize_vietnamese_name("Nguyễn Minh Thuận") == "NGUYEN MINH THUAN"
    assert normalize_vietnamese_name("Đặng Thị Ánh Tuyết") == "DANG THI ANH TUYET"
    assert reduce_number(29, preserve_master=True) == 11
    assert reduce_number(22, preserve_master=True) == 22
    assert reduce_number(33, preserve_master=True) == 33
    assert reduce_number(38, preserve_master=True) == 11

    from datetime import date
    # 1995-11-29 -> day=29->11, month=11->11, year=1+9+9+5=24->6 => 11+11+6=28->10->1
    assert calculate_life_path(date(1995, 11, 29)) == 1
    # 1990-02-09 -> day=9, month=2, year=1+9+9+0=19->10->1 => 9+2+1=12->3
    assert calculate_life_path(date(1990, 2, 9)) == 3

    rep = compute_full_numerology_report("Nguyễn Minh Thuận", "1998-05-14", target_year=2026)
    assert rep["normalized_name"] == "NGUYEN MINH THUAN"
    assert 1 <= rep["life_path_number"] <= 33
    assert 1 <= rep["expression_number"] <= 33
    assert 1 <= rep["soul_urge_number"] <= 33
    assert 1 <= rep["personality_number"] <= 33
    assert rep["personal_year_number"] in set(range(1, 10)) | {11, 22, 33}
    assert sum(rep["birth_date_chart"]["counts"].values()) >= 5
    assert "KHÔNG phải" in rep["disclaimer"]

    with pytest.raises(ValueError):
        compute_full_numerology_report("Nguyễn Văn A", "2099-99-99")


# ============================================================
# 3. NEWS & ADMIN ARTICLES TESTS
# ============================================================

def test_news_cms_visibility_xss_and_bookmarks(test_env):
    client, tokens, _ = test_env

    # Sanitizer strips XSS
    dirty = '<p>Hello</p><script>alert(1)</script><img src="https://example.com/a.jpg" onerror="alert(2)" /><a href="javascript:evil()">bad</a>'
    clean = sanitize_article_html(dirty)
    assert "<script" not in clean
    assert "onerror" not in clean
    assert "javascript:" not in clean
    assert "<p>Hello</p>" in clean

    # Non-admin blocked from creating articles
    r_forbid = client.post("/api/v1/admin/articles", headers=tokens["user1"], json={"title": "Hack", "content": "<p>x</p>"})
    assert r_forbid.status_code == 403

    # Admin creates DRAFT, future SCHEDULED, past SCHEDULED, and PUBLISHED
    r_draft = client.post(
        "/api/v1/admin/articles",
        headers=tokens["admin"],
        json={"title": "Bài nháp nội bộ", "excerpt": "Nháp", "content": "<p>Draft</p><script>x()</script>", "status": "DRAFT"},
    )
    assert r_draft.status_code == 201
    draft_slug = r_draft.json()["slug"]
    assert "<script" not in r_draft.json()["content"]

    future_dt = (datetime.now(timezone.utc) + timedelta(days=5)).isoformat()
    r_sched_future = client.post(
        "/api/v1/admin/articles",
        headers=tokens["admin"],
        json={"title": "Bài hẹn tương lai", "excerpt": "Future", "content": "<p>Future</p>", "status": "SCHEDULED", "published_at": future_dt},
    )
    assert r_sched_future.status_code == 201
    future_slug = r_sched_future.json()["slug"]

    past_dt = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    r_sched_past = client.post(
        "/api/v1/admin/articles",
        headers=tokens["admin"],
        json={"title": "Bài hẹn đã tới giờ", "excerpt": "Past sched", "content": "<p>Visible now</p>", "status": "SCHEDULED", "published_at": past_dt},
    )
    assert r_sched_past.status_code == 201
    past_slug = r_sched_past.json()["slug"]

    r_pub = client.post(
        "/api/v1/admin/articles",
        headers=tokens["admin"],
        json={"title": "Hiểu về cảm xúc mỗi ngày", "excerpt": "Tóm tắt", "content": "<h2>Nội dung</h2><p>Chi tiết</p>", "status": "PUBLISHED"},
    )
    assert r_pub.status_code == 201
    pub_id = r_pub.json()["id"]
    pub_slug = r_pub.json()["slug"]

    # Public API hides DRAFT and future SCHEDULED, shows PUBLISHED and past SCHEDULED
    r_list = client.get("/api/v1/news")
    assert r_list.status_code == 200
    slugs = [a["slug"] for a in r_list.json()["items"]]
    assert pub_slug in slugs
    assert past_slug in slugs
    assert draft_slug not in slugs
    assert future_slug not in slugs

    assert client.get(f"/api/v1/news/{draft_slug}").status_code == 404
    assert client.get(f"/api/v1/news/{future_slug}").status_code == 404
    assert client.get(f"/api/v1/news/{pub_slug}").status_code == 200

    # User bookmarks article
    r_bm = client.post(f"/api/v1/news/{pub_id}/bookmark", headers=tokens["user1"])
    assert r_bm.status_code == 200 and r_bm.json()["is_bookmarked"] is True
    r_my_bm = client.get("/api/v1/news/bookmarks/me", headers=tokens["user1"])
    assert any(a["id"] == pub_id for a in r_my_bm.json()["items"])

    # Soft delete hides from public
    r_del = client.delete(f"/api/v1/admin/articles/{pub_id}", headers=tokens["admin"])
    assert r_del.status_code == 200
    assert client.get(f"/api/v1/news/{pub_slug}").status_code == 404


# ============================================================
# 4. READER APPLICATION & ADMIN APPROVAL TESTS
# ============================================================

def test_reader_application_workflow_and_rbac(test_env):
    client, tokens, TestingSession = test_env

    # USER1 creates DRAFT
    r_draft = client.post(
        "/api/v1/reader-applications",
        headers=tokens["user1"],
        json={
            "provider_type": "BOTH",
            "display_name": "Thuận Tarot & Số học",
            "bio": "Chia sẻ trải bài Tarot và Thần số học theo hướng chiêm nghiệm nhẹ nhàng, tích cực.",
            "specializations": ["Tarot định hướng", "Thần số học ngày sinh"],
            "experience_years": 3,
            "skills": ["Rider-Waite-Smith", "Pythagorean"],
            "services": ["Trải bài 3 lá", "Bản đồ số học"],
            "hourly_rate": "250.000 đ / phiên",
            "session_duration_minutes": 45,
            "available_slots": ["Thứ Bảy: 20:00 - 20:45 (GMT+7)"],
        },
    )
    assert r_draft.status_code == 201
    app_id = r_draft.json()["id"]
    assert r_draft.json()["status"] == "DRAFT"

    # Submit -> PENDING
    r_sub = client.post(f"/api/v1/reader-applications/{app_id}/submit", headers=tokens["user1"])
    assert r_sub.status_code == 200
    assert r_sub.json()["status"] == "PENDING"

    # Duplicate PENDING blocked (409)
    r_dup = client.post(
        "/api/v1/reader-applications",
        headers=tokens["user1"],
        json={"provider_type": "TAROT_READER", "display_name": "Trùng", "bio": "Trùng hồ sơ đang chờ duyệt"},
    )
    assert r_dup.status_code == 409

    # USER1 cannot self-approve (403)
    r_self = client.post(
        f"/api/v1/admin/reader-applications/{app_id}/review",
        headers=tokens["user1"],
        json={"action": "APPROVE"},
    )
    assert r_self.status_code == 403

    # Admin requests changes -> NEEDS_CHANGES
    r_nc = client.post(
        f"/api/v1/admin/reader-applications/{app_id}/review",
        headers=tokens["admin"],
        json={"action": "REQUEST_CHANGES", "note": "Vui lòng bổ sung thêm khung giờ cuối tuần."},
    )
    assert r_nc.status_code == 200
    assert r_nc.json()["status"] == "NEEDS_CHANGES"

    # USER1 resubmits -> PENDING
    r_resub = client.post(f"/api/v1/reader-applications/{app_id}/submit", headers=tokens["user1"])
    assert r_resub.status_code == 200 and r_resub.json()["status"] == "PENDING"

    # Admin approves -> promotes USER1 to PROFESSIONAL while keeping old USER1 journal!
    r_ok = client.post(
        f"/api/v1/admin/reader-applications/{app_id}/review",
        headers=tokens["admin"],
        json={"action": "APPROVE", "note": "Hồ sơ hợp lệ."},
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["status"] == "APPROVED"

    db = TestingSession()
    u1 = db.query(PGUser).filter(PGUser.id == "u_user1").first()
    j1 = db.query(PGJournalEntry).filter(PGJournalEntry.id == "j_keep_1").first()
    pro1 = db.query(PGProfessional).filter(PGProfessional.user_id == "u_user1").first()
    assert u1.role == "PROFESSIONAL"
    assert u1.is_verified is True
    assert j1 is not None and j1.user_id == "u_user1"
    assert pro1 is not None and pro1.moderation_status == "approved"
    db.close()


# ============================================================
# 5. PROFESSIONAL CHAT UPGRADES (IMAGES, HEARTS, RECEIPTS, TAROT, NUMEROLOGY)
# ============================================================

def test_professional_chat_full_upgrade(test_env):
    client, tokens, _ = test_env
    conv_id = "conv_test_1"

    # Outsider USER2 cannot access conversation timeline (403)
    assert client.get(f"/api/v1/consultation-chat/rooms/{conv_id}/timeline", headers=tokens["user2"]).status_code == 403

    # 1. Image Upload + Rich Message (mocking Cloudinary upload)
    fake_upload = {
        "public_id": "mind-trace-ai/chat/conv_test_1/msg_fake_01",
        "version": "123456",
        "format": "webp",
        "width": 64,
        "height": 64,
        "bytes": 512,
        "delivery_type": "authenticated",
    }
    with patch("app.api.v1.consultation_chat_extensions.CloudinaryImageService.upload_private_chat_image", return_value=fake_upload), \
         patch("app.api.v1.consultation_chat_extensions.CloudinaryImageService.is_configured", return_value=True), \
         patch("app.api.v1.consultation_chat_extensions.CloudinaryImageService.generate_signed_thumbnail_url", return_value="https://signed.local/thumb"), \
         patch("app.api.v1.consultation_chat_extensions.CloudinaryImageService.generate_signed_url", return_value="https://signed.local/full"):
        r_up = client.post(
            f"/api/v1/consultation-chat/rooms/{conv_id}/attachments",
            headers=tokens["user1"],
            files={"file": ("sample.png", _make_sample_png_bytes(), "image/png")},
        )
        assert r_up.status_code == 201
        att_id = r_up.json()["id"]

        # Outsider blocked from signed URL
        assert client.get(f"/api/v1/consultation-chat/rooms/{conv_id}/attachments/{att_id}/url", headers=tokens["user2"]).status_code == 403
        # Member allowed
        r_url = client.get(f"/api/v1/consultation-chat/rooms/{conv_id}/attachments/{att_id}/url", headers=tokens["reader"])
        assert r_url.status_code == 200 and r_url.json()["full_url"] == "https://signed.local/full"

        # Send rich message with image + text
        r_msg = client.post(
            f"/api/v1/consultation-chat/rooms/{conv_id}/messages-rich",
            headers=tokens["user1"],
            json={"content": "Gửi ảnh trải bài tham khảo", "attachment_ids": [att_id]},
        )
        assert r_msg.status_code == 201
        msg_id = r_msg.json()["id"]
        assert r_msg.json()["message_type"] == "IMAGE"
        assert len(r_msg.json()["attachments"]) == 1

    # 2. Heart Reactions (idempotent add & remove; outsider blocked)
    assert client.post(f"/api/v1/consultation-chat/messages/{msg_id}/reactions", headers=tokens["user2"], json={"reaction_type": "HEART"}).status_code == 403
    r_h1 = client.post(f"/api/v1/consultation-chat/messages/{msg_id}/reactions", headers=tokens["reader"], json={"reaction_type": "HEART"})
    assert r_h1.status_code == 200 and r_h1.json()["heart_count"] == 1
    # Duplicate add stays 1 (idempotent)
    r_h2 = client.post(f"/api/v1/consultation-chat/messages/{msg_id}/reactions", headers=tokens["reader"], json={"reaction_type": "HEART"})
    assert r_h2.status_code == 200 and r_h2.json()["heart_count"] == 1
    # USER1 also hearts -> 2; USER1 removes -> 1 (does NOT remove Reader's heart!)
    client.post(f"/api/v1/consultation-chat/messages/{msg_id}/reactions", headers=tokens["user1"], json={"reaction_type": "HEART"})
    r_del_h = client.delete(f"/api/v1/consultation-chat/messages/{msg_id}/reactions", headers=tokens["user1"])
    assert r_del_h.status_code == 200 and r_del_h.json()["heart_count"] == 1

    # 3. Read Receipts (not SEEN on mere GET; SEEN only after explicit POST /read)
    r_tl_before = client.get(f"/api/v1/consultation-chat/rooms/{conv_id}/timeline", headers=tokens["user1"])
    m_before = next(m for m in r_tl_before.json()["messages"] if m["id"] == msg_id)
    assert m_before["status"] == "SENT"

    r_ack = client.post(
        f"/api/v1/consultation-chat/rooms/{conv_id}/read",
        headers=tokens["reader"],
        json={"last_read_message_id": msg_id},
    )
    assert r_ack.status_code == 200

    r_tl_after = client.get(f"/api/v1/consultation-chat/rooms/{conv_id}/timeline", headers=tokens["user1"])
    m_after = next(m for m in r_tl_after.json()["messages"] if m["id"] == msg_id)
    assert m_after["status"] == "SEEN"

    # 4. In-Chat 78-Card Tarot Spread
    # USER cannot initiate spread (403)
    assert client.post(f"/api/v1/consultation-chat/rooms/{conv_id}/tarot/spreads", headers=tokens["user1"], json={"spread_type": "THREE_CARD"}).status_code == 403
    r_sp = client.post(
        f"/api/v1/consultation-chat/rooms/{conv_id}/tarot/spreads",
        headers=tokens["reader"],
        json={"spread_type": "THREE_CARD", "question": "Định hướng công việc tháng này?", "allow_user_draw": True},
    )
    assert r_sp.status_code == 201
    spread_id = r_sp.json()["id"]

    # USER draws cards (CSPRNG, 3 unique cards)
    r_draw = client.post(f"/api/v1/consultation-chat/rooms/{conv_id}/tarot/spreads/{spread_id}/draw", headers=tokens["user1"])
    assert r_draw.status_code == 200
    cards1 = r_draw.json()["cards"]
    assert len(cards1) == 3
    assert len({c["card_code"] for c in cards1}) == 3

    # Re-calling draw returns identical immutable cards (no tampering / duplicate)
    r_draw2 = client.post(f"/api/v1/consultation-chat/rooms/{conv_id}/tarot/spreads/{spread_id}/draw", headers=tokens["reader"])
    assert [c["card_code"] for c in r_draw2.json()["cards"]] == [c["card_code"] for c in cards1]

    # Reader adds interpretation
    r_interp = client.patch(
        f"/api/v1/consultation-chat/rooms/{conv_id}/tarot/spreads/{spread_id}/interpretation",
        headers=tokens["reader"],
        json={"interpretation": "Ba lá bài gợi ý sự chuyển mình tích cực nếu bạn kiên định."},
    )
    assert r_interp.status_code == 200 and r_interp.json()["status"] == "COMPLETED"

    # 5. In-Chat Numerology Report (requires explicit consent + privacy delete)
    r_no_consent = client.post(
        f"/api/v1/consultation-chat/rooms/{conv_id}/numerology/report",
        headers=tokens["reader"],
        json={"full_name": "Nguyễn Minh Thuận", "birth_date": "1998-05-14", "consent_granted": False},
    )
    assert r_no_consent.status_code == 400

    r_num = client.post(
        f"/api/v1/consultation-chat/rooms/{conv_id}/numerology/report",
        headers=tokens["reader"],
        json={"full_name": "Nguyễn Minh Thuận", "birth_date": "1998-05-14", "consent_granted": True, "interpretation": "Năm cá nhân phù hợp học hỏi."},
    )
    assert r_num.status_code == 201
    report_id = r_num.json()["id"]
    assert r_num.json()["report"]["life_path_number"] >= 1

    # Privacy delete redacts data
    r_del_num = client.delete(f"/api/v1/consultation-chat/rooms/{conv_id}/numerology/reports/{report_id}", headers=tokens["user1"])
    assert r_del_num.status_code == 200 and r_del_num.json()["deleted"] is True
