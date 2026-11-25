import time
import pytest
import pytest_asyncio
from bson import ObjectId
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.core.config import settings
from app.core.mongodb import MongoDBManager
from app.services.ai_service import AIService, AIServiceError


@pytest_asyncio.fixture
async def mongo_db():
    await MongoDBManager.connect()
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")
    yield MongoDBManager.get_db()
    await MongoDBManager.close()


@pytest.mark.asyncio
async def test_ai_companion_multiturn_privacy_ephemeral_and_errors(mongo_db, monkeypatch):
    ts = int(time.time() * 1000)
    email_a = f"ai_user_a_{ts}@mindtrace.ai"
    email_b = f"ai_user_b_{ts}@mindtrace.ai"
    pwd = "AITestPassword123!"
    created_uids = []
    captured_histories = []

    async def fake_gemini_chat(cls, message: str, conversation_history=None):
        captured_histories.append(list(conversation_history or []))
        if "tự tử" in message.lower():
            return {
                "reply": "Quy trình an toàn khủng hoảng",
                "is_crisis_signal": True,
                "emergency_contacts": {"phone": "1900 599 930", "emergency_phone": "115"},
                "model": "safety-protocol",
            }
        return {
            "reply": f"Phản hồi Gemini thật cho: {message} (turns={len(conversation_history or [])})",
            "is_crisis_signal": False,
            "emergency_contacts": None,
            "model": "gemini-2.5-flash",
        }

    monkeypatch.setattr(AIService, "chat_companion_async", classmethod(fake_gemini_chat))

    transport = ASGITransport(app=app)
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            for em, name in [(email_a, "AI User A"), (email_b, "AI User B")]:
                r = await client.post("/api/v1/auth/register", json={"email": em, "password": pwd, "full_name": name})
                assert r.status_code == 201, r.text
                created_uids.append(r.json()["id"])

            async def _login(em: str):
                r = await client.post("/api/v1/auth/login", json={"email": em, "password": pwd})
                assert r.status_code == 200
                return {"Authorization": f"Bearer {r.json()['access_token']}"}

            h_a = await _login(email_a)
            h_b = await _login(email_b)

            # 1. Turn 1 (save_history=True)
            t1 = await client.post(
                "/api/v1/ai/chat",
                json={"message": "Hôm nay mình thấy hơi căng thẳng vì deadline.", "save_history": True},
                headers=h_a,
            )
            assert t1.status_code == 200, t1.text
            d1 = t1.json()
            conv_id = d1["conversation_id"]
            assert conv_id is not None
            assert d1["saved"] is True
            assert len(captured_histories[-1]) == 0

            # 2. Turn 2 in same conversation -> MUST receive Turn 1 context!
            t2 = await client.post(
                "/api/v1/ai/chat",
                json={
                    "message": "Mình nên chia nhỏ việc thế nào?",
                    "conversation_id": conv_id,
                    "save_history": True,
                },
                headers=h_a,
            )
            assert t2.status_code == 200, t2.text
            assert len(captured_histories[-1]) == 2  # Turn 1 user + assistant

            # 3. Re-login -> User A still sees saved conversation & 4 messages
            h_a_relogin = await _login(email_a)
            convs = (await client.get("/api/v1/ai/conversations", headers=h_a_relogin)).json()
            assert any(c["id"] == conv_id for c in convs)
            msgs = (await client.get(f"/api/v1/ai/conversations/{conv_id}/messages", headers=h_a_relogin)).json()
            assert len(msgs) == 4

            # 4. User B CANNOT read or delete User A's AI conversation (403)
            assert (await client.get(f"/api/v1/ai/conversations/{conv_id}/messages", headers=h_b)).status_code == 403
            assert (await client.delete(f"/api/v1/ai/conversations/{conv_id}", headers=h_b)).status_code == 403

            # 5. Ephemeral mode (save_history=False) -> nothing stored in MongoDB!
            before_count = await mongo_db.ai_conversations.count_documents({"user_id": created_uids[0]})
            eph = await client.post(
                "/api/v1/ai/chat",
                json={"message": "Tin nhắn riêng tư không lưu", "save_history": False},
                headers=h_a_relogin,
            )
            assert eph.status_code == 200
            assert eph.json()["saved"] is False
            assert eph.json()["conversation_id"] is None
            after_count = await mongo_db.ai_conversations.count_documents({"user_id": created_uids[0]})
            assert after_count == before_count

            # 6. Crisis safety protocol
            crisis_res = await client.post(
                "/api/v1/ai/chat",
                json={"message": "Mình cảm thấy tuyệt vọng và muốn tự tử", "save_history": False},
                headers=h_a_relogin,
            )
            assert crisis_res.status_code == 200
            assert crisis_res.json()["is_crisis_signal"] is True
            assert crisis_res.json()["emergency_contacts"] is not None

            # 6.5 Admin AI monitoring (privacy-first metadata + audited emergency access)
            assert (await client.get("/api/v1/admin/ai/conversations", headers=h_a_relogin)).status_code == 403

            admin_login = await client.post(
                "/api/v1/auth/login",
                json={"email": "admin@mindtrace.ai", "password": "Admin@MindTrace2026!"},
            )
            assert admin_login.status_code == 200
            h_admin = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

            ai_stats = await client.get("/api/v1/admin/ai/stats", headers=h_admin)
            assert ai_stats.status_code == 200
            assert ai_stats.json()["total_ai_conversations"] >= 1
            assert "messages" not in ai_stats.json()

            admin_convs = await client.get("/api/v1/admin/ai/conversations", headers=h_admin)
            assert admin_convs.status_code == 200
            matched = [c for c in admin_convs.json()["items"] if c["id"] == conv_id]
            assert len(matched) == 1
            assert "messages" not in matched[0]
            assert "content" not in matched[0]

            # Reject emergency access without consent
            bad_em = await client.post(
                f"/api/v1/admin/ai/conversations/{conv_id}/emergency-access",
                json={
                    "reason": "Kiem tra su co an toan khẩn cấp cho nguoi dung",
                    "legal_basis": "SAFETY_INCIDENT",
                    "consent_confirmed": False,
                },
                headers=h_admin,
            )
            assert bad_em.status_code == 400

            # Allow audited emergency access
            ok_em = await client.post(
                f"/api/v1/admin/ai/conversations/{conv_id}/emergency-access",
                json={
                    "reason": "Kiem tra su co an toan khẩn cấp cho nguoi dung",
                    "legal_basis": "SAFETY_INCIDENT",
                    "consent_confirmed": True,
                    "limit": 10,
                },
                headers=h_admin,
            )
            assert ok_em.status_code == 200
            assert ok_em.json()["audit_logged"] is True
            assert len(ok_em.json()["messages"]) >= 2
            audit_entry = await mongo_db.audit_logs.find_one(
                {"action": "EMERGENCY_VIEW_AI_CHAT", "target_id": conv_id}
            )
            assert audit_entry is not None
            await mongo_db.audit_logs.delete_many({"action": "EMERGENCY_VIEW_AI_CHAT", "target_id": conv_id})

            # 7. Delete conversation works
            del_res = await client.delete(f"/api/v1/ai/conversations/{conv_id}", headers=h_a_relogin)
            assert del_res.status_code == 200
            assert (await client.get(f"/api/v1/ai/conversations/{conv_id}/messages", headers=h_a_relogin)).status_code == 404

            # 8. Invalid API Key error propagates cleanly (502, NO silent mock fallback!)
            async def fake_bad_key(cls, message: str, conversation_history=None):
                raise AIServiceError(502, "Khóa xác thực Gemini API không hợp lệ.")

            monkeypatch.setattr(AIService, "chat_companion_async", classmethod(fake_bad_key))
            err_res = await client.post(
                "/api/v1/ai/chat",
                json={"message": "Xin chào", "save_history": False},
                headers=h_a_relogin,
            )
            assert err_res.status_code == 502

            # 9. Rate limit returns 429 cleanly
            monkeypatch.setattr(settings, "AI_CHAT_RATE_LIMIT_MAX", 1)
            rl_res = await client.post(
                "/api/v1/ai/chat",
                json={"message": "Vượt giới hạn", "save_history": False},
                headers=h_a_relogin,
            )
            assert rl_res.status_code == 429
    finally:
        await mongo_db.ai_messages.delete_many({"user_id": {"$in": created_uids}})
        await mongo_db.ai_conversations.delete_many({"user_id": {"$in": created_uids}})
        await mongo_db.ai_chat_usage.delete_many({"user_id": {"$in": created_uids}})
        for uid in created_uids:
            await mongo_db.users.delete_many({"_id": ObjectId(uid)})
