import pytest
import pytest_asyncio
import time
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.core.mongodb import MongoDBManager


@pytest_asyncio.fixture(autouse=True)
async def setup_mongo():
    await MongoDBManager.connect()
    yield
    await MongoDBManager.close()


@pytest.mark.asyncio
async def test_professionals_demo_catalog():
    """Verify demonstration professional catalog metadata without mutating demo slots."""
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_pros = await client.get("/api/v1/professionals")
        assert res_pros.status_code == 200, res_pros.text
        pros = res_pros.json()
        assert len(pros) >= 3
        pro1 = next(p for p in pros if p["id"] == "pro_01")
        assert pro1["is_demonstration_data"] is True
        assert pro1["is_verified"] is False


@pytest.mark.asyncio
async def test_appointments_e2e_atlas_flow():
    """Verify real appointment booking, double-booking guard, ownership isolation, and cancellation
    using an isolated test professional so demo profiles like pro_01 are never mutated."""
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")

    db = MongoDBManager.get_db()
    ts = int(time.time() * 1000)
    test_pro_id = f"test_pro_{ts}"
    slot_to_book = f"Thứ Tư: 10:00 - 11:00 (Test-{ts})"

    # Seed a dedicated test professional in the isolated test DB
    await db.professionals.insert_one({
        "id": test_pro_id,
        "full_name": "ThS. Chuyên gia Kiểm thử",
        "title": "Chuyên gia Tâm lý Lâm sàng",
        "avatar_url": "",
        "specializations": ["Quản lý stress"],
        "experience_years": 5,
        "rating": 5.0,
        "reviews_count": 10,
        "hourly_rate": "500.000 đ / phiên",
        "is_verified": True,
        "is_demonstration_data": True,
        "bio": "Hồ sơ dành riêng cho kiểm thử đặt lịch.",
        "credentials": ["Thạc sĩ Tâm lý học"],
        "available_slots": [slot_to_book],
    })

    transport = ASGITransport(app=app)
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Verify test professional appears with free slot
            res_pros = await client.get("/api/v1/professionals")
            assert res_pros.status_code == 200, res_pros.text
            pros = res_pros.json()
            test_pro = next(p for p in pros if p["id"] == test_pro_id)
            assert slot_to_book in test_pro["available_slots"]

            # 2. Register and Login User A & User B
            email_a = f"apt_user_a_{ts}@example.com"
            email_b = f"apt_user_b_{ts}@example.com"
            pwd = "SecureTestPassword123!"

            await client.post("/api/v1/auth/register", json={"email": email_a, "password": pwd, "full_name": "Nguyen Van A"})
            res_login_a = await client.post("/api/v1/auth/login", json={"email": email_a, "password": pwd})
            assert res_login_a.status_code == 200
            token_a = res_login_a.json()["access_token"]
            headers_a = {"Authorization": f"Bearer {token_a}"}

            await client.post("/api/v1/auth/register", json={"email": email_b, "password": pwd, "full_name": "Tran Thi B"})
            res_login_b = await client.post("/api/v1/auth/login", json={"email": email_b, "password": pwd})
            assert res_login_b.status_code == 200
            token_b = res_login_b.json()["access_token"]
            headers_b = {"Authorization": f"Bearer {token_b}"}

            # 3. User A books the slot
            apt_payload = {
                "professional_id": test_pro_id,
                "scheduled_time": slot_to_book,
                "format": "online_video",
                "notes": "Trao đổi về kiểm soát căng thẳng và lo âu.",
            }
            res_book_a = await client.post(
                "/api/v1/professionals/appointments",
                json=apt_payload,
                headers=headers_a,
            )
            assert res_book_a.status_code == 201, res_book_a.text
            apt_a = res_book_a.json()
            apt_id = apt_a["id"]
            assert apt_a["professional_id"] == test_pro_id
            assert apt_a["scheduled_time"] == slot_to_book
            assert apt_a["status"] == "confirmed"

            # 4. User A checks own appointments
            res_user_apts_a = await client.get("/api/v1/professionals/user/appointments", headers=headers_a)
            assert res_user_apts_a.status_code == 200
            apts_list_a = res_user_apts_a.json()
            assert len(apts_list_a) >= 1
            assert any(a["id"] == apt_id for a in apts_list_a)

            # 5. User B checks appointments -> MUST NOT see User A's appointment
            res_user_apts_b = await client.get("/api/v1/professionals/user/appointments", headers=headers_b)
            assert res_user_apts_b.status_code == 200
            apts_list_b = res_user_apts_b.json()
            assert not any(a["id"] == apt_id for a in apts_list_b)

            # 6. User B attempts to book the SAME slot -> MUST be rejected (400)
            res_book_duplicate = await client.post(
                "/api/v1/professionals/appointments",
                json=apt_payload,
                headers=headers_b,
            )
            assert res_book_duplicate.status_code == 400, "Duplicate slot booking must be rejected"
            assert "đã có người đặt trước" in res_book_duplicate.json()["detail"] or "vừa được người khác đặt trước" in res_book_duplicate.json()["detail"]

            # 7. User B attempts to cancel User A's appointment -> MUST be forbidden (403)
            res_cancel_forbidden = await client.post(
                f"/api/v1/professionals/appointments/{apt_id}/cancel",
                headers=headers_b,
            )
            assert res_cancel_forbidden.status_code == 403, "User B must not be allowed to cancel User A's appointment"

            # 8. User A cancels own appointment -> MUST succeed (200)
            res_cancel_ok = await client.post(
                f"/api/v1/professionals/appointments/{apt_id}/cancel",
                headers=headers_a,
            )
            assert res_cancel_ok.status_code == 200, res_cancel_ok.text
            assert res_cancel_ok.json()["status"] == "cancelled"

            # 9. Now that slot is free, User B can book the exact same slot! -> MUST succeed (201)
            res_book_b = await client.post(
                "/api/v1/professionals/appointments",
                json=apt_payload,
                headers=headers_b,
            )
            assert res_book_b.status_code == 201, res_book_b.text
            apt_b = res_book_b.json()
            assert apt_b["id"] != apt_id
            assert apt_b["scheduled_time"] == slot_to_book

            # 10. Verify User B has the appointment in history
            res_final_b = await client.get("/api/v1/professionals/user/appointments", headers=headers_b)
            assert res_final_b.status_code == 200
            assert any(a["id"] == apt_b["id"] for a in res_final_b.json())
    finally:
        # Clean up test appointments and test professional
        await db.appointments.delete_many({"professional_id": test_pro_id})
        await db.professionals.delete_many({"id": test_pro_id})
        await db.users.delete_many({"email": {"$in": [f"apt_user_a_{ts}@example.com", f"apt_user_b_{ts}@example.com"]}})
