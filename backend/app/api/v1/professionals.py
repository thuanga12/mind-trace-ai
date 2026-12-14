from datetime import datetime
from typing import List, Optional
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo import errors as pymongo_errors

from app.core.deps import get_current_user, MongoUser
from app.core.mongodb import MongoDBManager
from app.core.provider_policy import (
    is_provider_publicly_visible,
    matches_provider_filter,
    provider_accepts_service,
)
from app.api.v1.notifications import create_user_notification
from app.schemas.schemas import (
    AppointmentCreate,
    AppointmentOut,
    ProfessionalOut,
    ProviderReportCreate,
)

router = APIRouter(prefix="/professionals", tags=["Tarot & Numerology Providers & Booking"])

# Clean Tarot & Numerology sample providers (only seeded if the database table is completely empty)
DEFAULT_PROVIDERS = [
    {
        "id": "reader_tarot_01",
        "full_name": "Minh Anh Tarot",
        "title": "Tarot Reader • Trải bài chiêm nghiệm & định hướng cá nhân",
        "provider_type": "TAROT_READER",
        "avatar_url": "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80",
        "specializations": ["Tarot công việc & sự nghiệp", "Tarot tình cảm & kết nối", "Trải bài định hướng tháng mới"],
        "experience_years": 5,
        "rating": 4.9,
        "reviews_count": 64,
        "hourly_rate": "300.000 đ / phiên 45 phút",
        "session_duration_minutes": 45,
        "is_verified": True,
        "moderation_status": "approved",
        "is_hidden": False,
        "is_demonstration_data": True,
        "bio": "Reader Tarot theo hướng tích cực, gợi mở góc nhìn và câu hỏi tự suy ngẫm về công việc, mối quan hệ và định hướng cá nhân. Dịch vụ mang tính chiêm nghiệm và giải trí.",
        "credentials": [
            "5 năm thực hành trải bài Rider-Waite & Oracle",
            "Hơn 500 phiên đọc bài trực tuyến",
        ],
        "available_slots": [
            "Thứ Hai: 09:00 - 09:45 (GMT+7)",
            "Thứ Hai: 20:00 - 20:45 (GMT+7)",
            "Thứ Tư: 19:30 - 20:15 (GMT+7)",
            "Thứ Sáu: 20:00 - 20:45 (GMT+7)",
            "Thứ Bảy: 10:00 - 10:45 (GMT+7)",
        ],
    },
    {
        "id": "reader_num_01",
        "full_name": "Quang Huy Numerology",
        "title": "Numerology Reader • Giải mã biểu đồ ngày sinh & năm cá nhân",
        "provider_type": "NUMEROLOGY_READER",
        "avatar_url": "https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=200&auto=format&fit=crop&q=80",
        "specializations": ["Số Đường Đời & Sứ Mệnh", "Chu kỳ Năm cá nhân", "Tương hợp mối quan hệ & nghề nghiệp"],
        "experience_years": 6,
        "rating": 4.8,
        "reviews_count": 52,
        "hourly_rate": "350.000 đ / phiên 50 phút",
        "session_duration_minutes": 50,
        "is_verified": True,
        "moderation_status": "approved",
        "is_hidden": False,
        "is_demonstration_data": True,
        "bio": "Người thực hành Thần số học Pythagoras, chia sẻ góc nhìn về các con số chủ đạo, biểu đồ ngày sinh và chu kỳ vận trình cá nhân theo hướng khám phá bản thân.",
        "credentials": [
            "6 năm nghiên cứu & chia sẻ Thần số học Pythagoras",
            "Tác giả sổ tay tự khám phá qua các con số",
        ],
        "available_slots": [
            "Thứ Ba: 19:00 - 19:50 (GMT+7)",
            "Thứ Năm: 20:00 - 20:50 (GMT+7)",
            "Thứ Bảy: 15:00 - 15:50 (GMT+7)",
            "Chủ Nhật: 09:30 - 10:20 (GMT+7)",
        ],
    },
    {
        "id": "reader_both_01",
        "full_name": "Phương Uyên Mystic",
        "title": "Tarot & Numerology Reader • Kết hợp trải bài và bản đồ con số",
        "provider_type": "BOTH",
        "avatar_url": "https://images.unsplash.com/photo-1580894732444-8ecded7900cd?w=200&auto=format&fit=crop&q=80",
        "specializations": ["Tarot định hướng tích cực", "Thần số học tên gọi & ngày sinh", "Tổng quan chu kỳ cá nhân"],
        "experience_years": 7,
        "rating": 5.0,
        "reviews_count": 88,
        "hourly_rate": "450.000 đ / phiên 60 phút",
        "session_duration_minutes": 60,
        "is_verified": True,
        "moderation_status": "approved",
        "is_hidden": False,
        "is_demonstration_data": True,
        "bio": "Kết hợp thông điệp gợi mở từ lá bài Tarot cùng cấu trúc Thần số học giúp bạn có thêm góc nhìn rõ ràng hơn cho các kế hoạch cá nhân, hoàn toàn theo tinh thần giải trí & chiêm nghiệm.",
        "credentials": [
            "7 năm thực hành Tarot & Thần số học trực tuyến",
            "Chuyên phong cách đọc bài trung lập, tích cực",
        ],
        "available_slots": [
            "Thứ Hai: 19:00 - 20:00 (GMT+7)",
            "Thứ Tư: 19:00 - 20:00 (GMT+7)",
            "Thứ Sáu: 10:00 - 11:00 (GMT+7)",
            "Chủ Nhật: 09:00 - 10:00 (GMT+7)",
        ],
    },
]

