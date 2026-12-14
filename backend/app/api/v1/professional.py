from datetime import datetime
from typing import List, Optional
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, status, Query, Request

from app.core.deps import require_professional, require_verified_professional, MongoUser
from app.core.mongodb import MongoDBManager
from app.core.provider_policy import validate_no_medical_claims, validate_no_medical_claims_list
from app.api.v1.notifications import create_user_notification
from app.schemas.schemas import (
    ProfessionalProfileUpdate,
    ProfessionalScheduleSlotCreate,
    ProfessionalScheduleSlotDelete,
    ProfessionalDaysOffUpdate,
    ProfessionalAppointmentStatusUpdate,
    ConsultationNoteCreate,
    ConsultationNoteOut,
)

router = APIRouter(prefix="/professional", tags=["Professional Portal"])


def _extract_id(doc: dict) -> str:
    return str(doc.get("_id", doc.get("id", "")))


async def _get_or_create_pro_profile(db, current_user: MongoUser) -> dict:
    """Find existing professional profile or auto-initialize one linked to current_user."""
    pro = await db.professionals.find_one({
        "$or": [
            {"user_id": current_user.id},
            {"id": current_user.id},
            {"email": current_user.email},
        ]
    })
    if not pro:
        now = datetime.utcnow()
        pro = {
            "id": f"pro_{current_user.id}",
            "user_id": current_user.id,
            "email": current_user.email,
            "full_name": current_user.full_name or "Reader Tarot & Thần số học",
            "title": "Reader Tarot & Thần số học",
            "provider_type": "BOTH",
            "avatar_url": current_user.avatar_url,
            "bio": "Cung cấp dịch vụ đọc bài Tarot và giải mã Thần số học trực tuyến theo hướng chiêm nghiệm, gợi mở góc nhìn và giải trí lành mạnh.",
            "specializations": ["Trải bài Tarot định hướng", "Thần số học ngày sinh & tên gọi"],
            "experience_years": 2,
            "rating": 5.0,
            "reviews_count": 0,
            "hourly_rate": "300.000 đ / phiên 45 phút",
            "session_duration_minutes": 45,
            "consultation_formats": ["online"],
            "is_verified": bool(current_user.is_verified),
            "moderation_status": "approved" if current_user.is_verified else "pending",
            "is_hidden": False,
            "is_demonstration_data": False,
            "credentials": [],
            "available_slots": [
                "Thứ Hai: 09:00 - 09:45 (GMT+7)",
                "Thứ Ba: 14:00 - 14:45 (GMT+7)",
                "Thứ Tư: 19:30 - 20:15 (GMT+7)",
                "Thứ Năm: 20:00 - 20:45 (GMT+7)",
                "Thứ Sáu: 19:00 - 19:45 (GMT+7)",
            ],
            "days_off": ["Chủ Nhật"],
            "created_at": now,
            "updated_at": now,
        }
        res = await db.professionals.insert_one(pro)
        pro["_id"] = res.inserted_id
    else:
        # Sync is_verified from user account if updated by Admin
        if pro.get("is_verified") != current_user.is_verified:
            new_mod = pro.get("moderation_status")
            if current_user.is_verified and new_mod in (None, "pending"):
                new_mod = "approved"
            await db.professionals.update_one(
                {"_id": pro["_id"]},
                {"$set": {"is_verified": current_user.is_verified, "user_id": current_user.id, "moderation_status": new_mod or "pending"}}
            )
            pro["is_verified"] = current_user.is_verified
            if new_mod:
                pro["moderation_status"] = new_mod

    return pro


# ============================================================
# 1. PROFESSIONAL DASHBOARD STATS
# ============================================================

