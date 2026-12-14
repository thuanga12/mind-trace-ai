"""Reader Application & Admin Review Workflow.

Allows any USER to apply to become a Tarot / Numerology Reader (PROFESSIONAL):
- Status lifecycle: DRAFT -> PENDING -> (NEEDS_CHANGES | APPROVED | REJECTED)
- Prevents duplicate PENDING applications per user.
- Protects verification documents via authenticated Cloudinary delivery + owner/ADMIN RBAC.
- On ADMIN approval: promotes user to PROFESSIONAL, upserts PGProfessional profile,
  preserves ALL existing USER data, and records audit + review logs.
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, require_admin, MongoUser
from app.core.provider_policy import validate_no_medical_claims, validate_no_medical_claims_list
from app.models.pg.schema import (
    PGAuditLog,
    PGNotification,
    PGProfessional,
    PGReaderApplication,
    PGReaderApplicationDocument,
    PGReaderReviewLog,
    PGUser,
)
from app.services.image_service import CloudinaryImageService, validate_and_sanitize_image

router = APIRouter(tags=["Reader Applications"])

MAX_DOC_BYTES = 5 * 1024 * 1024  # 5 MB


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _serialize_doc(doc: PGReaderApplicationDocument) -> Dict[str, Any]:
    return {
        "id": doc.id,
        "application_id": doc.application_id,
        "file_name": doc.file_name,
        "mime_type": doc.mime_type,
        "file_size": doc.file_size,
        "document_type": doc.document_type,
        "created_at": doc.created_at.isoformat() if doc.created_at else None,
        # Public URL intentionally omitted — must request signed URL via authorized endpoint
        "signed_url_endpoint": f"/api/v1/reader-applications/documents/{doc.id}/url",
    }


def _serialize_log(log: PGReaderReviewLog) -> Dict[str, Any]:
    return {
        "id": log.id,
        "actor_id": log.actor_id,
        "actor_role": log.actor_role,
        "from_status": log.from_status,
        "to_status": log.to_status,
        "note": log.note,
        "created_at": log.created_at.isoformat() if log.created_at else None,
    }


def _serialize_application(
    app_obj: PGReaderApplication,
    docs: List[PGReaderApplicationDocument],
    logs: List[PGReaderReviewLog],
    applicant_email: Optional[str] = None,
) -> Dict[str, Any]:
    return {
        "id": app_obj.id,
        "user_id": app_obj.user_id,
        "applicant_email": applicant_email,
        "provider_type": app_obj.provider_type,
        "display_name": app_obj.display_name,
        "avatar_url": app_obj.avatar_url,
        "bio": app_obj.bio,
        "specializations": app_obj.specializations_json or [],
        "experience_years": app_obj.experience_years,
        "skills": app_obj.skills_json or [],
        "services": app_obj.services_json or [],
        "hourly_rate": app_obj.hourly_rate,
        "session_duration_minutes": app_obj.session_duration_minutes,
        "available_slots": app_obj.available_slots_json or [],
        "status": app_obj.status,
        "review_notes": app_obj.review_notes,
        "reviewed_by": app_obj.reviewed_by,
        "reviewed_at": app_obj.reviewed_at.isoformat() if app_obj.reviewed_at else None,
        "submitted_at": app_obj.submitted_at.isoformat() if app_obj.submitted_at else None,
        "created_at": app_obj.created_at.isoformat() if app_obj.created_at else None,
        "updated_at": app_obj.updated_at.isoformat() if app_obj.updated_at else None,
        "documents": [_serialize_doc(d) for d in docs],
        "review_logs": [_serialize_log(l) for l in logs],
    }


# ============================================================
# SCHEMAS
# ============================================================

class ReaderApplicationUpsert(BaseModel):
    provider_type: Literal["TAROT_READER", "NUMEROLOGY_READER", "BOTH"] = "BOTH"
    display_name: str = Field(..., min_length=2, max_length=160)
    avatar_url: Optional[str] = None
    bio: str = Field("", max_length=3000)
    specializations: List[str] = Field(default_factory=list, max_length=15)
    experience_years: int = Field(0, ge=0, le=60)
    skills: List[str] = Field(default_factory=list, max_length=20)
    services: List[str] = Field(default_factory=list, max_length=15)
    hourly_rate: str = Field("300.000 đ / phiên", max_length=120)
    session_duration_minutes: int = Field(45, ge=15, le=180)
    available_slots: List[str] = Field(default_factory=list, max_length=40)


class ReaderReviewAction(BaseModel):
    action: Literal["APPROVE", "REJECT", "REQUEST_CHANGES"]
    note: Optional[str] = Field(None, max_length=1500)


# ============================================================
# USER ENDPOINTS
# ============================================================

@router.get("/reader-applications/me")
def get_my_reader_application(
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    apps = (
        db.query(PGReaderApplication)
        .filter(PGReaderApplication.user_id == current_user.id)
        .order_by(PGReaderApplication.updated_at.desc())
        .all()
    )
    if not apps:
        return {"application": None, "history": [], "user_role": current_user.role}

    app_ids = [a.id for a in apps]
    docs = (
        db.query(PGReaderApplicationDocument)
        .filter(PGReaderApplicationDocument.application_id.in_(app_ids))
        .order_by(PGReaderApplicationDocument.created_at.asc())
        .all()
    )
    logs = (
        db.query(PGReaderReviewLog)
        .filter(PGReaderReviewLog.application_id.in_(app_ids))
        .order_by(PGReaderReviewLog.created_at.desc())
        .all()
    )
    docs_by_app: Dict[str, List[PGReaderApplicationDocument]] = {}
    for d in docs:
        docs_by_app.setdefault(d.application_id, []).append(d)
    logs_by_app: Dict[str, List[PGReaderReviewLog]] = {}
    for l in logs:
        logs_by_app.setdefault(l.application_id, []).append(l)

    serialized = [
        _serialize_application(a, docs_by_app.get(a.id, []), logs_by_app.get(a.id, []), current_user.email)
        for a in apps
    ]
    return {
        "application": serialized[0],
        "history": serialized,
        "user_role": current_user.role,
    }


@router.post("/reader-applications", status_code=status.HTTP_201_CREATED)
def create_reader_application_draft(
    payload: ReaderApplicationUpsert,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == "ADMIN":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tài khoản ADMIN không cần nộp đơn Reader.")

    existing_pending = (
        db.query(PGReaderApplication)
        .filter(
            PGReaderApplication.user_id == current_user.id,
            PGReaderApplication.status == "PENDING",
        )
        .first()
    )
    if existing_pending:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bạn đang có một hồ sơ đăng ký Reader chờ xét duyệt. Vui lòng chờ kết quả trước khi tạo hồ sơ mới.",
        )

    validate_no_medical_claims(payload.display_name, payload.bio)
    validate_no_medical_claims_list(payload.specializations)
    validate_no_medical_claims_list(payload.skills)

    # Reuse existing DRAFT if present to avoid clutter
    draft = (
        db.query(PGReaderApplication)
        .filter(
            PGReaderApplication.user_id == current_user.id,
            PGReaderApplication.status == "DRAFT",
        )
        .first()
    )
    now = _utc_now()
    if draft:
        app_obj = draft
        app_obj.provider_type = payload.provider_type
        app_obj.display_name = payload.display_name.strip()
        app_obj.avatar_url = (payload.avatar_url or "").strip() or None
        app_obj.bio = payload.bio.strip()
        app_obj.specializations_json = [s.strip() for s in payload.specializations if s.strip()]
        app_obj.experience_years = payload.experience_years
        app_obj.skills_json = [s.strip() for s in payload.skills if s.strip()]
        app_obj.services_json = [s.strip() for s in payload.services if s.strip()]
        app_obj.hourly_rate = payload.hourly_rate.strip()
        app_obj.session_duration_minutes = payload.session_duration_minutes
        app_obj.available_slots_json = [s.strip() for s in payload.available_slots if s.strip()]
        app_obj.updated_at = now
    else:
        app_obj = PGReaderApplication(
            user_id=current_user.id,
            provider_type=payload.provider_type,
            display_name=payload.display_name.strip(),
            avatar_url=(payload.avatar_url or "").strip() or None,
            bio=payload.bio.strip(),
            specializations_json=[s.strip() for s in payload.specializations if s.strip()],
            experience_years=payload.experience_years,
            skills_json=[s.strip() for s in payload.skills if s.strip()],
            services_json=[s.strip() for s in payload.services if s.strip()],
            hourly_rate=payload.hourly_rate.strip(),
            session_duration_minutes=payload.session_duration_minutes,
            available_slots_json=[s.strip() for s in payload.available_slots if s.strip()],
            status="DRAFT",
        )
        db.add(app_obj)

    db.commit()
    db.refresh(app_obj)
    docs = db.query(PGReaderApplicationDocument).filter(PGReaderApplicationDocument.application_id == app_obj.id).all()
    logs = db.query(PGReaderReviewLog).filter(PGReaderReviewLog.application_id == app_obj.id).all()
    return _serialize_application(app_obj, docs, logs, current_user.email)


@router.put("/reader-applications/{app_id}")
def update_reader_application(
    app_id: str,
    payload: ReaderApplicationUpsert,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    app_obj = (
        db.query(PGReaderApplication)
        .filter(PGReaderApplication.id == app_id, PGReaderApplication.user_id == current_user.id)
        .first()
    )
    if not app_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hồ sơ đăng ký Reader.")
    if app_obj.status not in ("DRAFT", "NEEDS_CHANGES", "REJECTED"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chỉ có thể chỉnh sửa hồ sơ ở trạng thái Nháp, Cần bổ sung hoặc Bị từ chối.",
        )

    validate_no_medical_claims(payload.display_name, payload.bio)
    validate_no_medical_claims_list(payload.specializations)
    validate_no_medical_claims_list(payload.skills)

    app_obj.provider_type = payload.provider_type
    app_obj.display_name = payload.display_name.strip()
    app_obj.avatar_url = (payload.avatar_url or "").strip() or None
    app_obj.bio = payload.bio.strip()
    app_obj.specializations_json = [s.strip() for s in payload.specializations if s.strip()]
    app_obj.experience_years = payload.experience_years
    app_obj.skills_json = [s.strip() for s in payload.skills if s.strip()]
    app_obj.services_json = [s.strip() for s in payload.services if s.strip()]
    app_obj.hourly_rate = payload.hourly_rate.strip()
    app_obj.session_duration_minutes = payload.session_duration_minutes
    app_obj.available_slots_json = [s.strip() for s in payload.available_slots if s.strip()]
    app_obj.updated_at = _utc_now()

    db.commit()
    db.refresh(app_obj)
    docs = db.query(PGReaderApplicationDocument).filter(PGReaderApplicationDocument.application_id == app_obj.id).all()
    logs = db.query(PGReaderReviewLog).filter(PGReaderReviewLog.application_id == app_obj.id).all()
    return _serialize_application(app_obj, docs, logs, current_user.email)


@router.post("/reader-applications/{app_id}/submit")
def submit_reader_application(
    app_id: str,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    app_obj = (
        db.query(PGReaderApplication)
        .filter(PGReaderApplication.id == app_id, PGReaderApplication.user_id == current_user.id)
        .first()
    )
    if not app_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hồ sơ đăng ký Reader.")
    if app_obj.status == "PENDING":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Hồ sơ này đang chờ xét duyệt.")
    if app_obj.status == "APPROVED":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Hồ sơ này đã được phê duyệt.")

    other_pending = (
        db.query(PGReaderApplication)
        .filter(
            PGReaderApplication.user_id == current_user.id,
            PGReaderApplication.status == "PENDING",
            PGReaderApplication.id != app_obj.id,
        )
        .first()
    )
    if other_pending:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bạn đã có một hồ sơ khác đang chờ xét duyệt.",
        )

    if not app_obj.display_name.strip() or len(app_obj.bio.strip()) < 20:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vui lòng nhập Tên hiển thị và Giới thiệu bản thân tối thiểu 20 ký tự trước khi nộp hồ sơ.",
        )

    validate_no_medical_claims(app_obj.display_name, app_obj.bio)
    validate_no_medical_claims_list(app_obj.specializations_json or [])

    prev_status = app_obj.status
    now = _utc_now()
    app_obj.status = "PENDING"
    app_obj.submitted_at = now
    app_obj.updated_at = now

    db.add(
        PGReaderReviewLog(
            application_id=app_obj.id,
            actor_id=current_user.id,
            actor_role=current_user.role,
            from_status=prev_status,
            to_status="PENDING",
            note="Người dùng đã nộp hồ sơ đăng ký Reader.",
        )
    )
    db.commit()
    db.refresh(app_obj)
    docs = db.query(PGReaderApplicationDocument).filter(PGReaderApplicationDocument.application_id == app_obj.id).all()
    logs = (
        db.query(PGReaderReviewLog)
        .filter(PGReaderReviewLog.application_id == app_obj.id)
        .order_by(PGReaderReviewLog.created_at.desc())
        .all()
    )
    return _serialize_application(app_obj, docs, logs, current_user.email)


@router.post("/reader-applications/{app_id}/documents", status_code=status.HTTP_201_CREATED)
async def upload_reader_application_document(
    app_id: str,
    file: UploadFile = File(...),
    document_type: str = Form("portfolio"),
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    app_obj = (
        db.query(PGReaderApplication)
        .filter(PGReaderApplication.id == app_id, PGReaderApplication.user_id == current_user.id)
        .first()
    )
    if not app_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hồ sơ đăng ký Reader.")
    if app_obj.status not in ("DRAFT", "NEEDS_CHANGES", "REJECTED"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Không thể tải thêm tài liệu ở trạng thái hiện tại.")

    existing_count = (
        db.query(PGReaderApplicationDocument)
        .filter(PGReaderApplicationDocument.application_id == app_obj.id)
        .count()
    )
    if existing_count >= 5:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tối đa 5 tài liệu minh chứng cho mỗi hồ sơ.")

    raw = await file.read()
    sanitized, meta = validate_and_sanitize_image(raw, filename=file.filename or "", max_bytes=MAX_DOC_BYTES)
    uploaded = CloudinaryImageService.upload_reader_document(sanitized, user_id=current_user.id)

    doc = PGReaderApplicationDocument(
        application_id=app_obj.id,
        user_id=current_user.id,
        file_name=(file.filename or "document.webp")[:255],
        cloudinary_public_id=uploaded["public_id"],
        cloudinary_version=uploaded.get("version"),
        mime_type="image/webp",
        file_size=int(uploaded.get("bytes") or meta["bytes"]),
        document_type=document_type[:48],
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return _serialize_doc(doc)


@router.get("/reader-applications/documents/{doc_id}/url")
def get_protected_document_url(
    doc_id: str,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(PGReaderApplicationDocument).filter(PGReaderApplicationDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài liệu.")
    if doc.user_id != current_user.id and current_user.role != "ADMIN":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Bạn không có quyền xem tài liệu này.")

    signed_url = CloudinaryImageService.generate_signed_url(
        doc.cloudinary_public_id,
        version=int(doc.cloudinary_version) if doc.cloudinary_version and doc.cloudinary_version.isdigit() else None,
    )
    return {"id": doc.id, "file_name": doc.file_name, "signed_url": signed_url}


# ============================================================
# ADMIN REVIEW ENDPOINTS
# ============================================================

@router.get("/admin/reader-applications")
def admin_list_reader_applications(
    status_filter: Optional[str] = Query(None, alias="status"),
    q: Optional[str] = Query(None, max_length=120),
    current_admin: MongoUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(PGReaderApplication)
    if status_filter and status_filter.upper() in ("DRAFT", "PENDING", "NEEDS_CHANGES", "APPROVED", "REJECTED"):
        query = query.filter(PGReaderApplication.status == status_filter.upper())
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(PGReaderApplication.display_name.ilike(like))

    apps = query.order_by(PGReaderApplication.updated_at.desc()).limit(200).all()
    if not apps:
        return {"items": [], "counts": {"PENDING": 0, "NEEDS_CHANGES": 0, "APPROVED": 0, "REJECTED": 0}}

    app_ids = [a.id for a in apps]
    user_ids = list({a.user_id for a in apps})
    users = db.query(PGUser).filter(PGUser.id.in_(user_ids)).all()
    email_map = {u.id: u.email for u in users}

    docs = db.query(PGReaderApplicationDocument).filter(PGReaderApplicationDocument.application_id.in_(app_ids)).all()
    logs = (
        db.query(PGReaderReviewLog)
        .filter(PGReaderReviewLog.application_id.in_(app_ids))
        .order_by(PGReaderReviewLog.created_at.desc())
        .all()
    )
    docs_by_app: Dict[str, List[PGReaderApplicationDocument]] = {}
    for d in docs:
        docs_by_app.setdefault(d.application_id, []).append(d)
    logs_by_app: Dict[str, List[PGReaderReviewLog]] = {}
    for l in logs:
        logs_by_app.setdefault(l.application_id, []).append(l)

    all_statuses = db.query(PGReaderApplication.status).all()
    counts = {"PENDING": 0, "NEEDS_CHANGES": 0, "APPROVED": 0, "REJECTED": 0, "DRAFT": 0}
    for (st,) in all_statuses:
        if st in counts:
            counts[st] += 1

    return {
        "items": [
            _serialize_application(a, docs_by_app.get(a.id, []), logs_by_app.get(a.id, []), email_map.get(a.user_id))
            for a in apps
        ],
        "counts": counts,
    }


@router.post("/admin/reader-applications/{app_id}/review")
def admin_review_reader_application(
    app_id: str,
    payload: ReaderReviewAction,
    current_admin: MongoUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    app_obj = db.query(PGReaderApplication).filter(PGReaderApplication.id == app_id).first()
    if not app_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hồ sơ đăng ký Reader.")

    note = (payload.note or "").strip()
    if payload.action in ("REJECT", "REQUEST_CHANGES") and not note:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vui lòng nhập lý do từ chối hoặc nội dung yêu cầu bổ sung.",
        )

    prev_status = app_obj.status
    now = _utc_now()
    status_map = {
        "APPROVE": "APPROVED",
        "REJECT": "REJECTED",
        "REQUEST_CHANGES": "NEEDS_CHANGES",
    }
    new_status = status_map[payload.action]
    app_obj.status = new_status
    app_obj.review_notes = note or None
    app_obj.reviewed_by = current_admin.id
    app_obj.reviewed_at = now
    app_obj.updated_at = now

    applicant = db.query(PGUser).filter(PGUser.id == app_obj.user_id).first()
    if not applicant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài khoản người nộp đơn.")

    if payload.action == "APPROVE":
        # Promote USER -> PROFESSIONAL while keeping ALL existing USER data intact
        if applicant.role != "ADMIN":
            applicant.role = "PROFESSIONAL"
        applicant.is_verified = True
        if app_obj.display_name and not applicant.full_name:
            applicant.full_name = app_obj.display_name
        if app_obj.avatar_url and not applicant.avatar_url:
            applicant.avatar_url = app_obj.avatar_url

        pro = db.query(PGProfessional).filter(PGProfessional.user_id == applicant.id).first()
        title_map = {
            "TAROT_READER": "Tarot Reader • Trải bài chiêm nghiệm",
            "NUMEROLOGY_READER": "Numerology Reader • Giải mã Thần số học",
            "BOTH": "Tarot & Numerology Reader",
        }
        if pro:
            pro.full_name = app_obj.display_name or pro.full_name
            pro.provider_type = app_obj.provider_type
            pro.title = title_map.get(app_obj.provider_type, pro.title)
            pro.avatar_url = app_obj.avatar_url or applicant.avatar_url or pro.avatar_url
            pro.bio = app_obj.bio or pro.bio
            pro.specializations = app_obj.specializations_json or pro.specializations
            pro.experience_years = app_obj.experience_years
            pro.hourly_rate = app_obj.hourly_rate
            pro.session_duration_minutes = app_obj.session_duration_minutes
            if app_obj.available_slots_json:
                pro.available_slots = app_obj.available_slots_json
            pro.is_verified = True
            pro.moderation_status = "approved"
            pro.is_hidden = False
            pro.updated_at = now
        else:
            pro = PGProfessional(
                id=f"reader_{applicant.id[:12]}",
                user_id=applicant.id,
                full_name=app_obj.display_name or applicant.full_name or "Reader",
                title=title_map.get(app_obj.provider_type, "Tarot & Numerology Reader"),
                provider_type=app_obj.provider_type,
                avatar_url=app_obj.avatar_url or applicant.avatar_url,
                bio=app_obj.bio,
                specializations=app_obj.specializations_json or [],
                experience_years=app_obj.experience_years,
                hourly_rate=app_obj.hourly_rate,
                session_duration_minutes=app_obj.session_duration_minutes,
                available_slots=app_obj.available_slots_json or [],
                is_verified=True,
                moderation_status="approved",
                is_hidden=False,
            )
            db.add(pro)

        db.add(
            PGNotification(
                user_id=applicant.id,
                title="Hồ sơ Reader đã được phê duyệt!",
                message="Chúc mừng! Tài khoản của bạn đã được cấp quyền Reader (Tarot & Thần số học). Toàn bộ dữ liệu cá nhân cũ vẫn được giữ nguyên.",
                notification_type="system",
                link="/professional",
            )
        )
    elif payload.action == "REQUEST_CHANGES":
        db.add(
            PGNotification(
                user_id=applicant.id,
                title="Hồ sơ Reader cần bổ sung thông tin",
                message=f"Quản trị viên yêu cầu bổ sung: {note}",
                notification_type="system",
                link="/reader/application/status",
            )
        )
    else:
        db.add(
            PGNotification(
                user_id=applicant.id,
                title="Hồ sơ đăng ký Reader chưa được duyệt",
                message=f"Lý do: {note}",
                notification_type="system",
                link="/reader/application/status",
            )
        )

    db.add(
        PGReaderReviewLog(
            application_id=app_obj.id,
            actor_id=current_admin.id,
            actor_role="ADMIN",
            from_status=prev_status,
            to_status=new_status,
            note=note or ("Phê duyệt hồ sơ Reader." if payload.action == "APPROVE" else None),
        )
    )
    db.add(
        PGAuditLog(
            admin_id=current_admin.id,
            admin_email=current_admin.email,
            action=f"READER_APPLICATION_{new_status}",
            target_type="reader_application",
            target_id=app_obj.id,
            reason=note or None,
            metadata_json={"applicant_id": applicant.id, "note": note},
        )
    )
    db.commit()
    db.refresh(app_obj)
    docs = db.query(PGReaderApplicationDocument).filter(PGReaderApplicationDocument.application_id == app_obj.id).all()
    logs = (
        db.query(PGReaderReviewLog)
        .filter(PGReaderReviewLog.application_id == app_obj.id)
        .order_by(PGReaderReviewLog.created_at.desc())
        .all()
    )
    return _serialize_application(app_obj, docs, logs, applicant.email)
