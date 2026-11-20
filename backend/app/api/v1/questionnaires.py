from datetime import datetime
from typing import List, Dict, Any, Optional
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from app.core.deps import get_current_user, MongoUser
from app.core.mongodb import MongoDBManager
from app.schemas.schemas import QuestionnaireSubmit, ScreeningResultOut
from app.services.screening_service import ScreeningService

router = APIRouter(prefix="/questionnaires", tags=["Questionnaires & Screening"])

# Standard Clinical Questionnaires (PHQ-9 & GAD-7)
STATIC_QUESTIONNAIRES = {
    "PHQ-9": {
        "id": "q_phq9",
        "code": "PHQ-9",
        "title": "Đánh giá Sàng lọc Trầm cảm PHQ-9 (Patient Health Questionnaire)",
        "description": "Thang đo tiêu chuẩn 9 câu hỏi nhằm nhận diện các dấu hiệu trầm cảm trong 2 tuần qua. Được công nhận quốc tế và phát triển bởi các bác sĩ Robert L. Spitzer, Janet B.W. Williams, Kurt Kroenke.",
        "disclaimer": "LƯU Ý QUAN TRỌNG: Kết quả này chỉ mang tính chất sàng lọc sơ bộ hỗ trợ theo dõi cảm xúc, KHÔNG PHẢI là chẩn đoán y khoa chính thức. Nếu bạn đang gặp khủng hoảng tâm lý, vui lòng liên hệ chuyên gia hoặc tổng đài 1900 599 930.",
        "estimated_minutes": 3,
        "questions_count": 9,
        "options": [
            {"value": 0, "label": "Không bao giờ"},
            {"value": 1, "label": "Vài ngày"},
            {"value": 2, "label": "Hơn một nửa số ngày"},
            {"value": 3, "label": "Gần như mỗi ngày"},
        ],
        "questions": [
            {
                "id": "phq9_1",
                "order": 1,
                "text": "Ít có hứng thú hoặc không tìm thấy niềm vui trong công việc hay các hoạt động hàng ngày?",
                "subtext": "Cảm giác chán nản, không muốn bắt đầu việc gì ngay cả những sở thích trước đây.",
            },
            {
                "id": "phq9_2",
                "order": 2,
                "text": "Cảm thấy buồn bã, chán nản, ủ rũ hoặc tuyệt vọng?",
                "subtext": "Tâm trạng tiêu cực kéo dài trong ngày.",
            },
            {
                "id": "phq9_3",
                "order": 3,
                "text": "Khó đi vào giấc ngủ, giấc ngủ chập chờn hoặc ngủ quá nhiều?",
                "subtext": "Thức giấc lúc nửa đêm khó ngủ lại hoặc không muốn rời khỏi giường.",
            },
            {
                "id": "phq9_4",
                "order": 4,
                "text": "Cảm thấy mệt mỏi, kiệt sức hoặc thiếu hụt năng lượng?",
                "subtext": "Ngay cả các hoạt động đơn giản thường ngày cũng thấy nặng nề.",
            },
            {
                "id": "phq9_5",
                "order": 5,
                "text": "Ăn không ngon miệng hoặc ăn quá nhiều?",
                "subtext": "Thay đổi đáng kể thói quen ăn uống và cảm giác thèm ăn.",
            },
            {
                "id": "phq9_6",
                "order": 6,
                "text": "Cảm thấy tồi tệ về bản thân – thấy mình thất bại hoặc làm gia đình thất vọng?",
                "subtext": "Tự trách bản thân quá mức.",
            },
            {
                "id": "phq9_7",
                "order": 7,
                "text": "Khó tập trung vào những việc như đọc báo, làm việc hoặc xem TV?",
                "subtext": "Đãng trí hoặc suy nghĩ bị phân tán liên tục.",
            },
            {
                "id": "phq9_8",
                "order": 8,
                "text": "Di chuyển hoặc nói năng chậm chạp đến mức người khác nhận thấy; hoặc ngược lại bồn chồn đứng ngồi không yên?",
                "subtext": "Biểu hiện vận động tâm thần bị chậm lại hoặc kích động bồn chồn.",
            },
            {
                "id": "phq9_9",
                "order": 9,
                "text": "Có suy nghĩ rằng mình thà chết đi hoặc tự làm tổn thương bản thân?",
                "subtext": "Nếu bạn có suy nghĩ này, hệ thống sẽ ngay lập tức cung cấp thông tin liên hệ hỗ trợ khẩn cấp.",
            },
        ],
    },
    "GAD-7": {
        "id": "q_gad7",
        "code": "GAD-7",
        "title": "Đánh giá Sàng lọc Lo âu GAD-7 (Generalized Anxiety Disorder)",
        "description": "Thang đo 7 câu hỏi sàng lọc mức độ lo âu lan tỏa trong 2 tuần gần nhất. Giúp bạn nhận biết mức độ căng thẳng thần kinh và sự lo âu thường trực.",
        "disclaimer": "LƯU Ý: Thang đo này phục vụ mục đích tự theo dõi sức khỏe tâm thần, không thay thế việc khám trực tiếp với chuyên gia y tế.",
        "estimated_minutes": 2,
        "questions_count": 7,
        "options": [
            {"value": 0, "label": "Hoàn toàn không"},
            {"value": 1, "label": "Vài ngày"},
            {"value": 2, "label": "Hơn một nửa số ngày"},
            {"value": 3, "label": "Gần như mỗi ngày"},
        ],
        "questions": [
            {"id": "gad7_1", "order": 1, "text": "Cảm thấy bồn chồn, căng thẳng, lo lắng hay đang đứng ngồi không yên?", "subtext": None},
            {"id": "gad7_2", "order": 2, "text": "Không thể ngừng hoặc kiểm soát cảm giác lo âu?", "subtext": None},
            {"id": "gad7_3", "order": 3, "text": "Lo lắng quá nhiều về các sự việc khác nhau?", "subtext": None},
            {"id": "gad7_4", "order": 4, "text": "Gặp khó khăn trong việc thư giãn, thả lỏng cơ thể?", "subtext": None},
            {"id": "gad7_5", "order": 5, "text": "Bồn chồn đến mức khó ngồi yên một chỗ?", "subtext": None},
            {"id": "gad7_6", "order": 6, "text": "Dễ bị bực bội, khó chịu hoặc cáu gắt?", "subtext": None},
            {"id": "gad7_7", "order": 7, "text": "Cảm thấy sợ hãi như thể có điều tồi tệ sắp xảy ra?", "subtext": None},
        ],
    },
}


