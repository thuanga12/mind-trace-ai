from app.main import health_check, root
from app.services.screening_service import ScreeningService
from app.services.crisis_service import CrisisService
from app.services.ai_service import AIService
from app.schemas.schemas import (
    EmotionAnalysisRequest,
    AIChatRequest,
    NumerologyCalculateRequest,
)
from app.api.v1.numerology import calculate_numerology
from app.core.security import verify_password, get_password_hash, create_access_token, decode_access_token


def test_health_check_function():
    data = health_check()
    assert data["status"] == "healthy"
    assert data["service"] == "Mind Trace AI"
    assert data["version"] == "1.0.0"


def test_root_function():
    data = root()
    assert "Mind Trace AI" in data["message"]
    assert data["api_v1"] == "/api/v1"


def test_phq9_scoring_minimal():
    answers = {f"phq9_{i}": 0 for i in range(1, 10)}
    res = ScreeningService.evaluate_phq9(answers)
    assert res["score"] == 0
    assert res["severity_level"] == "minimal"
    assert res["is_crisis_signal"] is False


def test_phq9_scoring_mild():
    answers = {f"phq9_{i}": 0 for i in range(1, 10)}
    answers["phq9_1"] = 3
    answers["phq9_2"] = 3
    res = ScreeningService.evaluate_phq9(answers)
    assert res["score"] == 6
    assert res["severity_level"] == "mild"
    assert res["is_crisis_signal"] is False


def test_phq9_scoring_severe_and_crisis():
    answers = {f"phq9_{i}": 3 for i in range(1, 10)}
    res = ScreeningService.evaluate_phq9(answers)
    assert res["score"] == 27
    assert res["severity_level"] == "severe"
    assert res["is_crisis_signal"] is True


def test_gad7_scoring():
    answers = {f"gad7_{i}": 2 for i in range(1, 8)}
    res = ScreeningService.evaluate_gad7(answers)
    assert res["score"] == 14
    assert res["severity_level"] == "moderate"


def test_crisis_detection_service():
    has_signal, contacts = CrisisService.detect_crisis_signal("Tôi cảm thấy bế tắc muốn chết đi cho xong")
    assert has_signal is True
    assert "1900 599 930" in contacts["phone"]

    has_signal_safe, _ = CrisisService.detect_crisis_signal("Hôm nay tôi chạy bộ 5km")
    assert has_signal_safe is False


def test_password_hashing_and_jwt():
    raw_pw = "MindTrace@Secure2026"
    hashed = get_password_hash(raw_pw)
    assert verify_password(raw_pw, hashed) is True
    assert verify_password("WrongPassword", hashed) is False

    token = create_access_token(subject="user_123", role="USER")
    payload = decode_access_token(token)
    assert payload is not None
    assert payload["sub"] == "user_123"
    assert payload["role"] == "USER"


def test_numerology_calculate():
    req = NumerologyCalculateRequest(birth_date="1996-08-15", full_name="Nguyễn Minh Khang")
    res = calculate_numerology(req)
    assert res.life_path_number > 0
    assert res.birth_date == "1996-08-15"
    assert "không phải là đánh giá tâm lý" in res.disclaimer


def test_ai_emotion_analysis():
    req = EmotionAnalysisRequest(text="Dạo gần đây tôi cảm thấy rất mệt mỏi, áp lực công việc nhiều.")
    res = AIService.analyze_emotion(req.text)
    assert res["sentiment"] == "negative"
    assert len(res["emotions"]) > 0
    assert res["is_mock"] is True
    assert "không phải chẩn đoán y khoa" in res["disclaimer"]


def test_ai_chat_crisis_escalation():
    res = AIService.chat_companion("Tôi không muốn sống nữa, quá đau đớn")
    assert res["is_crisis_signal"] is True
    assert "1900 599 930" in res["reply"]