@router.get("/dashboard/stats")
async def get_professional_stats(
    current_user: MongoUser = Depends(require_professional),
):
    """Aggregate statistics for the logged-in professional from MongoDB Atlas."""
    mongo_db = MongoDBManager.get_db()
    pro = await _get_or_create_pro_profile(mongo_db, current_user)
    pro_id = pro.get("id")

    query = {
        "$or": [
            {"professional_id": pro_id},
            {"professional_user_id": current_user.id},
        ]
    }

    all_apts = await mongo_db.appointments.find(query).to_list(length=1000)

    total_appointments = len(all_apts)
    upcoming_appointments = sum(1 for a in all_apts if a.get("status") in ["confirmed", "pending"])
    completed_appointments = sum(1 for a in all_apts if a.get("status") == "completed")
    cancelled_appointments = sum(1 for a in all_apts if a.get("status") in ["cancelled", "rejected"])

    # Unique clients
    unique_client_ids = set(str(a.get("user_id")) for a in all_apts if a.get("user_id"))
    unique_clients_count = len(unique_client_ids)

    # Today's appointments (approximate based on weekday/string)
    weekday_names_vi = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"]
    today_weekday = weekday_names_vi[datetime.utcnow().weekday()]
    today_appointments = sum(
        1 for a in all_apts
        if a.get("status") in ["confirmed", "pending"] and today_weekday in str(a.get("scheduled_time", ""))
    )

    # Available vs booked slots count
    all_slots = pro.get("available_slots") or []
    booked_slot_set = {
        a.get("scheduled_time")
        for a in all_apts
        if a.get("status") in ["confirmed", "pending"] and a.get("scheduled_time")
    }
    available_slots_count = sum(1 for s in all_slots if s not in booked_slot_set)

    # Unread client messages count
    unread_messages_count = 0
    try:
        convs = await mongo_db.consultation_conversations.find(
            {"$or": [{"professional_id": pro_id}, {"professional_user_id": current_user.id}]}
        ).to_list(length=200)
        conv_ids = [str(c.get("_id")) for c in convs if c.get("_id")]
        if conv_ids:
            unread_messages_count = await mongo_db.consultation_messages.count_documents({
                "conversation_id": {"$in": conv_ids},
                "sender_role": "USER",
                "is_read": False,
            })
    except Exception:
        unread_messages_count = 0

    return {
        "is_verified": bool(current_user.is_verified),
        "moderation_status": pro.get("moderation_status") or ("approved" if current_user.is_verified else "pending"),
        "is_hidden": bool(pro.get("is_hidden", False)),
        "provider_type": pro.get("provider_type") or "BOTH",
        "total_appointments": total_appointments,
        "today_appointments": today_appointments,
        "upcoming_appointments": upcoming_appointments,
        "completed_appointments": completed_appointments,
        "cancelled_appointments": cancelled_appointments,
        "unique_clients_count": unique_clients_count,
        "available_slots_count": available_slots_count,
        "total_slots_count": len(all_slots),
        "unread_messages_count": unread_messages_count,
        "professional_info": {
            "id": pro_id,
            "full_name": pro.get("full_name"),
            "title": pro.get("title"),
            "provider_type": pro.get("provider_type") or "BOTH",
            "session_duration_minutes": int(pro.get("session_duration_minutes") or 45),
            "avatar_url": pro.get("avatar_url"),
            "hourly_rate": pro.get("hourly_rate"),
            "moderation_status": pro.get("moderation_status") or ("approved" if current_user.is_verified else "pending"),
        },
    }


# ============================================================
# 2. PROFESSIONAL PROFILE MANAGEMENT
# ============================================================

@router.get("/profile")
async def get_professional_profile(
    current_user: MongoUser = Depends(require_professional),
):
    """Retrieve full professional profile with credentials and verification status."""
    mongo_db = MongoDBManager.get_db()
    pro = await _get_or_create_pro_profile(mongo_db, current_user)
    return {
        "id": pro.get("id"),
        "user_id": current_user.id,
        "email": current_user.email,
        "full_name": pro.get("full_name"),
        "title": pro.get("title"),
        "provider_type": pro.get("provider_type") or "BOTH",
        "avatar_url": pro.get("avatar_url"),
        "bio": pro.get("bio", ""),
        "specializations": pro.get("specializations", []),
        "experience_years": pro.get("experience_years", 0),
        "rating": float(pro.get("rating", 5.0)),
        "reviews_count": int(pro.get("reviews_count", 0)),
        "hourly_rate": pro.get("hourly_rate", "300.000 đ / phiên"),
        "session_duration_minutes": int(pro.get("session_duration_minutes") or 45),
        "consultation_formats": pro.get("consultation_formats", ["online"]),
        "credentials": pro.get("credentials", []),
        "is_verified": bool(current_user.is_verified),
        "moderation_status": pro.get("moderation_status") or ("approved" if current_user.is_verified else "pending"),
        "moderation_reason": pro.get("moderation_reason"),
        "is_hidden": bool(pro.get("is_hidden", False)),
        "is_demonstration_data": bool(pro.get("is_demonstration_data", False)),
        "created_at": pro.get("created_at"),
        "updated_at": pro.get("updated_at"),
    }


