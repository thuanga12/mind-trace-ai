from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status

from app.core.deps import get_current_user, get_current_user_optional, MongoUser
from app.core.mongodb import MongoDBManager
from app.schemas.schemas import (
    CommentCreate,
    CommunityCommentOut,
    CommunityImageOut,
    CommunityPostCreate,
    CommunityPostOut,
    CommunityPostUpdate,
    ReportCreate,
)
from app.services.image_service import (
    CloudinaryImageService,
    MAX_IMAGES_PER_POST,
    UPLOAD_RATE_LIMIT_MAX,
    UPLOAD_RATE_LIMIT_WINDOW_MINUTES,
    validate_and_sanitize_image,
)
from app.api.v1.notifications import create_user_notification

router = APIRouter(prefix="/community", tags=["Social Community"])


def get_post_query(post_id: str) -> dict:
    conditions: List[Dict[str, Any]] = [{"_id": post_id}]
    try:
        conditions.append({"_id": ObjectId(post_id)})
    except bson_errors.InvalidId:
        pass
    return {"$or": conditions}


def _build_image_outputs(
    raw_images: List[Dict[str, Any]],
    post_status: str,
    can_view_private: bool,
) -> List[CommunityImageOut]:
    """Build image output objects with public URLs for APPROVED posts or signed URLs for authorized viewers."""
    out: List[CommunityImageOut] = []
    for img in raw_images or []:
        public_id = img.get("public_id")
        if not public_id:
            continue
        delivery_type = img.get("delivery_type", "authenticated")
        version = img.get("version")

        if post_status == "APPROVED" and delivery_type == "upload":
            try:
                url = CloudinaryImageService.generate_public_url(public_id, version=version)
            except HTTPException:
                url = img.get("url", "")
        elif can_view_private:
            try:
                url = CloudinaryImageService.generate_signed_url(public_id, version=version)
            except HTTPException:
                url = img.get("url", "")
        else:
            # Unauthorized viewer must NEVER receive URLs for PENDING/REJECTED images
            continue

        out.append(
            CommunityImageOut(
                public_id=public_id,
                url=url,
                width=img.get("width"),
                height=img.get("height"),
                format=img.get("format"),
                bytes=img.get("bytes"),
                delivery_type=delivery_type,
            )
        )
    return out


def _serialize_post(
    p: Dict[str, Any],
    current_user: Optional[MongoUser] = None,
    is_public_feed: bool = True,
) -> CommunityPostOut:
    post_id = str(p["_id"])
    post_author_id = str(p.get("author_id", ""))
    current_user_id = current_user.id if current_user else None
    is_mod_or_admin = bool(current_user and current_user.role in ["ADMIN", "MODERATOR"])
    is_owner = bool(current_user_id and current_user_id == post_author_id)

    is_anonymous = bool(p.get("is_anonymous", False))
    author_name = "Thành viên Ẩn danh" if is_anonymous else (p.get("author_name") or "Thành viên")
    # Never leak author_id for anonymous posts on public feed to non-owners
    exposed_author_id = "" if (is_anonymous and is_public_feed and not is_owner and not is_mod_or_admin) else post_author_id

    post_status = str(p.get("status") or "APPROVED").upper()
    can_view_private_images = is_owner or is_mod_or_admin

    liked_users = p.get("liked_user_ids", [])
    is_liked = bool(current_user_id and current_user_id in liked_users)
    likes_count = max(0, int(p.get("likes_count", len(liked_users))))

    raw_comments = p.get("comments", [])
    formatted_comments: List[CommunityCommentOut] = []
    for c in raw_comments:
        c_is_anon = bool(c.get("is_author_anonymous", False))
        c_author_name = "Thành viên Ẩn danh" if c_is_anon else (c.get("author_name") or "Thành viên")
        c_created = c.get("created_at") or datetime.utcnow()
        c_author_id = "" if (c_is_anon and not is_mod_or_admin) else str(c.get("author_id", ""))
        formatted_comments.append(
            CommunityCommentOut(
                id=str(c.get("id") or ObjectId()),
                author_id=c_author_id,
                author_name=c_author_name,
                is_author_anonymous=c_is_anon,
                content=c.get("content", ""),
                created_at=c_created,
                likes_count=int(c.get("likes_count", 0)),
            )
        )

    comments_count = max(len(formatted_comments), int(p.get("comments_count", 0)))
    created_at = p.get("created_at") or datetime.utcnow()

    images_out = _build_image_outputs(
        p.get("images") or [],
        post_status=post_status,
        can_view_private=can_view_private_images,
    )

    return CommunityPostOut(
        id=post_id,
        author_id=exposed_author_id,
        author_name=author_name,
        is_anonymous=is_anonymous,
        title=p.get("title", ""),
        content=p.get("content", ""),
        tags=p.get("tags") or [],
        images=images_out,
        status=post_status,
        rejection_reason=p.get("rejection_reason") if (is_owner or is_mod_or_admin) else None,
        reviewed_by=p.get("reviewed_by") if is_mod_or_admin else None,
        reviewed_at=p.get("reviewed_at") if (is_owner or is_mod_or_admin) else None,
        likes_count=likes_count,
        comments_count=comments_count,
        is_liked_by_user=is_liked,
        created_at=created_at,
        updated_at=p.get("updated_at"),
        comments=formatted_comments,
    )


