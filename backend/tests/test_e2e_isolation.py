import pytest
import asyncio
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.core.mongodb import MongoDBManager


@pytest.mark.asyncio
async def test_two_accounts_full_isolation_and_flow():
    # 1. Start MongoDB connection
    await MongoDBManager.connect()
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not connected in test environment")

    mongo_db = MongoDBManager.get_db()

    email_a = f"test_a_{int(asyncio.get_event_loop().time() * 1000)}@mindtrace.ai"
    email_b = f"test_b_{int(asyncio.get_event_loop().time() * 1000)}@mindtrace.ai"
    password = "SecurePassword123"

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # A. Register & Login Account A
        res_reg_a = await client.post(
            "/api/v1/auth/register",
            json={"email": email_a, "password": password, "full_name": "Người dùng A"},
        )
        assert res_reg_a.status_code == 201, res_reg_a.text
        user_a_id = res_reg_a.json()["id"]

        res_login_a = await client.post(
            "/api/v1/auth/login",
            json={"email": email_a, "password": password},
        )
        assert res_login_a.status_code == 200
        token_a = res_login_a.json()["access_token"]
        headers_a = {"Authorization": f"Bearer {token_a}"}

        # B. Register & Login Account B
        res_reg_b = await client.post(
            "/api/v1/auth/register",
            json={"email": email_b, "password": password, "full_name": "Người dùng B"},
        )
        assert res_reg_b.status_code == 201
        user_b_id = res_reg_b.json()["id"]

        res_login_b = await client.post(
            "/api/v1/auth/login",
            json={"email": email_b, "password": password},
        )
        assert res_login_b.status_code == 200
        token_b = res_login_b.json()["access_token"]
        headers_b = {"Authorization": f"Bearer {token_b}"}

        # C. Account A creates Journal
        res_j_create = await client.post(
            "/api/v1/journals",
            headers=headers_a,
            json={
                "title": "Nhật ký bí mật của A",
                "content": "Hôm nay tôi thấy rất bình yên sau khi hoàn thành công việc.",
                "mood_score": 4,
                "mood_tag": "Thư thái",
                "tags": ["Bình yên", "Cuối tuần"],
                "is_private": True,
            },
        )
        assert res_j_create.status_code == 201
        journal_a_id = res_j_create.json()["id"]

        # D. Account A reads journals -> sees 1 entry
        res_j_list_a = await client.get("/api/v1/journals", headers=headers_a)
        assert res_j_list_a.status_code == 200
        assert len(res_j_list_a.json()) == 1
        assert res_j_list_a.json()[0]["id"] == journal_a_id

        # E. Account B reads journals -> sees 0 entries (Empty state for B)
        res_j_list_b = await client.get("/api/v1/journals", headers=headers_b)
        assert res_j_list_b.status_code == 200
        assert len(res_j_list_b.json()) == 0

        # F. Account B attempts to PATCH A's journal -> 404 forbidden/not found
        res_j_patch_b = await client.patch(
            f"/api/v1/journals/{journal_a_id}",
            headers=headers_b,
            json={"title": "Hacked by B"},
        )
        assert res_j_patch_b.status_code == 404

        # G. Account B attempts to DELETE A's journal -> 404 forbidden/not found
        res_j_del_b = await client.delete(
            f"/api/v1/journals/{journal_a_id}",
            headers=headers_b,
        )
        assert res_j_del_b.status_code == 404

        # H. Account A check-in
        res_checkin_a = await client.post(
            "/api/v1/dashboard/checkin",
            headers=headers_a,
            json={
                "mood_score": 5,
                "mood_label": "tuyệt vời",
                "energy_level": 4,
                "note": "Một ngày tuyệt vời",
            },
        )
        assert res_checkin_a.status_code == 201

        # I. Overview Account A vs Account B
        res_ov_a = await client.get("/api/v1/dashboard/overview?days=7", headers=headers_a)
        assert res_ov_a.status_code == 200
        data_ov_a = res_ov_a.json()
        assert data_ov_a["checkins_count"] >= 1
        assert len(data_ov_a["mood_trends"]) >= 1
        assert data_ov_a["mood_trends"][0]["mood"] == 5.0
        assert data_ov_a["mood_trends"][0]["energy"] == 4.0

        res_ov_b = await client.get("/api/v1/dashboard/overview?days=7", headers=headers_b)
        assert res_ov_b.status_code == 200
        data_ov_b = res_ov_b.json()
        assert data_ov_b["checkins_count"] == 0
        assert len(data_ov_b["mood_trends"]) == 0

        # J. Screening Submission Validation
        # Incomplete submission should fail
        res_scr_fail = await client.post(
            "/api/v1/questionnaires/PHQ-9/submit",
            headers=headers_a,
            json={"answers": {"phq9_1": 1}},
        )
        assert res_scr_fail.status_code == 400

        # Complete valid PHQ-9 submission
        valid_phq9_answers = {f"phq9_{i}": 1 for i in range(1, 10)}
        res_scr_a = await client.post(
            "/api/v1/questionnaires/PHQ-9/submit",
            headers=headers_a,
            json={"answers": valid_phq9_answers},
        )
        assert res_scr_a.status_code == 200
        assert res_scr_a.json()["score"] == 9
        assert res_scr_a.json()["is_mock"] is False

        # Screening results retrieval isolation
        res_scr_list_a = await client.get("/api/v1/questionnaires/user/results", headers=headers_a)
        assert res_scr_list_a.status_code == 200
        assert len(res_scr_list_a.json()) >= 1

        res_scr_list_b = await client.get("/api/v1/questionnaires/user/results", headers=headers_b)
        assert res_scr_list_b.status_code == 200
        assert len(res_scr_list_b.json()) == 0

        # K. AI Emotion Analysis endpoint
        res_ai = await client.post(
            "/api/v1/ai/analyze-emotion",
            headers=headers_a,
            json={"text": "Dạo gần đây tôi cảm thấy mệt mỏi và áp lực công việc nhiều."},
        )
        assert res_ai.status_code == 200
        ai_data = res_ai.json()
        assert ai_data["sentiment"] == "negative"
        assert len(ai_data["emotions"]) > 0

        # Clean up test users & documents from MongoDB Atlas
        try:
            from bson import ObjectId
            await mongo_db.users.delete_many({"_id": {"$in": [ObjectId(user_a_id), ObjectId(user_b_id)]}})
            await mongo_db.journals.delete_many({"user_id": {"$in": [user_a_id, user_b_id]}})
            await mongo_db.screening_results.delete_many({"user_id": {"$in": [user_a_id, user_b_id]}})
            await mongo_db.emotion_checkins.delete_many({"user_id": {"$in": [user_a_id, user_b_id]}})
            await mongo_db.ai_analyses.delete_many({"user_id": {"$in": [user_a_id, user_b_id]}})
        except Exception:
            pass

    await MongoDBManager.close()
