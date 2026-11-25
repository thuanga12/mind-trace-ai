import time
import pytest
import pytest_asyncio
from bson import ObjectId
from fastapi import HTTPException
from httpx import AsyncClient, ASGITransport

from app.core.deps import MongoUser, require_professional, require_verified_professional
from app.main import app
from app.core.mongodb import MongoDBManager


def test_require_professional_unit():
    pro_user = MongoUser(
        id=str(ObjectId()),
        email="pro@mindtrace.ai",
        full_name="Chuyên gia Tâm lý",
        role="PROFESSIONAL",
        is_active=True,
        is_verified=False,
    )
    res = require_professional(current_user=pro_user)
    assert res.role == "PROFESSIONAL"

    # ADMIN uses separate Admin APIs and must NOT automatically have PROFESSIONAL access
    admin_user = MongoUser(
        id=str(ObjectId()),
        email="admin@mindtrace.ai",
        full_name="Admin",
        role="ADMIN",
        is_active=True,
    )
    with pytest.raises(HTTPException) as exc_admin:
        require_professional(current_user=admin_user)
    assert exc_admin.value.status_code == 403
    assert "PROFESSIONAL" in exc_admin.value.detail

    # USER role must be blocked
    user = MongoUser(
        id=str(ObjectId()),
        email="user@mindtrace.ai",
        full_name="Khách",
        role="USER",
        is_active=True,
    )
    with pytest.raises(HTTPException) as exc_user:
        require_professional(current_user=user)
    assert exc_user.value.status_code == 403

    # MODERATOR role must be blocked
    mod_user = MongoUser(
        id=str(ObjectId()),
        email="mod@mindtrace.ai",
        full_name="Kiểm duyệt viên",
        role="MODERATOR",
        is_active=True,
    )
    with pytest.raises(HTTPException) as exc_mod:
        require_professional(current_user=mod_user)
    assert exc_mod.value.status_code == 403


def test_require_verified_professional_unit():
    unverified_pro = MongoUser(
        id=str(ObjectId()),
        email="pro_unverified@mindtrace.ai",
        full_name="Chuyên gia Chưa Duyệt",
        role="PROFESSIONAL",
        is_active=True,
        is_verified=False,
    )
    with pytest.raises(HTTPException) as exc:
        require_verified_professional(current_user=unverified_pro)
    assert exc.value.status_code == 403
    detail_lower = exc.value.detail.lower()
    assert "duyệt" in detail_lower or "xác minh" in detail_lower

    # ADMIN must also be blocked from verified professional endpoints
    admin_user = MongoUser(
        id=str(ObjectId()),
        email="admin@mindtrace.ai",
        full_name="Admin",
        role="ADMIN",
        is_active=True,
        is_verified=True,
    )
    with pytest.raises(HTTPException) as exc_admin:
        require_verified_professional(current_user=admin_user)
    assert exc_admin.value.status_code == 403

    verified_pro = MongoUser(
        id=str(ObjectId()),
        email="pro_verified@mindtrace.ai",
        full_name="Chuyên gia Đã Duyệt",
        role="PROFESSIONAL",
        is_active=True,
        is_verified=True,
    )
    res = require_verified_professional(current_user=verified_pro)
    assert res.role == "PROFESSIONAL"
    assert res.is_verified is True


@pytest_asyncio.fixture(autouse=True)
async def setup_mongo():
    await MongoDBManager.connect()
    yield
    await MongoDBManager.close()