# Backward-compatible alias
DEFAULT_PROFESSIONALS = DEFAULT_PROVIDERS


def get_appointment_query(appointment_id: str) -> dict:
    conditions = [{"_id": appointment_id}]
    try:
        conditions.append({"_id": ObjectId(appointment_id)})
    except bson_errors.InvalidId:
        pass
    return {"$or": conditions}


_PROFESSIONALS_SEEDED = False


async def ensure_professionals_seeded(db):
    """Only seed clean Tarot/Numerology sample providers if the collection is completely empty."""
    global _PROFESSIONALS_SEEDED
    if _PROFESSIONALS_SEEDED:
        return
    count = await db.professionals.count_documents({})
    if count == 0:
        for p in DEFAULT_PROVIDERS:
            await db.professionals.update_one(
                {"id": p["id"]},
                {"$setOnInsert": p},
                upsert=True,
            )
    _PROFESSIONALS_SEEDED = True


def _to_professional_out(p: dict, booked_slots: List[str]) -> ProfessionalOut:
    pid = str(p.get("id") or p.get("_id") or "")
    all_slots = p.get("available_slots") or []
    free_slots = [s for s in all_slots if s not in booked_slots]
    return ProfessionalOut(
        id=pid,
        full_name=p.get("full_name") or "Reader",
        avatar_url=p.get("avatar_url") or "",
        title=p.get("title") or "Reader Tarot & Thần số học",
        provider_type=p.get("provider_type") or "BOTH",
        bio=p.get("bio") or "",
        hourly_rate=p.get("hourly_rate") or "300.000 đ / phiên",
        session_duration_minutes=int(p.get("session_duration_minutes") or 45),
        specializations=p.get("specializations") or [],
        experience_years=int(p.get("experience_years") if p.get("experience_years") is not None else 0),
        rating=float(p.get("rating") if p.get("rating") is not None else 5.0),
        reviews_count=int(p.get("reviews_count") if p.get("reviews_count") is not None else 0),
        is_verified=bool(p.get("is_verified", False)),
        moderation_status=str(p.get("moderation_status") or ("approved" if p.get("is_verified") else "pending")),
        is_hidden=bool(p.get("is_hidden", False)),
        is_demonstration_data=bool(p.get("is_demonstration_data", False)),
        credentials=p.get("credentials") or [],
        available_slots=free_slots,
        booked_slots=booked_slots,
    )


@router.get("", response_model=List[ProfessionalOut])
async def list_professionals(
    provider_type: Optional[str] = Query(
        None,
        description="Filter by TAROT, NUMEROLOGY, BOTH, TAROT_READER, NUMEROLOGY_READER, or ALL",
    ),
):
    """Retrieve Admin-approved, non-hidden Tarot & Numerology providers with up-to-date available slots."""
    db = MongoDBManager.get_db()
    await ensure_professionals_seeded(db)

    pros_cursor = db.professionals.find({})
    pros = await pros_cursor.to_list(length=100)

    # Fetch active bookings to filter out booked slots
    active_apts = await db.appointments.find({"status": {"$in": ["confirmed", "pending"]}}).to_list(length=500)
    booked_map: dict[str, set[str]] = {}
    for a in active_apts:
        pid = a.get("professional_id")
        slot = a.get("scheduled_time")
        if pid and slot:
            booked_map.setdefault(pid, set()).add(slot)

    out: List[ProfessionalOut] = []
    for p in pros:
        # Phase 5: Never expose unapproved, rejected, or hidden profiles in public directory
        if not is_provider_publicly_visible(p):
            continue
        if not matches_provider_filter(p.get("provider_type", "BOTH"), provider_type):
            continue
        pid = str(p.get("id") or p.get("_id") or "")
        if not pid:
            continue
        booked_slots = list(booked_map.get(pid, set()))
        out.append(_to_professional_out(p, booked_slots))
    return out


