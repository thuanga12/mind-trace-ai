from datetime import datetime
from typing import List, Optional
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, status, Query

from app.core.deps import get_current_user, MongoUser
from app.core.mongodb import MongoDBManager
from app.schemas.schemas import NotificationOut, NotificationListResponse, NotificationCreate

router = APIRouter(prefix="/notifications", tags=["Notifications"])


def _to_notification_out(doc: dict) -> NotificationOut:
    return NotificationOut(
        id=str(doc.get("_id", doc.get("id", ""))),
        user_id=str(doc.get("user_id", "")),
        title=doc.get("title", ""),
        message=doc.get("message", ""),
        notification_type=doc.get("notification_type", "info"),
        link=doc.get("link"),
        is_read=bool(doc.get("is_read", False)),
        created_at=doc.get("created_at") or datetime.utcnow(),
    )


async def create_user_notification(
    db,
    user_id: str,
    title: str,
    message: str,
    notification_type: str = "info",
    link: Optional[str] = None,
) -> dict:
    """Helper function to create a notification for a user."""
    doc = {
        "user_id": user_id,
        "title": title,
        "message": message,
        "notification_type": notification_type,
        "link": link,
        "is_read": False,
        "created_at": datetime.utcnow(),
    }
    result = await db.notifications.insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc


@router.get("", response_model=NotificationListResponse)
async def get_notifications(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    current_user: MongoUser = Depends(get_current_user),
):
    """Retrieve notifications for the authenticated user.
    If the user has no notifications yet, initialize default welcome & wellness notifications.
    """
    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    query = {"user_id": current_user.id}
    total = await mongo_db.notifications.count_documents(query)

    # Auto-seed initial welcome notifications if user has zero notifications
    if total == 0:
        initial_notifications = [
            {
                "user_id": current_user.id,
                "title": "Nhắc nhở theo dõi cảm xúc",
                "message": "Bạn chưa ghi nhận tâm trạng hôm nay. Hãy dành 1 phút để lắng nghe bản thân!",
                "notification_type": "reminder",
                "link": "/journal",
                "is_read": False,
                "created_at": datetime.utcnow(),
            },
            {
                "user_id": current_user.id,
                "title": "Lịch tư vấn sắp tới",
                "message": "Bạn có thể tham khảo danh sách các chuyên gia tâm lý và đặt lịch hẹn bất cứ lúc nào.",
                "notification_type": "appointment",
                "link": "/experts",
                "is_read": False,
                "created_at": datetime.utcnow(),
            },
            {
                "user_id": current_user.id,
                "title": "Thông điệp tích cực hôm nay",
                "message": "Hãy đối xử dịu dàng với chính mình, bạn đã làm rất tốt ngày hôm nay.",
                "notification_type": "positive_quote",
                "link": "/companion",
                "is_read": False,
                "created_at": datetime.utcnow(),
            },
        ]
        await mongo_db.notifications.insert_many(initial_notifications)
        total = len(initial_notifications)

    cursor = mongo_db.notifications.find(query).sort("created_at", -1).skip(skip).limit(limit)
    docs = await cursor.to_list(length=limit)

    unread_count = await mongo_db.notifications.count_documents({"user_id": current_user.id, "is_read": False})

    return NotificationListResponse(
        items=[_to_notification_out(d) for d in docs],
        unread_count=unread_count,
        total=total,
    )


@router.patch("/{notification_id}/read")
async def mark_notification_as_read(
    notification_id: str,
    current_user: MongoUser = Depends(get_current_user),
):
    """Mark a single notification as read."""
    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    try:
        oid = ObjectId(notification_id)
        query = {"_id": oid, "user_id": current_user.id}
    except bson_errors.InvalidId:
        query = {"_id": notification_id, "user_id": current_user.id}

    result = await mongo_db.notifications.update_one(query, {"$set": {"is_read": True}})
    if result.matched_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy thông báo.")

    return {"message": "Đã đánh dấu thông báo là đã đọc."}


@router.post("/read-all")
async def mark_all_notifications_as_read(
    current_user: MongoUser = Depends(get_current_user),
):
    """Mark all notifications of the authenticated user as read."""
    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    await mongo_db.notifications.update_many(
        {"user_id": current_user.id, "is_read": False},
        {"$set": {"is_read": True}},
    )

    return {"message": "Đã đánh dấu tất cả thông báo là đã đọc."}


@router.delete("/{notification_id}")
async def delete_notification(
    notification_id: str,
    current_user: MongoUser = Depends(get_current_user),
):
    """Delete a notification."""
    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    try:
        oid = ObjectId(notification_id)
        query = {"_id": oid, "user_id": current_user.id}
    except bson_errors.InvalidId:
        query = {"_id": notification_id, "user_id": current_user.id}

    result = await mongo_db.notifications.delete_one(query)
    if result.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy thông báo.")

    return {"message": "Đã xóa thông báo thành công."}
