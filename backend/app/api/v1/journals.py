from datetime import datetime
import re
from typing import List, Optional
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, is_pg_backend, MongoUser
from app.core.mongodb import MongoDBManager
from app.repositories.journal_repository import PGJournalRepository
from app.schemas.schemas import JournalCreate, JournalUpdate, JournalOut

router = APIRouter(prefix="/journals", tags=["Personal Journal"])


def _to_journal_out(doc: dict) -> JournalOut:
    return JournalOut(
        id=str(doc["_id"]),
        title=doc.get("title", ""),
        content=doc.get("content", ""),
        mood_score=doc.get("mood_score", 3),
        mood_tag=doc.get("mood_tag", "Bình thường"),
        tags=doc.get("tags", []),
        is_private=doc.get("is_private", True),
        created_at=doc.get("created_at") or datetime.utcnow(),
        updated_at=doc.get("updated_at") or datetime.utcnow(),
    )


@router.get("", response_model=List[JournalOut])
async def get_journals(
    search: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if is_pg_backend():
        docs = PGJournalRepository.list_for_user(db, current_user.id, search=search, skip=skip, limit=limit)
        return [_to_journal_out(d) for d in docs]

    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    query = {"user_id": current_user.id}
    if search and search.strip():
        safe_regex = re.escape(search.strip())
        query["$or"] = [
            {"title": {"$regex": safe_regex, "$options": "i"}},
            {"content": {"$regex": safe_regex, "$options": "i"}},
            {"tags": {"$regex": safe_regex, "$options": "i"}},
        ]

    cursor = mongo_db.journals.find(query).sort("created_at", -1).skip(skip).limit(limit)
    docs = await cursor.to_list(length=limit)
    return [_to_journal_out(d) for d in docs]


@router.post("", response_model=JournalOut, status_code=status.HTTP_201_CREATED)
async def create_journal(
    entry_in: JournalCreate,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if is_pg_backend():
        doc = PGJournalRepository.create(
            db,
            user_id=current_user.id,
            title=entry_in.title,
            content=entry_in.content,
            mood_score=entry_in.mood_score,
            mood_tag=entry_in.mood_tag,
            tags=entry_in.tags,
            is_private=entry_in.is_private,
        )
        return _to_journal_out(doc)

    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    now = datetime.utcnow()
    doc = {
        "user_id": current_user.id,
        "title": entry_in.title.strip(),
        "content": entry_in.content.strip(),
        "mood_score": entry_in.mood_score,
        "mood_tag": entry_in.mood_tag.strip(),
        "tags": entry_in.tags or [],
        "is_private": entry_in.is_private,
        "created_at": now,
        "updated_at": now,
    }

    try:
        result = await mongo_db.journals.insert_one(doc)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Lỗi ghi nhật ký vào cơ sở dữ liệu MongoDB Atlas.",
        )

    doc["_id"] = result.inserted_id
    return _to_journal_out(doc)


@router.patch("/{journal_id}", response_model=JournalOut)
async def update_journal(
    journal_id: str,
    update_data: JournalUpdate,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if is_pg_backend():
        updated = PGJournalRepository.update(
            db,
            journal_id=journal_id,
            user_id=current_user.id,
            title=update_data.title,
            content=update_data.content,
            mood_score=update_data.mood_score,
            mood_tag=update_data.mood_tag,
            tags=update_data.tags,
        )
        if not updated:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy bài nhật ký hoặc bạn không có quyền sửa.",
            )
        return _to_journal_out(updated)

    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    query_conditions = []
    try:
        query_conditions.append({"_id": ObjectId(journal_id), "user_id": current_user.id})
    except bson_errors.InvalidId:
        pass
    query_conditions.append({"_id": journal_id, "user_id": current_user.id})

    existing = await mongo_db.journals.find_one({"$or": query_conditions})
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài nhật ký hoặc bạn không có quyền sửa.",
        )

    updates = {"updated_at": datetime.utcnow()}
    if update_data.title is not None:
        updates["title"] = update_data.title.strip()
    if update_data.content is not None:
        updates["content"] = update_data.content.strip()
    if update_data.mood_score is not None:
        updates["mood_score"] = update_data.mood_score
    if update_data.mood_tag is not None:
        updates["mood_tag"] = update_data.mood_tag.strip()
    if update_data.tags is not None:
        updates["tags"] = update_data.tags

    await mongo_db.journals.update_one({"_id": existing["_id"]}, {"$set": updates})
    updated_doc = await mongo_db.journals.find_one({"_id": existing["_id"]})
    return _to_journal_out(updated_doc)


@router.delete("/{journal_id}", status_code=status.HTTP_200_OK)
async def delete_journal(
    journal_id: str,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if is_pg_backend():
        deleted = PGJournalRepository.delete(db, journal_id=journal_id, user_id=current_user.id)
        if not deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy bài nhật ký hoặc bạn không có quyền xóa.",
            )
        return {"message": "Đã xóa bài nhật ký thành công."}
    try:
        mongo_db = MongoDBManager.get_db()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng.",
        )

    query_conditions = []
    try:
        query_conditions.append({"_id": ObjectId(journal_id), "user_id": current_user.id})
    except bson_errors.InvalidId:
        pass
    query_conditions.append({"_id": journal_id, "user_id": current_user.id})

    result = await mongo_db.journals.delete_one({"$or": query_conditions})
    if result.deleted_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài nhật ký hoặc bạn không có quyền xóa.",
        )

    return {"message": "Đã xóa bài nhật ký thành công."}
