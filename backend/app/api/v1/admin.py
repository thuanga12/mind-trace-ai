from datetime import datetime, timedelta
import re
from typing import List, Optional
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, status, Query, Request

from app.core.deps import require_admin, require_moderator_or_admin, MongoUser
from app.core.mongodb import MongoDBManager
from app.services.audit_service import record_audit_log
from app.services.image_service import CloudinaryImageService
from app.api.v1.notifications import create_user_notification
from app.schemas.schemas import (
    AdminDashboardStatsOut,
    AdminUserOut,
    AdminUserListResponse,
    AdminUserStatusUpdate,
    AdminUserRoleUpdate,
    AdminReportOut,
    AdminModerationAction,
    AdminAuditLogOut,
    CommunityModerationDecision,
    AdminProviderModerationIn,
    ProviderReportResolveIn,
    ProfessionalAppointmentStatusUpdate,
    ProfessionalScheduleSlotCreate,
    ProfessionalScheduleSlotDelete,
)

router = APIRouter(prefix="/admin", tags=["Admin Portal"])


def _extract_id(doc: dict) -> str:
    return str(doc.get("_id", doc.get("id", "")))


def _to_admin_user_out(doc: dict) -> AdminUserOut:
    return AdminUserOut(
        id=_extract_id(doc),
        email=doc.get("email", ""),
        full_name=doc.get("full_name", ""),
        role=doc.get("role", "USER"),
        is_active=bool(doc.get("is_active", True)),
        is_verified=bool(doc.get("is_verified", False)),
        is_vip=bool(doc.get("is_vip", False)),
        vip_status=doc.get("vip_status", "free"),
        vip_expires_at=doc.get("vip_expires_at"),
        created_at=doc.get("created_at"),
        updated_at=doc.get("updated_at"),
    )


def _get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


# ============================================================
# 1. DASHBOARD OVERVIEW & STATS
# ============================================================

@router.get("/dashboard/stats", response_model=AdminDashboardStatsOut)
async def get_dashboard_stats(
    current_admin: MongoUser = Depends(require_admin),
):
    """Aggregate high-level platform metrics from MongoDB Atlas."""
    mongo_db = MongoDBManager.get_db()

    now = datetime.utcnow()
    start_of_today = datetime(now.year, now.month, now.day)
    start_of_week = now - timedelta(days=7)

    total_users = await mongo_db.users.count_documents({})
    new_users_today = await mongo_db.users.count_documents({"created_at": {"$gte": start_of_today}})
    new_users_this_week = await mongo_db.users.count_documents({"created_at": {"$gte": start_of_week}})

    completed_screenings = await mongo_db.screening_results.count_documents({})
    total_appointments = await mongo_db.appointments.count_documents({})
    pending_reports = await mongo_db.community_reports.count_documents({"status": "pending"})
    active_vip_users = await mongo_db.users.count_documents({"is_vip": True})
    total_community_posts = await mongo_db.community_posts.count_documents({})

    return AdminDashboardStatsOut(
        total_users=total_users,
        new_users_today=new_users_today,
        new_users_this_week=new_users_this_week,
        completed_screenings=completed_screenings,
        total_appointments=total_appointments,
        pending_reports=pending_reports,
        active_vip_users=active_vip_users,
        total_community_posts=total_community_posts,
    )


# ============================================================
# 2. USER MANAGEMENT
# ============================================================

@router.get("/users", response_model=AdminUserListResponse)
async def list_users(
    search: Optional[str] = None,
    role: Optional[str] = None,
    status: Optional[str] = None,  # "active", "locked"
    is_vip: Optional[bool] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    current_admin: MongoUser = Depends(require_admin),
):
    """List users with search, role and status filters. Excludes all private notes and password hashes."""
    mongo_db = MongoDBManager.get_db()

    query = {}
    if search and search.strip():
        safe_regex = re.escape(search.strip())
        query["$or"] = [
            {"email": {"$regex": safe_regex, "$options": "i"}},
            {"full_name": {"$regex": safe_regex, "$options": "i"}},
        ]
    if role and role.strip() and role != "ALL":
        query["role"] = role.strip().upper()
    if status == "active":
        query["is_active"] = True
    elif status == "locked":
        query["is_active"] = False
    if is_vip is not None:
        query["is_vip"] = is_vip

    total = await mongo_db.users.count_documents(query)
    skip = (page - 1) * limit

    cursor = mongo_db.users.find(query).sort("created_at", -1).skip(skip).limit(limit)
    docs = await cursor.to_list(length=limit)

    return AdminUserListResponse(
        items=[_to_admin_user_out(d) for d in docs],
        total=total,
        page=page,
        limit=limit,
    )


@router.get("/users/{user_id}")
async def get_user_details(
    user_id: str,
    current_admin: MongoUser = Depends(require_admin),
):
    """View minimal administrative profile of a specific user with high-level activity counts."""
    mongo_db = MongoDBManager.get_db()

    query_conditions = []
    try:
        query_conditions.append({"_id": ObjectId(user_id)})
    except bson_errors.InvalidId:
        pass
    query_conditions.append({"_id": user_id})

    user_doc = await mongo_db.users.find_one({"$or": query_conditions})
    if not user_doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng.")

    raw_id = str(user_doc["_id"])

    # High-level aggregate counts (no sensitive personal contents)
    checkins_count = await mongo_db.emotion_checkins.count_documents({"user_id": raw_id})
    screenings_count = await mongo_db.screening_results.count_documents({"user_id": raw_id})
    appointments_count = await mongo_db.appointments.count_documents({"user_id": raw_id})
    journals_count = await mongo_db.journals.count_documents({"user_id": raw_id})

    return {
        "user": _to_admin_user_out(user_doc),
        "activity_summary": {
            "checkins_count": checkins_count,
            "screenings_count": screenings_count,
            "appointments_count": appointments_count,
            "journals_count": journals_count,
        },
    }


@router.patch("/users/{user_id}/status")
async def update_user_status(
    user_id: str,
    body: AdminUserStatusUpdate,
    request: Request,
    current_admin: MongoUser = Depends(require_admin),
):
    """Lock or unlock a user account. Cannot self-lock or lock the last active Admin."""
    mongo_db = MongoDBManager.get_db()

    query_conditions = []
    try:
        query_conditions.append({"_id": ObjectId(user_id)})
    except bson_errors.InvalidId:
        pass
    query_conditions.append({"_id": user_id})

    target_user = await mongo_db.users.find_one({"$or": query_conditions})
    if not target_user:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng.")

    raw_id = str(target_user["_id"])

    # Guard 1: Cannot self-lock
    if raw_id == current_admin.id:
        raise HTTPException(status_code=400, detail="Bạn không thể tự khóa tài khoản của chính mình.")

    # Guard 2: If locking an ADMIN, ensure not the last active Admin
    if target_user.get("role") == "ADMIN" and not body.is_active:
        active_admins = await mongo_db.users.count_documents({"role": "ADMIN", "is_active": True})
        if active_admins <= 1:
            raise HTTPException(
                status_code=400,
                detail="Không thể khóa tài khoản Quản trị viên (ADMIN) đang hoạt động duy nhất của hệ thống.",
            )

    now = datetime.utcnow()
    await mongo_db.users.update_one(
        {"_id": target_user["_id"]},
        {"$set": {"is_active": body.is_active, "updated_at": now}},
    )

    action = "UNLOCK_USER" if body.is_active else "LOCK_USER"
    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action=action,
        target_type="user",
        target_id=raw_id,
        reason=body.reason,
        metadata={"user_email": target_user.get("email"), "new_status": body.is_active},
        ip_address=_get_client_ip(request),
    )

    return {
        "message": f"Tài khoản đã được {'mở khóa' if body.is_active else 'khóa'} thành công.",
        "user_id": raw_id,
        "is_active": body.is_active,
    }