async def _resolve_and_attach_images(
    db: Any,
    uploader_id: str,
    image_public_ids: List[str],
    existing_images: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """Validate uploaded public_ids belong to current user (or already attached to this post), max 3."""
    deduped = list(dict.fromkeys([pid.strip() for pid in image_public_ids if pid.strip()]))
    if len(deduped) > MAX_IMAGES_PER_POST:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Mỗi bài viết chỉ được đính kèm tối đa {MAX_IMAGES_PER_POST} hình ảnh.",
        )

    existing_map = {img["public_id"]: img for img in (existing_images or []) if img.get("public_id")}
    resolved: List[Dict[str, Any]] = []

    for pid in deduped:
        if pid in existing_map:
            resolved.append(existing_map[pid])
            continue

        media_doc = await db.community_media_uploads.find_one({
            "public_id": pid,
            "uploader_id": uploader_id,
            "status": {"$in": ["ORPHAN", "ATTACHED"]},
        })
        if not media_doc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Hình ảnh đính kèm không hợp lệ hoặc không thuộc quyền sở hữu của bạn.",
            )
        resolved.append({
            "public_id": media_doc["public_id"],
            "version": media_doc.get("version"),
            "format": media_doc.get("format", "webp"),
            "width": media_doc.get("width"),
            "height": media_doc.get("height"),
            "bytes": media_doc.get("bytes"),
            "delivery_type": media_doc.get("delivery_type", "authenticated"),
        })

    return resolved


# ============================================================
# 1. SECURE IMAGE UPLOAD & ORPHAN CLEANUP
# ============================================================

@router.post("/media/upload", response_model=CommunityImageOut, status_code=status.HTTP_201_CREATED)
async def upload_community_image(
    file: UploadFile = File(...),
    current_user: MongoUser = Depends(get_current_user),
):
    """
    Validate image content (JPG/PNG/WebP, <= 3MB), strip EXIF, resize,
    and upload to Cloudinary as an authenticated (private) asset.
    Rate-limited per user to prevent spam and storage abuse.
    """
    db = MongoDBManager.get_db()

    # Upload rate limit check
    window_start = datetime.utcnow() - timedelta(minutes=UPLOAD_RATE_LIMIT_WINDOW_MINUTES)
    recent_uploads = await db.community_media_uploads.count_documents({
        "uploader_id": current_user.id,
        "created_at": {"$gte": window_start},
    })
    if recent_uploads >= UPLOAD_RATE_LIMIT_MAX:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Bạn đã tải lên quá nhiều ảnh trong {UPLOAD_RATE_LIMIT_WINDOW_MINUTES} phút qua. Vui lòng thử lại sau.",
        )

    raw_bytes = await file.read()
    sanitized_bytes, meta = validate_and_sanitize_image(raw_bytes, filename=file.filename or "")

    uploaded = CloudinaryImageService.upload_pending_image(sanitized_bytes, uploader_id=current_user.id)
    now = datetime.utcnow()

    media_doc = {
        "public_id": uploaded["public_id"],
        "version": uploaded.get("version"),
        "uploader_id": current_user.id,
        "format": uploaded.get("format", meta["format"]),
        "width": uploaded.get("width", meta["width"]),
        "height": uploaded.get("height", meta["height"]),
        "bytes": uploaded.get("bytes", meta["bytes"]),
        "delivery_type": uploaded.get("delivery_type", "authenticated"),
        "status": "ORPHAN",
        "created_at": now,
    }
    await db.community_media_uploads.insert_one(media_doc)

    signed_url = CloudinaryImageService.generate_signed_url(
        uploaded["public_id"],
        version=uploaded.get("version"),
    )

    return CommunityImageOut(
        public_id=media_doc["public_id"],
        url=signed_url,
        width=media_doc["width"],
        height=media_doc["height"],
        format=media_doc["format"],
        bytes=media_doc["bytes"],
        delivery_type=media_doc["delivery_type"],
    )


