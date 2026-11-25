from datetime import datetime
from typing import List, Dict, Any, Optional
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import ValidationError

from app.core.deps import get_current_user, MongoUser
from app.core.mongodb import MongoDBManager
from app.schemas.schemas import (
    QuestionnaireSubmit,
    ScreeningResultOut,
    QuickScreeningSubmit,
    QuickScreeningResultOut,
    DASSStressSubmit,
    DASSStressResultOut,
    IncompleteScreeningSubmit,
    ResearchSampleSubmit,
    ResearchTextSample,
)
from app.services.questionnaire_registry import (
    QUESTIONNAIRE_REGISTRY,
    STANDARD_SCREENING_DISCLAIMER_VI,
    DASS21_STRESS_ITEM_IDS,
    compute_reusable_tier2_answers,
    get_verified_emergency_contacts,
    parse_json_rejecting_duplicates,
)
from app.services.screening_service import ScreeningService

router = APIRouter(prefix="/questionnaires", tags=["Questionnaires & Screening"])

# Keep alias for any legacy imports
STATIC_QUESTIONNAIRES = QUESTIONNAIRE_REGISTRY


def _lookup_questionnaire(q_id: str) -> Optional[Dict[str, Any]]:
    code = q_id.upper()
    if code in QUESTIONNAIRE_REGISTRY:
        return QUESTIONNAIRE_REGISTRY[code]
    for q in QUESTIONNAIRE_REGISTRY.values():
        if q["id"] == q_id:
            return q
    return None


def _format_validation_error(exc: ValidationError) -> str:
    errs = exc.errors()
    if not errs:
        return "Dữ liệu nộp bài không hợp lệ."
    first = errs[0]
    return str(first.get("msg", "Dữ liệu nộp bài không hợp lệ.")).replace("Value error, ", "")


@router.get("")
def list_questionnaires():
    """Return metadata for all screening questionnaires (Tier 1 PHQ-4, Tier 2 PHQ-9/GAD-7, independent DASS-21 Stress pilot)."""
    return [
        {
            "id": q["id"],
            "code": q["code"],
            "tier": q.get("tier", 2),
            "is_independent_module": q.get("is_independent_module", False),
            "version": q["version"],
            "scoring_version": q["scoring_version"],
            "language": q["language"],
            "translation_source": q["translation_source"],
            "research_source": q["research_source"],
            "recall_period": q["recall_period"],
            "recall_period_code": q["recall_period_code"],
            "verification_status": q["verification_status"],
            "verification_label_vi": q["verification_label_vi"],
            "is_draft": q["is_draft"],
            "title": q["title"],
            "description": q["description"],
            "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
            "estimated_minutes": q["estimated_minutes"],
            "questions_count": q["questions_count"],
            "full_instrument_questions_count": q.get("full_instrument_questions_count", q["questions_count"]),
        }
        for q in QUESTIONNAIRE_REGISTRY.values()
    ]