@router.patch("/users/{user_id}/role")
async def update_user_role(
    user_id: str,
    body: AdminUserRoleUpdate,
    request: Request,
    current_admin: MongoUser = Depends(require_admin),
):
    """Change user role. Enforces that the last active Admin cannot be demoted."""
    mongo_db = MongoDBManager.get_db()

    query_conditions = []
    try:
        query_conditions.append({"_id": ObjectId(user_id)})
    except bson_errors.InvalidId:
        pass
    query_conditions.append({"_id": user_id})

    target_user = await mongo_db.users.find_one({"$or": query_conditions})
    if not target_user:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng.")

    raw_id = str(target_user["_id"])
    previous_role = target_user.get("role", "USER")

    # Guard: Demoting an ADMIN
    if previous_role == "ADMIN" and body.role != "ADMIN":
        active_admins = await mongo_db.users.count_documents({"role": "ADMIN", "is_active": True})
        if active_admins <= 1:
            raise HTTPException(
                status_code=400,
                detail="Không thể hạ quyền Quản trị viên (ADMIN) cuối cùng của hệ thống.",
            )

    now = datetime.utcnow()
    await mongo_db.users.update_one(
        {"_id": target_user["_id"]},
        {"$set": {"role": body.role, "updated_at": now}},
    )

    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action="CHANGE_USER_ROLE",
        target_type="user",
        target_id=raw_id,
        reason=body.reason,
        metadata={
            "user_email": target_user.get("email"),
            "previous_role": previous_role,
            "new_role": body.role,
        },
        ip_address=_get_client_ip(request),
    )

    return {
        "message": f"Đã thay đổi vai trò của người dùng thành {body.role}.",
        "user_id": raw_id,
        "role": body.role,
    }


# ============================================================
# 3. COMMUNITY MODERATION
# ============================================================

@router.get("/moderation/reports", response_model=List[AdminReportOut])
async def list_reports(
    status: Optional[str] = None,  # "pending", "reviewed", "dismissed", "hidden"
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    current_admin: MongoUser = Depends(require_admin),
):
    """Retrieve community post reports with post metadata snippet."""
    mongo_db = MongoDBManager.get_db()

    query = {}
    if status and status.strip() and status != "ALL":
        query["status"] = status.strip()

    cursor = mongo_db.community_reports.find(query).sort("created_at", -1).skip(skip).limit(limit)
    report_docs = await cursor.to_list(length=limit)

    reports_out = []
    for r in report_docs:
        post_id = r.get("post_id", "")
        post_title = None
        post_content = None
        post_author_name = None
        post_is_hidden = False

        if post_id:
            try:
                p_doc = await mongo_db.community_posts.find_one({"_id": ObjectId(post_id)})
            except Exception:
                p_doc = await mongo_db.community_posts.find_one({"_id": post_id})

            if p_doc:
                post_title = p_doc.get("title", "")
                post_content = p_doc.get("content", "")
                post_author_name = p_doc.get("author_name") or p_doc.get("author_email", "Ẩn danh")
                post_is_hidden = bool(p_doc.get("is_hidden", False))

        reports_out.append(
            AdminReportOut(
                id=_extract_id(r),
                post_id=post_id,
                reporter_id=str(r.get("reporter_id", "")),
                reporter_email=r.get("reporter_email"),
                reason=r.get("reason", ""),
                status=r.get("status", "pending"),
                notes=r.get("notes"),
                created_at=r.get("created_at") or datetime.utcnow(),
                post_title=post_title,
                post_content=post_content,
                post_author_name=post_author_name,
                post_is_hidden=post_is_hidden,
            )
        )

    return reports_out


@router.post("/moderation/reports/{report_id}/action")
async def handle_report_action(
    report_id: str,
    action_in: AdminModerationAction,
    request: Request,
    current_admin: MongoUser = Depends(require_admin),
):
    """Action on a community report: hide offending post or dismiss report."""
    mongo_db = MongoDBManager.get_db()

    try:
        report_oid = ObjectId(report_id)
        report_doc = await mongo_db.community_reports.find_one({"_id": report_oid})
    except Exception:
        report_doc = await mongo_db.community_reports.find_one({"_id": report_id})

    if not report_doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy báo cáo.")

    post_id = report_doc.get("post_id", "")
    now = datetime.utcnow()

    if action_in.action == "hide_post":
        # Hide target post
        try:
            p_query = {"_id": ObjectId(post_id)}
        except Exception:
            p_query = {"_id": post_id}

        await mongo_db.community_posts.update_one(
            p_query,
            {"$set": {"is_hidden": True, "hidden_at": now, "hidden_by": current_admin.id}},
        )
        await mongo_db.community_reports.update_one(
            {"_id": report_doc["_id"]},
            {
                "$set": {
                    "status": "hidden",
                    "action_taken": "hide_post",
                    "action_reason": action_in.reason,
                    "moderator_id": current_admin.id,
                    "updated_at": now,
                }
            },
        )
        action_name = "MODERATE_POST_HIDE"

    elif action_in.action == "unhide_post":
        try:
            p_query = {"_id": ObjectId(post_id)}
        except Exception:
            p_query = {"_id": post_id}

        await mongo_db.community_posts.update_one(
            p_query,
            {"$set": {"is_hidden": False, "unhidden_at": now, "unhidden_by": current_admin.id}},
        )
        await mongo_db.community_reports.update_one(
            {"_id": report_doc["_id"]},
            {
                "$set": {
                    "status": "reviewed",
                    "action_taken": "unhide_post",
                    "action_reason": action_in.reason,
                    "moderator_id": current_admin.id,
                    "updated_at": now,
                }
            },
        )
        action_name = "MODERATE_POST_UNHIDE"

    else:  # dismiss
        await mongo_db.community_reports.update_one(
            {"_id": report_doc["_id"]},
            {
                "$set": {
                    "status": "dismissed",
                    "action_taken": "dismiss",
                    "action_reason": action_in.reason,
                    "moderator_id": current_admin.id,
                    "updated_at": now,
                }
            },
        )
        action_name = "MODERATE_REPORT_DISMISS"

    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action=action_name,
        target_type="community_post",
        target_id=str(post_id),
        reason=action_in.reason,
        metadata={"report_id": str(report_id), "action": action_in.action},
        ip_address=_get_client_ip(request),
    )

    return {"message": "Đã xử lý báo cáo thành công.", "action": action_in.action}