@router.get("/{pro_id}", response_model=ProfessionalOut)
async def get_professional_detail(pro_id: str):
    """Retrieve a single approved Tarot/Numerology provider profile."""
    db = MongoDBManager.get_db()
    pro = await db.professionals.find_one({"$or": [{"id": pro_id}, {"_id": pro_id}]})
    if not pro or not is_provider_publicly_visible(pro):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy hồ sơ người cung cấp dịch vụ này hoặc hồ sơ chưa được duyệt.",
        )

    pid = str(pro.get("id") or pro.get("_id"))
    active_apts = await db.appointments.find(
        {"professional_id": pid, "status": {"$in": ["confirmed", "pending"]}}
    ).to_list(length=200)
    booked_slots = [a.get("scheduled_time") for a in active_apts if a.get("scheduled_time")]
    return _to_professional_out(pro, booked_slots)


@router.post("/appointments", response_model=AppointmentOut, status_code=status.HTTP_201_CREATED)
async def book_appointment(
    apt_in: AppointmentCreate,
    current_user: MongoUser = Depends(get_current_user),
):
    """Book a Tarot or Numerology session with an approved provider."""
    db = MongoDBManager.get_db()
    await ensure_professionals_seeded(db)

    pro = await db.professionals.find_one({"$or": [{"id": apt_in.professional_id}, {"_id": apt_in.professional_id}]})
    if not pro or not is_provider_publicly_visible(pro):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy người cung cấp dịch vụ khả dụng (hồ sơ chưa được duyệt hoặc đã bị ẩn).",
        )

    pro_id = str(pro.get("id") or pro.get("_id"))
    pro_type = str(pro.get("provider_type") or "BOTH")

    if not provider_accepts_service(pro_type, apt_in.service_type):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Reader này hiện cung cấp dịch vụ '{pro_type}', không hỗ trợ loại phiên '{apt_in.service_type}'.",
        )

    # Verify that requested slot exists in provider's schedule
    all_slots = pro.get("available_slots", [])
    if apt_in.scheduled_time not in all_slots:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Khung giờ '{apt_in.scheduled_time}' không nằm trong lịch làm việc của Reader này.",
        )

    # Check active appointment for this slot
    existing = await db.appointments.find_one({
        "professional_id": pro_id,
        "scheduled_time": apt_in.scheduled_time,
        "status": {"$in": ["confirmed", "pending"]},
    })
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Khung giờ '{apt_in.scheduled_time}' đã có người đặt trước. Vui lòng chọn khung giờ khác.",
        )

    service_label_map = {
        "TAROT": "Tarot",
        "NUMEROLOGY": "Thần số học",
        "BOTH": "Tarot & Thần số học",
    }
    service_label = service_label_map.get(apt_in.service_type, "Tarot & Thần số học")

    now = datetime.utcnow()
    apt_doc = {
        "user_id": current_user.id,
        "user_email": current_user.email,
        "user_name": current_user.full_name or "Khách hàng",
        "professional_id": pro_id,
        "professional_user_id": pro.get("user_id", pro_id),
        "professional_name": pro["full_name"],
        "professional_title": pro.get("title") or "Reader Tarot & Thần số học",
        "scheduled_time": apt_in.scheduled_time,
        "format": apt_in.format,
        "service_category": "TAROT_NUMEROLOGY",
        "service_type": apt_in.service_type,
        "status": "confirmed",
        "notes": apt_in.notes.strip() if apt_in.notes else None,
        "is_demonstration_data": bool(pro.get("is_demonstration_data", False)),
        "created_at": now,
        "updated_at": now,
    }

    try:
        result = await db.appointments.insert_one(apt_doc)
        # Ensure single canonical 1-on-1 conversation for (user_id, professional_id)
        try:
            from app.api.v1.consultation_chat import ensure_conversation_for_appointment
            await ensure_conversation_for_appointment(
                db=db,
                user_id=current_user.id,
                professional_id=pro_id,
                professional_user_id=pro.get("user_id"),
                appointment_id=str(result.inserted_id),
                created_at=now,
            )
        except Exception:
            pass
        # Create user notification for confirmed booking
        try:
            await create_user_notification(
                db=db,
                user_id=current_user.id,
                title=f"Lịch xem {service_label} đã được xác nhận",
                message=f"Phiên {service_label} cùng {pro['full_name']} vào {apt_in.scheduled_time} đã được xác nhận.",
                notification_type="appointment",
                link="/appointments",
            )
        except Exception:
            pass
    except pymongo_errors.DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Khung giờ '{apt_in.scheduled_time}' vừa được người khác đặt trước. Vui lòng chọn khung giờ khác.",
        )

    return AppointmentOut(
        id=str(result.inserted_id),
        professional_id=pro_id,
        professional_name=pro["full_name"],
        professional_title=pro.get("title"),
        scheduled_time=apt_in.scheduled_time,
        format=apt_in.format,
        service_category="TAROT_NUMEROLOGY",
        service_type=apt_in.service_type,
        status="confirmed",
        notes=apt_doc["notes"],
        is_demonstration_data=apt_doc["is_demonstration_data"],
        created_at=now,
    )