@router.get("/user/results", response_model=List[ScreeningResultOut])
async def get_user_screening_results(
    current_user: MongoUser = Depends(get_current_user),
):
    """Retrieve user's screening history from MongoDB Atlas (backward-compatible with legacy records)."""
    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    cursor = mongo_db.screening_results.find({"user_id": current_user.id}).sort("created_at", -1)
    docs = await cursor.to_list(length=100)

    out: List[ScreeningResultOut] = []
    for r in docs:
        completion_status = r.get("completion_status", "completed")
        out.append(
            ScreeningResultOut(
                id=str(r["_id"]),
                questionnaire_code=r.get("questionnaire_code", "PHQ-9"),
                score=r.get("score"),
                max_score=r.get("max_score", 27),
                severity_level=r.get("severity_level"),
                severity_label_vi=r.get("severity_label_vi")
                or ("Chưa hoàn thành" if completion_status == "incomplete" else r.get("severity_level", "")),
                interpretation_vi=r.get("interpretation_vi", r.get("interpretation", "")),
                recommendations_vi=r.get("recommendations_vi", []),
                is_crisis_signal=bool(r.get("is_crisis_signal", False)),
                created_at=r.get("created_at") or datetime.utcnow(),
                is_mock=bool(r.get("is_mock", False)),
                questionnaire_version=r.get("questionnaire_version"),
                scoring_version=r.get("scoring_version"),
                completion_status=completion_status,
                recall_period=r.get("recall_period"),
                is_draft_instrument=bool(r.get("is_draft_instrument", False)),
                raw_score=r.get("raw_score"),
                converted_score=r.get("converted_score"),
                phq2_score=r.get("phq2_score"),
                gad2_score=r.get("gad2_score"),
                phq4_score=r.get("phq4_score"),
                safety_answer=r.get("safety_answer"),
                recommend_phq9=r.get("recommend_phq9"),
                recommend_gad7=r.get("recommend_gad7"),
                reference_label=r.get("reference_label") if completion_status == "completed" else None,
                disclaimer=STANDARD_SCREENING_DISCLAIMER_VI,
            )
        )
    return out


@router.post("/quick/submit", response_model=QuickScreeningResultOut)
async def submit_quick_screening(
    request: Request,
    current_user: MongoUser = Depends(get_current_user),
):
    """
    Tier 1 Quick Screening (PHQ-4 + separate safety item).
    - Rejects duplicate keys, invalid IDs, missing items, or out-of-range scores (outside 0..3).
    - Safety item is NEVER added to PHQ-4 total score.
    - If safety_answer >= 1, returns immediate safety support contacts even if Atlas write fails.
    """
    raw_bytes = await request.body()
    payload = parse_json_rejecting_duplicates(raw_bytes)

    try:
        submission = QuickScreeningSubmit.model_validate(payload)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=_format_validation_error(exc),
        )

    eval_result = ScreeningService.evaluate_phq4(submission.answers, submission.safety_answer)
    q_meta = QUESTIONNAIRE_REGISTRY["PHQ-4"]
    now = datetime.utcnow().replace(microsecond=0)

    # Compute eligible reusable answers ONLY for same session when safety == 0
    reusable_answers = (
        compute_reusable_tier2_answers(submission.answers, submission.safety_answer, same_session=True)
        if submission.safety_answer == 0
        else {"PHQ-9": {}, "GAD-7": {}}
    )
    emergency_contacts = get_verified_emergency_contacts() if eval_result["is_crisis_signal"] else None

    # Save to Atlas (for safety_answer >= 1, still return support response even if DB save fails!)
    inserted_id: Optional[str] = None
    completion_status = "incomplete" if eval_result["is_crisis_signal"] else "completed"
    record = {
        "user_id": current_user.id,
        "questionnaire_code": "PHQ-4",
        "questionnaire_version": submission.questionnaire_version or q_meta["version"],
        "scoring_version": q_meta["scoring_version"],
        "recall_period": q_meta["recall_period"],
        "is_draft_instrument": q_meta["is_draft"],
        "completion_status": completion_status,
        "score": eval_result["phq4_score"],
        "max_score": 12,
        "phq2_score": eval_result["phq2_score"],
        "gad2_score": eval_result["gad2_score"],
        "phq4_score": eval_result["phq4_score"],
        "safety_answer": submission.safety_answer,
        "recommend_phq9": eval_result["recommend_phq9"],
        "recommend_gad7": eval_result["recommend_gad7"],
        "offer_stress_module": True,
        "severity_level": eval_result["severity_level"],
        "severity_label_vi": eval_result["severity_label_vi"],
        "interpretation_vi": eval_result["interpretation_vi"],
        "recommendations_vi": eval_result["recommendations_vi"],
        "is_crisis_signal": eval_result["is_crisis_signal"],
        "reference_label": None if completion_status == "incomplete" else eval_result["severity_level"],
        "answers": submission.answers,
        "session_id": submission.session_id,
        "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
        "is_mock": False,
        "created_at": now,
    }

    try:
        mongo_db = MongoDBManager.get_db()
        res = await mongo_db.screening_results.insert_one(record)
        inserted_id = str(res.inserted_id)
    except Exception:
        if not eval_result["is_crisis_signal"]:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Không thể lưu kết quả sàng lọc nhanh lên MongoDB Atlas.",
            )

    return QuickScreeningResultOut(
        id=inserted_id,
        phq2_score=eval_result["phq2_score"],
        gad2_score=eval_result["gad2_score"],
        phq4_score=eval_result["phq4_score"],
        safety_answer=submission.safety_answer,
        severity_level=eval_result["severity_level"],
        severity_label_vi=eval_result["severity_label_vi"],
        interpretation_vi=eval_result["interpretation_vi"],
        recommendations_vi=eval_result["recommendations_vi"],
        recommend_phq9=eval_result["recommend_phq9"],
        recommend_gad7=eval_result["recommend_gad7"],
        offer_stress_module=True,
        is_crisis_signal=eval_result["is_crisis_signal"],
        show_safety_support=eval_result["show_safety_support"],
        emergency_contacts=emergency_contacts,
        questionnaire_version=record["questionnaire_version"],
        scoring_version=q_meta["scoring_version"],
        completion_status=completion_status,
        is_draft_instrument=q_meta["is_draft"],
        session_id=submission.session_id,
        reusable_answers=reusable_answers,
        created_at=now,
        disclaimer=STANDARD_SCREENING_DISCLAIMER_VI,
    )


