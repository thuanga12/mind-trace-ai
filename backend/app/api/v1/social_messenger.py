import re
from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.core.deps import get_current_user, MongoUser
from app.core.mongodb import MongoDBManager
from app.api.v1.notifications import create_user_notification

router = APIRouter(prefix="/social", tags=["Social Friends & Messenger"])


def _make_pair_key(uid1: str, uid2: str) -> str:
    a, b = sorted([str(uid1), str(uid2)])
    return f"{a}_{b}"


def _user_id_query(raw_id: str) -> Dict[str, Any]:
    conds: List[Dict[str, Any]] = [{"_id": raw_id}]
    try:
        conds.append({"_id": ObjectId(raw_id)})
    except bson_errors.InvalidId:
        pass
    return {"$or": conds}


class FriendRequestCreate(BaseModel):
    target_user_id: str = Field(..., min_length=1)


class FriendRequestAction(BaseModel):
    action: Literal["ACCEPT", "REJECT"]


class DirectMessageCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


class DirectMessageOut(BaseModel):
    id: str
    pair_key: str
    sender_id: str
    recipient_id: str
    sender_name: str
    content: str
    is_read: bool = False
    created_at: datetime


@router.get("/users/search")
async def search_users_for_friends(
    q: str = Query("", max_length=100),
    limit: int = Query(20, ge=1, le=50),
    current_user: MongoUser = Depends(get_current_user),
):
    """Search active users to add as friends. Never exposes passwords or private health data."""
    db = MongoDBManager.get_db()

    query: Dict[str, Any] = {"is_active": {"$ne": False}}
    if q.strip():
        safe_regex = re.escape(q.strip())
        query["$or"] = [
            {"full_name": {"$regex": safe_regex, "$options": "i"}},
            {"email": {"$regex": safe_regex, "$options": "i"}},
        ]

    docs = await db.users.find(
        query,
        {"full_name": 1, "email": 1, "avatar_url": 1, "role": 1},
    ).limit(limit + 1).to_list(length=limit + 1)

    # Fetch all existing friendships involving current_user
    rels = await db.friendships.find({
        "$or": [{"requester_id": current_user.id}, {"addressee_id": current_user.id}]
    }).to_list(length=500)

    rel_map: Dict[str, Dict[str, Any]] = {}
    for r in rels:
        other_id = r["addressee_id"] if r["requester_id"] == current_user.id else r["requester_id"]
        rel_map[str(other_id)] = r

    results = []
    for u in docs:
        uid = str(u["_id"])
        if uid == current_user.id:
            continue
        rel = rel_map.get(uid)
        rel_status = "NONE"
        request_id = None
        if rel:
            st = rel.get("status", "PENDING")
            request_id = str(rel["_id"])
            if st == "ACCEPTED":
                rel_status = "ACCEPTED"
            elif st == "PENDING":
                rel_status = "PENDING_SENT" if rel["requester_id"] == current_user.id else "PENDING_RECEIVED"

        results.append({
            "id": uid,
            "full_name": u.get("full_name") or "Thành viên",
            "email": u.get("email", ""),
            "avatar_url": u.get("avatar_url") or "",
            "role": u.get("role", "USER"),
            "friendship_status": rel_status,
            "request_id": request_id,
        })
        if len(results) >= limit:
            break

    return results


@router.post("/friends/request", status_code=status.HTTP_201_CREATED)
async def send_friend_request(
    body: FriendRequestCreate,
    current_user: MongoUser = Depends(get_current_user),
):
    """Send a friend request to another user."""
    target_id = body.target_user_id.strip()
    if target_id == current_user.id:
        raise HTTPException(status_code=400, detail="Bạn không thể tự kết bạn với chính mình.")

    db = MongoDBManager.get_db()
    target_user = await db.users.find_one(_user_id_query(target_id), {"full_name": 1, "is_active": 1})
    if not target_user or not target_user.get("is_active", True):
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng tương ứng.")

    canonical_target_id = str(target_user["_id"])
    pair_key = _make_pair_key(current_user.id, canonical_target_id)
    now = datetime.utcnow()

    existing = await db.friendships.find_one({"pair_key": pair_key})
    if existing:
        st = existing.get("status")
        if st == "ACCEPTED":
            raise HTTPException(status_code=400, detail="Hai bạn đã là bạn bè rồi.")
        if st == "PENDING":
            if existing.get("requester_id") == canonical_target_id:
                # Auto-accept if the other person already sent a request!
                await db.friendships.update_one(
                    {"_id": existing["_id"]},
                    {"$set": {"status": "ACCEPTED", "updated_at": now}},
                )
                return {"message": "Hai bạn đã trở thành bạn bè!", "request_id": str(existing["_id"]), "status": "ACCEPTED"}
            raise HTTPException(status_code=400, detail="Bạn đã gửi lời mời kết bạn tới người này rồi.")
        # If previously REJECTED, allow re-sending
        await db.friendships.update_one(
            {"_id": existing["_id"]},
            {
                "$set": {
                    "requester_id": current_user.id,
                    "addressee_id": canonical_target_id,
                    "status": "PENDING",
                    "updated_at": now,
                }
            },
        )
        req_id = str(existing["_id"])
    else:
        res = await db.friendships.insert_one({
            "pair_key": pair_key,
            "requester_id": current_user.id,
            "addressee_id": canonical_target_id,
            "status": "PENDING",
            "created_at": now,
            "updated_at": now,
        })
        req_id = str(res.inserted_id)

    sender_name = current_user.full_name or current_user.email
    try:
        await create_user_notification(
            db=db,
            user_id=canonical_target_id,
            title=f"{sender_name} đã gửi lời mời kết bạn",
            message="Vào mục Tin nhắn & Bạn bè để chấp nhận và bắt đầu trò chuyện.",
            notification_type="community",
            link="/messages",
        )
    except Exception:
        pass

    return {"message": "Đã gửi lời mời kết bạn thành công.", "request_id": req_id, "status": "PENDING"}


