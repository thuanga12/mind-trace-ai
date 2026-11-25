import time
from datetime import datetime
import pytest
import pytest_asyncio
from bson import ObjectId
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.core.mongodb import MongoDBManager
from app.services.questionnaire_registry import (
    STANDARD_SCREENING_DISCLAIMER_VI,
    can_reuse_answer,
)
from app.services.screening_service import ScreeningService


@pytest_asyncio.fixture(autouse=True)
async def setup_mongo():
    await MongoDBManager.connect()
    yield
    await MongoDBManager.close()


def test_screening_boundaries_and_reuse_rules_unit():
    # 1. PHQ-4 boundary checks (PHQ-2 / GAD-2 thresholds at 3)
    res_low = ScreeningService.evaluate_phq4(
        {"PHQ2_1": 1, "PHQ2_2": 1, "GAD2_1": 1, "GAD2_2": 1},
        safety_answer=0,
    )
    assert res_low["phq2_score"] == 2
    assert res_low["gad2_score"] == 2
    assert res_low["phq4_score"] == 4
    assert res_low["recommend_phq9"] is False
    assert res_low["recommend_gad7"] is False
    assert res_low["offer_stress_module"] is True
    assert res_low["is_crisis_signal"] is False

    res_phq_only = ScreeningService.evaluate_phq4(
        {"PHQ2_1": 2, "PHQ2_2": 1, "GAD2_1": 1, "GAD2_2": 1},
        safety_answer=0,
    )
    assert res_phq_only["recommend_phq9"] is True
    assert res_phq_only["recommend_gad7"] is False

    res_gad_only = ScreeningService.evaluate_phq4(
        {"PHQ2_1": 1, "PHQ2_2": 1, "GAD2_1": 2, "GAD2_2": 1},
        safety_answer=0,
    )
    assert res_gad_only["recommend_phq9"] is False
    assert res_gad_only["recommend_gad7"] is True

    res_both = ScreeningService.evaluate_phq4(
        {"PHQ2_1": 2, "PHQ2_2": 1, "GAD2_1": 1, "GAD2_2": 2},
        safety_answer=0,
    )
    assert res_both["recommend_phq9"] is True
    assert res_both["recommend_gad7"] is True
    assert res_both["phq4_score"] == 6
    assert res_both["severity_level"] == "moderate"

    # Safety item positive: MUST NOT be added into PHQ-4 score!
    res_safety = ScreeningService.evaluate_phq4(
        {"PHQ2_1": 0, "PHQ2_2": 0, "GAD2_1": 0, "GAD2_2": 0},
        safety_answer=3,
    )
    assert res_safety["phq4_score"] == 0
    assert res_safety["is_crisis_signal"] is True
    assert res_safety["show_safety_support"] is True

    # 2. DASS-21 Stress exact formula: 7 answers of 3 -> raw 21, converted 42
    max_stress = ScreeningService.evaluate_dass21_stress(
        {
            "DASS_01": 3,
            "DASS_06": 3,
            "DASS_08": 3,
            "DASS_11": 3,
            "DASS_12": 3,
            "DASS_14": 3,
            "DASS_18": 3,
        }
    )
    assert max_stress["raw_score"] == 21
    assert max_stress["converted_score"] == 42
    assert max_stress["severity_level"] == "extremely_severe"

    # Full 21 DASS-21 items: non-stress items = 3 must NOT inflate stress score (stress items = 1 -> raw 7, converted 14)
    full_21 = {f"DASS_{i:02d}": 3 for i in range(1, 22)}
    for k in ("DASS_01", "DASS_06", "DASS_08", "DASS_11", "DASS_12", "DASS_14", "DASS_18"):
        full_21[k] = 1
    stress_from_21 = ScreeningService.evaluate_dass21_stress(full_21)
    assert stress_from_21["raw_score"] == 7
    assert stress_from_21["converted_score"] == 14
    assert stress_from_21["severity_level"] == "normal"

    # 3. Answer reuse rules
    assert can_reuse_answer("PHQ-4", "PHQ2_1", "PHQ-9", "phq9_1", same_session=True) is True
    assert can_reuse_answer("PHQ-4", "PHQ2_1", "PHQ-9", "phq9_1", same_session=False) is False
    assert can_reuse_answer("PHQ-4", "PHQ2_1", "DASS21-STRESS", "DASS_01", same_session=True) is False