@router.get("")
def list_questionnaires():
    return [
        {
            "id": q["id"],
            "code": q["code"],
            "title": q["title"],
            "description": q["description"],
            "disclaimer": q["disclaimer"],
            "estimated_minutes": q["estimated_minutes"],
            "questions_count": q["questions_count"],
        }
        for q in STATIC_QUESTIONNAIRES.values()
    ]


@router.get("/{q_id}")
def get_questionnaire(q_id: str):
    code = q_id.upper()
    if code in STATIC_QUESTIONNAIRES:
        return STATIC_QUESTIONNAIRES[code]

    # Check by id
    for q in STATIC_QUESTIONNAIRES.values():
        if q["id"] == q_id:
            return q

    raise HTTPException(status_code=404, detail="Không tìm thấy bảng câu hỏi trắc nghiệm.")


@router.post("/{q_id}/submit", response_model=ScreeningResultOut)
async def submit_questionnaire(
    q_id: str,
    submission: QuestionnaireSubmit,
    current_user: MongoUser = Depends(get_current_user),
):
    code = q_id.upper()
    matched_q = None
    if code in STATIC_QUESTIONNAIRES:
        matched_q = STATIC_QUESTIONNAIRES[code]
    else:
        for q in STATIC_QUESTIONNAIRES.values():
            if q["id"] == q_id:
                matched_q = q
                break

    if not matched_q:
        raise HTTPException(status_code=404, detail="Không tìm thấy thang đo tâm lý.")

    actual_code = matched_q["code"]

    # 1. Validate complete answers and correct question IDs
    expected_ids = {q["id"] for q in matched_q["questions"]}
    received_ids = set(submission.answers.keys())

    missing_ids = expected_ids - received_ids
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Bài nộp chưa trả lời đủ các câu hỏi. Thiếu các câu hỏi: {list(missing_ids)}",
        )

    invalid_ids = received_ids - expected_ids
    if invalid_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tồn tại mã câu hỏi không hợp lệ: {list(invalid_ids)}",
        )

    # 2. Validate answer values are integers 0 to 3
    for qk, val in submission.answers.items():
        if not isinstance(val, int) or val < 0 or val > 3:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Giá trị câu trả lời '{qk}' không hợp lệ (phải là số nguyên từ 0 đến 3).",
            )

    # Rule-based clinical calculation (AI NEVER overrides scores)
    if actual_code == "PHQ-9":
        eval_result = ScreeningService.evaluate_phq9(submission.answers)
    elif actual_code == "GAD-7":
        eval_result = ScreeningService.evaluate_gad7(submission.answers)
    else:
        total = sum(submission.answers.values())
        eval_result = {
            "score": total,
            "max_score": len(submission.answers) * 3,
            "severity_level": "standard",
            "severity_label_vi": "Tiêu chuẩn",
            "interpretation_vi": f"Tổng điểm đánh giá là {total}.",
            "recommendations_vi": ["Theo dõi và sinh hoạt điều độ."],
            "is_crisis_signal": False,
        }

    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    now = datetime.utcnow()
    record = {
        "user_id": current_user.id,
        "questionnaire_code": actual_code,
        "score": eval_result["score"],
        "max_score": eval_result["max_score"],
        "severity_level": eval_result["severity_level"],
        "severity_label_vi": eval_result["severity_label_vi"],
        "interpretation_vi": eval_result["interpretation_vi"],
        "recommendations_vi": eval_result["recommendations_vi"],
        "is_crisis_signal": eval_result["is_crisis_signal"],
        "answers": submission.answers,
        "is_mock": False,
        "created_at": now,
    }

    try:
        result = await mongo_db.screening_results.insert_one(record)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Lỗi lưu kết quả sàng lọc vào MongoDB Atlas.",
        )

    return ScreeningResultOut(
        id=str(result.inserted_id),
        questionnaire_code=actual_code,
        score=record["score"],
        max_score=record["max_score"],
        severity_level=record["severity_level"],
        severity_label_vi=record["severity_label_vi"],
        interpretation_vi=record["interpretation_vi"],
        recommendations_vi=record["recommendations_vi"],
        is_crisis_signal=record["is_crisis_signal"],
        created_at=record["created_at"],
        is_mock=False,
    )


@router.get("/user/results", response_model=List[ScreeningResultOut])
async def get_user_screening_results(
    current_user: MongoUser = Depends(get_current_user),
):
    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    cursor = mongo_db.screening_results.find({"user_id": current_user.id}).sort("created_at", -1)
    docs = await cursor.to_list(length=100)

    out = []
    for r in docs:
        out.append(
            ScreeningResultOut(
                id=str(r["_id"]),
                questionnaire_code=r.get("questionnaire_code", "PHQ-9"),
                score=r.get("score", 0),
                max_score=r.get("max_score", 27),
                severity_level=r.get("severity_level", "minimal"),
                severity_label_vi=r.get("severity_label_vi", r.get("severity_level", "")),
                interpretation_vi=r.get("interpretation_vi", r.get("interpretation", "")),
                recommendations_vi=r.get("recommendations_vi", []),
                is_crisis_signal=r.get("is_crisis_signal", False),
                created_at=r.get("created_at") or datetime.utcnow(),
                is_mock=r.get("is_mock", False),
            )
        )
    return out