@router.delete("/media/{public_id:path}")
async def delete_orphan_media(
    public_id: str,
    current_user: MongoUser = Depends(get_current_user),
):
    """Delete an unattached (ORPHAN) uploaded image when user removes thumbnail or cancels post."""
    db = MongoDBManager.get_db()
    media = await db.community_media_uploads.find_one({"public_id": public_id})
    if not media:
        raise HTTPException(status_code=404, detail="Không tìm thấy ảnh đã tải lên.")

    if str(media.get("uploader_id")) != current_user.id and current_user.role not in ["ADMIN", "MODERATOR"]:
        raise HTTPException(status_code=403, detail="Bạn không có quyền xóa ảnh này.")

    if media.get("status") == "ATTACHED":
        raise HTTPException(
            status_code=400,
            detail="Ảnh đang gắn với bài viết. Vui lòng chỉnh sửa hoặc xóa bài viết để gỡ ảnh.",
        )

    CloudinaryImageService.delete_image(public_id, delivery_type=media.get("delivery_type", "authenticated"))
    await db.community_media_uploads.delete_one({"_id": media["_id"]})
    return {"message": "Đã dọn dẹp ảnh chưa sử dụng.", "public_id": public_id}


@router.get("/media/signed-url")
async def get_protected_image_signed_url(
    public_id: str = Query(..., min_length=1),
    current_user: MongoUser = Depends(get_current_user),
):
    """
    Issue a signed Cloudinary URL for a PENDING/REJECTED image ONLY to its author or ADMIN/MODERATOR.
    Any other user receives 403 Forbidden.
    """
    db = MongoDBManager.get_db()
    is_mod_or_admin = current_user.role in ["ADMIN", "MODERATOR"]

    # Check if attached to a post
    post = await db.community_posts.find_one({"images.public_id": public_id})
    if post:
        post_status = str(post.get("status") or "APPROVED").upper()
        img_meta = next((i for i in (post.get("images") or []) if i.get("public_id") == public_id), None)
        if not img_meta:
            raise HTTPException(status_code=404, detail="Không tìm thấy ảnh.")

        if post_status == "APPROVED" and not post.get("is_hidden") and not post.get("is_flagged"):
            url = (
                CloudinaryImageService.generate_public_url(public_id, version=img_meta.get("version"))
                if img_meta.get("delivery_type") == "upload"
                else CloudinaryImageService.generate_signed_url(public_id, version=img_meta.get("version"))
            )
            return {"public_id": public_id, "url": url, "delivery_type": img_meta.get("delivery_type", "upload")}

        # PENDING, REJECTED, or hidden: strictly owner or moderator/admin only
        if str(post.get("author_id")) != current_user.id and not is_mod_or_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn không có quyền xem hình ảnh đang chờ kiểm duyệt hoặc đã bị từ chối.",
            )
        url = CloudinaryImageService.generate_signed_url(public_id, version=img_meta.get("version"))
        return {"public_id": public_id, "url": url, "delivery_type": "authenticated"}

    # Check unattached media upload
    media = await db.community_media_uploads.find_one({"public_id": public_id})
    if not media:
        raise HTTPException(status_code=404, detail="Không tìm thấy ảnh.")

    if str(media.get("uploader_id")) != current_user.id and not is_mod_or_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền xem hình ảnh này.",
        )

    url = CloudinaryImageService.generate_signed_url(public_id, version=media.get("version"))
    return {"public_id": public_id, "url": url, "delivery_type": media.get("delivery_type", "authenticated")}


# ============================================================
# 2. PUBLIC FEED & AUTHOR POSTS
# ============================================================