@router.put("/profile")
async def update_professional_profile(
    profile_in: ProfessionalProfileUpdate,
    current_user: MongoUser = Depends(require_professional),
):
    """Update provider profile fields. Enforces anti-medical-claim policy and blocks modifying moderation/verification."""
    mongo_db = MongoDBManager.get_db()
    pro = await _get_or_create_pro_profile(mongo_db, current_user)

    # Phase 6 guardrail: block medical / clinical cure claims in Tarot & Numerology profiles
    validate_no_medical_claims(profile_in.title, profile_in.bio, profile_in.full_name)
    validate_no_medical_claims_list(profile_in.specializations)

    update_fields = {}
    if profile_in.full_name is not None:
        update_fields["full_name"] = profile_in.full_name.strip()
    if profile_in.title is not None:
        update_fields["title"] = profile_in.title.strip()
    if profile_in.provider_type is not None:
        update_fields["provider_type"] = profile_in.provider_type
    if profile_in.avatar_url is not None:
        cleaned_avatar = profile_in.avatar_url.strip()
        if cleaned_avatar.startswith("data:image/"):
            from app.api.v1.profile import validate_avatar_data_uri
            update_fields["avatar_url"] = validate_avatar_data_uri(cleaned_avatar)
        else:
            update_fields["avatar_url"] = cleaned_avatar
    if profile_in.bio is not None:
        update_fields["bio"] = profile_in.bio.strip()
    if profile_in.specializations is not None:
        update_fields["specializations"] = [s.strip() for s in profile_in.specializations if s.strip()]
    if profile_in.experience_years is not None:
        update_fields["experience_years"] = profile_in.experience_years
    if profile_in.hourly_rate is not None:
        update_fields["hourly_rate"] = profile_in.hourly_rate.strip()
    if profile_in.session_duration_minutes is not None:
        update_fields["session_duration_minutes"] = profile_in.session_duration_minutes
    if profile_in.consultation_formats is not None:
        update_fields["consultation_formats"] = profile_in.consultation_formats

    update_fields["updated_at"] = datetime.utcnow()

    await mongo_db.professionals.update_one({"_id": pro["_id"]}, {"$set": update_fields})

    # Also sync full_name and avatar_url to users collection if changed
    user_updates = {}
    if "full_name" in update_fields:
        user_updates["full_name"] = update_fields["full_name"]
    if "avatar_url" in update_fields:
        user_updates["avatar_url"] = update_fields["avatar_url"]
    if user_updates:
        uid_conds = [{"_id": current_user.id}]
        if ObjectId.is_valid(current_user.id):
            uid_conds.append({"_id": ObjectId(current_user.id)})
        await mongo_db.users.update_one({"$or": uid_conds}, {"$set": user_updates})

    return {"message": "Cập nhật hồ sơ dịch vụ thành công.", "updated_fields": list(update_fields.keys())}


# ============================================================
# 3. SCHEDULE & AVAILABILITY MANAGEMENT
# ============================================================

@router.get("/schedule")
async def get_professional_schedule(
    current_user: MongoUser = Depends(require_verified_professional),
):
    """Retrieve available time slots and days off for the verified professional."""
    mongo_db = MongoDBManager.get_db()
    pro = await _get_or_create_pro_profile(mongo_db, current_user)
    return {
        "available_slots": pro.get("available_slots", []),
        "days_off": pro.get("days_off", []),
    }