@router.get("/user/appointments", response_model=List[AppointmentOut])
async def get_user_appointments(
    current_user: MongoUser = Depends(get_current_user),
):
    """Retrieve all appointments booked by the authenticated user (including legacy records)."""
    db = MongoDBManager.get_db()
    cursor = db.appointments.find({"user_id": current_user.id}).sort("created_at", -1)
    apts = await cursor.to_list(length=100)

    out = []
    for a in apts:
        out.append(
            AppointmentOut(
                id=str(a["_id"]),
                professional_id=str(a.get("professional_id", "")),
                professional_name=a.get("professional_name", "Reader"),
                professional_title=a.get("professional_title"),
                scheduled_time=a.get("scheduled_time", ""),
                format=a.get("format", "online_video"),
                service_category=a.get("service_category", "TAROT_NUMEROLOGY"),
                service_type=a.get("service_type", "TAROT"),
                status=a.get("status", "confirmed"),
                notes=a.get("notes"),
                is_demonstration_data=bool(a.get("is_demonstration_data", False)),
                created_at=a.get("created_at", datetime.utcnow()),
            )
        )
    return out


@router.post("/appointments/{appointment_id}/cancel")
async def cancel_appointment(
    appointment_id: str,
    current_user: MongoUser = Depends(get_current_user),
):
    """Cancel an appointment and free up the slot for other users."""
    db = MongoDBManager.get_db()
    query = get_appointment_query(appointment_id)
    apt = await db.appointments.find_one(query)
    if not apt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy lịch hẹn tương ứng.",
        )

    apt_user_id = str(apt.get("user_id", ""))
    if apt_user_id != current_user.id and current_user.role not in ["ADMIN", "MODERATOR"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền thao tác trên lịch hẹn của người khác.",
        )

    if apt.get("status") == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Lịch hẹn này đã được hủy trước đó.",
        )

    now = datetime.utcnow()
    await db.appointments.update_one(
        query,
        {
            "$set": {
                "status": "cancelled",
                "cancelled_at": now,
                "updated_at": now,
            }
        },
    )

    return {
        "message": "Đã hủy lịch hẹn thành công. Khung giờ đã được mở lại cho người khác.",
        "appointment_id": appointment_id,
        "status": "cancelled",
    }


@router.post("/{pro_id}/report", status_code=status.HTTP_201_CREATED)
async def report_provider(
    pro_id: str,
    body: ProviderReportCreate,
    current_user: MongoUser = Depends(get_current_user),
):
    """Report a Tarot/Numerology provider for policy violations (e.g. claiming to cure depression)."""
    db = MongoDBManager.get_db()
    pro = await db.professionals.find_one({"$or": [{"id": pro_id}, {"_id": pro_id}]})
    if not pro:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy hồ sơ người cung cấp dịch vụ cần báo cáo.",
        )

    now = datetime.utcnow()
    report_doc = {
        "provider_id": str(pro.get("id") or pro.get("_id")),
        "reporter_user_id": current_user.id,
        "reason_code": body.reason_code,
        "description": body.description.strip(),
        "status": "pending",
        "created_at": now,
        "updated_at": now,
    }
    res = await db.provider_reports.insert_one(report_doc)
    return {
        "id": str(res.inserted_id),
        "provider_id": report_doc["provider_id"],
        "reason_code": report_doc["reason_code"],
        "status": "pending",
        "message": "Cảm ơn bạn đã gửi báo cáo. Quản trị viên sẽ kiểm tra và xử lý theo quy định an toàn.",
    }