@router.get("/moderation/posts")
async def list_community_posts_for_admin(
    is_hidden: Optional[bool] = None,
    post_status: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(30, ge=1, le=100),
    current_mod: MongoUser = Depends(require_moderator_or_admin),
):
    """List community posts with moderation status (PENDING/APPROVED/REJECTED), images, and review history."""
    mongo_db = MongoDBManager.get_db()

    query = {}
    if is_hidden is not None:
        query["is_hidden"] = is_hidden
    if post_status and post_status.strip().upper() in ["PENDING", "APPROVED", "REJECTED"]:
        query["status"] = post_status.strip().upper()
    if search and search.strip():
        safe_regex = re.escape(search.strip())
        query["$or"] = [
            {"title": {"$regex": safe_regex, "$options": "i"}},
            {"content": {"$regex": safe_regex, "$options": "i"}},
        ]

    total = await mongo_db.community_posts.count_documents(query)
    cursor = mongo_db.community_posts.find(query).sort("created_at", -1).skip(skip).limit(limit)
    docs = await cursor.to_list(length=limit)

    items = []
    for d in docs:
        p_status = str(d.get("status") or "APPROVED").upper()
        images_out = []
        for img in d.get("images") or []:
            pid = img.get("public_id")
            if not pid:
                continue
            delivery_type = img.get("delivery_type", "authenticated")
            try:
                url = (
                    CloudinaryImageService.generate_public_url(pid, version=img.get("version"))
                    if (p_status == "APPROVED" and delivery_type == "upload")
                    else CloudinaryImageService.generate_signed_url(pid, version=img.get("version"))
                )
            except HTTPException:
                url = img.get("url", "")
            images_out.append({
                "public_id": pid,
                "url": url,
                "width": img.get("width"),
                "height": img.get("height"),
                "format": img.get("format"),
                "bytes": img.get("bytes"),
                "delivery_type": delivery_type,
            })

        items.append({
            "id": _extract_id(d),
            "title": d.get("title", ""),
            "content": d.get("content", ""),
            "author_id": str(d.get("author_id", "")),
            "author_name": d.get("author_name") or "Thành viên Ẩn danh",
            "is_anonymous": bool(d.get("is_anonymous", False)),
            "tags": d.get("tags") or [],
            "images": images_out,
            "status": p_status,
            "rejection_reason": d.get("rejection_reason"),
            "reviewed_by": d.get("reviewed_by"),
            "reviewed_at": d.get("reviewed_at"),
            "category": d.get("category", "Tâm sự"),
            "likes_count": d.get("likes_count", 0),
            "comments_count": d.get("comments_count", 0),
            "reports_count": d.get("reports_count", 0),
            "is_hidden": bool(d.get("is_hidden", False)),
            "created_at": d.get("created_at"),
        })

    return {"items": items, "total": total}


@router.patch("/moderation/posts/{post_id}/review")
async def review_community_post(
    post_id: str,
    decision: CommunityModerationDecision,
    request: Request,
    current_mod: MongoUser = Depends(require_moderator_or_admin),
):
    """
    Approve or Reject a community post (Admin/Moderator only).
    - APPROVE: promotes pending authenticated images to public CDN, sets status=APPROVED, notifies author.
    - REJECT: requires reason, keeps images private, sets status=REJECTED, notifies author with reason.
    Always records reviewed_by, reviewed_at, and an audit log entry.
    """
    mongo_db = MongoDBManager.get_db()

    try:
        p_query = {"_id": ObjectId(post_id)}
    except Exception:
        p_query = {"_id": post_id}

    post = await mongo_db.community_posts.find_one(p_query)
    if not post:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết cần kiểm duyệt.")

    now = datetime.utcnow()
    author_id = str(post.get("author_id", ""))
    post_title = post.get("title", "")

    if decision.action == "REJECT":
        if not decision.reason or not decision.reason.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Vui lòng nhập lý do khi từ chối bài viết.",
            )
        clean_reason = decision.reason.strip()
        await mongo_db.community_posts.update_one(
            p_query,
            {
                "$set": {
                    "status": "REJECTED",
                    "rejection_reason": clean_reason,
                    "reviewed_by": current_mod.email,
                    "reviewed_by_id": current_mod.id,
                    "reviewed_at": now,
                    "updated_at": now,
                }
            },
        )
        await record_audit_log(
            db=mongo_db,
            admin_id=current_mod.id,
            admin_email=current_mod.email,
            action="REJECT_COMMUNITY_POST",
            target_type="community_post",
            target_id=str(post["_id"]),
            reason=clean_reason,
            metadata={"previous_status": post.get("status", "PENDING"), "new_status": "REJECTED"},
            ip_address=_get_client_ip(request),
        )
        if author_id:
            try:
                await create_user_notification(
                    db=mongo_db,
                    user_id=author_id,
                    title="Bài viết của bạn chưa được duyệt.",
                    message=f"Bài viết \"{post_title}\" chưa được duyệt. Lý do: {clean_reason}",
                    notification_type="community",
                    link="/community",
                )
            except Exception:
                pass

        return {
            "message": "Đã từ chối bài viết và gửi thông báo kèm lý do tới tác giả.",
            "post_id": str(post["_id"]),
            "status": "REJECTED",
            "rejection_reason": clean_reason,
            "reviewed_by": current_mod.email,
            "reviewed_at": now.isoformat(),
        }

    # APPROVE flow: promote any pending authenticated images to optimized public assets
    promoted_images = []
    for img in post.get("images") or []:
        if img.get("delivery_type") == "authenticated":
            promoted = CloudinaryImageService.promote_to_public(img)
            promoted_images.append(promoted)
            await mongo_db.community_media_uploads.update_one(
                {"public_id": img["public_id"]},
                {
                    "$set": {
                        "public_id": promoted["public_id"],
                        "version": promoted.get("version"),
                        "delivery_type": "upload",
                        "updated_at": now,
                    }
                },
            )
        else:
            promoted_images.append(img)

    await mongo_db.community_posts.update_one(
        p_query,
        {
            "$set": {
                "status": "APPROVED",
                "images": promoted_images,
                "rejection_reason": None,
                "is_hidden": False,
                "is_flagged": False,
                "reviewed_by": current_mod.email,
                "reviewed_by_id": current_mod.id,
                "reviewed_at": now,
                "updated_at": now,
            }
        },
    )

    await record_audit_log(
        db=mongo_db,
        admin_id=current_mod.id,
        admin_email=current_mod.email,
        action="APPROVE_COMMUNITY_POST",
        target_type="community_post",
        target_id=str(post["_id"]),
        reason=(decision.reason or "Bài viết đạt tiêu chuẩn cộng đồng").strip(),
        metadata={
            "previous_status": post.get("status", "PENDING"),
            "new_status": "APPROVED",
            "images_count": len(promoted_images),
        },
        ip_address=_get_client_ip(request),
    )

    if author_id:
        try:
            await create_user_notification(
                db=mongo_db,
                user_id=author_id,
                title="Bài viết của bạn đã được phê duyệt và xuất hiện trên cộng đồng.",
                message=f"Bài viết \"{post_title}\" đã được ban kiểm duyệt phê duyệt và hiển thị công khai trên bảng tin cộng đồng.",
                notification_type="community",
                link="/community",
            )
        except Exception:
            pass

    return {
        "message": "Đã phê duyệt bài viết thành công.",
        "post_id": str(post["_id"]),
        "status": "APPROVED",
        "images_count": len(promoted_images),
        "reviewed_by": current_mod.email,
        "reviewed_at": now.isoformat(),
    }


@router.patch("/moderation/posts/{post_id}/visibility")
async def toggle_post_visibility(
    post_id: str,
    action_in: AdminModerationAction,
    request: Request,
    current_admin: MongoUser = Depends(require_admin),
):
    """Hide or unhide a community post directly."""
    mongo_db = MongoDBManager.get_db()

    try:
        p_query = {"_id": ObjectId(post_id)}
    except Exception:
        p_query = {"_id": post_id}

    post = await mongo_db.community_posts.find_one(p_query)
    if not post:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết.")

    now = datetime.utcnow()
    is_hidden = (action_in.action == "hide_post")

    await mongo_db.community_posts.update_one(
        p_query,
        {"$set": {"is_hidden": is_hidden, "moderated_at": now, "moderated_by": current_admin.id}},
    )

    action_name = "MODERATE_POST_HIDE" if is_hidden else "MODERATE_POST_UNHIDE"
    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action=action_name,
        target_type="community_post",
        target_id=str(post_id),
        reason=action_in.reason,
        metadata={"is_hidden": is_hidden},
        ip_address=_get_client_ip(request),
    )

    return {"message": f"Bài viết đã được {'ẩn' if is_hidden else 'bỏ ẩn'} thành công."}


# ============================================================
# 4. AUDIT LOGS
# ============================================================