@pytest.mark.asyncio
async def test_professional_e2e_flow():
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")

    db = MongoDBManager.get_db()
    ts = int(time.time() * 1000)
    user_email = f"client_{ts}@mindtrace.ai"
    pro_a_email = f"pro_a_{ts}@mindtrace.ai"
    pwd = "MindTrace@Password123!"
    test_slot = f"Thứ Ba: 14:00 - 15:00 (Test-{ts})"
    fake_appt_id = str(ObjectId())
    created_user_ids = []

    transport = ASGITransport(app=app)
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Register regular user
            reg_user = await client.post(
                "/api/v1/auth/register",
                json={"email": user_email, "password": pwd, "full_name": "Người dùng A"},
            )
            assert reg_user.status_code == 201, reg_user.text
            client_user_id = reg_user.json()["id"]
            created_user_ids.append(client_user_id)

            login_user = await client.post(
                "/api/v1/auth/login",
                json={"email": user_email, "password": pwd},
            )
            assert login_user.status_code == 200
            user_headers = {"Authorization": f"Bearer {login_user.json()['access_token']}"}

            # Regular user accessing /api/v1/professional/* MUST return 403 Forbidden
            res_blocked = await client.get("/api/v1/professional/dashboard/stats", headers=user_headers)
            assert res_blocked.status_code == 403

            # 2. Register Professional A
            reg_pro_a = await client.post(
                "/api/v1/auth/register",
                json={"email": pro_a_email, "password": pwd, "full_name": "Bác sĩ A"},
            )
            assert reg_pro_a.status_code == 201, reg_pro_a.text
            pro_a_id = reg_pro_a.json()["id"]
            created_user_ids.append(pro_a_id)

            # Set role to PROFESSIONAL (unverified) in isolated test DB
            await db["users"].update_one(
                {"_id": ObjectId(pro_a_id)},
                {"$set": {"role": "PROFESSIONAL", "is_verified": False}},
            )

            login_pro_a = await client.post(
                "/api/v1/auth/login",
                json={"email": pro_a_email, "password": pwd},
            )
            assert login_pro_a.status_code == 200
            pro_a_headers = {"Authorization": f"Bearer {login_pro_a.json()['access_token']}"}

            # 3. Unverified Pro can access /profile and /dashboard/stats
            stats_unverified = await client.get("/api/v1/professional/dashboard/stats", headers=pro_a_headers)
            assert stats_unverified.status_code == 200, stats_unverified.text
            assert stats_unverified.json()["is_verified"] is False

            profile_unverified = await client.get("/api/v1/professional/profile", headers=pro_a_headers)
            assert profile_unverified.status_code == 200, profile_unverified.text
            pro_profile_id = profile_unverified.json()["id"]

            # Unverified Pro CANNOT access verified-only endpoints (/schedule, /appointments)
            sched_blocked = await client.get("/api/v1/professional/schedule", headers=pro_a_headers)
            assert sched_blocked.status_code == 403

            apts_blocked = await client.get("/api/v1/professional/appointments", headers=pro_a_headers)
            assert apts_blocked.status_code == 403

            # 4. Verify Professional A in isolated test DB
            await db["users"].update_one(
                {"_id": ObjectId(pro_a_id)},
                {"$set": {"is_verified": True}},
            )

            # 5. Verified Pro A can now access schedule and add a slot using the unified contract {slot: str}
            slot_res = await client.post(
                "/api/v1/professional/schedule/slots",
                json={"slot": test_slot},
                headers=pro_a_headers,
            )
            assert slot_res.status_code == 200, slot_res.json()
            slots = slot_res.json()["available_slots"]
            assert test_slot in slots

            # Duplicate slot should fail with 400
            dup_res = await client.post(
                "/api/v1/professional/schedule/slots",
                json={"slot": test_slot},
                headers=pro_a_headers,
            )
            assert dup_res.status_code == 400

            # 6. Client books the slot with verified Pro A, Pro A sees it and confirms it
            book_res = await client.post(
                "/api/v1/professionals/appointments",
                json={
                    "professional_id": pro_profile_id,
                    "scheduled_time": test_slot,
                    "format": "online_video",
                    "notes": "Cần tư vấn về giấc ngủ",
                },
                headers=user_headers,
            )
            assert book_res.status_code == 201, book_res.text
            booked_apt_id = book_res.json()["id"]

            pro_apts_res = await client.get("/api/v1/professional/appointments", headers=pro_a_headers)
            assert pro_apts_res.status_code == 200, pro_apts_res.text
            assert any(a["id"] == booked_apt_id for a in pro_apts_res.json())

            confirm_res = await client.patch(
                f"/api/v1/professional/appointments/{booked_apt_id}/status",
                json={"status": "completed"},
                headers=pro_a_headers,
            )
            assert confirm_res.status_code == 200, confirm_res.text
            assert confirm_res.json()["status"] == "completed"

            # 7. Pro A cannot modify appointment belonging to Pro B (403 Forbidden)
            await db["appointments"].insert_one({
                "_id": ObjectId(fake_appt_id),
                "user_id": client_user_id,
                "professional_id": "other_pro_id_999",
                "professional_user_id": "other_user_id_999",
                "scheduled_time": f"Thứ Sáu: 10:00 - 11:00 (Other-{ts})",
                "status": "pending",
                "created_at": "2026-11-23T00:00:00",
            })

            tamper_res = await client.patch(
                f"/api/v1/professional/appointments/{fake_appt_id}/status",
                json={"status": "confirmed"},
                headers=pro_a_headers,
            )
            assert tamper_res.status_code == 403, tamper_res.text
            assert "quyền" in tamper_res.json().get("detail", "").lower()
    finally:
        # Clean up test records in isolated test DB
        await db["appointments"].delete_many({"_id": ObjectId(fake_appt_id)})
        await db["appointments"].delete_many({"scheduled_time": test_slot})
        await db["professionals"].delete_many({"user_id": {"$in": created_user_ids}})
        await db["notifications"].delete_many({"user_id": {"$in": created_user_ids}})
        for uid in created_user_ids:
            await db["users"].delete_many({"_id": ObjectId(uid)})
