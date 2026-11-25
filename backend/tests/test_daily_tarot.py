import asyncio
import time
from datetime import datetime, timedelta, timezone
import pytest
import pytest_asyncio
from bson import ObjectId
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.core.mongodb import MongoDBManager
from app.api.v1 import tarot as tarot_module
from app.api.v1.tarot import (
    DAILY_GUEST_LIMIT,
    GUEST_COOKIE_NAME,
    get_vn_date_str,
    get_vn_next_reset_iso,
    _sign_guest_session_id,
    _verify_guest_cookie,
)


# ============================================================
# 1. UNIT TESTS (Pure logic, no network/DB required)
# ============================================================

def test_vn_timezone_date_boundary_unit():
    # 16:59:59 UTC == 23:59:59 Asia/Ho_Chi_Minh (same calendar day)
    before_midnight_utc = datetime(2026, 11, 25, 16, 59, 59, tzinfo=timezone.utc)
    assert get_vn_date_str(before_midnight_utc) == "2026-11-25"

    # 17:00:00 UTC == 00:00:00 Asia/Ho_Chi_Minh (next calendar day!)
    after_midnight_utc = datetime(2026, 11, 25, 17, 0, 0, tzinfo=timezone.utc)
    assert get_vn_date_str(after_midnight_utc) == "2026-11-26"

    next_reset = get_vn_next_reset_iso(before_midnight_utc)
    assert next_reset.startswith("2026-11-26T00:00:00+07:00")


def test_guest_cookie_signing_tamper_resistance_unit():
    raw_id = "guest_session_valid_123456"
    signed = _sign_guest_session_id(raw_id)
    assert _verify_guest_cookie(signed) == raw_id

    # Tampered payload or signature must be rejected
    assert _verify_guest_cookie(f"{raw_id}.invalid_signature_000000") is None
    assert _verify_guest_cookie("forged_without_dot") is None
    assert _verify_guest_cookie(None) is None


# ============================================================
# 2. INTEGRATION TESTS (Isolated mind_trace_ai_test DB)
# ============================================================

@pytest_asyncio.fixture
async def mongo_db():
    await MongoDBManager.connect()
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")
    yield MongoDBManager.get_db()
    await MongoDBManager.close()


@pytest.mark.asyncio
async def test_guest_daily_tarot_three_draws_and_fourth_rejected(mongo_db):
    transport = ASGITransport(app=app)
    session_id = None
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Initial status: 0/3 used, sets signed HttpOnly cookie
            status_res = await client.get("/api/v1/tarot/daily/status")
            assert status_res.status_code == 200, status_res.text
            s_data = status_res.json()
            assert s_data["is_authenticated"] is False
            assert s_data["daily_limit"] == DAILY_GUEST_LIMIT == 3
            assert s_data["draws_used"] == 0
            assert s_data["remaining_draws"] == 3
            assert s_data["timezone"] == "Asia/Ho_Chi_Minh"
            assert GUEST_COOKIE_NAME in client.cookies
            session_id = _verify_guest_cookie(client.cookies.get(GUEST_COOKIE_NAME))
            assert session_id is not None

            # Draws 1, 2, 3 succeed
            last_card_id = None
            for expected_used in (1, 2, 3):
                draw_res = await client.post("/api/v1/tarot/daily/draw")
                assert draw_res.status_code == 200, draw_res.text
                d_data = draw_res.json()
                assert d_data["draws_used"] == expected_used
                assert d_data["remaining_draws"] == 3 - expected_used
                assert "name_vi" in d_data["card"]
                assert "KHÔNG PHẢI" in d_data["disclaimer"]
                last_card_id = d_data["card"]["id"]

            # Page reload check: status reflects 3/3 used and returns last_card
            reload_res = await client.get("/api/v1/tarot/daily/status")
            assert reload_res.status_code == 200
            r_data = reload_res.json()
            assert r_data["draws_used"] == 3
            assert r_data["remaining_draws"] == 0
            assert r_data["last_card"]["id"] == last_card_id

            # Draw 4 MUST be rejected with 429 Too Many Requests
            fourth_res = await client.post("/api/v1/tarot/daily/draw")
            assert fourth_res.status_code == 429, fourth_res.text
            detail = fourth_res.json()["detail"]
            assert detail["code"] == "DAILY_LIMIT_REACHED"
            assert detail["remaining_draws"] == 0
    finally:
        if session_id:
            await mongo_db.guest_tarot_usage.delete_many({"session_id": session_id})