@router.post("/dass-stress/submit", response_model=DASSStressResultOut)
async def submit_dass21_stress(
    request: Request,
    current_user: MongoUser = Depends(get_current_user),
):
    """
    Independent Stress Pilot module (DASS-21 Stress subscale).
    - Accepts either the 7 Stress items or all 21 DASS-21 items.
    - Scores strictly by the 7 official Stress item IDs: DASS_01, DASS_06, DASS_08, DASS_11, DASS_12, DASS_14, DASS_18.
    - Stores raw_score (0..21), converted_score = raw_score * 2 (0..42), questionnaire_version, completed_at.
    - If user explicitly consents (consent_for_research=True) and provides reflection_text about the same 1-week recall period,
      stores a de-identified sample in research_text_samples keyed by participant_code (no PII).
    """
    raw_bytes = await request.body()
    payload = parse_json_rejecting_duplicates(raw_bytes)

    try:
        submission = DASSStressSubmit.model_validate(payload)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=_format_validation_error(exc),
        )

    eval_result = ScreeningService.evaluate_dass21_stress(submission.answers)
    q_meta = QUESTIONNAIRE_REGISTRY["DASS21-STRESS"]
    now = datetime.utcnow().replace(microsecond=0)

    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    stress_answers_only = {k: submission.answers[k] for k in DASS21_STRESS_ITEM_IDS}
    record = {
        "user_id": current_user.id,
        "questionnaire_code": "DASS21-STRESS",
        "questionnaire_version": submission.questionnaire_version or q_meta["version"],
        "scoring_version": "DASS21-STRESS-X2",
        "recall_period": q_meta["recall_period"],
        "is_draft_instrument": q_meta["is_draft"],
        "completion_status": "completed",
        "raw_score": eval_result["raw_score"],
        "converted_score": eval_result["converted_score"],
        "score": eval_result["converted_score"],
        "max_score": 42,
        "severity_level": eval_result["severity_level"],
        "severity_label_vi": eval_result["severity_label_vi"],
        "interpretation_vi": eval_result["interpretation_vi"],
        "recommendations_vi": eval_result["recommendations_vi"],
        "reference_label": eval_result["severity_level"],
        "label_source": "self_report_scale",
        "is_crisis_signal": False,
        "answers": submission.answers,
        "stress_item_answers": stress_answers_only,
        "session_id": submission.session_id,
        "consent_for_research": bool(submission.consent_for_research),
        "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
        "is_mock": False,
        "created_at": now,
        "completed_at": now,
    }

    res = await mongo_db.screening_results.insert_one(record)
    screening_id = str(res.inserted_id)

    research_sample_saved = False
    participant_code: Optional[str] = None
    cleaned_text = (submission.reflection_text or "").strip()

    if submission.consent_for_research and len(cleaned_text) >= 10:
        participant_code = ScreeningService.generate_participant_code(current_user.id)
        sample_doc = {
            "participant_code": participant_code,
            "screening_result_id": screening_id,
            "text": cleaned_text,
            "questionnaire_code": "DASS21-STRESS",
            "questionnaire_version": record["questionnaire_version"],
            "scoring_version": "DASS21-STRESS-X2",
            "recall_period": q_meta["recall_period"],
            "raw_score": eval_result["raw_score"],
            "reference_score": eval_result["converted_score"],
            "reference_label": eval_result["severity_level"],
            "label_source": "self_report_scale",
            "completion_status": "completed",
            "consent_for_research": True,
            "is_draft_instrument": q_meta["is_draft"],
            "created_at": now,
        }
        await mongo_db.research_text_samples.insert_one(sample_doc)
        research_sample_saved = True

    return DASSStressResultOut(
        id=screening_id,
        raw_score=eval_result["raw_score"],
        converted_score=eval_result["converted_score"],
        severity_level=eval_result["severity_level"],
        severity_label_vi=eval_result["severity_label_vi"],
        interpretation_vi=eval_result["interpretation_vi"],
        recommendations_vi=eval_result["recommendations_vi"],
        questionnaire_version=record["questionnaire_version"],
        scoring_version="DASS21-STRESS-X2",
        completion_status="completed",
        reference_label=eval_result["severity_level"],
        recall_period=q_meta["recall_period"],
        is_draft_instrument=q_meta["is_draft"],
        research_sample_saved=research_sample_saved,
        participant_code=participant_code,
        created_at=now,
        disclaimer=STANDARD_SCREENING_DISCLAIMER_VI,
    )


