from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from pymongo.errors import DuplicateKeyError

from app.core.deps import get_current_user, MongoUser
from app.core.mongodb import MongoDBManager
from app.api.v1.notifications import create_user_notification

router = APIRouter(prefix="/consultation-chat", tags=["Consultation Chat"])


class ChatMessageCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


class ChatMessageOut(BaseModel):
    id: str
    conversation_id: str
    appointment_id: Optional[str] = None
    sender_id: str
    sender_role: str
    sender_name: str
    content: str
    is_read: bool = False
    created_at: datetime


class LinkedAppointmentSummary(BaseModel):
    id: str
    scheduled_time: str
    status: str
    format: Optional[str] = None


class ChatRoomOut(BaseModel):
    conversation_id: str
    appointment_id: str  # latest linked appointment id for backward compatibility
    appointment_ids: List[str] = Field(default_factory=list)
    appointments_count: int = 1
    appointments: List[LinkedAppointmentSummary] = Field(default_factory=list)
    peer_id: str
    peer_name: str
    peer_role: str
    peer_title: Optional[str] = None
    peer_avatar: Optional[str] = None
    peer_is_verified: bool = False
    scheduled_time: str
    appointment_status: str
    can_send: bool
    last_message: Optional[str] = None
    last_message_at: Optional[datetime] = None
    unread_count: int = 0


def _id_query(raw_id: str) -> Dict[str, Any]:
    conds: List[Dict[str, Any]] = [{"_id": raw_id}]
    try:
        conds.append({"_id": ObjectId(raw_id)})
    except bson_errors.InvalidId:
        pass
    return {"$or": conds}


async def ensure_conversation_for_appointment(
    db: Any,
    user_id: str,
    professional_id: str,
    professional_user_id: Optional[str],
    appointment_id: str,
    created_at: Optional[datetime] = None,
) -> Dict[str, Any]:
    """
    Guarantee exactly ONE conversation per (user_id, professional_id) pair.
    Links appointment_id via $addToSet without ever duplicating the conversation.
    """
    now = created_at or datetime.utcnow()
    update_set: Dict[str, Any] = {"updated_at": datetime.utcnow()}
    if professional_user_id:
        update_set["professional_user_id"] = str(professional_user_id)

    try:
        await db.consultation_conversations.update_one(
            {"user_id": str(user_id), "professional_id": str(professional_id)},
            {
                "$setOnInsert": {
                    "user_id": str(user_id),
                    "professional_id": str(professional_id),
                    "last_message_at": now,
                    "message_count": 0,
                    "created_at": now,
                },
                "$addToSet": {"appointment_ids": str(appointment_id)},
                "$set": update_set,
            },
            upsert=True,
        )
    except DuplicateKeyError:
        await db.consultation_conversations.update_one(
            {"user_id": str(user_id), "professional_id": str(professional_id)},
            {
                "$addToSet": {"appointment_ids": str(appointment_id)},
                "$set": update_set,
            },
        )

    conv = await db.consultation_conversations.find_one(
        {"user_id": str(user_id), "professional_id": str(professional_id)}
    )
    return conv


async def _find_pro_profile_for_user(db: Any, user_id: str) -> Optional[Dict[str, Any]]:
    return await db.professionals.find_one({"user_id": user_id})


async def _resolve_conversation(
    db: Any,
    room_id: str,
) -> Optional[Dict[str, Any]]:
    """Resolve room_id either as a conversation _id OR as a linked appointment_id."""
    conv = await db.consultation_conversations.find_one(_id_query(room_id))
    if conv:
        return conv

    conv_by_apt = await db.consultation_conversations.find_one({"appointment_ids": room_id})
    if conv_by_apt:
        return conv_by_apt

    # Legacy fallback: if appointment exists in DB, ensure its canonical conversation
    apt = await db.appointments.find_one(_id_query(room_id))
    if apt and apt.get("user_id") and apt.get("professional_id"):
        return await ensure_conversation_for_appointment(
            db=db,
            user_id=str(apt["user_id"]),
            professional_id=str(apt["professional_id"]),
            professional_user_id=apt.get("professional_user_id"),
            appointment_id=str(apt["_id"]),
            created_at=apt.get("created_at"),
        )
    return None


