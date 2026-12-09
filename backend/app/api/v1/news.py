"""News & Editorial Articles API (Public/User + Admin CMS).

Strictly separated from Community user posts:
- Public API ONLY exposes non-deleted articles that are PUBLISHED, or SCHEDULED with published_at <= now_utc.
- DRAFT and future SCHEDULED articles are NEVER exposed via public endpoints.
- All HTML content is sanitized server-side via allowlist parser.
"""

from datetime import datetime, timezone
import logging
import secrets
from typing import Any, Dict, List, Literal, Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_current_user_optional, get_db, require_admin, MongoUser
from app.models.pg.schema import PGArticle, PGArticleBookmark, PGArticleCategory, PGAuditLog
from app.services.html_sanitizer import sanitize_article_html, slugify_vi
from app.services.image_service import CloudinaryImageService, validate_and_sanitize_image

logger = logging.getLogger(__name__)

router = APIRouter(tags=["News & Editorial Articles"])

DEFAULT_CATEGORIES = [
    ("Sức khỏe tinh thần", "suc-khoe-tinh-than", "Kiến thức thực hành chăm sóc sức khỏe tinh thần và giảm căng thẳng.", 1),
    ("Lối sống tích cực", "loi-song-tich-cuc", "Thói quen cân bằng, giấc ngủ và nuôi dưỡng năng lượng hàng ngày.", 2),
    ("Kiến thức về cảm xúc", "kien-thuc-ve-cam-xuc", "Hiểu cơ chế cảm xúc, tự nhận thức và giao tiếp lành mạnh.", 3),
    ("Tarot", "tarot", "Góc nhìn chiêm nghiệm và biểu tượng học trong bộ bài Tarot 78 lá.", 4),
    ("Thần số học", "than-so-hoc", "Khám phá bản thân qua các con số Pythagorean mang tính chiêm nghiệm.", 5),
    ("Thông báo nền tảng", "thong-bao-nen-tang", "Cập nhật tính năng, chính sách bảo mật và hướng dẫn sử dụng Mind Trace AI.", 6),
]

MAX_COVER_BYTES = 5 * 1024 * 1024  # 5 MB


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _ensure_default_categories(db: Session) -> List[PGArticleCategory]:
    existing = db.query(PGArticleCategory).order_by(PGArticleCategory.display_order.asc()).all()
    if existing:
        return existing
    created: List[PGArticleCategory] = []
    for name, slug, desc, order in DEFAULT_CATEGORIES:
        cat = PGArticleCategory(name=name, slug=slug, description=desc, display_order=order)
        db.add(cat)
        created.append(cat)
    db.commit()
    return created


def _is_publicly_visible(art: PGArticle, now: datetime) -> bool:
    if art.deleted_at is not None:
        return False
    if art.status == "PUBLISHED":
        return True
    if art.status == "SCHEDULED" and art.published_at is not None:
        pub = _as_utc(art.published_at)
        return pub is not None and pub <= now
    return False


def _serialize_category(cat: Optional[PGArticleCategory]) -> Optional[Dict[str, Any]]:
    if not cat:
        return None
    return {
        "id": cat.id,
        "name": cat.name,
        "slug": cat.slug,
        "description": cat.description,
        "display_order": cat.display_order,
    }


def _serialize_article(
    art: PGArticle,
    cat_map: Dict[str, PGArticleCategory],
    bookmarked_ids: Optional[set[str]] = None,
    include_content: bool = True,
) -> Dict[str, Any]:
    cat = cat_map.get(art.category_id) if art.category_id else None
    effective_status = art.status
    if art.status == "SCHEDULED" and art.published_at and _as_utc(art.published_at) <= _utc_now():
        effective_status = "PUBLISHED"
    return {
        "id": art.id,
        "title": art.title,
        "slug": art.slug,
        "excerpt": art.excerpt or "",
        "content": art.content if include_content else None,
        "cover_image_url": art.cover_image_url,
        "category_id": art.category_id,
        "category": _serialize_category(cat),
        "author_id": art.author_id,
        "author_name": art.author_name,
        "status": art.status,
        "effective_status": effective_status,
        "seo_title": art.seo_title or art.title,
        "meta_description": art.meta_description or art.excerpt or "",
        "canonical_url": art.canonical_url,
        "published_at": art.published_at.isoformat() if art.published_at else None,
        "created_at": art.created_at.isoformat() if art.created_at else None,
        "updated_at": art.updated_at.isoformat() if art.updated_at else None,
        "is_bookmarked": bool(bookmarked_ids and art.id in bookmarked_ids),
    }


