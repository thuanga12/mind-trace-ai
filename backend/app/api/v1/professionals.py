from datetime import datetime
from typing import List, Optional
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, status
from pymongo import errors as pymongo_errors

from app.core.deps import get_current_user, MongoUser
from app.core.mongodb import MongoDBManager
from app.api.v1.notifications import create_user_notification
from app.schemas.schemas import AppointmentCreate, AppointmentOut, ProfessionalOut

router = APIRouter(prefix="/professionals", tags=["Professional Directory & Consultation"])

DEFAULT_PROFESSIONALS = [
    {
        "id": "pro_01",
        "full_name": "ThS. Tâm lý học Lê Thanh Hà",
        "title": "Chuyên gia Tâm lý Lâm sàng & Trị liệu Nhận thức Hành vi (CBT)",
        "avatar_url": "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80",
        "specializations": ["Rối loạn lo âu", "Trầm cảm nhẹ & vừa", "Quản lý stress công việc"],
        "experience_years": 9,
        "rating": 4.9,
        "reviews_count": 128,
        "hourly_rate": "600.000 đ / phiên 50 phút",
        "is_verified": False,
        "is_demonstration_data": True,
        "bio": "Tốt nghiệp Thạc sĩ Tâm lý học Lâm sàng tại Đại học Khoa học Xã hội và Nhân văn. Hơn 9 năm đồng hành cùng người trẻ và nhân viên văn phòng trong việc điều hòa cảm xúc và vượt qua khủng hoảng.",
        "credentials": [
            "Thạc sĩ Tâm lý học Lâm sàng - ĐHQG TP.HCM",
            "Chứng chỉ Trị liệu Nhận thức - Hành vi (CBT) nâng cao",
            "Hội viên Hội Tâm lý Trị liệu Việt Nam (VPA)"
        ],
        "available_slots": [
            "Thứ Hai: 09:00 - 10:00 (GMT+7)",
            "Thứ Hai: 14:00 - 15:00 (GMT+7)",
            "Thứ Ba: 10:00 - 11:00 (GMT+7)",
            "Thứ Tư: 15:00 - 16:00 (GMT+7)",
            "Thứ Năm: 09:30 - 10:30 (GMT+7)",
            "Thứ Sáu: 14:00 - 15:00 (GMT+7)",
            "Thứ Bảy: 09:00 - 10:00 (GMT+7)"
        ]
    },
    {
        "id": "pro_02",
        "full_name": "BS. CKI Trần Hoàng Nam",
        "title": "Bác sĩ Chuyên khoa Tâm thần & Sức khỏe Tinh thần",
        "avatar_url": "https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=200&auto=format&fit=crop&q=80",
        "specializations": ["Rối loạn giấc ngủ", "Kiệt sức (Burnout)", "Can thiệp khủng hoảng"],
        "experience_years": 12,
        "rating": 4.8,
        "reviews_count": 96,
        "hourly_rate": "800.000 đ / phiên 50 phút",
        "is_verified": False,
        "is_demonstration_data": True,
        "bio": "Bác sĩ Chuyên khoa I Tâm thần học, từng công tác tại Bệnh viện Tâm thần Trung ương 2. Chuyên sâu về chẩn đoán phân biệt và hỗ trợ y khoa kết hợp tham vấn tâm lý.",
        "credentials": [
            "Bác sĩ Chuyên khoa I Tâm thần học - ĐH Y Dược TP.HCM",
            "Chứng chỉ Y học Giấc ngủ & Rối loạn Khí sắc",
            "Hội viên Hội Tâm thần học Việt Nam"
        ],
        "available_slots": [
            "Thứ Ba: 14:00 - 15:00 (GMT+7)",
            "Thứ Tư: 09:00 - 10:00 (GMT+7)",
            "Thứ Năm: 16:00 - 17:00 (GMT+7)",
            "Thứ Bảy: 14:00 - 15:00 (GMT+7)"
        ]
    },
    {
        "id": "pro_03",
        "full_name": "Chuyên gia Khai vấn Nguyễn Phương Uyên",
        "title": "Chuyên gia Huấn luyện Cảm xúc & MBSR (Giảm stress bằng Tỉnh thức)",
        "avatar_url": "https://images.unsplash.com/photo-1580894732444-8ecded7900cd?w=200&auto=format&fit=crop&q=80",
        "specializations": ["Thực hành tỉnh thức (Mindfulness)", "Trí tuệ cảm xúc (EQ)", "Định hướng giá trị sống"],
        "experience_years": 7,
        "rating": 5.0,
        "reviews_count": 84,
        "hourly_rate": "550.000 đ / phiên 50 phút",
        "is_verified": False,
        "is_demonstration_data": True,
        "bio": "Chuyên gia khai vấn được chứng nhận bởi Liên đoàn Khai vấn Quốc tế (ICF). Đồng hành giúp người tham vấn xây dựng sự vững vàng nội tâm và lòng trắc ẩn với bản thân.",
        "credentials": [
            "PCC - Professional Certified Coach (ICF)",
            "Giảng viên MBSR (Mindfulness-Based Stress Reduction)",
            "Cử nhân Tâm lý học Giáo dục"
        ],
        "available_slots": [
            "Thứ Hai: 19:00 - 20:00 (GMT+7)",
            "Thứ Tư: 19:00 - 20:00 (GMT+7)",
            "Thứ Sáu: 10:00 - 11:00 (GMT+7)",
            "Chủ Nhật: 09:00 - 10:00 (GMT+7)"
        ]
    }
]