async def _authorize_conversation_participant(
    db: Any,
    conv: Dict[str, Any],
    current_user: MongoUser,
) -> Tuple[str, str, str]:
    """
    Strictly enforce 1-on-1 access for a conversation.
    Never trusts client-supplied user_id or professional_id.
    Returns (caller_side: 'USER' | 'PROFESSIONAL', recipient_user_id, sender_display_name).
    """
    conv_user_id = str(conv.get("user_id", ""))
    conv_pro_id = str(conv.get("professional_id", ""))
    conv_pro_user_id = str(conv.get("professional_user_id") or "")

    if not conv_pro_user_id and conv_pro_id:
        pro_doc = await db.professionals.find_one({"id": conv_pro_id})
        if pro_doc and pro_doc.get("user_id"):
            conv_pro_user_id = str(pro_doc["user_id"])

    # Verify at least one valid appointment exists for this pair
    linked_apts = await db.appointments.find({
        "user_id": conv_user_id,
        "professional_id": conv_pro_id,
    }).to_list(length=50)
    if not linked_apts:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Không tìm thấy quan hệ lịch hẹn hợp lệ cho phòng trò chuyện này.",
        )

    if current_user.id == conv_user_id:
        sender_name = current_user.full_name or current_user.email
        return "USER", conv_pro_user_id, sender_name

    if current_user.role == "PROFESSIONAL":
        if not current_user.is_verified:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Hồ sơ Reader cần được Admin duyệt trước khi nhắn tin với khách hàng.",
            )
        pro_profile = await _find_pro_profile_for_user(db, current_user.id)
        pro_profile_id = str(pro_profile.get("id", "")) if pro_profile else ""
        if (conv_pro_user_id and current_user.id == conv_pro_user_id) or (
            pro_profile_id and conv_pro_id == pro_profile_id
        ):
            sender_name = (
                (pro_profile.get("full_name") if pro_profile else None)
                or current_user.full_name
                or "Reader"
            )
            return "PROFESSIONAL", conv_user_id, sender_name

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Bạn không có quyền truy cập phòng trò chuyện này.",
    )


def _message_match_query(conv_id: str, appointment_ids: List[str]) -> Dict[str, Any]:
    """Match messages by conversation_id OR legacy appointment_id so zero old messages are lost."""
    conds: List[Dict[str, Any]] = [{"conversation_id": conv_id}]
    if appointment_ids:
        conds.append({"appointment_id": {"$in": appointment_ids}})
    return {"$or": conds}


