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
async def test_tarot_and_numerology_e2e_atlas():
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        ts = int(time.time() * 1000)
        email_a = f"tarot_user_a_{ts}@example.com"
        email_b = f"tarot_user_b_{ts}@example.com"
        pwd = "TestPassword123!"

        # Register and Login User A & User B
        await client.post("/api/v1/auth/register", json={"email": email_a, "password": pwd, "full_name": "Nguyen Van A"})
        res_login_a = await client.post("/api/v1/auth/login", json={"email": email_a, "password": pwd})
        token_a = res_login_a.json()["access_token"]
        headers_a = {"Authorization": f"Bearer {token_a}"}

        await client.post("/api/v1/auth/register", json={"email": email_b, "password": pwd, "full_name": "Tran Thi B"})
        res_login_b = await client.post("/api/v1/auth/login", json={"email": email_b, "password": pwd})
        token_b = res_login_b.json()["access_token"]
        headers_b = {"Authorization": f"Bearer {token_b}"}

        # --- A. TAROT FLOWS ---
        # 1. Single card draw
        res_single = await client.post("/api/v1/tarot/reading", json={"reading_type": "single", "question": "Hôm nay thế nào?"})
        assert res_single.status_code == 200
        single_data = res_single.json()
        assert len(single_data["cards"]) == 1
        card = single_data["cards"][0]
        assert "name_vi" in card
        assert "meaning_upright" in card
        assert "reflection_prompt" in card

        # 2. Three cards draw (Must be distinct cards)
        res_three = await client.post("/api/v1/tarot/reading", json={"reading_type": "three"})
        assert res_three.status_code == 200
        three_data = res_three.json()
        assert len(three_data["cards"]) == 3
        card_ids = [c["id"] for c in three_data["cards"]]
        assert len(set(card_ids)) == 3, "All 3 drawn cards in a three-card draw must be distinct!"

        # 3. User A saves a Tarot reading
        save_tarot_payload = {
            "reading_type": "three",
            "question": "Định hướng công việc",
            "cards": three_data["cards"],
            "reflection_guidance": three_data["reflection_guidance"],
        }
        res_save_tarot = await client.post("/api/v1/tarot/history", json=save_tarot_payload, headers=headers_a)
        assert res_save_tarot.status_code == 201, res_save_tarot.text
        tarot_rec_id = res_save_tarot.json()["id"]

        # 4. User A reads Tarot history -> sees saved reading
        res_tarot_hist_a = await client.get("/api/v1/tarot/history", headers=headers_a)
        assert res_tarot_hist_a.status_code == 200
        assert any(r["id"] == tarot_rec_id for r in res_tarot_hist_a.json())

        # 5. User B reads Tarot history -> MUST NOT see User A's reading (Isolation)
        res_tarot_hist_b = await client.get("/api/v1/tarot/history", headers=headers_b)
        assert res_tarot_hist_b.status_code == 200
        assert not any(r["id"] == tarot_rec_id for r in res_tarot_hist_b.json())

        # --- B. NUMEROLOGY FLOWS ---
        # 1. Invalid date tests
        res_inv_1 = await client.post("/api/v1/numerology/calculate", json={"birth_date": "invalid-date"})
        assert res_inv_1.status_code == 400
        assert "Ngày sinh không hợp lệ" in res_inv_1.json()["detail"]

        res_inv_2 = await client.post("/api/v1/numerology/calculate", json={"birth_date": "1880-05-10"})
        assert res_inv_2.status_code == 400
        assert "Năm sinh phải nằm trong khoảng" in res_inv_2.json()["detail"]

        res_inv_3 = await client.post("/api/v1/numerology/calculate", json={"birth_date": "1996-02-31"})
        assert res_inv_3.status_code == 400
        assert "không tồn tại trên lịch" in res_inv_3.json()["detail"]

        # 2. Valid date calculation (1996-08-15 -> 1+9+9+6+0+8+1+5 = 39 -> 12 -> 3)
        res_calc = await client.post("/api/v1/numerology/calculate", json={"birth_date": "1996-08-15", "full_name": "Nguyen Van A"})
        assert res_calc.status_code == 200
        num_data = res_calc.json()
        assert num_data["life_path_number"] == 3
        assert len(num_data["calculation_steps"]) >= 2
        assert "Ý nghĩa" in num_data["life_path_meaning_vi"] or len(num_data["life_path_meaning_vi"]) > 10
        assert len(num_data["reflection_questions_vi"]) >= 1

        # 3. Master number test (1998-02-09 -> 1+9+9+8+0+2+0+9 = 38 -> 3+8 = 11 Master)
        res_master = await client.post("/api/v1/numerology/calculate", json={"birth_date": "1998-02-09"})
        assert res_master.status_code == 200
        assert res_master.json()["life_path_number"] == 11
        assert any("Master" in step for step in res_master.json()["calculation_steps"])

        # 4. User A saves Numerology result
        save_num_payload = {
            "birth_date": "1996-08-15",
            "full_name": "Nguyen Van A",
            "life_path_number": 3,
            "calculation_steps": num_data["calculation_steps"],
            "life_path_meaning_vi": num_data["life_path_meaning_vi"],
            "strengths_vi": num_data["strengths_vi"],
            "growth_areas_vi": num_data["growth_areas_vi"],
            "reflection_questions_vi": num_data["reflection_questions_vi"],
        }
        res_save_num = await client.post("/api/v1/numerology/save", json=save_num_payload, headers=headers_a)
        assert res_save_num.status_code == 201, res_save_num.text
        num_rec_id = res_save_num.json()["id"]

        # 5. User A reads Numerology history -> sees record
        res_num_hist_a = await client.get("/api/v1/numerology/history", headers=headers_a)
        assert res_num_hist_a.status_code == 200
        assert any(r["id"] == num_rec_id for r in res_num_hist_a.json())

        # 6. User B reads Numerology history -> MUST NOT see User A's record (Isolation)
        res_num_hist_b = await client.get("/api/v1/numerology/history", headers=headers_b)
        assert res_num_hist_b.status_code == 200
        assert not any(r["id"] == num_rec_id for r in res_num_hist_b.json())