@router.get("/audit-logs", response_model=List[AdminAuditLogOut])
async def list_audit_logs(
    action: Optional[str] = None,
    admin_email: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    current_admin: MongoUser = Depends(require_admin),
):
    """Query administrative audit log history for security oversight."""
    mongo_db = MongoDBManager.get_db()

    query = {}
    if action and action.strip() and action != "ALL":
        query["action"] = action.strip()
    if admin_email and admin_email.strip():
        query["admin_email"] = admin_email.strip().lower()

    cursor = mongo_db.audit_logs.find(query).sort("created_at", -1).skip(skip).limit(limit)
    docs = await cursor.to_list(length=limit)

    return [
        AdminAuditLogOut(
            id=_extract_id(d),
            admin_id=str(d.get("admin_id", "")),
            admin_email=d.get("admin_email", ""),
            action=d.get("action", ""),
            target_type=d.get("target_type", ""),
            target_id=str(d.get("target_id", "")),
            reason=d.get("reason"),
            metadata=d.get("metadata"),
            ip_address=d.get("ip_address"),
            created_at=d.get("created_at") or datetime.utcnow(),
        )
        for d in docs
    ]


# ============================================================
# 5. PROFESSIONALS & APPOINTMENTS OVERSIGHT
# ============================================================

@router.get("/professionals")
async def list_professionals_admin(
    provider_type: Optional[str] = None,
    moderation_status: Optional[str] = None,
    current_admin: MongoUser = Depends(require_admin),
):
    """Retrieve all Tarot & Numerology service providers (and historical records) for Admin oversight."""
    mongo_db = MongoDBManager.get_db()
    cursor = mongo_db.professionals.find({}).sort("id", 1)
    docs = await cursor.to_list(length=200)

    out = []
    for d in docs:
        ptype = d.get("provider_type") or "BOTH"
        mstatus = d.get("moderation_status") or ("approved" if d.get("is_verified") else "pending")
        if provider_type and provider_type.upper() != "ALL" and ptype.upper() != provider_type.upper():
            continue
        if moderation_status and moderation_status.lower() != "all" and mstatus.lower() != moderation_status.lower():
            continue
        out.append(
            {
                "id": d.get("id") or _extract_id(d),
                "user_id": d.get("user_id"),
                "full_name": d.get("full_name"),
                "title": d.get("title"),
                "provider_type": ptype,
                "specialty": d.get("specialty") or (d.get("specializations", ["Tarot & Thần số học"])[0] if d.get("specializations") else "Tarot & Thần số học"),
                "specializations": d.get("specializations") or [],
                "bio": d.get("bio") or "",
                "consultation_fee": d.get("consultation_fee") or d.get("hourly_rate"),
                "hourly_rate": d.get("hourly_rate") or "",
                "session_duration_minutes": int(d.get("session_duration_minutes") or 45),
                "experience_years": d.get("experience_years", 0),
                "rating": d.get("rating", 5.0),
                "is_verified": bool(d.get("is_verified", False)),
                "moderation_status": mstatus,
                "moderation_reason": d.get("moderation_reason"),
                "is_hidden": bool(d.get("is_hidden", False)),
                "is_demonstration_data": bool(d.get("is_demonstration_data", False)),
            }
        )
    return out


@router.patch("/professionals/{pro_id}/verify")
async def verify_professional_admin(
    pro_id: str,
    is_verified: bool = Query(...),
    reason: str = Query("Admin xét duyệt hồ sơ người cung cấp dịch vụ"),
    request: Request = None,
    current_admin: MongoUser = Depends(require_admin),
):
    """Admin approves or revokes verification for a provider account."""
    mongo_db = MongoDBManager.get_db()
    pro = await mongo_db.professionals.find_one({"$or": [{"id": pro_id}, {"user_id": pro_id}]})
    if not pro:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ người cung cấp dịch vụ.")

    now = datetime.utcnow()
    mod_status = "approved" if is_verified else "rejected"
    await mongo_db.professionals.update_one(
        {"_id": pro["_id"]},
        {
            "$set": {
                "is_verified": is_verified,
                "moderation_status": mod_status,
                "moderation_reason": reason,
                "is_hidden": False if is_verified else bool(pro.get("is_hidden", False)),
                "updated_at": now,
            }
        },
    )

    user_id = pro.get("user_id")
    if user_id:
        uid_conds = [{"_id": str(user_id)}]
        if ObjectId.is_valid(str(user_id)):
            uid_conds.append({"_id": ObjectId(str(user_id))})
        await mongo_db.users.update_one(
            {"$or": uid_conds},
            {"$set": {"is_verified": is_verified, "updated_at": now}},
        )

    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action="VERIFY_PROFESSIONAL" if is_verified else "UNVERIFY_PROFESSIONAL",
        target_type="professional",
        target_id=str(pro.get("id") or _extract_id(pro)),
        reason=reason,
        metadata={"is_verified": is_verified, "moderation_status": mod_status, "pro_name": pro.get("full_name")},
        ip_address=_get_client_ip(request) if request else None,
    )

    return {
        "message": f"Đã {'phê duyệt' if is_verified else 'từ chối / thu hồi duyệt'} hồ sơ thành công.",
        "is_verified": is_verified,
        "moderation_status": mod_status,
    }


@router.patch("/professionals/{pro_id}/moderation")
async def moderate_professional_admin(
    pro_id: str,
    body: AdminProviderModerationIn,
    request: Request = None,
    current_admin: MongoUser = Depends(require_admin),
):
    """Admin approves, rejects, hides violating provider profiles, or updates provider_type."""
    mongo_db = MongoDBManager.get_db()
    pro = await mongo_db.professionals.find_one({"$or": [{"id": pro_id}, {"user_id": pro_id}, {"_id": pro_id}]})
    if not pro:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ người cung cấp dịch vụ.")

    now = datetime.utcnow()
    is_verified = body.moderation_status == "approved"
    is_hidden = body.moderation_status == "hidden"

    updates = {
        "moderation_status": body.moderation_status,
        "moderation_reason": body.reason.strip() if body.reason else None,
        "is_verified": is_verified,
        "is_hidden": is_hidden,
        "updated_at": now,
    }
    if body.provider_type is not None:
        updates["provider_type"] = body.provider_type

    await mongo_db.professionals.update_one({"_id": pro["_id"]}, {"$set": updates})

    user_id = pro.get("user_id")
    if user_id:
        uid_conds = [{"_id": str(user_id)}]
        if ObjectId.is_valid(str(user_id)):
            uid_conds.append({"_id": ObjectId(str(user_id))})
        await mongo_db.users.update_one(
            {"$or": uid_conds},
            {"$set": {"is_verified": is_verified, "updated_at": now}},
        )

    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action=f"MODERATE_PROVIDER_{body.moderation_status.upper()}",
        target_type="professional",
        target_id=str(pro.get("id") or _extract_id(pro)),
        reason=body.reason or f"Cập nhật trạng thái kiểm duyệt: {body.moderation_status}",
        metadata={
            "moderation_status": body.moderation_status,
            "is_hidden": is_hidden,
            "provider_type": updates.get("provider_type", pro.get("provider_type")),
            "pro_name": pro.get("full_name"),
        },
        ip_address=_get_client_ip(request) if request else None,
    )

    return {
        "message": f"Đã cập nhật trạng thái hồ sơ sang '{body.moderation_status}'.",
        "id": str(pro.get("id") or _extract_id(pro)),
        "moderation_status": body.moderation_status,
        "is_verified": is_verified,
        "is_hidden": is_hidden,
        "provider_type": updates.get("provider_type", pro.get("provider_type") or "BOTH"),
    }