@router.get("/rooms", response_model=List[ChatRoomOut])
async def list_chat_rooms(
    current_user: MongoUser = Depends(get_current_user),
):
    """
    List deduplicated 1-on-1 conversations (strictly 1 room per user_id + professional_id pair),
    sorted by newest message timestamp descending.
    """
    db = MongoDBManager.get_db()

    if current_user.role == "PROFESSIONAL":
        if not current_user.is_verified:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Hồ sơ Reader cần được Admin duyệt trước khi sử dụng mục tin nhắn.",
            )
        pro_profile = await _find_pro_profile_for_user(db, current_user.id)
        pro_id = str(pro_profile.get("id", "")) if pro_profile else ""
        apt_conds: List[Dict[str, Any]] = [{"professional_user_id": current_user.id}]
        if pro_id:
            apt_conds.append({"professional_id": pro_id})
        apts = await db.appointments.find({"$or": apt_conds}).sort("created_at", -1).to_list(length=200)
    else:
        apts = await db.appointments.find({"user_id": current_user.id}).sort("created_at", -1).to_list(length=200)

    # Group all valid appointments by canonical (user_id, professional_id) pair
    grouped: Dict[Tuple[str, str], List[Dict[str, Any]]] = {}
    for apt in apts:
        uid = str(apt.get("user_id", ""))
        pid = str(apt.get("professional_id", ""))
        if not uid or not pid:
            continue
        grouped.setdefault((uid, pid), []).append(apt)

    if not grouped:
        return []

    # Batch-preload existing conversations once (eliminates write-on-read + N+1 storm)
    if current_user.role == "PROFESSIONAL":
        pro_ids_set = {pid for (_, pid) in grouped.keys()}
        existing_convs = await db.consultation_conversations.find(
            {"professional_id": {"$in": list(pro_ids_set)}}
        ).to_list(length=500)
    else:
        existing_convs = await db.consultation_conversations.find(
            {"user_id": current_user.id}
        ).to_list(length=500)

    conv_by_pair: Dict[Tuple[str, str], Dict[str, Any]] = {
        (str(c.get("user_id", "")), str(c.get("professional_id", ""))): c
        for c in existing_convs
    }

    # Only create missing canonical conversations (zero writes on normal read path!)
    for (uid, pid), pair_apts in grouped.items():
        if (uid, pid) not in conv_by_pair:
            latest_apt = pair_apts[0]
            conv = await ensure_conversation_for_appointment(
                db=db,
                user_id=uid,
                professional_id=pid,
                professional_user_id=latest_apt.get("professional_user_id"),
                appointment_id=str(latest_apt["_id"]),
                created_at=pair_apts[-1].get("created_at"),
            )
            conv_by_pair[(uid, pid)] = conv

    conv_ids = [str(c["_id"]) for c in conv_by_pair.values() if c.get("_id")]
    # Batch-load messages for all user's conversations in 1 query
    all_msgs = (
        await db.consultation_messages.find({"conversation_id": {"$in": conv_ids}})
        .sort("created_at", -1)
        .to_list(length=1000)
        if conv_ids
        else []
    )
    last_msg_by_conv: Dict[str, Dict[str, Any]] = {}
    unread_by_conv: Dict[str, int] = {}
    for m in all_msgs:
        cid = str(m.get("conversation_id") or "")
        if cid and cid not in last_msg_by_conv:
            last_msg_by_conv[cid] = m
        if cid and str(m.get("sender_id") or "") != current_user.id and not bool(m.get("is_read", False)):
            unread_by_conv[cid] = unread_by_conv.get(cid, 0) + 1

    # Batch-load peer profiles (professionals / users) in 1 query
    pro_map: Dict[str, Dict[str, Any]] = {}
    user_map: Dict[str, Dict[str, Any]] = {}
    if current_user.role == "PROFESSIONAL":
        client_uids = list({uid for (uid, _) in grouped.keys()})
        if client_uids:
            client_docs = await db.users.find({"_id": {"$in": client_uids}}).to_list(length=200)
            user_map = {str(u["_id"]): u for u in client_docs}
    else:
        pro_ids = list({pid for (_, pid) in grouped.keys()})
        if pro_ids:
            pro_docs = await db.professionals.find({"_id": {"$in": pro_ids}}).to_list(length=200)
            pro_map = {str(p.get("id") or p.get("_id")): p for p in pro_docs}
            missing_avatar_uids = [
                str(p["user_id"])
                for p in pro_docs
                if not p.get("avatar_url") and p.get("user_id")
            ]
            if missing_avatar_uids:
                pro_user_docs = await db.users.find({"_id": {"$in": missing_avatar_uids}}).to_list(length=200)
                user_map = {str(u["_id"]): u for u in pro_user_docs}

    rooms: List[ChatRoomOut] = []
    for (uid, pid), pair_apts in grouped.items():
        latest_apt = pair_apts[0]
        apt_ids = [str(a["_id"]) for a in pair_apts]
        conv = conv_by_pair[(uid, pid)]
        conv_id = str(conv["_id"])

        last_msg_doc = last_msg_by_conv.get(conv_id)
        unread_count = unread_by_conv.get(conv_id, 0)

        statuses = [str(a.get("status", "confirmed")).lower() for a in pair_apts]
        can_send = any(st in ["confirmed", "pending"] for st in statuses)
        latest_status = statuses[0]

        linked_summaries = [
            LinkedAppointmentSummary(
                id=str(a["_id"]),
                scheduled_time=a.get("scheduled_time", ""),
                status=str(a.get("status", "confirmed")).lower(),
                format=a.get("format"),
            )
            for a in pair_apts
        ]

        if current_user.role == "PROFESSIONAL":
            peer_id = uid
            client_doc = user_map.get(uid)
            peer_name = (
                (client_doc.get("full_name") if client_doc else None)
                or latest_apt.get("user_name")
                or latest_apt.get("user_email")
                or "Khách hàng"
            )
            peer_role = "USER"
            peer_title = "Khách đặt lịch"
            peer_avatar = (client_doc.get("avatar_url") if client_doc else None) or None
            peer_is_verified = False
        else:
            pro_doc = pro_map.get(pid)
            peer_id = str((pro_doc.get("user_id") if pro_doc else None) or latest_apt.get("professional_user_id") or pid)
            peer_name = (pro_doc.get("full_name") if pro_doc else None) or latest_apt.get("professional_name") or "Reader"
            peer_role = "PROFESSIONAL"
            peer_title = (pro_doc.get("title") if pro_doc else None) or latest_apt.get("professional_title") or "Reader Tarot & Thần số học"
            peer_avatar = (pro_doc.get("avatar_url") if pro_doc else None) or ""
            if not peer_avatar and peer_id:
                pro_user_doc = user_map.get(peer_id)
                peer_avatar = (pro_user_doc.get("avatar_url") if pro_user_doc else None) or ""
            peer_is_verified = bool(pro_doc.get("is_verified", False)) if pro_doc else False

        last_time = (
            last_msg_doc.get("created_at")
            if last_msg_doc
            else (conv.get("last_message_at") or latest_apt.get("created_at"))
        )

        rooms.append(
            ChatRoomOut(
                conversation_id=conv_id,
                appointment_id=apt_ids[0],
                appointment_ids=apt_ids,
                appointments_count=len(apt_ids),
                appointments=linked_summaries,
                peer_id=peer_id,
                peer_name=peer_name,
                peer_role=peer_role,
                peer_title=peer_title,
                peer_avatar=peer_avatar,
                peer_is_verified=peer_is_verified,
                scheduled_time=latest_apt.get("scheduled_time", ""),
                appointment_status=latest_status,
                can_send=can_send,
                last_message=last_msg_doc.get("content") if last_msg_doc else None,
                last_message_at=last_time,
                unread_count=unread_count,
            )
        )

    rooms.sort(key=lambda r: r.last_message_at or datetime.min, reverse=True)
    return rooms