@pytest.mark.asyncio
async def test_two_tier_screening_and_research_e2e_atlas():
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")

    db = MongoDBManager.get_db()
    ts = int(time.time() * 1000)
    email_a = f"screen2t_a_{ts}@example.com"
    email_b = f"screen2t_b_{ts}@example.com"
    pwd = "TestPassword123!"

    user_a_id = None
    user_b_id = None
    participant_a = None

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        try:
            # Register & login User A and User B
            reg_a = await client.post(
                "/api/v1/auth/register",
                json={"email": email_a, "password": pwd, "full_name": "Le Thi Screening A"},
            )
            assert reg_a.status_code == 201
            user_a_id = reg_a.json()["id"]
            participant_a = ScreeningService.generate_participant_code(user_a_id)

            tok_a = (await client.post("/api/v1/auth/login", json={"email": email_a, "password": pwd})).json()["access_token"]
            headers_a = {"Authorization": f"Bearer {tok_a}"}

            reg_b = await client.post(
                "/api/v1/auth/register",
                json={"email": email_b, "password": pwd, "full_name": "Pham Van Screening B"},
            )
            assert reg_b.status_code == 201
            user_b_id = reg_b.json()["id"]
            tok_b = (await client.post("/api/v1/auth/login", json={"email": email_b, "password": pwd})).json()["access_token"]
            headers_b = {"Authorization": f"Bearer {tok_b}"}

            # 1. Verify catalog metadata & exact verbatim disclaimer (no "Bộ Y tế")
            res_list = await client.get("/api/v1/questionnaires")
            assert res_list.status_code == 200
            items = res_list.json()
            codes = {i["code"] for i in items}
            assert {"PHQ-4", "PHQ-9", "GAD-7", "DASS21-STRESS"}.issubset(codes)
            for q in items:
                assert q["version"]
                assert q["language"] == "vi"
                assert q["translation_source"]
                assert q["research_source"]
                assert q["recall_period"]
                assert q["verification_status"] == "draft"
                assert q["disclaimer"] == STANDARD_SCREENING_DISCLAIMER_VI
                assert "Bộ Y tế" not in q["disclaimer"]
                assert "Bộ Y tế" not in q["description"]

            res_dass_def = await client.get("/api/v1/questionnaires/DASS21-STRESS")
            assert res_dass_def.status_code == 200
            dass_def = res_dass_def.json()
            assert len(dass_def["full_dass21_questions"]) == 21
            assert len(dass_def["questions"]) == 7
            assert all(item["verification_mark"] in ("✔", "✎") for item in dass_def["full_dass21_questions"])

            # 2. Validation rejections: missing items, wrong ID, duplicate ID, out-of-range score
            # 2a. Missing item in PHQ-4
            res_missing = await client.post(
                "/api/v1/questionnaires/quick/submit",
                json={"answers": {"PHQ2_1": 1, "PHQ2_2": 1, "GAD2_1": 1}, "safety_answer": 0},
                headers=headers_a,
            )
            assert res_missing.status_code == 400

            # 2b. Wrong ID in PHQ-4
            res_wrong_id = await client.post(
                "/api/v1/questionnaires/quick/submit",
                json={"answers": {"PHQ2_1": 1, "PHQ2_2": 1, "GAD2_1": 1, "BAD_ID": 1}, "safety_answer": 0},
                headers=headers_a,
            )
            assert res_wrong_id.status_code == 400

            # 2c. Duplicate key in raw JSON
            dup_raw_json = (
                '{"answers": {"PHQ2_1": 1, "PHQ2_1": 2, "PHQ2_2": 1, "GAD2_1": 1, "GAD2_2": 1}, "safety_answer": 0}'
            )
            res_dup = await client.post(
                "/api/v1/questionnaires/quick/submit",
                content=dup_raw_json,
                headers={**headers_a, "Content-Type": "application/json"},
            )
            assert res_dup.status_code == 400
            assert "trùng lặp" in res_dup.json()["detail"].lower()

            # 2d. Out-of-range score (4 and -1)
            res_oor = await client.post(
                "/api/v1/questionnaires/quick/submit",
                json={"answers": {"PHQ2_1": 4, "PHQ2_2": 1, "GAD2_1": 1, "GAD2_2": 1}, "safety_answer": 0},
                headers=headers_a,
            )
            assert res_oor.status_code == 400

            res_neg = await client.post(
                "/api/v1/questionnaires/quick/submit",
                json={"answers": {"PHQ2_1": -1, "PHQ2_2": 1, "GAD2_1": 1, "GAD2_2": 1}, "safety_answer": 0},
                headers=headers_a,
            )
            assert res_neg.status_code == 400

            # 3. Tier 1 PHQ-4: BOTH subscales hit threshold (>= 3)
            res_both = await client.post(
                "/api/v1/questionnaires/quick/submit",
                json={
                    "answers": {"GAD2_2": 2, "PHQ2_2": 1, "PHQ2_1": 2, "GAD2_1": 1},  # scrambled order!
                    "safety_answer": 0,
                    "session_id": f"sess_{ts}",
                },
                headers=headers_a,
            )
            assert res_both.status_code == 200, res_both.text
            both_data = res_both.json()
            assert both_data["phq2_score"] == 3
            assert both_data["gad2_score"] == 3
            assert both_data["phq4_score"] == 6
            assert both_data["recommend_phq9"] is True
            assert both_data["recommend_gad7"] is True
            assert both_data["offer_stress_module"] is True
            assert both_data["is_crisis_signal"] is False
            assert both_data["reusable_answers"]["PHQ-9"] == {"phq9_1": 2, "phq9_2": 1, "phq9_9": 0}
            assert both_data["reusable_answers"]["GAD-7"] == {"gad7_1": 1, "gad7_2": 2}
            assert both_data["disclaimer"] == STANDARD_SCREENING_DISCLAIMER_VI

            # 4. Positive safety item (>= 1) -> crisis support returned, NOT added to PHQ-4 score, incomplete status
            res_crisis = await client.post(
                "/api/v1/questionnaires/quick/submit",
                json={
                    "answers": {"PHQ2_1": 0, "PHQ2_2": 0, "GAD2_1": 0, "GAD2_2": 0},
                    "safety_answer": 1,
                },
                headers=headers_a,
            )
            assert res_crisis.status_code == 200, res_crisis.text
            crisis_data = res_crisis.json()
            assert crisis_data["phq4_score"] == 0
            assert crisis_data["is_crisis_signal"] is True
            assert crisis_data["show_safety_support"] is True
            assert crisis_data["completion_status"] == "incomplete"
            assert crisis_data["emergency_contacts"]["emergency_phone"] == "115"
            assert crisis_data["emergency_contacts"]["hotline_phone"] == "1900 599 930"

            # 5. DASS-21 Stress: 7 answers of 3 -> raw 21, converted 42 + voluntary research consent
            res_dass_max = await client.post(
                "/api/v1/questionnaires/dass-stress/submit",
                json={
                    "answers": {
                        "DASS_01": 3,
                        "DASS_06": 3,
                        "DASS_08": 3,
                        "DASS_11": 3,
                        "DASS_12": 3,
                        "DASS_14": 3,
                        "DASS_18": 3,
                    },
                    "questionnaire_version": "DASS21-VI-DRAFT-1",
                    "consent_for_research": True,
                    "reflection_text": "Tuần vừa qua tôi có rất nhiều deadline dồn dập khiến bản thân luôn căng thẳng và khó thư giãn.",
                },
                headers=headers_a,
            )
            assert res_dass_max.status_code == 200, res_dass_max.text
            dass_data = res_dass_max.json()
            assert dass_data["raw_score"] == 21
            assert dass_data["converted_score"] == 42
            assert dass_data["scoring_version"] == "DASS21-STRESS-X2"
            assert dass_data["is_draft_instrument"] is True
            assert dass_data["research_sample_saved"] is True
            assert dass_data["participant_code"] == participant_a
            assert dass_data["disclaimer"] == STANDARD_SCREENING_DISCLAIMER_VI

            # 6. Incomplete screening saved -> NO reference_label, and cannot be added to research dataset
            res_inc = await client.post(
                "/api/v1/questionnaires/incomplete",
                json={
                    "questionnaire_code": "PHQ-9",
                    "answers": {"phq9_1": 1, "phq9_2": 2},
                    "reason": "incomplete",
                },
                headers=headers_a,
            )
            assert res_inc.status_code == 201, res_inc.text
            inc_data = res_inc.json()
            assert inc_data["completion_status"] == "incomplete"
            assert inc_data["reference_label"] is None

            res_bad_research = await client.post(
                "/api/v1/questionnaires/research/sample",
                json={
                    "screening_result_id": inc_data["id"],
                    "text": "Đoạn văn thử gắn vào bài chưa hoàn thành phải bị từ chối.",
                    "consent_for_research": True,
                },
                headers=headers_a,
            )
            assert res_bad_research.status_code == 400

            # 7. De-identified research export -> strictly NO PII
            res_export = await client.get("/api/v1/questionnaires/research/export", headers=headers_a)
            assert res_export.status_code == 200
            export_data = res_export.json()
            assert export_data["count"] >= 1
            sample = export_data["samples"][0]
            assert sample["participant_code"] == participant_a
            assert sample["raw_score"] == 21
            assert sample["reference_score"] == 42
            assert sample["reference_label"] == "extremely_severe"
            assert sample["label_source"] == "self_report_scale"
            for forbidden in ("full_name", "email", "address", "birth_date", "user_id"):
                assert forbidden not in sample

            # 8. Backward compatibility with legacy Atlas PHQ-9 record + /history reload + user isolation
            await db.screening_results.insert_one(
                {
                    "user_id": user_a_id,
                    "questionnaire_code": "PHQ-9",
                    "score": 8,
                    "max_score": 27,
                    "severity_level": "mild",
                    "severity_label_vi": "Mức độ nhẹ (Mild)",
                    "interpretation_vi": "Bản ghi PHQ-9 cũ trước khi nâng cấp 2 tầng.",
                    "recommendations_vi": ["Nghỉ ngơi hợp lý."],
                    "is_crisis_signal": False,
                    "is_mock": False,
                    "created_at": datetime.utcnow(),
                }
            )

            res_hist_a = await client.get("/api/v1/questionnaires/user/results", headers=headers_a)
            assert res_hist_a.status_code == 200
            hist_a = res_hist_a.json()
            hist_codes = {h["questionnaire_code"] for h in hist_a}
            assert {"PHQ-4", "DASS21-STRESS", "PHQ-9"}.issubset(hist_codes)
            assert any(h["completion_status"] == "incomplete" and h["reference_label"] is None for h in hist_a)
            assert any(h["questionnaire_code"] == "DASS21-STRESS" and h["raw_score"] == 21 and h["converted_score"] == 42 for h in hist_a)
            assert all(h["disclaimer"] == STANDARD_SCREENING_DISCLAIMER_VI for h in hist_a)

            # User B sees NONE of User A's screening results
            res_hist_b = await client.get("/api/v1/questionnaires/user/results", headers=headers_b)
            assert res_hist_b.status_code == 200
            assert len(res_hist_b.json()) == 0

        finally:
            if user_a_id:
                await db.users.delete_many({"_id": ObjectId(user_a_id)})
                await db.screening_results.delete_many({"user_id": user_a_id})
            if participant_a:
                await db.research_text_samples.delete_many({"participant_code": participant_a})
            if user_b_id:
                await db.users.delete_many({"_id": ObjectId(user_b_id)})
                await db.screening_results.delete_many({"user_id": user_b_id})