@router.get("/provider-reports")
async def list_provider_reports_admin(
    status: Optional[str] = None,
    current_admin: MongoUser = Depends(require_admin),
):
    """List violation reports submitted against Tarot & Numerology providers."""
    mongo_db = MongoDBManager.get_db()
    query = {}
    if status and status.strip() and status.lower() != "all":
        query["status"] = status.strip().lower()

    docs = await mongo_db.provider_reports.find(query).sort("created_at", -1).to_list(length=200)
    pros = await mongo_db.professionals.find({}).to_list(length=200)
    pro_map = {str(p.get("id") or _extract_id(p)): p for p in pros}

    items = []
    for d in docs:
        pid = str(d.get("provider_id") or "")
        pro = pro_map.get(pid)
        items.append(
            {
                "id": _extract_id(d),
                "provider_id": pid,
                "provider_name": pro.get("full_name") if pro else pid,
                "provider_type": pro.get("provider_type", "BOTH") if pro else "BOTH",
                "provider_moderation_status": pro.get("moderation_status", "pending") if pro else "unknown",
                "reporter_user_id": d.get("reporter_user_id"),
                "reason_code": d.get("reason_code", "other"),
                "description": d.get("description", ""),
                "status": d.get("status", "pending"),
                "admin_note": d.get("admin_note"),
                "resolved_by": d.get("resolved_by"),
                "resolved_at": d.get("resolved_at"),
                "created_at": d.get("created_at"),
            }
        )
    return {"items": items, "total": len(items)}


@router.patch("/provider-reports/{report_id}")
async def resolve_provider_report_admin(
    report_id: str,
    body: ProviderReportResolveIn,
    request: Request = None,
    current_admin: MongoUser = Depends(require_admin),
):
    """Resolve a provider violation report and optionally hide the violating provider profile."""
    mongo_db = MongoDBManager.get_db()
    report = await mongo_db.provider_reports.find_one({"$or": [{"_id": report_id}, {"id": report_id}]})
    if not report:
        raise HTTPException(status_code=404, detail="Không tìm thấy báo cáo vi phạm.")

    now = datetime.utcnow()
    await mongo_db.provider_reports.update_one(
        {"_id": report["_id"]},
        {
            "$set": {
                "status": body.status,
                "admin_note": body.admin_note.strip() if body.admin_note else None,
                "resolved_by": current_admin.id,
                "resolved_at": now,
                "updated_at": now,
            }
        },
    )

    hidden_applied = False
    if body.hide_provider and report.get("provider_id"):
        pro = await mongo_db.professionals.find_one({"$or": [{"id": report["provider_id"]}, {"_id": report["provider_id"]}]})
        if pro:
            await mongo_db.professionals.update_one(
                {"_id": pro["_id"]},
                {
                    "$set": {
                        "moderation_status": "hidden",
                        "is_hidden": True,
                        "is_verified": False,
                        "moderation_reason": body.admin_note or "Ẩn hồ sơ do vi phạm chính sách dịch vụ",
                        "updated_at": now,
                    }
                },
            )
            if pro.get("user_id"):
                uid_conds = [{"_id": str(pro["user_id"])}]
                if ObjectId.is_valid(str(pro["user_id"])):
                    uid_conds.append({"_id": ObjectId(str(pro["user_id"]))})
                await mongo_db.users.update_one(
                    {"$or": uid_conds},
                    {"$set": {"is_verified": False, "updated_at": now}},
                )
            hidden_applied = True

    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action="RESOLVE_PROVIDER_REPORT",
        target_type="provider_report",
        target_id=str(report["_id"]),
        reason=body.admin_note or f"Xử lý báo cáo vi phạm: {body.status}",
        metadata={
            "provider_id": report.get("provider_id"),
            "status": body.status,
            "hide_provider": hidden_applied,
        },
        ip_address=_get_client_ip(request) if request else None,
    )

    return {
        "message": "Đã xử lý báo cáo vi phạm thành công.",
        "report_id": str(report["_id"]),
        "status": body.status,
        "provider_hidden": hidden_applied,
    }


@router.get("/appointments")
async def list_appointments_admin(
    status: Optional[str] = None,
    service_category: Optional[str] = None,
    professional_id: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    current_admin: MongoUser = Depends(require_admin),
):
    """View appointment booking logs across all users with real user & Reader names."""
    mongo_db = MongoDBManager.get_db()

    query: dict = {}
    if status and status.strip() and status != "ALL":
        query["status"] = status.strip()
    if service_category and service_category.strip() and service_category != "ALL":
        query["service_category"] = service_category.strip()
    if professional_id and professional_id.strip() and professional_id != "ALL":
        query["professional_id"] = professional_id.strip()

    total = await mongo_db.appointments.count_documents(query)
    cursor = mongo_db.appointments.find(query).sort("created_at", -1).skip(skip).limit(limit)
    docs = await cursor.to_list(length=limit)

    # Batch-resolve user & professional names (zero N+1)
    uids = list({str(d.get("user_id", "")) for d in docs if d.get("user_id")})
    pids = list({str(d.get("professional_id", "")) for d in docs if d.get("professional_id")})
    user_map = {}
    pro_map = {}
    if uids:
        u_docs = await mongo_db.users.find({"_id": {"$in": uids}}).to_list(length=200)
        user_map = {str(u["_id"]): u for u in u_docs}
    if pids:
        p_docs = await mongo_db.professionals.find({"_id": {"$in": pids}}).to_list(length=200)
        pro_map = {str(p.get("id") or p.get("_id")): p for p in p_docs}

    items = []
    for d in docs:
        uid = str(d.get("user_id", ""))
        pid = str(d.get("professional_id", ""))
        u_doc = user_map.get(uid)
        p_doc = pro_map.get(pid)
        items.append({
            "id": _extract_id(d),
            "user_id": uid,
            "user_name": (u_doc.get("full_name") if u_doc else None) or d.get("user_name") or "Khách hàng",
            "user_email": (u_doc.get("email") if u_doc else None) or d.get("user_email") or "",
            "professional_id": pid,
            "professional_name": (p_doc.get("full_name") if p_doc else None) or d.get("professional_name") or pid,
            "provider_type": (p_doc.get("provider_type") if p_doc else None) or "BOTH",
            "scheduled_time": d.get("scheduled_time"),
            "format": d.get("format", "online"),
            "service_category": d.get("service_category", "TAROT_NUMEROLOGY"),
            "service_type": d.get("service_type", "TAROT"),
            "status": d.get("status", "confirmed"),
            "notes": d.get("notes"),
            "is_demonstration_data": d.get("is_demonstration_data", False),
            "created_at": d.get("created_at"),
        })

    return {"items": items, "total": total}


@router.patch("/appointments/{appointment_id}/status")
async def update_appointment_status_admin(
    appointment_id: str,
    body: ProfessionalAppointmentStatusUpdate,
    request: Request = None,
    current_admin: MongoUser = Depends(require_admin),
):
    """Admin updates an appointment status (confirmed/completed/cancelled/rejected) with audit log."""
    mongo_db = MongoDBManager.get_db()
    conds = [{"_id": appointment_id}]
    if ObjectId.is_valid(appointment_id):
        conds.append({"_id": ObjectId(appointment_id)})
    apt = await mongo_db.appointments.find_one({"$or": conds})
    if not apt:
        raise HTTPException(status_code=404, detail="Không tìm thấy lịch hẹn.")

    now = datetime.utcnow()
    updates = {"status": body.status, "updated_at": now}
    if body.reason:
        updates["status_reason"] = body.reason.strip()
    await mongo_db.appointments.update_one({"_id": apt["_id"]}, {"$set": updates})

    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action="ADMIN_UPDATE_APPOINTMENT_STATUS",
        target_type="appointment",
        target_id=str(apt["_id"]),
        reason=body.reason or f"Admin cập nhật trạng thái lịch hẹn sang {body.status}",
        metadata={"previous_status": apt.get("status"), "new_status": body.status},
        ip_address=_get_client_ip(request) if request else None,
    )

    try:
        label_map = {
            "confirmed": "đã được xác nhận",
            "completed": "đã hoàn tất",
            "cancelled": "đã bị hủy bởi Quản trị viên",
            "rejected": "đã bị từ chối bởi Quản trị viên",
        }
        await create_user_notification(
            db=mongo_db,
            user_id=str(apt.get("user_id", "")),
            title=f"Cập nhật lịch hẹn: {label_map.get(body.status, body.status)}",
            message=f"Lịch hẹn vào {apt.get('scheduled_time')} {label_map.get(body.status, body.status)}."
            + (f" Ghi chú: {body.reason}" if body.reason else ""),
            notification_type="appointment",
            link="/appointments",
        )
    except Exception:
        pass

    return {"message": "Đã cập nhật trạng thái lịch hẹn thành công.", "appointment_id": str(apt["_id"]), "status": body.status}