@router.get("/rooms/{room_id}/messages", response_model=List[ChatMessageOut])
async def get_room_messages(
    room_id: str,
    limit: int = Query(100, ge=1, le=200),
    current_user: MongoUser = Depends(get_current_user),
):
    """Retrieve 1-on-1 messages for a conversation (or linked appointment) and mark incoming messages read."""
    db = MongoDBManager.get_db()
    conv = await _resolve_conversation(db, room_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Không tìm thấy phòng trò chuyện tương ứng.")

    await _authorize_conversation_participant(db, conv, current_user)
    conv_id = str(conv["_id"])
    apt_ids = [str(x) for x in (conv.get("appointment_ids") or [])]
    msg_filter = _message_match_query(conv_id, apt_ids)

    # Mark incoming messages as read and backfill conversation_id on any legacy messages
    await db.consultation_messages.update_many(
        {**msg_filter, "sender_id": {"$ne": current_user.id}, "is_read": False},
        {"$set": {"is_read": True, "conversation_id": conv_id}},
    )

    cursor = db.consultation_messages.find(msg_filter).sort("created_at", 1).limit(limit)
    docs = await cursor.to_list(length=limit)

    return [
        ChatMessageOut(
            id=str(d["_id"]),
            conversation_id=conv_id,
            appointment_id=d.get("appointment_id"),
            sender_id=str(d.get("sender_id", "")),
            sender_role=d.get("sender_role", "USER"),
            sender_name=d.get("sender_name", ""),
            content=d.get("content", ""),
            is_read=bool(d.get("is_read", False)),
            created_at=d.get("created_at") or datetime.utcnow(),
        )
        for d in docs
    ]


@router.post("/rooms/{room_id}/messages", response_model=ChatMessageOut, status_code=status.HTTP_201_CREATED)
async def send_room_message(
    room_id: str,
    body: ChatMessageCreate,
    current_user: MongoUser = Depends(get_current_user),
):
    """Send a 1-on-1 message in a conversation. Requires at least one active appointment."""
    clean_content = body.content.strip()
    if not clean_content:
        raise HTTPException(status_code=400, detail="Nội dung tin nhắn không được để trống.")

    db = MongoDBManager.get_db()
    conv = await _resolve_conversation(db, room_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Không tìm thấy phòng trò chuyện tương ứng.")

    caller_side, recipient_id, sender_name = await _authorize_conversation_participant(db, conv, current_user)

    # Check if at least one appointment between this pair is active (confirmed/pending)
    linked_apts = await db.appointments.find({
        "user_id": str(conv["user_id"]),
        "professional_id": str(conv["professional_id"]),
    }).sort("created_at", -1).to_list(length=50)

    active_apts = [a for a in linked_apts if str(a.get("status", "")).lower() in ["confirmed", "pending"]]
    if not active_apts:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể gửi tin nhắn vì không còn lịch hẹn đang hoạt động giữa hai bên.",
        )

    conv_id = str(conv["_id"])
    latest_apt_id = str(active_apts[0]["_id"])
    now = datetime.utcnow()

    msg_doc = {
        "conversation_id": conv_id,
        "appointment_id": latest_apt_id,
        "sender_id": current_user.id,
        "sender_role": caller_side,
        "sender_name": sender_name,
        "recipient_id": recipient_id,
        "content": clean_content,
        "is_read": False,
        "created_at": now,
    }
    res = await db.consultation_messages.insert_one(msg_doc)

    # Update conversation metadata (without storing sensitive content in admin-facing stats)
    await db.consultation_conversations.update_one(
        {"_id": conv["_id"]},
        {
            "$set": {"last_message_at": now, "updated_at": now},
            "$inc": {"message_count": 1},
            "$addToSet": {"appointment_ids": latest_apt_id},
        },
    )

    if recipient_id:
        target_link = (
            f"/professional/chat?conversation={conv_id}"
            if caller_side == "USER"
            else f"/chat?conversation={conv_id}"
        )
        try:
            await create_user_notification(
                db=db,
                user_id=recipient_id,
                title=f"Tin nhắn mới từ {sender_name}",
                message="Bạn có một tin nhắn tư vấn mới trong hộp thư 1-1.",
                notification_type="appointment",
                link=target_link,
            )
        except Exception:
            pass

    return ChatMessageOut(
        id=str(res.inserted_id),
        conversation_id=conv_id,
        appointment_id=latest_apt_id,
        sender_id=current_user.id,
        sender_role=caller_side,
        sender_name=sender_name,
        content=clean_content,
        is_read=False,
        created_at=now,
    )