@router.get("/friends/requests")
async def list_friend_requests(
    current_user: MongoUser = Depends(get_current_user),
):
    """List incoming and outgoing pending friend requests."""
    db = MongoDBManager.get_db()
    docs = await db.friendships.find({
        "status": "PENDING",
        "$or": [{"addressee_id": current_user.id}, {"requester_id": current_user.id}],
    }).sort("created_at", -1).to_list(length=100)

    incoming = []
    outgoing = []
    for d in docs:
        is_incoming = d["addressee_id"] == current_user.id
        other_id = d["requester_id"] if is_incoming else d["addressee_id"]
        other_user = await db.users.find_one(_user_id_query(other_id), {"full_name": 1, "email": 1, "avatar_url": 1, "role": 1})
        item = {
            "request_id": str(d["_id"]),
            "user_id": str(other_id),
            "full_name": (other_user.get("full_name") if other_user else None) or "Thành viên",
            "email": (other_user.get("email") if other_user else None) or "",
            "avatar_url": (other_user.get("avatar_url") if other_user else None) or "",
            "role": (other_user.get("role") if other_user else None) or "USER",
            "created_at": d.get("created_at"),
        }
        if is_incoming:
            incoming.append(item)
        else:
            outgoing.append(item)

    return {"incoming": incoming, "outgoing": outgoing}


@router.patch("/friends/requests/{request_id}")
async def respond_friend_request(
    request_id: str,
    body: FriendRequestAction,
    current_user: MongoUser = Depends(get_current_user),
):
    """Accept or reject an incoming friend request (only addressee can respond)."""
    db = MongoDBManager.get_db()
    req_doc = await db.friendships.find_one(_user_id_query(request_id))
    if not req_doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy lời mời kết bạn.")

    if str(req_doc.get("addressee_id")) != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền xử lý lời mời kết bạn này.")

    if req_doc.get("status") != "PENDING":
        raise HTTPException(status_code=400, detail="Lời mời kết bạn này đã được xử lý trước đó.")

    now = datetime.utcnow()
    new_status = "ACCEPTED" if body.action == "ACCEPT" else "REJECTED"
    await db.friendships.update_one(
        {"_id": req_doc["_id"]},
        {"$set": {"status": new_status, "updated_at": now}},
    )

    if new_status == "ACCEPTED":
        responder_name = current_user.full_name or current_user.email
        try:
            await create_user_notification(
                db=db,
                user_id=str(req_doc["requester_id"]),
                title=f"{responder_name} đã chấp nhận lời mời kết bạn",
                message="Hai bạn giờ đã có thể nhắn tin trực tiếp với nhau!",
                notification_type="community",
                link="/messages",
            )
        except Exception:
            pass

    return {"message": "Đã cập nhật lời mời kết bạn.", "status": new_status}