@router.post("/incomplete", response_model=ScreeningResultOut, status_code=status.HTTP_201_CREATED)
async def save_incomplete_screening(
    request: Request,
    current_user: MongoUser = Depends(get_current_user),
):
    """
    Record an incomplete or safety-paused screening attempt.
    Incomplete screenings NEVER receive a severity score label or reference_label.
    """
    raw_bytes = await request.body()
    payload = parse_json_rejecting_duplicates(raw_bytes)

    try:
        req = IncompleteScreeningSubmit.model_validate(payload)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=_format_validation_error(exc),
        )

    matched_q = _lookup_questionnaire(req.questionnaire_code)
    if not matched_q:
        raise HTTPException(status_code=404, detail="Không tìm thấy bảng hỏi tương ứng.")

    expected_ids = {q["id"] for q in matched_q["questions"]}
    if matched_q["code"] == "DASS21-STRESS":
        valid_ids = {f"DASS_{i:02d}" for i in range(1, 22)}
    else:
        valid_ids = expected_ids

    invalid_ids = set(req.answers.keys()) - valid_ids
    if invalid_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tồn tại mã câu hỏi không hợp lệ: {sorted(invalid_ids)}",
        )

    missing_ids = sorted(expected_ids - set(req.answers.keys()))
    is_crisis = (req.safety_answer is not None and req.safety_answer >= 1) or (
        matched_q["code"] == "PHQ-9" and req.answers.get("phq9_9", 0) >= 1
    )

    now = datetime.utcnow().replace(microsecond=0)
    max_score_map = {"PHQ-4": 12, "PHQ-9": 27, "GAD-7": 21, "DASS21-STRESS": 42}

    record = {
        "user_id": current_user.id,
        "questionnaire_code": matched_q["code"],
        "questionnaire_version": req.questionnaire_version or matched_q["version"],
        "scoring_version": matched_q["scoring_version"],
        "recall_period": matched_q["recall_period"],
        "is_draft_instrument": matched_q["is_draft"],
        "completion_status": "incomplete",
        "score": None,
        "max_score": max_score_map.get(matched_q["code"], 27),
        "severity_level": None,
        "severity_label_vi": "Chưa hoàn thành (Tạm dừng hỗ trợ an toàn)" if is_crisis else "Chưa hoàn thành",
        "interpretation_vi": (
            "Bài sàng lọc đã được tạm dừng do ghi nhận tín hiệu an toàn cần ưu tiên hỗ trợ ngay. Không gán nhãn điểm."
            if is_crisis
            else f"Bài làm chưa trả lời đủ câu hỏi (còn thiếu {len(missing_ids)} mục). Bài chưa hoàn thành không có nhãn tham chiếu."
        ),
        "recommendations_vi": (
            ["Liên hệ ngay người tin cậy, chuyên gia tâm lý, đường dây nóng 1900 599 930 hoặc cấp cứu 115 nếu đang gặp nguy hiểm."]
            if is_crisis
            else ["Bạn có thể bắt đầu một lượt làm bài mới khi đã sẵn sàng trả lời đầy đủ."]
        ),
        "is_crisis_signal": is_crisis,
        "safety_answer": req.safety_answer,
        "missing_item_ids": missing_ids,
        "answers": req.answers,
        "reference_label": None,  # Strictly NO label for incomplete attempts
        "reason": req.reason,
        "session_id": req.session_id,
        "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
        "is_mock": False,
        "created_at": now,
    }

    inserted_id = str(ObjectId())
    try:
        mongo_db = MongoDBManager.get_db()
        res = await mongo_db.screening_results.insert_one(record)
        inserted_id = str(res.inserted_id)
    except Exception:
        if not is_crisis:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Không thể lưu trạng thái bài chưa hoàn thành lên MongoDB Atlas.",
            )

    return ScreeningResultOut(
        id=inserted_id,
        questionnaire_code=record["questionnaire_code"],
        score=None,
        max_score=record["max_score"],
        severity_level=None,
        severity_label_vi=record["severity_label_vi"],
        interpretation_vi=record["interpretation_vi"],
        recommendations_vi=record["recommendations_vi"],
        is_crisis_signal=is_crisis,
        created_at=now,
        is_mock=False,
        questionnaire_version=record["questionnaire_version"],
        scoring_version=record["scoring_version"],
        completion_status="incomplete",
        recall_period=record["recall_period"],
        is_draft_instrument=record["is_draft_instrument"],
        safety_answer=req.safety_answer,
        reference_label=None,
        disclaimer=STANDARD_SCREENING_DISCLAIMER_VI,
    )


