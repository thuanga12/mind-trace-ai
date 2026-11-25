import base64
import time
from datetime import datetime, timedelta
import pytest
import pytest_asyncio
from bson import ObjectId
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.core.mongodb import MongoDBManager

# Valid 1x1 PNG image (67 bytes)
VALID_1X1_PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01"
    b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)
VALID_PNG_DATA_URI = "data:image/png;base64," + base64.b64encode(VALID_1X1_PNG_BYTES).decode("ascii")


@pytest_asyncio.fixture(autouse=True)
async def setup_mongo():
    await MongoDBManager.connect()
    yield
    await MongoDBManager.close()


@pytest.mark.asyncio
async def test_vip_and_profile_e2e_atlas():
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")

    db = MongoDBManager.get_db()
    ts = int(time.time() * 1000)
    email_a = f"vip_profile_a_{ts}@example.com"
    email_b = f"vip_profile_b_{ts}@example.com"
    pwd = "TestPassword123!"

    user_a_id = None
    user_b_id = None

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        try:
            # 1. Register & login User A and User B
            reg_a = await client.post(
                "/api/v1/auth/register",
                json={"email": email_a, "password": pwd, "full_name": "Nguyen Van A"},
            )
            assert reg_a.status_code == 201, reg_a.text
            user_a_id = reg_a.json()["id"]
            assert reg_a.json()["is_vip"] is False

            login_a = await client.post("/api/v1/auth/login", json={"email": email_a, "password": pwd})
            assert login_a.status_code == 200
            token_a = login_a.json()["access_token"]
            headers_a = {"Authorization": f"Bearer {token_a}"}

            reg_b = await client.post(
                "/api/v1/auth/register",
                json={"email": email_b, "password": pwd, "full_name": "Tran Thi B"},
            )
            assert reg_b.status_code == 201, reg_b.text
            user_b_id = reg_b.json()["id"]

            login_b = await client.post("/api/v1/auth/login", json={"email": email_b, "password": pwd})
            assert login_b.status_code == 200
            token_b = login_b.json()["access_token"]
            headers_b = {"Authorization": f"Bearer {token_b}"}

            # 2. Free user can use basic Tarot (1-card, 3-card) & Numerology
            res_free_tarot = await client.post(
                "/api/v1/tarot/reading",
                json={"reading_type": "three", "question": "Test free"},
                headers=headers_a,
            )
            assert res_free_tarot.status_code == 200
            assert len(res_free_tarot.json()["cards"]) == 3

            res_free_num = await client.post(
                "/api/v1/numerology/calculate",
                json={"birth_date": "1996-08-15", "full_name": "Nguyen Van A"},
                headers=headers_a,
            )
            assert res_free_num.status_code == 200

            # 3. Free user is REJECTED (403) from VIP Tarot & VIP Numerology
            res_vip_tarot_denied = await client.post(
                "/api/v1/tarot/vip-reading",
                json={"reading_type": "five", "topic": "career"},
                headers=headers_a,
            )
            assert res_vip_tarot_denied.status_code == 403

            res_five_on_free_route = await client.post(
                "/api/v1/tarot/reading",
                json={"reading_type": "five"},
                headers=headers_a,
            )
            assert res_five_on_free_route.status_code == 403

            res_vip_num_denied = await client.post(
                "/api/v1/numerology/vip-report",
                json={"birth_date": "1996-08-15"},
                headers=headers_a,
            )
            assert res_vip_num_denied.status_code == 403

            # 4. User A cannot self-activate VIP via profile update (extra="forbid" -> 422)
            res_self_vip = await client.put(
                "/api/v1/profile/me",
                json={"full_name": "Hacker", "is_vip": True, "vip_status": "vip"},
                headers=headers_a,
            )
            assert res_self_vip.status_code == 422
            a_doc = await db.users.find_one({"_id": ObjectId(user_a_id)})
            assert not a_doc.get("is_vip", False)

            # 5. VIP purchase flow (simulation mode): create order -> simulate payment
            res_vip_status_before = await client.get("/api/v1/vip/status", headers=headers_a)
            assert res_vip_status_before.status_code == 200
            assert res_vip_status_before.json()["is_vip"] is False
            assert res_vip_status_before.json()["is_demo_price"] is True

            idem_key = f"idem-{ts}"
            res_order = await client.post(
                "/api/v1/vip/orders",
                json={"plan_code": "VIP_MONTHLY", "idempotency_key": idem_key},
                headers=headers_a,
            )
            assert res_order.status_code == 201, res_order.text
            order_data = res_order.json()
            order_id = order_data["order_id"]
            order_amount = order_data["amount"]

            # Amount mismatch rejected
            res_bad_amount = await client.post(
                "/api/v1/vip/simulate-payment",
                json={"order_id": order_id, "amount": 1, "payment_status": "paid"},
                headers=headers_a,
            )
            assert res_bad_amount.status_code == 400

            # User B cannot confirm User A's order
            res_b_confirm = await client.post(
                "/api/v1/vip/simulate-payment",
                json={"order_id": order_id, "amount": order_amount, "payment_status": "paid"},
                headers=headers_b,
            )
            assert res_b_confirm.status_code == 403

            # Valid payment confirmation
            res_pay_1 = await client.post(
                "/api/v1/vip/simulate-payment",
                json={"order_id": order_id, "amount": order_amount, "payment_status": "paid"},
                headers=headers_a,
            )
            assert res_pay_1.status_code == 200, res_pay_1.text
            pay_1_data = res_pay_1.json()
            assert pay_1_data["already_processed"] is False
            assert pay_1_data["is_vip"] is True
            first_expiry = pay_1_data["vip_expires_at"]
            assert first_expiry is not None

            # 6. Duplicate callback is IDEMPOTENT (does NOT extend vip_expires_at)
            res_pay_2 = await client.post(
                "/api/v1/vip/simulate-payment",
                json={"order_id": order_id, "amount": order_amount, "payment_status": "paid"},
                headers=headers_a,
            )
            assert res_pay_2.status_code == 200, res_pay_2.text
            pay_2_data = res_pay_2.json()
            assert pay_2_data["already_processed"] is True
            assert pay_2_data["vip_expires_at"] == first_expiry

            # 7. VIP User A accesses 5-card Tarot VIP (5 distinct cards + synthesis)
            res_vip_tarot = await client.post(
                "/api/v1/tarot/vip-reading",
                json={"reading_type": "five", "topic": "love", "question": "Mối quan hệ hiện tại?"},
                headers=headers_a,
            )
            assert res_vip_tarot.status_code == 200, res_vip_tarot.text
            vip_tarot = res_vip_tarot.json()
            assert vip_tarot["is_premium"] is True
            assert vip_tarot["topic"] == "love"
            assert len(vip_tarot["cards"]) == 5
            vip_card_ids = [c["id"] for c in vip_tarot["cards"]]
            assert len(set(vip_card_ids)) == 5, "All 5 VIP cards must be distinct"
            assert vip_tarot["synthesis"] and len(vip_tarot["synthesis"]) > 30
            assert all("position_meaning" in c for c in vip_tarot["cards"])

            # Save 5-card VIP reading to Atlas
            res_save_vip_tarot = await client.post(
                "/api/v1/tarot/history",
                json={
                    "reading_type": "five",
                    "topic": "love",
                    "question": "Mối quan hệ hiện tại?",
                    "cards": vip_tarot["cards"],
                    "reflection_guidance": vip_tarot["reflection_guidance"],
                    "synthesis": vip_tarot["synthesis"],
                },
                headers=headers_a,
            )
            assert res_save_vip_tarot.status_code == 201, res_save_vip_tarot.text

            # 8. Profile update (name, valid PNG avatar, birth_date, address) & reload check
            res_prof_old = await client.get("/api/v1/profile/me", headers=headers_a)
            assert res_prof_old.status_code == 200
            assert res_prof_old.json()["birth_date"] is None
            assert res_prof_old.json()["address"] is None
            assert res_prof_old.json()["avatar_url"] is None

            res_prof_update = await client.put(
                "/api/v1/profile/me",
                json={
                    "full_name": "Nguyen Van A Updated",
                    "birth_date": "1996-08-15",
                    "address": "Quận 1, TP. Hồ Chí Minh",
                    "avatar_url": VALID_PNG_DATA_URI,
                },
                headers=headers_a,
            )
            assert res_prof_update.status_code == 200, res_prof_update.text
            prof_updated = res_prof_update.json()
            assert prof_updated["full_name"] == "Nguyen Van A Updated"
            assert prof_updated["birth_date"] == "1996-08-15"
            assert prof_updated["address"] == "Quận 1, TP. Hồ Chí Minh"
            assert prof_updated["avatar_url"] == VALID_PNG_DATA_URI
            # VIP status MUST be preserved after profile update
            assert prof_updated["is_vip"] is True
            assert prof_updated["vip_expires_at"] is not None

            # Confirm age is NOT stored in Atlas users doc
            a_doc_after = await db.users.find_one({"_id": ObjectId(user_a_id)})
            assert "age" not in a_doc_after

            # 9. VIP Numerology report with trial birth date MUST NOT overwrite profile birth_date
            res_vip_num = await client.post(
                "/api/v1/numerology/vip-report",
                json={"birth_date": "2000-01-29", "full_name": "Trial Name", "analysis_year": 2026},
                headers=headers_a,
            )
            assert res_vip_num.status_code == 200, res_vip_num.text
            vip_num = res_vip_num.json()
            assert vip_num["analysis_year"] == 2026
            assert vip_num["birth_day_number"] == 11  # 29 -> 2+9=11 (Master)
            assert vip_num["personal_year_number"] >= 1
            assert len(vip_num["birth_day_steps"]) >= 1
            assert len(vip_num["personal_year_steps"]) >= 1
            assert vip_num["synthesis_vi"]

            # Verify User A profile birth_date is still 1996-08-15
            res_prof_check = await client.get("/api/v1/profile/me", headers=headers_a)
            assert res_prof_check.json()["birth_date"] == "1996-08-15"

            # 10. Privacy check: /auth/me and /community/posts MUST NOT leak birth_date or address
            res_me = await client.get("/api/v1/auth/me", headers=headers_a)
            assert res_me.status_code == 200
            me_json = res_me.json()
            assert me_json["full_name"] == "Nguyen Van A Updated"
            assert me_json["avatar_url"] == VALID_PNG_DATA_URI
            assert "birth_date" not in me_json
            assert "address" not in me_json

            res_post = await client.post(
                "/api/v1/community/posts",
                json={
                    "title": f"Privacy check post {ts}",
                    "content": "Testing privacy of profile fields",
                    "is_anonymous": False,
                },
                headers=headers_a,
            )
            assert res_post.status_code == 201
            post_id = res_post.json()["id"]
            res_posts = await client.get("/api/v1/community/posts", headers=headers_b)
            matched_posts = [p for p in res_posts.json() if p["id"] == post_id]
            assert len(matched_posts) == 1
            assert "birth_date" not in matched_posts[0]
            assert "address" not in matched_posts[0]

            # 11. Validation checks: future birth_date, invalid avatar format, >2MB avatar, cross-user isolation
            future_date = (datetime.utcnow() + timedelta(days=30)).strftime("%Y-%m-%d")
            res_future = await client.put(
                "/api/v1/profile/me",
                json={"birth_date": future_date},
                headers=headers_a,
            )
            assert res_future.status_code in (400, 422)

            res_bad_avatar_mime = await client.put(
                "/api/v1/profile/me",
                json={"avatar_url": "data:text/plain;base64,aGVsbG8="},
                headers=headers_a,
            )
            assert res_bad_avatar_mime.status_code == 400

            res_fake_png = await client.put(
                "/api/v1/profile/me",
                json={"avatar_url": "data:image/png;base64,aGVsbG8="},
                headers=headers_a,
            )
            assert res_fake_png.status_code == 400

            # Cross-user profile edit blocked (403)
            res_cross_edit = await client.put(
                f"/api/v1/profile/{user_a_id}",
                json={"full_name": "Hacked By B"},
                headers=headers_b,
            )
            assert res_cross_edit.status_code == 403

            # Delete avatar works
            res_del_av = await client.delete("/api/v1/profile/me/avatar", headers=headers_a)
            assert res_del_av.status_code == 200
            res_prof_no_av = await client.get("/api/v1/profile/me", headers=headers_a)
            assert res_prof_no_av.json()["avatar_url"] is None

            # 12. Expired VIP check -> 403 on VIP endpoints
            expired_time = datetime.utcnow() - timedelta(days=1)
            await db.users.update_one(
                {"_id": ObjectId(user_a_id)},
                {"$set": {"is_vip": True, "vip_expires_at": expired_time}},
            )
            res_expired_tarot = await client.post(
                "/api/v1/tarot/vip-reading",
                json={"reading_type": "five", "topic": "growth"},
                headers=headers_a,
            )
            assert res_expired_tarot.status_code == 403

            res_expired_num = await client.post(
                "/api/v1/numerology/vip-report",
                json={"birth_date": "1996-08-15"},
                headers=headers_a,
            )
            assert res_expired_num.status_code == 403

        finally:
            # Clean up test records from MongoDB Atlas
            if user_a_id:
                await db.users.delete_many({"_id": ObjectId(user_a_id)})
                await db.vip_orders.delete_many({"user_id": user_a_id})
                await db.tarot_readings.delete_many({"user_id": user_a_id})
                await db.community_posts.delete_many({"author_id": user_a_id})
            if user_b_id:
                await db.users.delete_many({"_id": ObjectId(user_b_id)})
                await db.vip_orders.delete_many({"user_id": user_b_id})