@router.get("/professionals/schedules")
async def list_provider_schedules_admin(
    current_admin: MongoUser = Depends(require_admin),
):
    """Retrieve all Readers' registered working time slots, booked slots, and days off."""
    mongo_db = MongoDBManager.get_db()
    pros = await mongo_db.professionals.find({}).sort("id", 1).to_list(length=200)
    active_apts = await mongo_db.appointments.find({"status": {"$in": ["confirmed", "pending"]}}).to_list(length=500)
    all_apts = await mongo_db.appointments.find({}).to_list(length=1000)

    booked_map: dict[str, set[str]] = {}
    for a in active_apts:
        pid = str(a.get("professional_id") or "")
        slot = a.get("scheduled_time")
        if pid and slot:
            booked_map.setdefault(pid, set()).add(slot)

    total_count_map: dict[str, int] = {}
    for a in all_apts:
        pid = str(a.get("professional_id") or "")
        if pid:
            total_count_map[pid] = total_count_map.get(pid, 0) + 1

    out = []
    for p in pros:
        pid = str(p.get("id") or _extract_id(p))
        all_slots = list(p.get("available_slots") or [])
        booked = sorted(booked_map.get(pid, set()))
        free = [s for s in all_slots if s not in booked_map.get(pid, set())]
        out.append({
            "id": pid,
            "full_name": p.get("full_name") or "Reader",
            "title": p.get("title") or "",
            "provider_type": p.get("provider_type") or "BOTH",
            "moderation_status": p.get("moderation_status") or ("approved" if p.get("is_verified") else "pending"),
            "is_verified": bool(p.get("is_verified", False)),
            "is_hidden": bool(p.get("is_hidden", False)),
            "session_duration_minutes": int(p.get("session_duration_minutes") or 45),
            "available_slots": all_slots,
            "booked_slots": booked,
            "free_slots": free,
            "days_off": list(p.get("days_off") or []),
            "total_appointments": total_count_map.get(pid, 0),
        })
    return out


@router.post("/professionals/{pro_id}/slots")
async def add_provider_slot_admin(
    pro_id: str,
    body: ProfessionalScheduleSlotCreate,
    request: Request = None,
    current_admin: MongoUser = Depends(require_admin),
):
    """Admin adds a registered working time slot for a Reader."""
    mongo_db = MongoDBManager.get_db()
    pro = await mongo_db.professionals.find_one({"$or": [{"id": pro_id}, {"_id": pro_id}]})
    if not pro:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ Reader.")

    slot_clean = body.slot.strip()
    slots = list(pro.get("available_slots") or [])
    if slot_clean in slots:
        raise HTTPException(status_code=400, detail=f"Khung giờ '{slot_clean}' đã tồn tại.")

    slots.append(slot_clean)
    await mongo_db.professionals.update_one(
        {"_id": pro["_id"]},
        {"$set": {"available_slots": slots, "updated_at": datetime.utcnow()}},
    )
    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action="ADMIN_ADD_PROVIDER_SLOT",
        target_type="professional",
        target_id=str(pro.get("id") or pro["_id"]),
        reason=f"Admin thêm khung giờ '{slot_clean}'",
        metadata={"slot": slot_clean},
        ip_address=_get_client_ip(request) if request else None,
    )
    return {"message": "Đã thêm khung giờ thành công.", "available_slots": slots}


@router.delete("/professionals/{pro_id}/slots")
async def delete_provider_slot_admin(
    pro_id: str,
    body: ProfessionalScheduleSlotDelete,
    request: Request = None,
    current_admin: MongoUser = Depends(require_admin),
):
    """Admin removes a Reader's working time slot (blocked if an active booking exists on that slot)."""
    mongo_db = MongoDBManager.get_db()
    pro = await mongo_db.professionals.find_one({"$or": [{"id": pro_id}, {"_id": pro_id}]})
    if not pro:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ Reader.")

    slot_clean = body.slot.strip()
    slots = list(pro.get("available_slots") or [])
    if slot_clean not in slots:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy khung giờ '{slot_clean}'.")

    pid = str(pro.get("id") or pro["_id"])
    active = await mongo_db.appointments.find_one({
        "professional_id": pid,
        "scheduled_time": slot_clean,
        "status": {"$in": ["confirmed", "pending"]},
    })
    if active:
        raise HTTPException(
            status_code=400,
            detail=f"Không thể xóa khung giờ '{slot_clean}' vì đang có lịch hẹn hoạt động. Hãy hủy lịch hẹn trước.",
        )

    slots.remove(slot_clean)
    await mongo_db.professionals.update_one(
        {"_id": pro["_id"]},
        {"$set": {"available_slots": slots, "updated_at": datetime.utcnow()}},
    )
    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action="ADMIN_DELETE_PROVIDER_SLOT",
        target_type="professional",
        target_id=pid,
        reason=f"Admin xóa khung giờ '{slot_clean}'",
        metadata={"slot": slot_clean},
        ip_address=_get_client_ip(request) if request else None,
    )
    return {"message": "Đã xóa khung giờ thành công.", "available_slots": slots}


# ============================================================
# 6. SCREENING & AI OVERSIGHT (AGGREGATE STATS ONLY)
# ============================================================

@router.get("/screening/summary")
async def get_screening_summary_admin(
    current_admin: MongoUser = Depends(require_admin),
):
    """Aggregate screening counts by scale and severity without exposing private clinical responses."""
    mongo_db = MongoDBManager.get_db()

    total = await mongo_db.screening_results.count_documents({})
    phq9_count = await mongo_db.screening_results.count_documents({"scale_code": "PHQ-9"})
    gad7_count = await mongo_db.screening_results.count_documents({"scale_code": "GAD-7"})
    isi_count = await mongo_db.screening_results.count_documents({"scale_code": "ISI"})

    # Recent completed screenings (high-level metadata only)
    cursor = mongo_db.screening_results.find({}, {"scale_code": 1, "score": 1, "severity_level": 1, "created_at": 1}).sort("created_at", -1).limit(20)
    recent_docs = await cursor.to_list(length=20)

    recent = [
        {
            "id": _extract_id(d),
            "scale_code": d.get("scale_code"),
            "score": d.get("score"),
            "severity_level": d.get("severity_level"),
            "created_at": d.get("created_at"),
        }
        for d in recent_docs
    ]

    return {
        "total": total,
        "scales": {
            "PHQ-9": phq9_count,
            "GAD-7": gad7_count,
            "ISI": isi_count,
        },
        "recent_screenings": recent,
    }