@router.post("/schedule/slots")
async def add_schedule_slot(
    slot_in: ProfessionalScheduleSlotCreate,
    current_user: MongoUser = Depends(require_verified_professional),
):
    """Add a new available time slot. Prevents duplicates."""
    mongo_db = MongoDBManager.get_db()
    pro = await _get_or_create_pro_profile(mongo_db, current_user)

    slot_clean = slot_in.slot.strip()
    slots = pro.get("available_slots", [])

    if slot_clean in slots:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Khung giờ '{slot_clean}' đã tồn tại trong lịch làm việc.",
        )

    slots.append(slot_clean)
    await mongo_db.professionals.update_one(
        {"_id": pro["_id"]},
        {"$set": {"available_slots": slots, "updated_at": datetime.utcnow()}},
    )

    return {"message": "Đã thêm khung giờ làm việc thành công.", "available_slots": slots}


@router.delete("/schedule/slots")
async def delete_schedule_slot(
    slot_in: ProfessionalScheduleSlotDelete,
    current_user: MongoUser = Depends(require_verified_professional),
):
    """Remove a time slot. Prevents deleting if there is an active appointment booked for this slot."""
    mongo_db = MongoDBManager.get_db()
    pro = await _get_or_create_pro_profile(mongo_db, current_user)

    slot_clean = slot_in.slot.strip()
    slots = pro.get("available_slots", [])

    if slot_clean not in slots:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy khung giờ '{slot_clean}' trong lịch làm việc.",
        )

    # Guard: check if there's any active appointment booked for this slot
    active_apt = await mongo_db.appointments.find_one({
        "$or": [
            {"professional_id": pro.get("id")},
            {"professional_user_id": current_user.id},
        ],
        "scheduled_time": slot_clean,
        "status": {"$in": ["confirmed", "pending"]},
    })
    if active_apt:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Không thể xóa khung giờ '{slot_clean}' vì đang có lịch hẹn đã được xác nhận hoặc chờ xử lý. Vui lòng xử lý lịch hẹn trước khi xóa khung giờ này.",
        )

    slots.remove(slot_clean)
    await mongo_db.professionals.update_one(
        {"_id": pro["_id"]},
        {"$set": {"available_slots": slots, "updated_at": datetime.utcnow()}},
    )

    return {"message": "Đã xóa khung giờ làm việc thành công.", "available_slots": slots}


@router.put("/schedule/days-off")
async def update_days_off(
    body: ProfessionalDaysOffUpdate,
    current_user: MongoUser = Depends(require_verified_professional),
):
    """Update recurring days off (e.g. ['Chủ Nhật'])."""
    mongo_db = MongoDBManager.get_db()
    pro = await _get_or_create_pro_profile(mongo_db, current_user)

    await mongo_db.professionals.update_one(
        {"_id": pro["_id"]},
        {"$set": {"days_off": body.days_off, "updated_at": datetime.utcnow()}},
    )

    return {"message": "Đã cập nhật ngày nghỉ thành công.", "days_off": body.days_off}


# ============================================================
# 4. APPOINTMENTS MANAGEMENT
# ============================================================

@router.get("/appointments")
async def list_professional_appointments(
    status: Optional[str] = None,
    current_user: MongoUser = Depends(require_verified_professional),
):
    """Retrieve appointments for the logged-in professional. Strict ownership guarantee."""
    mongo_db = MongoDBManager.get_db()
    pro = await _get_or_create_pro_profile(mongo_db, current_user)
    pro_id = pro.get("id")

    query = {
        "$or": [
            {"professional_id": pro_id},
            {"professional_user_id": current_user.id},
        ]
    }
    if status and status.strip() and status != "ALL":
        query["status"] = status.strip()

    cursor = mongo_db.appointments.find(query).sort("created_at", -1)
    docs = await cursor.to_list(length=300)

    items = []
    for d in docs:
        items.append({
            "id": _extract_id(d),
            "user_id": str(d.get("user_id", "")),
            "user_name": d.get("user_name") or d.get("user_email", "Khách hàng"),
            "user_email": d.get("user_email", ""),
            "professional_id": d.get("professional_id"),
            "scheduled_time": d.get("scheduled_time"),
            "format": d.get("format", "online"),
            "service_category": d.get("service_category", "TAROT_NUMEROLOGY"),
            "service_type": d.get("service_type", "TAROT"),
            "status": d.get("status", "pending"),
            "notes": d.get("notes"),
            "created_at": d.get("created_at"),
            "updated_at": d.get("updated_at"),
        })

    return items