@router.get("/posts", response_model=List[CommunityPostOut])
async def get_posts(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    current_user: Optional[MongoUser] = Depends(get_current_user_optional),
):
    """Retrieve ONLY APPROVED and visible (not hidden/flagged) community posts."""
    db = MongoDBManager.get_db()
    cursor = (
        db.community_posts.find({
            "status": "APPROVED",
            "is_flagged": {"$ne": True},
            "is_hidden": {"$ne": True},
        })
        .sort("created_at", -1)
        .skip(skip)
        .limit(limit)
    )
    posts = await cursor.to_list(length=limit)
    return [_serialize_post(p, current_user=current_user, is_public_feed=True) for p in posts]


@router.get("/posts/me", response_model=List[CommunityPostOut])
async def get_my_posts(
    post_status: Optional[str] = Query(None, alias="status"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    current_user: MongoUser = Depends(get_current_user),
):
    """Retrieve the authenticated author's own PENDING, APPROVED, and REJECTED posts."""
    db = MongoDBManager.get_db()
    query: Dict[str, Any] = {"author_id": current_user.id}
    if post_status and post_status.upper() in ["PENDING", "APPROVED", "REJECTED"]:
        query["status"] = post_status.upper()

    cursor = db.community_posts.find(query).sort("created_at", -1).skip(skip).limit(limit)
    posts = await cursor.to_list(length=limit)
    return [_serialize_post(p, current_user=current_user, is_public_feed=False) for p in posts]


@router.post("/posts", response_model=CommunityPostOut, status_code=status.HTTP_201_CREATED)
async def create_post(
    post_in: CommunityPostCreate,
    current_user: MongoUser = Depends(get_current_user),
):
    """
    Create a new community post on MongoDB Atlas.
    ALWAYS enforces status='PENDING' regardless of any payload sent by the client.
    """
    if not post_in.title.strip():
        raise HTTPException(status_code=400, detail="Tiêu đề bài viết không được để trống.")
    if not post_in.content.strip():
        raise HTTPException(status_code=400, detail="Nội dung bài viết không được để trống.")

    db = MongoDBManager.get_db()
    now = datetime.utcnow()

    resolved_images = await _resolve_and_attach_images(
        db=db,
        uploader_id=current_user.id,
        image_public_ids=post_in.image_public_ids,
    )

    real_name = (current_user.full_name or getattr(current_user.profile, "full_name", "") or "Thành viên").strip()
    display_name = "Thành viên Ẩn danh" if post_in.is_anonymous else real_name
    clean_tags = [t.strip() for t in post_in.tags if t.strip()]

    doc = {
        "author_id": current_user.id,
        "author_real_name": real_name,
        "author_name": display_name,
        "is_anonymous": post_in.is_anonymous,
        "title": post_in.title.strip(),
        "content": post_in.content.strip(),
        "tags": clean_tags,
        "images": resolved_images,
        "status": "PENDING",
        "rejection_reason": None,
        "reviewed_by": None,
        "reviewed_by_id": None,
        "reviewed_at": None,
        "likes_count": 0,
        "liked_user_ids": [],
        "comments_count": 0,
        "comments": [],
        "is_flagged": False,
        "is_hidden": False,
        "created_at": now,
        "updated_at": now,
    }

    result = await db.community_posts.insert_one(doc)
    doc["_id"] = result.inserted_id

    if resolved_images:
        pids = [img["public_id"] for img in resolved_images]
        await db.community_media_uploads.update_many(
            {"public_id": {"$in": pids}},
            {"$set": {"status": "ATTACHED", "post_id": str(result.inserted_id), "updated_at": now}},
        )

    # Notify author that post is pending moderation
    try:
        await create_user_notification(
            db=db,
            user_id=current_user.id,
            title="Bài viết của bạn đang chờ kiểm duyệt.",
            message=f"Bài viết \"{doc['title']}\" đã được tiếp nhận và sẽ hiển thị công khai sau khi ban kiểm duyệt phê duyệt.",
            notification_type="community",
            link="/community",
        )
    except Exception:
        pass

    return _serialize_post(doc, current_user=current_user, is_public_feed=False)


@router.put("/posts/{post_id}", response_model=CommunityPostOut)
async def update_post(
    post_id: str,
    post_in: CommunityPostUpdate,
    current_user: MongoUser = Depends(get_current_user),
):
    """
    Allow author to edit their post.
    Any content or image change resets status to PENDING for re-moderation before becoming public.
    Never allows client to set status or reviewed_by.
    """
    db = MongoDBManager.get_db()
    query = get_post_query(post_id)
    post = await db.community_posts.find_one(query)
    if not post:
        raise HTTPException(status_code=404, detail="Bài viết không tồn tại.")

    if str(post.get("author_id", "")) != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn chỉ có thể chỉnh sửa bài viết của chính mình.",
        )

    now = datetime.utcnow()
    update_fields: Dict[str, Any] = {
        "status": "PENDING",
        "rejection_reason": None,
        "reviewed_by": None,
        "reviewed_by_id": None,
        "reviewed_at": None,
        "updated_at": now,
    }

    if post_in.title is not None:
        if not post_in.title.strip():
            raise HTTPException(status_code=400, detail="Tiêu đề bài viết không được để trống.")
        update_fields["title"] = post_in.title.strip()

    if post_in.content is not None:
        if not post_in.content.strip():
            raise HTTPException(status_code=400, detail="Nội dung bài viết không được để trống.")
        update_fields["content"] = post_in.content.strip()

    if post_in.tags is not None:
        update_fields["tags"] = [t.strip() for t in post_in.tags if t.strip()]

    if post_in.is_anonymous is not None:
        real_name = (current_user.full_name or post.get("author_real_name") or "Thành viên").strip()
        update_fields["is_anonymous"] = post_in.is_anonymous
        update_fields["author_name"] = "Thành viên Ẩn danh" if post_in.is_anonymous else real_name

    old_images = post.get("images") or []
    if post_in.image_public_ids is not None:
        new_images = await _resolve_and_attach_images(
            db=db,
            uploader_id=current_user.id,
            image_public_ids=post_in.image_public_ids,
            existing_images=old_images,
        )
        update_fields["images"] = new_images

        new_pids = {img["public_id"] for img in new_images}
        # Clean up removed images from Cloudinary
        for old_img in old_images:
            old_pid = old_img.get("public_id")
            if old_pid and old_pid not in new_pids:
                CloudinaryImageService.delete_image(
                    old_pid,
                    delivery_type=old_img.get("delivery_type", "authenticated"),
                )
                await db.community_media_uploads.delete_many({"public_id": old_pid})

        if new_pids:
            await db.community_media_uploads.update_many(
                {"public_id": {"$in": list(new_pids)}},
                {"$set": {"status": "ATTACHED", "post_id": str(post["_id"]), "updated_at": now}},
            )

    await db.community_posts.update_one(query, {"$set": update_fields})
    updated_doc = await db.community_posts.find_one(query)

    try:
        await create_user_notification(
            db=db,
            user_id=current_user.id,
            title="Bài viết của bạn đang chờ kiểm duyệt.",
            message=f"Các thay đổi trên bài viết \"{updated_doc.get('title', '')}\" đang chờ kiểm duyệt lại trước khi hiển thị công khai.",
            notification_type="community",
            link="/community",
        )
    except Exception:
        pass

    return _serialize_post(updated_doc, current_user=current_user, is_public_feed=False)


