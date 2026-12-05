import base64
import re
from datetime import datetime, date
from typing import Optional
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, is_pg_backend, is_user_vip_active, MongoUser
from app.core.mongodb import MongoDBManager
from app.repositories.user_repository import PGUserRepository
from app.schemas.schemas import ProfileOut, ProfileUpdate, AvatarUploadResponse

router = APIRouter(prefix="/profile", tags=["User Profile"])

MAX_AVATAR_BYTES = 2 * 1024 * 1024  # 2MB
ALLOWED_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
DATA_URI_PATTERN = re.compile(r"^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$", re.DOTALL)


def validate_avatar_data_uri(avatar_url: str) -> str:
    """Validate avatar is an allowed base64 image (JPEG/PNG/WEBP), valid magic bytes, and <= 2MB."""
    cleaned = avatar_url.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dữ liệu ảnh đại diện không được để trống.",
        )

    match = DATA_URI_PATTERN.match(cleaned)
    if not match:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Định dạng ảnh không hợp lệ. Chỉ chấp nhận ảnh PNG, JPEG hoặc WEBP.",
        )

    mime_type = match.group(1).lower()
    b64_payload = match.group(2).strip()

    if mime_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Định dạng ảnh không được hỗ trợ. Vui lòng chọn ảnh JPEG, PNG hoặc WEBP.",
        )

    try:
        raw_bytes = base64.b64decode(b64_payload, validate=True)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dữ liệu ảnh base64 không hợp lệ hoặc bị hỏng.",
        )

    if len(raw_bytes) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tệp ảnh rỗng. Vui lòng chọn ảnh hợp lệ.",
        )

    if len(raw_bytes) > MAX_AVATAR_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dung lượng ảnh vượt quá giới hạn 2MB. Vui lòng chọn ảnh nhỏ hơn.",
        )

    # Verify magic bytes match declared image format
    is_jpeg = raw_bytes[:3] == b"\xff\xd8\xff"
    is_png = raw_bytes[:8] == b"\x89PNG\r\n\x1a\n"
    is_webp = len(raw_bytes) >= 12 and raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP"

    if mime_type in {"image/jpeg", "image/jpg"} and not is_jpeg:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nội dung tệp không phải là ảnh JPEG hợp lệ.",
        )
    if mime_type == "image/png" and not is_png:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nội dung tệp không phải là ảnh PNG hợp lệ.",
        )
    if mime_type == "image/webp" and not is_webp:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nội dung tệp không phải là ảnh WEBP hợp lệ.",
        )

    return cleaned


def _build_user_id_query(user_id: str) -> dict:
    conditions = [{"_id": user_id}]
    try:
        conditions.append({"_id": ObjectId(user_id)})
    except bson_errors.InvalidId:
        pass
    return {"$or": conditions}


def _format_profile_out(user_doc: dict) -> ProfileOut:
    vip_expires_at = user_doc.get("vip_expires_at")
    active_vip = is_user_vip_active(bool(user_doc.get("is_vip", False)), vip_expires_at)

    raw_birth = user_doc.get("birth_date")
    if isinstance(raw_birth, (datetime, date)):
        birth_date_str: Optional[str] = raw_birth.strftime("%Y-%m-%d")
    elif isinstance(raw_birth, str) and raw_birth.strip():
        birth_date_str = raw_birth.strip()[:10]
    else:
        birth_date_str = None

    return ProfileOut(
        id=str(user_doc["_id"]),
        email=user_doc.get("email", ""),
        full_name=user_doc.get("full_name") or "",
        avatar_url=user_doc.get("avatar_url"),
        birth_date=birth_date_str,
        address=user_doc.get("address"),
        role=user_doc.get("role", "USER"),
        is_verified=bool(user_doc.get("is_verified", False)),
        is_vip=active_vip,
        vip_status="vip" if active_vip else "free",
        vip_expires_at=vip_expires_at,
        created_at=user_doc.get("created_at") or datetime.utcnow(),
    )


