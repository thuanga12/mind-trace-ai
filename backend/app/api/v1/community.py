from datetime import datetime
from typing import List, Optional
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.deps import get_current_user, get_current_user_optional, MongoUser
from app.core.mongodb import MongoDBManager
from app.schemas.schemas import (
    CommentCreate,
    CommunityCommentOut,
    CommunityPostCreate,
    CommunityPostOut,
    ReportCreate,
)

router = APIRouter(prefix="/community", tags=["Social Community"])


def get_post_query(post_id: str) -> dict:
    conditions = [{"_id": post_id}]
    try:
        conditions.append({"_id": ObjectId(post_id)})
    except bson_errors.InvalidId:
        pass
    return {"$or": conditions}


@router.get("/posts", response_model=List[CommunityPostOut])
async def get_posts(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    current_user: Optional[MongoUser] = Depends(get_current_user_optional),
):
    """Retrieve community posts from MongoDB Atlas, sorted newest first."""
    db = MongoDBManager.get_db()
    cursor = (
        db.community_posts.find({"is_flagged": {"$ne": True}})
        .sort("created_at", -1)
        .skip(skip)
        .limit(limit)
    )
    posts = await cursor.to_list(length=limit)

    current_user_id = current_user.id if current_user else None
    out = []
    for p in posts:
        post_id = str(p["_id"])
        is_anonymous = bool(p.get("is_anonymous", False))
        author_name = "Thành viên Ẩn danh" if is_anonymous else (p.get("author_name") or "Thành viên")

        liked_users = p.get("liked_user_ids", [])
        is_liked = bool(current_user_id and current_user_id in liked_users)
        likes_count = max(0, int(p.get("likes_count", len(liked_users))))

        raw_comments = p.get("comments", [])
        formatted_comments = []
        for c in raw_comments:
            c_is_anon = bool(c.get("is_author_anonymous", False))
            c_author_name = "Thành viên Ẩn danh" if c_is_anon else (c.get("author_name") or "Thành viên")
            c_created = c.get("created_at") or datetime.utcnow()
            formatted_comments.append(
                CommunityCommentOut(
                    id=str(c.get("id") or ObjectId()),
                    author_id=str(c.get("author_id", "")),
                    author_name=c_author_name,
                    is_author_anonymous=c_is_anon,
                    content=c.get("content", ""),
                    created_at=c_created,
                    likes_count=int(c.get("likes_count", 0)),
                )
            )

        comments_count = max(len(formatted_comments), int(p.get("comments_count", 0)))
        created_at = p.get("created_at") or datetime.utcnow()

        out.append(
            CommunityPostOut(
                id=post_id,
                author_id=str(p.get("author_id", "")),
                author_name=author_name,
                is_anonymous=is_anonymous,
                title=p.get("title", ""),
                content=p.get("content", ""),
                tags=p.get("tags") or [],
                likes_count=likes_count,
                comments_count=comments_count,
                is_liked_by_user=is_liked,
                created_at=created_at,
                comments=formatted_comments,
            )
        )
    return out


@router.post("/posts", response_model=CommunityPostOut, status_code=status.HTTP_201_CREATED)
async def create_post(
    post_in: CommunityPostCreate,
    current_user: MongoUser = Depends(get_current_user),
):
    """Create a new community post on MongoDB Atlas."""
    if not post_in.title.strip():
        raise HTTPException(status_code=400, detail="Tiêu đề bài viết không được để trống.")
    if not post_in.content.strip():
        raise HTTPException(status_code=400, detail="Nội dung bài viết không được để trống.")

    db = MongoDBManager.get_db()
    now = datetime.utcnow()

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
        "likes_count": 0,
        "liked_user_ids": [],
        "comments_count": 0,
        "comments": [],
        "is_flagged": False,
        "created_at": now,
        "updated_at": now,
    }

    result = await db.community_posts.insert_one(doc)
    post_id = str(result.inserted_id)

    return CommunityPostOut(
        id=post_id,
        author_id=current_user.id,
        author_name=display_name,
        is_anonymous=post_in.is_anonymous,
        title=doc["title"],
        content=doc["content"],
        tags=clean_tags,
        likes_count=0,
        comments_count=0,
        is_liked_by_user=False,
        created_at=now,
        comments=[],
    )


@router.post("/posts/{post_id}/comments")
async def add_comment(
    post_id: str,
    comment_in: CommentCreate,
    current_user: MongoUser = Depends(get_current_user),
):
    """Add a comment to a community post on MongoDB Atlas."""
    if not comment_in.content.strip():
        raise HTTPException(status_code=400, detail="Nội dung bình luận không được để trống.")

    db = MongoDBManager.get_db()
    query = get_post_query(post_id)
    post = await db.community_posts.find_one(query)
    if not post or post.get("is_flagged", False):
        raise HTTPException(status_code=404, detail="Bài viết không tồn tại hoặc đã bị ẩn.")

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
            "author_id": current_user.id,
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
    """Delete own community post. Moderators and admins can also delete."""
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

    await db.community_posts.delete_one(query)
    return {"message": "Xóa bài viết thành công.", "post_id": post_id}


@router.post("/posts/{post_id}/like")
async def toggle_like(
    post_id: str,
    current_user: MongoUser = Depends(get_current_user),
):
    """Toggle like on a community post."""
    db = MongoDBManager.get_db()
    query = get_post_query(post_id)
    post = await db.community_posts.find_one(query)
    if not post:
        raise HTTPException(status_code=404, detail="Bài viết không tồn tại.")

    liked_users = set(post.get("liked_user_ids", []))
    if current_user.id in liked_users:
        # Unlike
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
        # Like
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