# ============================================================
# 3. COMMENTS, LIKES, DELETE & REPORTS
# ============================================================

@router.post("/posts/{post_id}/comments")
async def add_comment(
    post_id: str,
    comment_in: CommentCreate,
    current_user: MongoUser = Depends(get_current_user),
):
    """Add a comment to an APPROVED community post on MongoDB Atlas."""
    if not comment_in.content.strip():
        raise HTTPException(status_code=400, detail="Nội dung bình luận không được để trống.")

    db = MongoDBManager.get_db()
    query = get_post_query(post_id)
    post = await db.community_posts.find_one(query)
    if (
        not post
        or post.get("is_flagged", False)
        or post.get("is_hidden", False)
        or str(post.get("status") or "APPROVED").upper() != "APPROVED"
    ):
        raise HTTPException(status_code=404, detail="Bài viết không tồn tại hoặc chưa được công khai.")

    real_name = (current_user.full_name or getattr(current_user.profile, "full_name", "") or "Thành viên").strip()
    display_name = "Thành viên Ẩn danh" if comment_in.is_anonymous else real_name
    now = datetime.utcnow()

    comment_id = str(ObjectId())
    comment_doc = {
        "id": comment_id,
        "author_id": current_user.id,
        "author_name": display_name,
        "is_author_anonymous": comment_in.is_anonymous,
        "content": comment_in.content.strip(),
        "created_at": now,
        "likes_count": 0,
    }

    await db.community_posts.update_one(
        query,
        {
            "$push": {"comments": comment_doc},
            "$inc": {"comments_count": 1},
            "$set": {"updated_at": now},
        },
    )

    return {
        "message": "Bình luận thành công.",
        "comment": {
            "id": comment_id,
            "author_id": "" if comment_in.is_anonymous else current_user.id,
            "author_name": display_name,
            "is_author_anonymous": comment_in.is_anonymous,
            "content": comment_in.content.strip(),
            "created_at": now.isoformat(),
            "likes_count": 0,
        },
    }