def _ensure_unique_slug(db: Session, base_slug: str, exclude_id: Optional[str] = None) -> str:
    candidate = slugify_vi(base_slug)
    q = db.query(PGArticle).filter(PGArticle.slug == candidate)
    if exclude_id:
        q = q.filter(PGArticle.id != exclude_id)
    if not q.first():
        return candidate
    for _ in range(10):
        suffixed = f"{candidate[:170]}-{secrets.token_hex(3)}"
        if not db.query(PGArticle).filter(PGArticle.slug == suffixed).first():
            return suffixed
    return f"{candidate[:160]}-{secrets.token_hex(5)}"


# ============================================================
# SCHEMAS
# ============================================================

class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    slug: Optional[str] = Field(None, max_length=120)
    description: Optional[str] = Field(None, max_length=400)
    display_order: int = 0


class ArticleUpsert(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    slug: Optional[str] = Field(None, max_length=255)
    excerpt: str = Field("", max_length=600)
    content: str = Field("", max_length=200000)
    cover_image_url: Optional[str] = Field(None, max_length=1000)
    category_id: Optional[str] = None
    author_name: Optional[str] = Field(None, max_length=160)
    status: Literal["DRAFT", "SCHEDULED", "PUBLISHED"] = "DRAFT"
    published_at: Optional[datetime] = None
    seo_title: Optional[str] = Field(None, max_length=255)
    meta_description: Optional[str] = Field(None, max_length=320)
    canonical_url: Optional[str] = Field(None, max_length=500)


# ============================================================
# PUBLIC & USER NEWS ENDPOINTS
# ============================================================

@router.get("/news/categories")
def list_news_categories(db: Session = Depends(get_db)):
    cats = _ensure_default_categories(db)
    return [_serialize_category(c) for c in cats]


@router.get("/news")
def list_public_news(
    q: Optional[str] = Query(None, max_length=120),
    category_slug: Optional[str] = Query(None, max_length=120),
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=50),
    current_user: Optional[MongoUser] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    cats = _ensure_default_categories(db)
    cat_map = {c.id: c for c in cats}
    now = _utc_now()

    query = db.query(PGArticle).filter(
        PGArticle.deleted_at.is_(None),
        or_(
            PGArticle.status == "PUBLISHED",
            and_(PGArticle.status == "SCHEDULED", PGArticle.published_at.isnot(None), PGArticle.published_at <= now),
        ),
    )

    if category_slug:
        cat_match = next((c for c in cats if c.slug == category_slug.strip()), None)
        if not cat_match:
            return {"items": [], "total": 0, "page": page, "limit": limit, "total_pages": 0}
        query = query.filter(PGArticle.category_id == cat_match.id)

    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                PGArticle.title.ilike(like),
                PGArticle.excerpt.ilike(like),
                PGArticle.content.ilike(like),
            )
        )

    total = query.count()
    items = (
        query.order_by(PGArticle.published_at.desc(), PGArticle.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    bookmarked_ids: set[str] = set()
    if current_user and items:
        art_ids = [a.id for a in items]
        bms = (
            db.query(PGArticleBookmark.article_id)
            .filter(PGArticleBookmark.user_id == current_user.id, PGArticleBookmark.article_id.in_(art_ids))
            .all()
        )
        bookmarked_ids = {b[0] for b in bms}

    total_pages = (total + limit - 1) // limit if total > 0 else 0
    return {
        "items": [_serialize_article(a, cat_map, bookmarked_ids, include_content=False) for a in items],
        "total": total,
        "page": page,
        "limit": limit,
        "total_pages": total_pages,
    }


@router.get("/news/bookmarks/me")
def list_my_bookmarked_news(
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cats = _ensure_default_categories(db)
    cat_map = {c.id: c for c in cats}
    now = _utc_now()
    bms = (
        db.query(PGArticleBookmark)
        .filter(PGArticleBookmark.user_id == current_user.id)
        .order_by(PGArticleBookmark.created_at.desc())
        .limit(100)
        .all()
    )
    if not bms:
        return {"items": []}
    art_ids = [b.article_id for b in bms]
    articles = db.query(PGArticle).filter(PGArticle.id.in_(art_ids)).all()
    art_map = {a.id: a for a in articles if _is_publicly_visible(a, now)}
    ordered = [art_map[aid] for aid in art_ids if aid in art_map]
    bm_set = set(art_map.keys())
    return {"items": [_serialize_article(a, cat_map, bm_set, include_content=False) for a in ordered]}


@router.get("/news/{slug}")
def get_public_news_detail(
    slug: str,
    current_user: Optional[MongoUser] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    cats = _ensure_default_categories(db)
    cat_map = {c.id: c for c in cats}
    now = _utc_now()
    art = db.query(PGArticle).filter(PGArticle.slug == slug, PGArticle.deleted_at.is_(None)).first()
    if not art or not _is_publicly_visible(art, now):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài viết.")

    bookmarked_ids: set[str] = set()
    if current_user:
        bm = (
            db.query(PGArticleBookmark)
            .filter(PGArticleBookmark.article_id == art.id, PGArticleBookmark.user_id == current_user.id)
            .first()
        )
        if bm:
            bookmarked_ids.add(art.id)

    related_q = db.query(PGArticle).filter(
        PGArticle.id != art.id,
        PGArticle.deleted_at.is_(None),
        or_(
            PGArticle.status == "PUBLISHED",
            and_(PGArticle.status == "SCHEDULED", PGArticle.published_at.isnot(None), PGArticle.published_at <= now),
        ),
    )
    if art.category_id:
        related_q = related_q.filter(PGArticle.category_id == art.category_id)
    related = related_q.order_by(PGArticle.published_at.desc()).limit(4).all()

    data = _serialize_article(art, cat_map, bookmarked_ids, include_content=True)
    data["related"] = [_serialize_article(r, cat_map, include_content=False) for r in related]
    return data


@router.post("/news/{article_id}/bookmark")
def toggle_news_bookmark(
    article_id: str,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = _utc_now()
    art = db.query(PGArticle).filter(PGArticle.id == article_id, PGArticle.deleted_at.is_(None)).first()
    if not art or not _is_publicly_visible(art, now):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài viết.")

    existing = (
        db.query(PGArticleBookmark)
        .filter(PGArticleBookmark.article_id == article_id, PGArticleBookmark.user_id == current_user.id)
        .first()
    )
    if existing:
        db.delete(existing)
        db.commit()
        return {"article_id": article_id, "is_bookmarked": False}

    db.add(PGArticleBookmark(article_id=article_id, user_id=current_user.id))
    db.commit()
    return {"article_id": article_id, "is_bookmarked": True}


# ============================================================
# ADMIN CMS ENDPOINTS
# ============================================================

@router.get("/admin/articles")
def admin_list_articles(
    status_filter: Optional[str] = Query(None, alias="status"),
    category_id: Optional[str] = Query(None),
    q: Optional[str] = Query(None, max_length=120),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    current_admin: MongoUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cats = _ensure_default_categories(db)
    cat_map = {c.id: c for c in cats}
    query = db.query(PGArticle).filter(PGArticle.deleted_at.is_(None))
    if status_filter and status_filter.upper() in ("DRAFT", "SCHEDULED", "PUBLISHED"):
        query = query.filter(PGArticle.status == status_filter.upper())
    if category_id:
        query = query.filter(PGArticle.category_id == category_id)
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(PGArticle.title.ilike(like), PGArticle.excerpt.ilike(like)))

    total = query.count()
    rows = query.order_by(PGArticle.updated_at.desc()).offset((page - 1) * limit).limit(limit).all()
    return {
        "items": [_serialize_article(a, cat_map, include_content=False) for a in rows],
        "total": total,
        "page": page,
        "limit": limit,
        "categories": [_serialize_category(c) for c in cats],
    }


@router.get("/admin/articles/{article_id}")
def admin_get_article(
    article_id: str,
    current_admin: MongoUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cats = _ensure_default_categories(db)
    cat_map = {c.id: c for c in cats}
    art = db.query(PGArticle).filter(PGArticle.id == article_id, PGArticle.deleted_at.is_(None)).first()
    if not art:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài viết.")
    return _serialize_article(art, cat_map, include_content=True)


@router.post("/admin/articles", status_code=status.HTTP_201_CREATED)
def admin_create_article(
    payload: ArticleUpsert,
    current_admin: MongoUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cats = _ensure_default_categories(db)
    cat_map = {c.id: c for c in cats}
    if payload.category_id and payload.category_id not in cat_map:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Danh mục không tồn tại.")

    now = _utc_now()
    published_at = _as_utc(payload.published_at)
    if payload.status == "PUBLISHED" and published_at is None:
        published_at = now
    if payload.status == "SCHEDULED" and published_at is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bài viết lên lịch (SCHEDULED) phải có thời gian xuất bản (published_at).",
        )

    slug = _ensure_unique_slug(db, payload.slug or payload.title)
    clean_html = sanitize_article_html(payload.content)

    art = PGArticle(
        title=payload.title.strip(),
        slug=slug,
        excerpt=payload.excerpt.strip(),
        content=clean_html,
        cover_image_url=(payload.cover_image_url or "").strip() or None,
        category_id=payload.category_id,
        author_id=current_admin.id,
        author_name=(payload.author_name or current_admin.full_name or "Ban Biên Tập Mind Trace AI").strip(),
        status=payload.status,
        seo_title=(payload.seo_title or "").strip() or None,
        meta_description=(payload.meta_description or "").strip() or None,
        canonical_url=(payload.canonical_url or "").strip() or None,
        published_at=published_at,
    )
    db.add(art)
    db.add(
        PGAuditLog(
            admin_id=current_admin.id,
            admin_email=current_admin.email,
            action="ARTICLE_CREATED",
            target_type="article",
            target_id=art.id,
            metadata_json={"slug": slug, "status": payload.status},
        )
    )
    db.commit()
    db.refresh(art)
    return _serialize_article(art, cat_map, include_content=True)


@router.put("/admin/articles/{article_id}")
def admin_update_article(
    article_id: str,
    payload: ArticleUpsert,
    current_admin: MongoUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cats = _ensure_default_categories(db)
    cat_map = {c.id: c for c in cats}
    art = db.query(PGArticle).filter(PGArticle.id == article_id, PGArticle.deleted_at.is_(None)).first()
    if not art:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài viết.")
    if payload.category_id and payload.category_id not in cat_map:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Danh mục không tồn tại.")

    now = _utc_now()
    published_at = _as_utc(payload.published_at) if payload.published_at is not None else art.published_at
    if payload.status == "PUBLISHED" and published_at is None:
        published_at = now
    if payload.status == "SCHEDULED" and published_at is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bài viết lên lịch (SCHEDULED) phải có thời gian xuất bản (published_at).",
        )

    if payload.slug and payload.slug.strip() != art.slug:
        art.slug = _ensure_unique_slug(db, payload.slug, exclude_id=art.id)

    art.title = payload.title.strip()
    art.excerpt = payload.excerpt.strip()
    art.content = sanitize_article_html(payload.content)
    art.cover_image_url = (payload.cover_image_url or "").strip() or None
    art.category_id = payload.category_id
    if payload.author_name:
        art.author_name = payload.author_name.strip()
    art.status = payload.status
    art.published_at = published_at
    art.seo_title = (payload.seo_title or "").strip() or None
    art.meta_description = (payload.meta_description or "").strip() or None
    art.canonical_url = (payload.canonical_url or "").strip() or None
    art.updated_at = now

    db.add(
        PGAuditLog(
            admin_id=current_admin.id,
            admin_email=current_admin.email,
            action="ARTICLE_UPDATED",
            target_type="article",
            target_id=art.id,
            metadata_json={"slug": art.slug, "status": art.status},
        )
    )
    db.commit()
    db.refresh(art)
    return _serialize_article(art, cat_map, include_content=True)


@router.delete("/admin/articles/{article_id}")
def admin_soft_delete_article(
    article_id: str,
    current_admin: MongoUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    art = db.query(PGArticle).filter(PGArticle.id == article_id, PGArticle.deleted_at.is_(None)).first()
    if not art:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài viết.")
    art.deleted_at = _utc_now()
    db.add(
        PGAuditLog(
            admin_id=current_admin.id,
            admin_email=current_admin.email,
            action="ARTICLE_SOFT_DELETED",
            target_type="article",
            target_id=art.id,
            metadata_json={"slug": art.slug},
        )
    )
    db.commit()
    return {"message": "Đã chuyển bài viết vào thùng rác (xóa mềm).", "id": article_id}


@router.post("/admin/articles/categories", status_code=status.HTTP_201_CREATED)
def admin_create_category(
    payload: CategoryCreate,
    current_admin: MongoUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    slug = slugify_vi(payload.slug or payload.name)
    if db.query(PGArticleCategory).filter(PGArticleCategory.slug == slug).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Slug danh mục đã tồn tại.")
    cat = PGArticleCategory(
        name=payload.name.strip(),
        slug=slug,
        description=(payload.description or "").strip() or None,
        display_order=payload.display_order,
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return _serialize_category(cat)


@router.delete("/admin/articles/categories/{cat_id}")
def admin_delete_category(
    cat_id: str,
    current_admin: MongoUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cat = db.query(PGArticleCategory).filter(PGArticleCategory.id == cat_id).first()
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy danh mục.")
    db.delete(cat)
    db.commit()
    return {"message": "Đã xóa danh mục.", "id": cat_id}


@router.post("/admin/articles/upload-cover")
async def admin_upload_article_cover(
    file: UploadFile = File(...),
    current_admin: MongoUser = Depends(require_admin),
):
    raw = await file.read()
    sanitized, meta = validate_and_sanitize_image(raw, filename=file.filename or "", max_bytes=MAX_COVER_BYTES)
    uploaded = CloudinaryImageService.upload_article_cover(sanitized, author_id=current_admin.id)
    return {
        "url": uploaded["url"],
        "public_id": uploaded["public_id"],
        "width": uploaded.get("width") or meta["width"],
        "height": uploaded.get("height") or meta["height"],
    }