@router.get("/friends")
async def list_friends_with_chat_meta(
    current_user: MongoUser = Depends(get_current_user),
):
    """List accepted friends sorted by latest direct message (Messenger-style sidebar)."""
    db = MongoDBManager.get_db()
    rels = await db.friendships.find({
        "status": "ACCEPTED",
        "$or": [{"requester_id": current_user.id}, {"addressee_id": current_user.id}],
    }).to_list(length=200)

    friends = []
    for r in rels:
        friend_id = str(r["addressee_id"] if r["requester_id"] == current_user.id else r["requester_id"])
        pair_key = r["pair_key"]

        f_user = await db.users.find_one(_user_id_query(friend_id), {"full_name": 1, "email": 1, "avatar_url": 1, "role": 1})
        if not f_user:
            continue

        last_msg = await db.direct_messages.find_one({"pair_key": pair_key}, sort=[("created_at", -1)])
        unread = await db.direct_messages.count_documents({
            "pair_key": pair_key,
            "recipient_id": current_user.id,
            "is_read": False,
        })

        friends.append({
            "friend_id": friend_id,
            "pair_key": pair_key,
            "full_name": f_user.get("full_name") or "Thành viên",
            "email": f_user.get("email", ""),
            "avatar_url": f_user.get("avatar_url") or "",
            "role": f_user.get("role", "USER"),
            "last_message": last_msg.get("content") if last_msg else None,
            "last_message_at": last_msg.get("created_at") if last_msg else r.get("updated_at"),
            "unread_count": unread,
        })

    friends.sort(key=lambda f: f["last_message_at"] or datetime.min, reverse=True)
    return friends


@router.delete("/friends/{friend_user_id}")
async def unfriend_user(
    friend_user_id: str,
    current_user: MongoUser = Depends(get_current_user),
):
    """Remove an existing friendship."""
    db = MongoDBManager.get_db()
    pair_key = _make_pair_key(current_user.id, friend_user_id)
    res = await db.friendships.delete_one({"pair_key": pair_key})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Không tìm thấy quan hệ bạn bè.")
    return {"message": "Đã hủy kết bạn thành công."}


async def _ensure_are_friends(db: Any, uid1: str, uid2: str) -> str:
    pair_key = _make_pair_key(uid1, uid2)
    rel = await db.friendships.find_one({"pair_key": pair_key, "status": "ACCEPTED"})
    if not rel:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hai bạn cần kết bạn với nhau trước khi nhắn tin trực tiếp.",
        )
    return pair_key


@router.get("/messages/{friend_user_id}", response_model=List[DirectMessageOut])
async def get_direct_messages(
    friend_user_id: str,
    limit: int = Query(100, ge=1, le=200),
    current_user: MongoUser = Depends(get_current_user),
):
    """Get 1-on-1 direct messages between accepted friends and mark incoming messages read."""
    db = MongoDBManager.get_db()
    pair_key = await _ensure_are_friends(db, current_user.id, friend_user_id)

    await db.direct_messages.update_many(
        {"pair_key": pair_key, "recipient_id": current_user.id, "is_read": False},
        {"$set": {"is_read": True}},
    )

    docs = (
        await db.direct_messages.find({"pair_key": pair_key})
        .sort("created_at", 1)
        .limit(limit)
        .to_list(length=limit)
    )

    return [
        DirectMessageOut(
            id=str(d["_id"]),
            pair_key=pair_key,
            sender_id=str(d.get("sender_id", "")),
            recipient_id=str(d.get("recipient_id", "")),
            sender_name=d.get("sender_name", ""),
            content=d.get("content", ""),
            is_read=bool(d.get("is_read", False)),
            created_at=d.get("created_at") or datetime.utcnow(),
        )
        for d in docs
    ]


@router.post("/messages/{friend_user_id}", response_model=DirectMessageOut, status_code=status.HTTP_201_CREATED)
async def send_direct_message(
    friend_user_id: str,
    body: DirectMessageCreate,
    current_user: MongoUser = Depends(get_current_user),
):
    """Send a 1-on-1 direct message to an accepted friend."""
    clean_content = body.content.strip()
    if not clean_content:
        raise HTTPException(status_code=400, detail="Nội dung tin nhắn không được để trống.")

    db = MongoDBManager.get_db()
    pair_key = await _ensure_are_friends(db, current_user.id, friend_user_id)

    now = datetime.utcnow()
    sender_name = current_user.full_name or current_user.email
    doc = {
        "pair_key": pair_key,
        "sender_id": current_user.id,
        "recipient_id": str(friend_user_id),
        "sender_name": sender_name,
        "content": clean_content,
        "is_read": False,
        "created_at": now,
    }
    res = await db.direct_messages.insert_one(doc)

    try:
        await create_user_notification(
            db=db,
            user_id=str(friend_user_id),
            title=f"Tin nhắn mới từ {sender_name}",
            message=clean_content if len(clean_content) <= 80 else f"{clean_content[:77]}...",
            notification_type="community",
            link="/messages",
        )
    except Exception:
        pass

    return DirectMessageOut(
        id=str(res.inserted_id),
        pair_key=pair_key,
        sender_id=current_user.id,
        recipient_id=str(friend_user_id),
        sender_name=sender_name,
        content=clean_content,
        is_read=False,
        created_at=now,
    )
