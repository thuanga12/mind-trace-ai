import time
import pytest
import pytest_asyncio
from bson import ObjectId
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.core.mongodb import MongoDBManager


@pytest_asyncio.fixture
async def mongo_db():
    await MongoDBManager.connect()
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")
    yield MongoDBManager.get_db()
    await MongoDBManager.close()


@pytest.mark.asyncio
async def test_consultation_conversations_deduplication_privacy_and_admin_oversight(mongo_db):
    ts = int(time.time() * 1000)
    user_a_email = f"conv_user_a_{ts}@mindtrace.ai"
    user_b_email = f"conv_user_b_{ts}@mindtrace.ai"
    pro_1_email = f"conv_pro_1_{ts}@mindtrace.ai"
    pro_2_email = f"conv_pro_2_{ts}@mindtrace.ai"
    mod_email = f"conv_mod_{ts}@mindtrace.ai"
    pwd = "ChatTestPassword123!"

    slot_p1_a1 = f"Thứ Hai: 09:00 - 10:00 (P1A1-{ts})"
    slot_p1_a2 = f"Thứ Ba: 09:00 - 10:00 (P1A2-{ts})"
    slot_p1_b1 = f"Thứ Tư: 09:00 - 10:00 (P1B1-{ts})"
    slot_p2_a1 = f"Thứ Năm: 09:00 - 10:00 (P2A1-{ts})"

    created_user_ids = []
    created_apt_ids = []

    transport = ASGITransport(app=app)
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Register User A, User B, Pro 1, Pro 2, Moderator
            for em, name in [
                (user_a_email, "User A"),
                (user_b_email, "User B"),
                (pro_1_email, "Chuyên gia 1"),
                (pro_2_email, "Chuyên gia 2"),
                (mod_email, "Moderator Test"),
            ]:
                r = await client.post("/api/v1/auth/register", json={"email": em, "password": pwd, "full_name": name})
                assert r.status_code == 201, r.text
                created_user_ids.append(r.json()["id"])

            uid_a, uid_b, pid_u1, pid_u2, mod_uid = created_user_ids

            await mongo_db.users.update_one({"_id": ObjectId(pid_u1)}, {"$set": {"role": "PROFESSIONAL", "is_verified": True}})
            await mongo_db.users.update_one({"_id": ObjectId(pid_u2)}, {"$set": {"role": "PROFESSIONAL", "is_verified": True}})
            await mongo_db.users.update_one({"_id": ObjectId(mod_uid)}, {"$set": {"role": "MODERATOR"}})

            async def _login(em: str, p: str = pwd):
                res = await client.post("/api/v1/auth/login", json={"email": em, "password": p})
                assert res.status_code == 200, res.text
                return {"Authorization": f"Bearer {res.json()['access_token']}"}

            h_a = await _login(user_a_email)
            h_b = await _login(user_b_email)
            h_p1 = await _login(pro_1_email)
            h_p2 = await _login(pro_2_email)
            h_mod = await _login(mod_email)
            h_admin = await _login("admin@mindtrace.ai", "Admin@MindTrace2026!")

            # Setup Pro 1 & Pro 2 profiles and slots
            p1_prof = (await client.get("/api/v1/professional/profile", headers=h_p1)).json()
            p2_prof = (await client.get("/api/v1/professional/profile", headers=h_p2)).json()
            p1_id, p2_id = p1_prof["id"], p2_prof["id"]

            for s in (slot_p1_a1, slot_p1_a2, slot_p1_b1):
                assert (await client.post("/api/v1/professional/schedule/slots", json={"slot": s}, headers=h_p1)).status_code == 200
            assert (await client.post("/api/v1/professional/schedule/slots", json={"slot": slot_p2_a1}, headers=h_p2)).status_code == 200

            # 2. User A books FIRST appointment with Pro 1 and sends a message
            apt_a1 = await client.post(
                "/api/v1/professionals/appointments",
                json={"professional_id": p1_id, "scheduled_time": slot_p1_a1, "format": "online_video"},
                headers=h_a,
            )
            assert apt_a1.status_code == 201, apt_a1.text
            created_apt_ids.append(apt_a1.json()["id"])

            rooms_a_1 = (await client.get("/api/v1/consultation-chat/rooms", headers=h_a)).json()
            assert len(rooms_a_1) == 1
            conv_a_p1_id = rooms_a_1[0]["conversation_id"]
            assert rooms_a_1[0]["appointments_count"] == 1

            secret_msg = f"Nội dung tư vấn riêng tư cực kỳ nhạy cảm {ts}"
            send1 = await client.post(
                f"/api/v1/consultation-chat/rooms/{conv_a_p1_id}/messages",
                json={"content": secret_msg},
                headers=h_a,
            )
            assert send1.status_code == 201, send1.text

            # 3. User A books SECOND appointment with the SAME Pro 1 -> MUST STILL BE ONLY 1 CONVERSATION!
            apt_a2 = await client.post(
                "/api/v1/professionals/appointments",
                json={"professional_id": p1_id, "scheduled_time": slot_p1_a2, "format": "online_video"},
                headers=h_a,
            )
            assert apt_a2.status_code == 201, apt_a2.text
            created_apt_ids.append(apt_a2.json()["id"])

            rooms_a_2 = (await client.get("/api/v1/consultation-chat/rooms", headers=h_a)).json()
            assert len(rooms_a_2) == 1, "Booking 2 appointments with same pro must NOT duplicate conversation"
            assert rooms_a_2[0]["conversation_id"] == conv_a_p1_id
            assert rooms_a_2[0]["appointments_count"] == 2

            # Old message is still preserved after booking 2nd appointment
            msgs_after_2nd = (await client.get(f"/api/v1/consultation-chat/rooms/{conv_a_p1_id}/messages", headers=h_a)).json()
            assert len(msgs_after_2nd) == 1
            assert msgs_after_2nd[0]["content"] == secret_msg

            # 4. User A books with Pro 2 -> User A now has 2 conversations!
            apt_a_p2 = await client.post(
                "/api/v1/professionals/appointments",
                json={"professional_id": p2_id, "scheduled_time": slot_p2_a1, "format": "online_video"},
                headers=h_a,
            )
            assert apt_a_p2.status_code == 201
            created_apt_ids.append(apt_a_p2.json()["id"])

            rooms_a_3 = (await client.get("/api/v1/consultation-chat/rooms", headers=h_a)).json()
            assert len(rooms_a_3) == 2

            # 5. User B books with Pro 1 -> Pro 1 now has 2 separate conversations (User A and User B)!
            apt_b_p1 = await client.post(
                "/api/v1/professionals/appointments",
                json={"professional_id": p1_id, "scheduled_time": slot_p1_b1, "format": "online_video"},
                headers=h_b,
            )
            assert apt_b_p1.status_code == 201
            created_apt_ids.append(apt_b_p1.json()["id"])

            rooms_p1 = (await client.get("/api/v1/consultation-chat/rooms", headers=h_p1)).json()
            assert len(rooms_p1) == 2
            assert len({r["conversation_id"] for r in rooms_p1}) == 2

            # 6. Cross-access protection: User B & Pro 2 CANNOT read/send in User A + Pro 1's conversation!
            assert (await client.get(f"/api/v1/consultation-chat/rooms/{conv_a_p1_id}/messages", headers=h_b)).status_code == 403
            assert (await client.post(f"/api/v1/consultation-chat/rooms/{conv_a_p1_id}/messages", json={"content": "hack"}, headers=h_b)).status_code == 403
            assert (await client.get(f"/api/v1/consultation-chat/rooms/{conv_a_p1_id}/messages", headers=h_p2)).status_code == 403
            assert (await client.post(f"/api/v1/consultation-chat/rooms/{conv_a_p1_id}/messages", json={"content": "hack"}, headers=h_p2)).status_code == 403

            # 7. Admin Conversations API: MODERATOR blocked (403); ADMIN gets metadata ONLY (NO private content!)
            assert (await client.get("/api/v1/admin/conversations", headers=h_mod)).status_code == 403
            assert (await client.get("/api/v1/admin/conversations", headers=h_a)).status_code == 403

            admin_list = await client.get(f"/api/v1/admin/conversations?search={user_a_email}", headers=h_admin)
            assert admin_list.status_code == 200, admin_list.text
            admin_payload_text = admin_list.text
            assert secret_msg not in admin_payload_text, "Admin list API must NEVER leak private chat content!"
            found_conv = next(c for c in admin_list.json()["items"] if c["id"] == conv_a_p1_id)
            assert found_conv["message_count"] == 1
            assert found_conv["appointments_count"] == 2

            # 8. Emergency break-glass access requires consent + reason >= 15 chars, logs audit (without message text)
            bad_em = await client.post(
                f"/api/v1/admin/conversations/{conv_a_p1_id}/emergency-access",
                json={"reason": "Lý do hợp lệ trên 15 ký tự", "legal_basis": "SAFETY_INCIDENT", "consent_confirmed": False},
                headers=h_admin,
            )
            assert bad_em.status_code == 400

            ok_em = await client.post(
                f"/api/v1/admin/conversations/{conv_a_p1_id}/emergency-access",
                json={
                    "reason": "Kiểm tra sự cố an toàn theo yêu cầu khẩn cấp #INC-01",
                    "legal_basis": "SAFETY_INCIDENT",
                    "consent_confirmed": True,
                    "limit": 20,
                },
                headers=h_admin,
            )
            assert ok_em.status_code == 200, ok_em.text
            assert ok_em.json()["audit_logged"] is True
            assert len(ok_em.json()["messages"]) == 1

            # Verify audit log recorded WITHOUT private message content
            audit_doc = await mongo_db.audit_logs.find_one(
                {"action": "EMERGENCY_VIEW_CONSULTATION_CHAT", "target_id": conv_a_p1_id}
            )
            assert audit_doc is not None
            assert secret_msg not in str(audit_doc)
    finally:
        await mongo_db.consultation_messages.delete_many({"sender_id": {"$in": created_user_ids}})
        await mongo_db.consultation_conversations.delete_many({"user_id": {"$in": created_user_ids}})
        for aid in created_apt_ids:
            try:
                await mongo_db.appointments.delete_many({"_id": ObjectId(aid)})
            except Exception:
                pass
        await mongo_db.professionals.delete_many({"user_id": {"$in": created_user_ids}})
        await mongo_db.notifications.delete_many({"user_id": {"$in": created_user_ids}})
        for uid in created_user_ids:
            await mongo_db.users.delete_many({"_id": ObjectId(uid)})