@router.post("/research/sample", response_model=ResearchTextSample, status_code=status.HTTP_201_CREATED)
async def submit_research_text_sample(
    req: ResearchSampleSubmit,
    current_user: MongoUser = Depends(get_current_user),
):
    """
    Separate voluntary research consent endpoint: pairs a completed self-report screening score
    with user's free-text reflection about the same recall period, stored de-identified with participant_code.
    """
    if not req.consent_for_research:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cần sự đồng ý tự nguyện rõ ràng (consent_for_research=true) để đóng góp dữ liệu nghiên cứu.",
        )

    mongo_db = MongoDBManager.get_db()
    query_conditions: List[Dict[str, Any]] = [{"_id": req.screening_result_id}]
    try:
        query_conditions.append({"_id": ObjectId(req.screening_result_id)})
    except bson_errors.InvalidId:
        pass

    screening_doc = await mongo_db.screening_results.find_one(
        {"$or": query_conditions, "user_id": current_user.id}
    )
    if not screening_doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy kết quả sàng lọc thuộc tài khoản của bạn.")

    if screening_doc.get("completion_status", "completed") != "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bài sàng lọc chưa hoàn thành không có nhãn tham chiếu và không thể đưa vào tập nghiên cứu.",
        )

    ref_label = screening_doc.get("reference_label") or screening_doc.get("severity_level")
    ref_score = screening_doc.get("converted_score")
    if ref_score is None:
        ref_score = screening_doc.get("score")

    if ref_score is None or not ref_label:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bản ghi sàng lọc không có điểm hoặc nhãn tham chiếu hợp lệ.",
        )

    participant_code = ScreeningService.generate_participant_code(current_user.id)
    now = datetime.utcnow().replace(microsecond=0)
    sample_doc = {
        "participant_code": participant_code,
        "screening_result_id": str(screening_doc["_id"]),
        "text": req.text.strip(),
        "questionnaire_code": screening_doc.get("questionnaire_code", "DASS21-STRESS"),
        "questionnaire_version": screening_doc.get("questionnaire_version") or "LEGACY-V1",
        "scoring_version": screening_doc.get("scoring_version") or "RULE-BASED",
        "recall_period": screening_doc.get("recall_period") or "2 tuần qua",
        "raw_score": screening_doc.get("raw_score", ref_score),
        "reference_score": int(ref_score),
        "reference_label": str(ref_label),
        "label_source": "self_report_scale",
        "completion_status": "completed",
        "consent_for_research": True,
        "created_at": now,
    }
    await mongo_db.research_text_samples.insert_one(sample_doc)

    return ResearchTextSample(
        participant_code=participant_code,
        text=sample_doc["text"],
        questionnaire_code=sample_doc["questionnaire_code"],
        questionnaire_version=sample_doc["questionnaire_version"],
        reference_score=sample_doc["reference_score"],
        reference_label=sample_doc["reference_label"],
        consent_for_research=True,
        created_at=now,
    )