@router.patch("/appointments/{appointment_id}/status")
async def update_appointment_status(
    appointment_id: str,
    body: ProfessionalAppointmentStatusUpdate,
    current_user: MongoUser = Depends(require_verified_professional),
):
    """Update appointment status (confirm, reject, complete, cancel). Enforces strict professional ownership."""
    mongo_db = MongoDBManager.get_db()
    pro = await _get_or_create_pro_profile(mongo_db, current_user)
    pro_id = pro.get("id")

    # Find appointment
    query_conds = []
    try:
        query_conds.append({"_id": ObjectId(appointment_id)})
    except Exception:
        pass
    query_conds.append({"_id": appointment_id})

    apt = await mongo_db.appointments.find_one({"$or": query_conds})
    if not apt:
        raise HTTPException(status_code=404, detail="Không tìm thấy lịch hẹn.")

    # Strict ownership check: caller must be the assigned professional
    apt_pro_id = apt.get("professional_id")
    apt_pro_user_id = apt.get("professional_user_id")
    if apt_pro_id != pro_id and apt_pro_user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền chỉnh sửa lịch hẹn của chuyên gia khác.",
        )

    now = datetime.utcnow()
    update_data = {
        "status": body.status,
        "updated_at": now,
    }
    if body.reason:
        update_data["status_reason"] = body.reason

    await mongo_db.appointments.update_one({"_id": apt["_id"]}, {"$set": update_data})

    # Send notification to the client
    client_user_id = str(apt.get("user_id", ""))
    status_label_map = {
        "confirmed": "đã được xác nhận",
        "rejected": "đã bị từ chối",
        "completed": "đã hoàn tất",
        "cancelled": "đã bị hủy",
    }
    label = status_label_map.get(body.status, body.status)

    try:
        is_legacy = apt.get("service_category") == "LEGACY_CONSULTATION"
        session_noun = "Lịch hẹn (lịch sử cũ)" if is_legacy else "Lịch xem Tarot / Thần số học"
        await create_user_notification(
            db=mongo_db,
            user_id=client_user_id,
            title=f"{session_noun} {label}",
            message=f"Phiên cùng {pro.get('full_name')} vào {apt.get('scheduled_time')} {label}."
            + (f" Lý do: {body.reason}" if body.reason else ""),
            notification_type="appointment",
            link="/appointments",
        )
    except Exception:
        pass

    return {
        "message": f"Đã cập nhật trạng thái lịch hẹn thành '{body.status}'.",
        "appointment_id": str(apt["_id"]),
        "status": body.status,
    }


# ============================================================
# 5. CLIENTS & CONFIDENTIAL CONSULTATION NOTES
# ============================================================

@router.get("/clients")
async def list_professional_clients(
    current_user: MongoUser = Depends(require_verified_professional),
):
    """List only distinct clients who have booked appointments with this professional.
    Excludes all private mood journals and clinical questionnaire responses to protect client privacy.
    """
    mongo_db = MongoDBManager.get_db()
    pro = await _get_or_create_pro_profile(mongo_db, current_user)
    pro_id = pro.get("id")

    query = {
        "$or": [
            {"professional_id": pro_id},
            {"professional_user_id": current_user.id},
        ]
    }
    apts = await mongo_db.appointments.find(query).sort("created_at", -1).to_list(length=500)

    # Group by client user_id
    clients_map = {}
    for a in apts:
        uid = str(a.get("user_id", ""))
        if not uid:
            continue
        if uid not in clients_map:
            clients_map[uid] = {
                "client_id": uid,
                "client_name": a.get("user_name") or a.get("user_email") or "Khách hàng",
                "client_email": a.get("user_email", ""),
                "total_appointments": 0,
                "completed_appointments": 0,
                "last_appointment_time": a.get("scheduled_time"),
                "latest_status": a.get("status"),
            }
        clients_map[uid]["total_appointments"] += 1
        if a.get("status") == "completed":
            clients_map[uid]["completed_appointments"] += 1

    clients_list = list(clients_map.values())

    # Count notes for each client
    for c in clients_list:
        notes_count = await mongo_db.consultation_notes.count_documents({
            "professional_id": current_user.id,
            "client_id": c["client_id"],
        })
        c["notes_count"] = notes_count

    return clients_list


