import pytest
from datetime import datetime
from bson import ObjectId
from app.core.deps import MongoUser
from app.services.screening_service import ScreeningService
from app.services.ai_service import AIService
from app.core.security import create_access_token


def test_screening_rule_consistency():
    # PHQ-9 minimal vs severe
    minimal = ScreeningService.evaluate_phq9({f"phq9_{i}": 0 for i in range(1, 10)})
    assert minimal["score"] == 0
    assert minimal["severity_level"] == "minimal"
    assert minimal["is_crisis_signal"] is False

    # Crisis trigger on question 9
    crisis = ScreeningService.evaluate_phq9({"phq9_9": 2})
    assert crisis["is_crisis_signal"] is True

    # GAD-7 scoring
    gad = ScreeningService.evaluate_gad7({f"gad7_{i}": 1 for i in range(1, 8)})
    assert gad["score"] == 7
    assert gad["severity_level"] == "mild"


def test_ai_mock_nlp_structure():
    negative_res = AIService.analyze_emotion("Hôm nay tôi thấy rất mệt mỏi và kiệt sức vì công việc dồn dập.")
    assert negative_res["sentiment"] == "negative"
    assert negative_res["is_mock"] is True
    assert len(negative_res["emotions"]) > 0
    assert len(negative_res["topics"]) > 0
    assert "LƯU Ý" in negative_res["disclaimer"]

    positive_res = AIService.analyze_emotion("Hôm nay tôi thấy rất vui và hạnh phúc bên gia đình.")
    assert positive_res["sentiment"] == "positive"
    assert positive_res["is_mock"] is True


def test_auth_token_generation_and_user_separation():
    user_a_id = str(ObjectId())
    user_b_id = str(ObjectId())

    token_a = create_access_token(subject=user_a_id, role="USER")
    token_b = create_access_token(subject=user_b_id, role="USER")

    assert token_a != token_b