@router.get("/research/export")
async def export_deidentified_research_data(
    current_user: MongoUser = Depends(get_current_user),
):
    """
    Export strictly de-identified consented research samples for AI evaluation.
    - Contains NO name, email, address, birth_date, or user_id.
    - Contains ONLY completed self-report records with consent_for_research=True.
    - Non-admin users only see their own pseudonymous participant_code records; ADMIN/MODERATOR can export full cohort.
    """
    mongo_db = MongoDBManager.get_db()
    query: Dict[str, Any] = {
        "consent_for_research": True,
        "completion_status": "completed",
        "reference_label": {"$ne": None},
    }
    if current_user.role not in {"ADMIN", "MODERATOR"}:
        query["participant_code"] = ScreeningService.generate_participant_code(current_user.id)

    docs = await mongo_db.research_text_samples.find(query).sort("created_at", -1).to_list(length=500)

    # Strict allow-listed de-identified fields ONLY (never includes PII)
    exported = []
    for d in docs:
        exported.append(
            {
                "participant_code": d["participant_code"],
                "questionnaire_code": d.get("questionnaire_code"),
                "questionnaire_version": d.get("questionnaire_version"),
                "scoring_version": d.get("scoring_version"),
                "recall_period": d.get("recall_period"),
                "raw_score": d.get("raw_score"),
                "reference_score": d.get("reference_score"),
                "reference_label": d.get("reference_label"),
                "label_source": d.get("label_source", "self_report_scale"),
                "text": d.get("text", ""),
                "consent_for_research": True,
                "created_at": d.get("created_at").isoformat() if isinstance(d.get("created_at"), datetime) else str(d.get("created_at", "")),
            }
        )

    return {
        "count": len(exported),
        "split_key": "participant_code",
        "pii_excluded": ["full_name", "email", "address", "birth_date", "user_id"],
        "label_policy": "self_report_scale_only (incomplete records excluded; PHQ-4 never substituted for stress; AI predictions never used as ground truth)",
        "samples": exported,
    }


@router.get("/{q_id}")
def get_questionnaire(q_id: str):
    matched = _lookup_questionnaire(q_id)
    if matched:
        return matched
    raise HTTPException(status_code=404, detail="Không tìm thấy bảng câu hỏi trắc nghiệm.")