def get_appointment_query(appointment_id: str) -> dict:
    conditions = [{"_id": appointment_id}]
    try:
        conditions.append({"_id": ObjectId(appointment_id)})
    except bson_errors.InvalidId:
        pass
    return {"$or": conditions}


async def ensure_professionals_seeded(db):
    """Ensure default demonstration professionals exist in MongoDB Atlas."""
    count = await db.professionals.count_documents({})
    if count == 0:
        for p in DEFAULT_PROFESSIONALS:
            await db.professionals.update_one(
                {"id": p["id"]},
                {"$setOnInsert": p},
                upsert=True,
            )


@router.get("", response_model=List[ProfessionalOut])
async def list_professionals():
    """Retrieve list of mental health professionals from MongoDB Atlas with up-to-date available slots."""
    db = MongoDBManager.get_db()
    await ensure_professionals_seeded(db)

    pros_cursor = db.professionals.find({})
    pros = await pros_cursor.to_list(length=50)

    # Fetch active bookings to filter out booked slots
    active_apts = await db.appointments.find({"status": {"$in": ["confirmed", "pending"]}}).to_list(length=500)
    booked_map = {}
    for a in active_apts:
        pid = a.get("professional_id")
        slot = a.get("scheduled_time")
        if pid and slot:
            booked_map.setdefault(pid, set()).add(slot)

    out = []
    for p in pros:
        pid = str(p.get("id") or p.get("_id") or "")
        if not pid:
            continue
        all_slots = p.get("available_slots") or []
        booked_slots = list(booked_map.get(pid, set()))
        free_slots = [s for s in all_slots if s not in booked_slots]

        out.append(
            ProfessionalOut(
                id=pid,
                full_name=p.get("full_name") or "Chuyên gia",
                avatar_url=p.get("avatar_url") or "",
                title=p.get("title") or "Chuyên gia Tham vấn Tâm lý",
                bio=p.get("bio") or "",
                hourly_rate=p.get("hourly_rate") or "500.000 đ / phiên",
                specializations=p.get("specializations") or [],
                experience_years=int(p.get("experience_years") if p.get("experience_years") is not None else 0),
                rating=float(p.get("rating") if p.get("rating") is not None else 5.0),
                reviews_count=int(p.get("reviews_count") if p.get("reviews_count") is not None else 0),
                is_verified=bool(p.get("is_verified", False)),
                is_demonstration_data=bool(p.get("is_demonstration_data", False)),
                credentials=p.get("credentials") or [],
                available_slots=free_slots,
                booked_slots=booked_slots,
            )
        )
    return out