@router.delete("/posts/{post_id}")
async def delete_post(
    post_id: str,
    current_user: MongoUser = Depends(get_current_user),
):
    """Delete own community post (or as Admin/Moderator) and clean up its Cloudinary images."""
    db = MongoDBManager.get_db()
    query = get_post_query(post_id)
    post = await db.community_posts.find_one(query)
    if not post:
        raise HTTPException(status_code=404, detail="Bài viết không tồn tại.")

    post_author_id = str(post.get("author_id", ""))
    if post_author_id != current_user.id and current_user.role not in ["ADMIN", "MODERATOR"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền xóa bài viết của thành viên khác.",
        )

    # Clean up associated images in Cloudinary & media table
    for img in post.get("images") or []:
        pid = img.get("public_id")
        if pid:
            CloudinaryImageService.delete_image(
                pid,
                delivery_type=img.get("delivery_type", "authenticated"),
            )
            await db.community_media_uploads.delete_many({"public_id": pid})

    await db.community_posts.delete_one(query)
    return {"message": "Xóa bài viết thành công.", "post_id": post_id}


@router.post("/posts/{post_id}/like")
async def toggle_like(
    post_id: str,
    current_user: MongoUser = Depends(get_current_user),
):
    """Toggle like on an APPROVED community post."""
    db = MongoDBManager.get_db()
    query = get_post_query(post_id)
    post = await db.community_posts.find_one(query)
    if (
        not post
        or post.get("is_flagged", False)
        or post.get("is_hidden", False)
        or str(post.get("status") or "APPROVED").upper() != "APPROVED"
    ):
        raise HTTPException(status_code=404, detail="Bài viết không tồn tại hoặc chưa được công khai.")

    liked_users = set(post.get("liked_user_ids", []))
    if current_user.id in liked_users:
        await db.community_posts.update_one(
            query,
            {
                "$pull": {"liked_user_ids": current_user.id},
                "$inc": {"likes_count": -1},
            },
        )
        is_liked = False
        new_count = max(0, len(liked_users) - 1)
    else:
        await db.community_posts.update_one(
            query,
            {
                "$addToSet": {"liked_user_ids": current_user.id},
                "$inc": {"likes_count": 1},
            },
        )
        is_liked = True
        new_count = len(liked_users) + 1

    return {
        "message": "Đã cập nhật lượt thích.",
        "is_liked": is_liked,
        "likes_count": new_count,
    }


@router.post("/posts/{post_id}/report")
async def report_post(
    post_id: str,
    report_in: ReportCreate,
    current_user: MongoUser = Depends(get_current_user),
):
    """Report a post with reason and details into MongoDB Atlas community_reports."""
    if not report_in.reason.strip():
        raise HTTPException(status_code=400, detail="Vui lòng cung cấp lý do báo cáo bài viết.")

    db = MongoDBManager.get_db()
    query = get_post_query(post_id)
    post = await db.community_posts.find_one(query)
    if not post:
        raise HTTPException(status_code=404, detail="Bài viết không tồn tại.")

    report_doc = {
        "post_id": str(post["_id"]),
        "post_title": post.get("title", ""),
        "reporter_id": current_user.id,
        "reporter_email": current_user.email,
        "reason": report_in.reason.strip(),
        "details": report_in.details.strip() if report_in.details else None,
        "status": "pending",
        "created_at": datetime.utcnow(),
    }
    result = await db.community_reports.insert_one(report_doc)

    return {
        "message": "Báo cáo của bạn đã được ghi nhận và chuyển tới ban kiểm duyệt.",
        "report_id": str(result.inserted_id),
    }