@router.post("/{q_id}/submit", response_model=ScreeningResultOut)
async def submit_questionnaire(
    q_id: str,
    request: Request,
    current_user: MongoUser = Depends(get_current_user),
):
    """Submit Tier 2 PHQ-9 or GAD-7 (backward-compatible) with strict ID, range, and duplicate-key validation."""
    matched_q = _lookup_questionnaire(q_id)
    if not matched_q:
        raise HTTPException(status_code=404, detail="Không tìm thấy thang đo tâm lý.")

    actual_code = matched_q["code"]
    if actual_code == "PHQ-4":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vui lòng dùng endpoint /api/v1/questionnaires/quick/submit cho sàng lọc nhanh PHQ-4 kèm câu hỏi an toàn.",
        )
    if actual_code == "DASS21-STRESS":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vui lòng dùng endpoint /api/v1/questionnaires/dass-stress/submit cho module Stress DASS-21.",
        )

    raw_bytes = await request.body()
    payload = parse_json_rejecting_duplicates(raw_bytes)

    try:
        submission = QuestionnaireSubmit.model_validate(payload)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=_format_validation_error(exc),
        )

    # 1. Validate complete answers and correct question IDs
    expected_ids = {q["id"] for q in matched_q["questions"]}
    received_ids = set(submission.answers.keys())

    missing_ids = expected_ids - received_ids
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Bài nộp chưa trả lời đủ các câu hỏi (trạng thái chưa hoàn thành). Thiếu các câu hỏi: {sorted(missing_ids)}",
        )

    invalid_ids = received_ids - expected_ids
    if invalid_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tồn tại mã câu hỏi không hợp lệ: {sorted(invalid_ids)}",
        )

    # 2. Validate answer values are exact integers 0 to 3 (reject bools)
    for qk, val in submission.answers.items():
        if type(val) is not int or val < 0 or val > 3:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Giá trị câu trả lời '{qk}' không hợp lệ (phải là số nguyên từ 0 đến 3).",
            )

    # Rule-based clinical calculation by stable ID (AI NEVER overrides scores)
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
            "reference_label": "standard",
        }

    now = datetime.utcnow().replace(microsecond=0)
    record = {
        "user_id": current_user.id,
        "questionnaire_code": actual_code,
        "questionnaire_version": matched_q["version"],
        "scoring_version": matched_q["scoring_version"],
        "recall_period": matched_q["recall_period"],
        "is_draft_instrument": matched_q["is_draft"],
        "completion_status": "completed",
        "score": eval_result["score"],
        "max_score": eval_result["max_score"],
        "severity_level": eval_result["severity_level"],
        "severity_label_vi": eval_result["severity_label_vi"],
        "interpretation_vi": eval_result["interpretation_vi"],
        "recommendations_vi": eval_result["recommendations_vi"],
        "reference_label": eval_result.get("reference_label", eval_result["severity_level"]),
        "label_source": "self_report_scale",
        "is_crisis_signal": eval_result["is_crisis_signal"],
        "answers": submission.answers,
        "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
        "is_mock": False,
        "created_at": now,
        "completed_at": now,
    }

    inserted_id = str(ObjectId())
    try:
        mongo_db = MongoDBManager.get_db()
        result = await mongo_db.screening_results.insert_one(record)
        inserted_id = str(result.inserted_id)
    except Exception:
        if not eval_result["is_crisis_signal"]:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Lỗi lưu kết quả sàng lọc vào MongoDB Atlas.",
            )

    return ScreeningResultOut(
        id=inserted_id,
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
        questionnaire_version=record["questionnaire_version"],
        scoring_version=record["scoring_version"],
        completion_status="completed",
        recall_period=record["recall_period"],
        is_draft_instrument=record["is_draft_instrument"],
        reference_label=record["reference_label"],
        disclaimer=STANDARD_SCREENING_DISCLAIMER_VI,
    )