@router.post("/appointments", response_model=AppointmentOut, status_code=status.HTTP_201_CREATED)
async def book_appointment(
    apt_in: AppointmentCreate,
    current_user: MongoUser = Depends(get_current_user),
):
    """Book an appointment with a professional on MongoDB Atlas. Concurrency-safe against double bookings."""
    db = MongoDBManager.get_db()
    await ensure_professionals_seeded(db)

    pro = await db.professionals.find_one({"id": apt_in.professional_id})
    if not pro:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy chuyên gia tương ứng.",
        )

    # Verify that requested slot exists in professional's schedule
    all_slots = pro.get("available_slots", [])
    if apt_in.scheduled_time not in all_slots:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Khung giờ '{apt_in.scheduled_time}' không nằm trong lịch làm việc của chuyên gia này.",
        )

    # Check active appointment for this slot
    existing = await db.appointments.find_one({
        "professional_id": apt_in.professional_id,
        "scheduled_time": apt_in.scheduled_time,
        "status": {"$in": ["confirmed", "pending"]},
    })
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Khung giờ '{apt_in.scheduled_time}' đã có người đặt trước. Vui lòng chọn khung giờ khác.",
        )

    now = datetime.utcnow()
    apt_doc = {
        "user_id": current_user.id,
        "user_email": current_user.email,
        "user_name": current_user.full_name or "Người dùng",
        "professional_id": pro["id"],
        "professional_user_id": pro.get("user_id", pro["id"]),
        "professional_name": pro["full_name"],
        "professional_title": pro["title"],
        "scheduled_time": apt_in.scheduled_time,
        "format": apt_in.format,
        "status": "confirmed",
        "notes": apt_in.notes.strip() if apt_in.notes else None,
        "is_demonstration_data": bool(pro.get("is_demonstration_data", True)),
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
                professional_id=pro["id"],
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
                title="Lịch tư vấn đã được xác nhận",
                message=f"Phiên tham vấn với {pro['title']} {pro['full_name']} vào {apt_in.scheduled_time} đã được xác nhận.",
                notification_type="appointment",
                link="/appointments",
            )
        except Exception:
            pass  # Do not block booking flow if notification creation encounters an issue
    except pymongo_errors.DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Khung giờ '{apt_in.scheduled_time}' vừa được người khác đặt trước. Vui lòng chọn khung giờ khác.",
        )

    return AppointmentOut(
        id=str(result.inserted_id),
        professional_id=pro["id"],
        professional_name=pro["full_name"],
        professional_title=pro["title"],
        scheduled_time=apt_in.scheduled_time,
        format=apt_in.format,
        status="confirmed",
        notes=apt_doc["notes"],
        is_demonstration_data=apt_doc["is_demonstration_data"],
        created_at=now,
    )


@router.get("/user/appointments", response_model=List[AppointmentOut])
async def get_user_appointments(
    current_user: MongoUser = Depends(get_current_user),
):
    """Retrieve all appointments booked by the authenticated user from MongoDB Atlas."""
    db = MongoDBManager.get_db()
    cursor = db.appointments.find({"user_id": current_user.id}).sort("created_at", -1)
    apts = await cursor.to_list(length=100)

    out = []
    for a in apts:
        out.append(
            AppointmentOut(
                id=str(a["_id"]),
                professional_id=str(a.get("professional_id", "")),
                professional_name=a.get("professional_name", "Chuyên gia"),
                professional_title=a.get("professional_title"),
                scheduled_time=a.get("scheduled_time", ""),
                format=a.get("format", "online_video"),
                status=a.get("status", "confirmed"),
                notes=a.get("notes"),
                is_demonstration_data=bool(a.get("is_demonstration_data", True)),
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