@router.get("/clients/{client_id}/notes", response_model=List[ConsultationNoteOut])
async def list_consultation_notes(
    client_id: str,
    current_user: MongoUser = Depends(require_verified_professional),
):
    """Retrieve confidential consultation notes authored by this professional for a specific client."""
    mongo_db = MongoDBManager.get_db()

    cursor = mongo_db.consultation_notes.find({
        "professional_id": current_user.id,
        "client_id": client_id,
    }).sort("created_at", -1)

    docs = await cursor.to_list(length=100)
    return [
        ConsultationNoteOut(
            id=_extract_id(d),
            professional_id=d.get("professional_id", ""),
            client_id=d.get("client_id", ""),
            appointment_id=d.get("appointment_id"),
            title=d.get("title", ""),
            content=d.get("content", ""),
            tags=d.get("tags", []),
            created_at=d.get("created_at") or datetime.utcnow(),
            updated_at=d.get("updated_at") or datetime.utcnow(),
        )
        for d in docs
    ]


@router.post("/clients/{client_id}/notes", response_model=ConsultationNoteOut, status_code=status.HTTP_201_CREATED)
async def create_consultation_note(
    client_id: str,
    note_in: ConsultationNoteCreate,
    current_user: MongoUser = Depends(require_verified_professional),
):
    """Create a confidential consultation note. Strictly guarded and never made public."""
    mongo_db = MongoDBManager.get_db()
    pro = await _get_or_create_pro_profile(mongo_db, current_user)
    pro_id = pro.get("id")

    # Verify that this client actually has a booking with this professional
    has_booking = await mongo_db.appointments.find_one({
        "$or": [
            {"professional_id": pro_id},
            {"professional_user_id": current_user.id},
        ],
        "user_id": client_id,
    })
    if not has_booking:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn chỉ có thể ghi chú cho khách hàng đã từng đặt lịch tham vấn với bạn.",
        )

    now = datetime.utcnow()
    note_doc = {
        "professional_id": current_user.id,
        "client_id": client_id,
        "appointment_id": note_in.appointment_id,
        "title": note_in.title.strip(),
        "content": note_in.content.strip(),
        "tags": [t.strip() for t in note_in.tags if t.strip()],
        "created_at": now,
        "updated_at": now,
    }

    result = await mongo_db.consultation_notes.insert_one(note_doc)

    return ConsultationNoteOut(
        id=str(result.inserted_id),
        professional_id=note_doc["professional_id"],
        client_id=note_doc["client_id"],
        appointment_id=note_doc["appointment_id"],
        title=note_doc["title"],
        content=note_doc["content"],
        tags=note_doc["tags"],
        created_at=now,
        updated_at=now,
    )


@router.delete("/clients/notes/{note_id}")
async def delete_consultation_note(
    note_id: str,
    current_user: MongoUser = Depends(require_verified_professional),
):
    """Delete a consultation note. Enforces ownership."""
    mongo_db = MongoDBManager.get_db()

    query_conds = []
    try:
        query_conds.append({"_id": ObjectId(note_id)})
    except Exception:
        pass
    query_conds.append({"_id": note_id})

    note = await mongo_db.consultation_notes.find_one({"$or": query_conds})
    if not note:
        raise HTTPException(status_code=404, detail="Không tìm thấy ghi chú.")

    if note.get("professional_id") != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không thể xóa ghi chú của chuyên gia khác.")

    await mongo_db.consultation_notes.delete_one({"_id": note["_id"]})
    return {"message": "Đã xóa ghi chú thành công."}