@router.get("/ai/stats")
async def get_ai_stats_admin(
    current_admin: MongoUser = Depends(require_admin),
):
    """AI analysis & AI Companion aggregate metrics (never returns private message content)."""
    mongo_db = MongoDBManager.get_db()

    total_analyses = await mongo_db.ai_analyses.count_documents({})
    tarot_readings = await mongo_db.tarot_readings.count_documents({})
    numerology_records = await mongo_db.numerology_records.count_documents({})
    total_ai_conversations = await mongo_db.ai_conversations.count_documents({})
    total_ai_messages = await mongo_db.ai_messages.count_documents({})
    total_crisis_signals = await mongo_db.ai_messages.count_documents({"is_crisis_signal": True})

    return {
        "total_emotion_analyses": total_analyses,
        "total_tarot_readings": tarot_readings,
        "total_numerology_records": numerology_records,
        "total_ai_conversations": total_ai_conversations,
        "total_ai_messages": total_ai_messages,
        "total_crisis_signals": total_crisis_signals,
    }


@router.get("/ai/conversations")
async def list_ai_conversations_admin(
    search: Optional[str] = Query(None, max_length=120),
    crisis_only: bool = Query(False),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    current_admin: MongoUser = Depends(require_admin),
):
    """
    Privacy-first AI Companion conversations metadata list for ADMIN only.
    - Never returns message contents.
    - Blocks MODERATOR, USER, PROFESSIONAL.
    """
    mongo_db = MongoDBManager.get_db()
    conv_docs = (
        await mongo_db.ai_conversations.find({})
        .sort("updated_at", -1)
        .limit(300)
        .to_list(length=300)
    )

    user_ids = list({str(c.get("user_id", "")) for c in conv_docs if c.get("user_id")})
    user_obj_ids = []
    for uid in user_ids:
        try:
            user_obj_ids.append(ObjectId(uid))
        except Exception:
            pass

    users_by_id: Dict[str, Dict[str, Any]] = {}
    if user_ids or user_obj_ids:
        u_docs = await mongo_db.users.find(
            {"$or": [{"_id": {"$in": user_obj_ids}}, {"_id": {"$in": user_ids}}]},
            {"full_name": 1, "email": 1},
        ).to_list(length=500)
        for u in u_docs:
            users_by_id[str(u["_id"])] = u

    conv_ids = [str(c["_id"]) for c in conv_docs]
    crisis_counts: Dict[str, int] = {}
    if conv_ids:
        pipeline = [
            {"$match": {"conversation_id": {"$in": conv_ids}, "is_crisis_signal": True}},
            {"$group": {"_id": "$conversation_id", "count": {"$sum": 1}}},
        ]
        agg_cursor = await mongo_db.ai_messages.aggregate(pipeline)
        agg = await agg_cursor.to_list(length=500)
        for row in agg:
            crisis_counts[str(row["_id"])] = int(row.get("count", 0))

    q_lower = (search or "").strip().lower()
    items = []
    for c in conv_docs:
        cid = str(c["_id"])
        uid = str(c.get("user_id", ""))
        u_doc = users_by_id.get(uid, {})
        u_name = u_doc.get("full_name") or "Người dùng"
        u_email = u_doc.get("email") or ""
        title = c.get("title") or "Cuộc trò chuyện AI"
        c_count = crisis_counts.get(cid, 0)

        if crisis_only and c_count == 0:
            continue
        if q_lower:
            haystack = f"{u_name} {u_email} {title}".lower()
            if q_lower not in haystack:
                continue

        items.append({
            "id": cid,
            "user_id": uid,
            "user_name": u_name,
            "user_email": u_email,
            "title": title,
            "message_count": int(c.get("message_count", 0)),
            "has_crisis_signal": c_count > 0,
            "crisis_count": c_count,
            "created_at": c.get("created_at"),
            "updated_at": c.get("updated_at") or c.get("created_at"),
        })

    total = len(items)
    return {"items": items[skip : skip + limit], "total": total}


from pydantic import BaseModel as _BaseModel, Field as _Field
from typing import Literal as _Literal


class AdminEmergencyChatAccessRequest(_BaseModel):
    reason: str = _Field(..., min_length=15, max_length=1000)
    legal_basis: _Literal["SAFETY_INCIDENT", "USER_COMPLAINT", "LEGAL_REQUEST"]
    consent_confirmed: bool = _Field(...)
    limit: int = _Field(default=20, ge=1, le=20)


@router.post("/ai/conversations/{conversation_id}/emergency-access")
async def emergency_access_ai_conversation_messages(
    conversation_id: str,
    body: AdminEmergencyChatAccessRequest,
    request: Request,
    current_admin: MongoUser = Depends(require_admin),
):
    """
    Break-glass controlled access for ADMIN only to inspect an AI Companion conversation
    during safety/crisis incidents or formal complaints.
    - Requires explicit legal_basis, reason (>= 15 chars), and consent_confirmed=True.
    - Caps returned messages (max 20) and always records an audit log (without logging message text).
    """
    if not body.consent_confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bắt buộc xác nhận có sự đồng ý hợp lệ hoặc cơ sở khẩn cấp về an toàn trước khi xem nội dung.",
        )

    mongo_db = MongoDBManager.get_db()
    try:
        conv = await mongo_db.ai_conversations.find_one({"_id": ObjectId(conversation_id)})
    except Exception:
        conv = await mongo_db.ai_conversations.find_one({"_id": conversation_id})

    if not conv:
        raise HTTPException(status_code=404, detail="Không tìm thấy cuộc trò chuyện AI.")

    conv_id = str(conv["_id"])
    docs = (
        await mongo_db.ai_messages.find({"conversation_id": conv_id})
        .sort("created_at", -1)
        .limit(body.limit)
        .to_list(length=body.limit)
    )
    docs.reverse()

    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action="EMERGENCY_VIEW_AI_CHAT",
        target_type="ai_conversation",
        target_id=conv_id,
        reason=body.reason.strip(),
        metadata={
            "legal_basis": body.legal_basis,
            "consent_confirmed": body.consent_confirmed,
            "messages_returned": len(docs),
            "target_user_id": str(conv.get("user_id", "")),
        },
        ip_address=_get_client_ip(request),
    )

    return {
        "conversation_id": conv_id,
        "legal_basis": body.legal_basis,
        "audit_logged": True,
        "messages_limit": body.limit,
        "messages": [
            {
                "id": str(d["_id"]),
                "role": d.get("role", "user"),
                "content": d.get("content", ""),
                "is_crisis_signal": bool(d.get("is_crisis_signal", False)),
                "created_at": d.get("created_at"),
            }
            for d in docs
        ],
    }


# ============================================================
# 7. VIP SUBSCRIPTIONS OVERSIGHT
# ============================================================

@router.get("/vip/orders")
async def list_vip_orders_admin(
    status: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    current_admin: MongoUser = Depends(require_admin),
):
    """View all VIP membership upgrade orders."""
    mongo_db = MongoDBManager.get_db()

    query = {}
    if status and status.strip() and status != "ALL":
        query["status"] = status.strip()

    total = await mongo_db.vip_orders.count_documents(query)
    cursor = mongo_db.vip_orders.find(query).sort("created_at", -1).skip(skip).limit(limit)
    docs = await cursor.to_list(length=limit)

    items = [
        {
            "id": _extract_id(d),
            "order_code": d.get("order_code"),
            "user_id": str(d.get("user_id", "")),
            "plan_code": d.get("plan_code"),
            "plan_name": d.get("plan_name"),
            "amount": d.get("amount"),
            "currency": d.get("currency", "VND"),
            "status": d.get("status"),
            "payment_mode": d.get("payment_mode", "simulation"),
            "is_demo_price": d.get("is_demo_price", True),
            "created_at": d.get("created_at"),
            "paid_at": d.get("paid_at"),
        }
        for d in docs
    ]

    return {"items": items, "total": total}


# ============================================================
# 8. NOTIFICATIONS BROADCAST
# ============================================================