@pytest.mark.asyncio
async def test_guest_daily_tarot_resets_next_vn_day(mongo_db, monkeypatch):
    transport = ASGITransport(app=app)
    session_id = None
    day_one = "2026-11-25"
    day_two = "2026-11-26"

    monkeypatch.setattr(tarot_module, "get_vn_date_str", lambda now_utc=None: day_one)

    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Exhaust all 3 draws on day_one
            for _ in range(3):
                res = await client.post("/api/v1/tarot/daily/draw")
                assert res.status_code == 200
            session_id = _verify_guest_cookie(client.cookies.get(GUEST_COOKIE_NAME))

            blocked = await client.post("/api/v1/tarot/daily/draw")
            assert blocked.status_code == 429

            # Advance server clock to next VN day -> quota resets to 3!
            monkeypatch.setattr(tarot_module, "get_vn_date_str", lambda now_utc=None: day_two)

            status_day2 = await client.get("/api/v1/tarot/daily/status")
            assert status_day2.status_code == 200
            assert status_day2.json()["date_vn"] == day_two
            assert status_day2.json()["draws_used"] == 0
            assert status_day2.json()["remaining_draws"] == 3

            draw_day2 = await client.post("/api/v1/tarot/daily/draw")
            assert draw_day2.status_code == 200
            assert draw_day2.json()["draws_used"] == 1
            assert draw_day2.json()["remaining_draws"] == 2
    finally:
        if session_id:
            await mongo_db.guest_tarot_usage.delete_many({"session_id": session_id})


@pytest.mark.asyncio
async def test_guest_daily_tarot_concurrent_requests_atomic(mongo_db):
    transport = ASGITransport(app=app)
    session_id = None
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Establish guest cookie first
            init_res = await client.get("/api/v1/tarot/daily/status")
            assert init_res.status_code == 200
            session_id = _verify_guest_cookie(client.cookies.get(GUEST_COOKIE_NAME))

            # Fire 6 simultaneous draw requests
            responses = await asyncio.gather(
                *[client.post("/api/v1/tarot/daily/draw") for _ in range(6)]
            )
            statuses = [r.status_code for r in responses]
            assert statuses.count(200) == 3, f"Expected exactly 3 successes, got {statuses}"
            assert statuses.count(429) == 3, f"Expected exactly 3 rate-limited, got {statuses}"
    finally:
        if session_id:
            await mongo_db.guest_tarot_usage.delete_many({"session_id": session_id})


@pytest.mark.asyncio
async def test_authenticated_user_and_vip_tarot_preserved(mongo_db):
    ts = int(time.time() * 1000)
    email = f"tarot_user_{ts}@mindtrace.ai"
    pwd = "TarotTestPassword123!"
    user_id = None

    transport = ASGITransport(app=app)
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            reg = await client.post(
                "/api/v1/auth/register",
                json={"email": email, "password": pwd, "full_name": "Tarot Tester"},
            )
            assert reg.status_code == 201, reg.text
            user_id = reg.json()["id"]

            login = await client.post("/api/v1/auth/login", json={"email": email, "password": pwd})
            assert login.status_code == 200
            headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

            # Authenticated non-VIP user is not capped by guest 3-draw limit
            for _ in range(4):
                res = await client.post("/api/v1/tarot/daily/draw", headers=headers)
                assert res.status_code == 200
                assert res.json()["is_authenticated"] is True
                assert res.json()["is_vip"] is False
                assert res.json()["remaining_draws"] is None

            # Non-VIP user still blocked from VIP 5-card spread (403)
            vip_denied = await client.post(
                "/api/v1/tarot/vip-reading",
                json={"reading_type": "five", "topic": "growth"},
                headers=headers,
            )
            assert vip_denied.status_code == 403

            # Upgrade to VIP in isolated test DB -> VIP 5-card spread succeeds (200)
            await mongo_db.users.update_one(
                {"_id": ObjectId(user_id)},
                {"$set": {"is_vip": True, "vip_expires_at": datetime.utcnow() + timedelta(days=30)}},
            )

            vip_status = await client.get("/api/v1/tarot/daily/status", headers=headers)
            assert vip_status.status_code == 200
            assert vip_status.json()["is_vip"] is True

            vip_ok = await client.post(
                "/api/v1/tarot/vip-reading",
                json={"reading_type": "five", "topic": "growth"},
                headers=headers,
            )
            assert vip_ok.status_code == 200, vip_ok.text
            assert len(vip_ok.json()["cards"]) == 5
    finally:
        if user_id:
            await mongo_db.users.delete_many({"_id": ObjectId(user_id)})