@router.get("/me", response_model=ProfileOut)
async def get_my_profile(
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return full private profile (including birth_date & address) strictly for the authenticated owner."""
    if is_pg_backend():
        pg_user = PGUserRepository.get_by_id(db, current_user.id)
        if not pg_user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy hồ sơ người dùng.",
            )
        return _format_profile_out(PGUserRepository.to_profile_dict(pg_user))

    mongo_db = MongoDBManager.get_db()
    user_doc = await mongo_db.users.find_one(_build_user_id_query(current_user.id))
    if not user_doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy hồ sơ người dùng.",
        )
    return _format_profile_out(user_doc)


@router.put("/me", response_model=ProfileOut)
async def update_my_profile(
    profile_in: ProfileUpdate,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Update authenticated user's own profile fields ONLY.
    Allow-listed fields: full_name, birth_date, address, avatar_url (or remove_avatar).
    Never modifies email, role, is_verified, is_vip, vip_status, vip_expires_at, or age.
    """
    fields_set = profile_in.model_fields_set

    if is_pg_backend():
        full_name_val = ...
        birth_date_val = ...
        address_val = ...
        avatar_url_val = ...

        if "full_name" in fields_set and profile_in.full_name is not None:
            full_name_val = profile_in.full_name.strip()

        if "birth_date" in fields_set:
            birth_date_val = None if profile_in.birth_date is None else profile_in.birth_date.strftime("%Y-%m-%d")

        if "address" in fields_set:
            if profile_in.address is None or profile_in.address.strip() == "":
                address_val = None
            else:
                address_val = profile_in.address.strip()

        if profile_in.remove_avatar:
            avatar_url_val = None
        elif "avatar_url" in fields_set:
            if profile_in.avatar_url is None or profile_in.avatar_url.strip() == "":
                avatar_url_val = None
            else:
                avatar_url_val = validate_avatar_data_uri(profile_in.avatar_url)

        updated_user = PGUserRepository.update_profile(
            db,
            current_user.id,
            full_name=full_name_val,
            birth_date=birth_date_val,
            address=address_val,
            avatar_url=avatar_url_val,
        )
        if not updated_user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy hồ sơ sau khi cập nhật.",
            )

        # Keep linked Professional / Reader card in sync when a PROFESSIONAL edits /profile
        if str(updated_user.role or "").upper() == "PROFESSIONAL":
            pro_sync: dict = {}
            if "full_name" in fields_set and full_name_val is not None:
                pro_sync["full_name"] = full_name_val
            if profile_in.remove_avatar or "avatar_url" in fields_set:
                pro_sync["avatar_url"] = updated_user.avatar_url or ""
            if pro_sync:
                pro_sync["updated_at"] = datetime.utcnow()
                mongo_db = MongoDBManager.get_db()
                await mongo_db.professionals.update_one(
                    {"user_id": current_user.id},
                    {"$set": pro_sync},
                )

        return _format_profile_out(PGUserRepository.to_profile_dict(updated_user))

    mongo_db = MongoDBManager.get_db()
    query = _build_user_id_query(current_user.id)

    update_fields: dict = {"updated_at": datetime.utcnow()}

    if "full_name" in fields_set and profile_in.full_name is not None:
        update_fields["full_name"] = profile_in.full_name.strip()

    if "birth_date" in fields_set:
        if profile_in.birth_date is None:
            update_fields["birth_date"] = None
        else:
            update_fields["birth_date"] = profile_in.birth_date.strftime("%Y-%m-%d")

    if "address" in fields_set:
        if profile_in.address is None or profile_in.address.strip() == "":
            update_fields["address"] = None
        else:
            update_fields["address"] = profile_in.address.strip()

    if profile_in.remove_avatar:
        update_fields["avatar_url"] = None
    elif "avatar_url" in fields_set:
        if profile_in.avatar_url is None or profile_in.avatar_url.strip() == "":
            update_fields["avatar_url"] = None
        else:
            update_fields["avatar_url"] = validate_avatar_data_uri(profile_in.avatar_url)

    await mongo_db.users.update_one(query, {"$set": update_fields})
    updated_doc = await mongo_db.users.find_one(query)
    if not updated_doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy hồ sơ sau khi cập nhật.",
        )

    return _format_profile_out(updated_doc)


@router.delete("/me/avatar", response_model=AvatarUploadResponse)
async def remove_my_avatar(
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove authenticated user's avatar."""
    if is_pg_backend():
        PGUserRepository.remove_avatar(db, current_user.id)
        if str(current_user.role or "").upper() == "PROFESSIONAL":
            mongo_db = MongoDBManager.get_db()
            await mongo_db.professionals.update_one(
                {"user_id": current_user.id},
                {"$set": {"avatar_url": "", "updated_at": datetime.utcnow()}},
            )
        return AvatarUploadResponse(avatar_url=None, message="Đã xóa ảnh đại diện thành công.")

    mongo_db = MongoDBManager.get_db()
    query = _build_user_id_query(current_user.id)
    await mongo_db.users.update_one(
        query,
        {"$set": {"avatar_url": None, "updated_at": datetime.utcnow()}},
    )
    return AvatarUploadResponse(avatar_url=None, message="Đã xóa ảnh đại diện thành công.")


@router.put("/{target_user_id}", response_model=ProfileOut)
async def reject_other_user_profile_update(
    target_user_id: str,
    profile_in: ProfileUpdate,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Explicitly reject attempts to edit another user's profile."""
    if target_user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền chỉnh sửa hồ sơ của tài khoản khác.",
        )
    return await update_my_profile(profile_in=profile_in, current_user=current_user, db=db)