@router.post("/notifications/broadcast")
async def broadcast_notification(
    title: str = Query(..., min_length=1, max_length=255),
    message: str = Query(..., min_length=1),
    notification_type: str = Query("system", max_length=50),
    link: Optional[str] = None,
    target_user_id: Optional[str] = None,  # If None, broadcasts to all active users
    request: Request = None,
    current_admin: MongoUser = Depends(require_admin),
):
    """Send administrative broadcast message to users."""
    mongo_db = MongoDBManager.get_db()
    now = datetime.utcnow()

    if target_user_id:
        doc = {
            "user_id": target_user_id,
            "title": title,
            "message": message,
            "notification_type": notification_type,
            "link": link,
            "is_read": False,
            "created_at": now,
        }
        await mongo_db.notifications.insert_one(doc)
        recipients_count = 1
    else:
        # Broadcast to all active users
        users_cursor = mongo_db.users.find({"is_active": True}, {"_id": 1})
        user_docs = await users_cursor.to_list(length=1000)
        docs = [
            {
                "user_id": str(u["_id"]),
                "title": title,
                "message": message,
                "notification_type": notification_type,
                "link": link,
                "is_read": False,
                "created_at": now,
            }
            for u in user_docs
        ]
        if docs:
            await mongo_db.notifications.insert_many(docs)
        recipients_count = len(docs)

    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action="SYSTEM_NOTIFICATION_BROADCAST",
        target_type="notification",
        target_id=target_user_id or "all_users",
        reason=title,
        metadata={"recipients_count": recipients_count, "notification_type": notification_type},
        ip_address=_get_client_ip(request) if request else None,
    )

    return {"message": "Đã phát thông báo thành công.", "recipients_count": recipients_count}


# ============================================================
# 10. ADMIN CONSULTATION CONVERSATIONS (PRIVACY-FIRST)
# ============================================================


@router.get("/conversations")
async def list_conversations_admin(
    search: Optional[str] = None,
    status_filter: Optional[str] = Query(None, alias="status"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    current_admin: MongoUser = Depends(require_admin),
):
    """
    List consultation conversation metadata ONLY for ADMIN oversight.
    - MODERATOR is strictly blocked (require_admin only).
    - NEVER returns private chat message contents in list or stats responses.
    """
    mongo_db = MongoDBManager.get_db()

    # Sync any conversations from appointments that haven't been backfilled yet
    convs = await mongo_db.consultation_conversations.find({}).sort("last_message_at", -1).to_list(length=500)

    items = []
    search_lower = search.strip().lower() if search and search.strip() else None

    for c in convs:
        conv_id = str(c["_id"])
        uid = str(c.get("user_id", ""))
        pid = str(c.get("professional_id", ""))
        apt_ids = [str(x) for x in (c.get("appointment_ids") or [])]

        # Fetch minimal user & professional display info (no private journals/screenings)
        user_doc = None
        try:
            user_doc = await mongo_db.users.find_one({"_id": ObjectId(uid)}, {"full_name": 1, "email": 1})
        except Exception:
            user_doc = await mongo_db.users.find_one({"_id": uid}, {"full_name": 1, "email": 1})

        pro_doc = await mongo_db.professionals.find_one(
            {"id": pid},
            {"full_name": 1, "title": 1, "is_verified": 1},
        )

        user_name = (user_doc.get("full_name") if user_doc else None) or "Người dùng"
        user_email = (user_doc.get("email") if user_doc else None) or ""
        pro_name = (pro_doc.get("full_name") if pro_doc else None) or pid
        pro_title = (pro_doc.get("title") if pro_doc else None) or "Chuyên gia"

        if search_lower:
            haystack = f"{user_name} {user_email} {pro_name} {pro_title}".lower()
            if search_lower not in haystack:
                continue

        # Linked appointment statuses
        linked_apts = await mongo_db.appointments.find({
            "user_id": uid,
            "professional_id": pid,
        }).sort("created_at", -1).to_list(length=50)
        apt_statuses = [str(a.get("status", "confirmed")).lower() for a in linked_apts]
        latest_status = apt_statuses[0] if apt_statuses else "unknown"

        if status_filter and status_filter.strip() and status_filter.upper() != "ALL":
            if status_filter.lower() not in apt_statuses:
                continue

        msg_conds = [{"conversation_id": conv_id}]
        if apt_ids:
            msg_conds.append({"appointment_id": {"$in": apt_ids}})
        msg_count = await mongo_db.consultation_messages.count_documents({"$or": msg_conds})

        # Strictly metadata only — NO message content or preview!
        items.append({
            "id": conv_id,
            "user_id": uid,
            "user_name": user_name,
            "user_email": user_email,
            "professional_id": pid,
            "professional_name": pro_name,
            "professional_title": pro_title,
            "professional_is_verified": bool(pro_doc.get("is_verified", False)) if pro_doc else False,
            "appointments_count": max(len(linked_apts), len(apt_ids)),
            "latest_appointment_status": latest_status,
            "appointment_statuses": list(dict.fromkeys(apt_statuses)),
            "message_count": msg_count,
            "last_message_at": c.get("last_message_at") or c.get("updated_at") or c.get("created_at"),
            "created_at": c.get("created_at"),
        })

    total = len(items)
    sliced = items[skip : skip + limit]
    return {"items": sliced, "total": total}


@router.post("/conversations/{conversation_id}/emergency-access")
async def emergency_access_conversation_messages(
    conversation_id: str,
    body: AdminEmergencyChatAccessRequest,
    request: Request,
    current_admin: MongoUser = Depends(require_admin),
):
    """
    Break-glass controlled access for ADMIN only during safety incidents or formal complaints.
    - Requires explicit legal_basis, reason (>= 15 chars), and consent_confirmed=True.
    - Caps returned messages (max 20) to minimize exposure.
    - Always records an audit log entry (without storing private message content in logs).
    """
    if not body.consent_confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bắt buộc xác nhận có sự đồng ý hợp lệ hoặc cơ sở khẩn cấp về an toàn trước khi xem nội dung.",
        )

    mongo_db = MongoDBManager.get_db()
    try:
        conv = await mongo_db.consultation_conversations.find_one({"_id": ObjectId(conversation_id)})
    except Exception:
        conv = await mongo_db.consultation_conversations.find_one({"_id": conversation_id})

    if not conv:
        raise HTTPException(status_code=404, detail="Không tìm thấy cuộc hội thoại.")

    conv_id = str(conv["_id"])
    apt_ids = [str(x) for x in (conv.get("appointment_ids") or [])]
    msg_conds = [{"conversation_id": conv_id}]
    if apt_ids:
        msg_conds.append({"appointment_id": {"$in": apt_ids}})

    # Return only the most recent capped messages (max 20)
    docs = (
        await mongo_db.consultation_messages.find({"$or": msg_conds})
        .sort("created_at", -1)
        .limit(body.limit)
        .to_list(length=body.limit)
    )
    docs.reverse()

    await record_audit_log(
        db=mongo_db,
        admin_id=current_admin.id,
        admin_email=current_admin.email,
        action="EMERGENCY_VIEW_CONSULTATION_CHAT",
        target_type="consultation_conversation",
        target_id=conv_id,
        reason=body.reason.strip(),
        metadata={
            "legal_basis": body.legal_basis,
            "consent_confirmed": body.consent_confirmed,
            "messages_returned": len(docs),
        },
        ip_address=_get_client_ip(request),
    )

    return {
        "conversation_id": conv_id,
        "legal_basis": body.legal_basis,
        "audit_logged": True,
        "messages_limit": body.limit,
        "messages": [
            {
                "id": str(d["_id"]),
                "sender_role": d.get("sender_role", "USER"),
                "sender_name": d.get("sender_name", ""),
                "content": d.get("content", ""),
                "created_at": d.get("created_at"),
            }
            for d in docs
        ],
    }
