from typing import Generator, Optional, List
from datetime import datetime
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from jose import jwt
from bson import ObjectId, errors as bson_errors

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.mongodb import MongoDBManager
from app.repositories.user_repository import PGUserRepository


def is_pg_backend() -> bool:
    """Return True when the active backend database is PostgreSQL/SQLAlchemy."""
    return settings.DATABASE_BACKEND.strip().lower() in {"postgresql", "postgres", "pg", "sql"}

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/auth/login",
    auto_error=False,
)


def is_user_vip_active(is_vip: bool, vip_expires_at: Optional[datetime]) -> bool:
    """Check whether VIP flag is enabled and expiry timestamp is still in the future."""
    if not is_vip or not vip_expires_at:
        return False
    now = datetime.utcnow()
    expires = vip_expires_at.replace(tzinfo=None) if vip_expires_at.tzinfo is not None else vip_expires_at
    return expires > now


class MongoUserProfile:
    def __init__(self, full_name: str = "", avatar_url: Optional[str] = None):
        self.full_name = full_name
        self.avatar_url = avatar_url


class MongoUser:
    """Unified user representation from MongoDB Atlas compatible with existing endpoints."""
    def __init__(
        self,
        id: str,
        email: str,
        full_name: str = "",
        role: str = "USER",
        is_active: bool = True,
        is_verified: bool = False,
        avatar_url: Optional[str] = None,
        birth_date: Optional[str] = None,
        address: Optional[str] = None,
        is_vip: bool = False,
        vip_expires_at: Optional[datetime] = None,
        created_at: Optional[datetime] = None,
    ):
        self.id = str(id)
        self.email = email
        self.full_name = full_name
        self.role = role
        self.is_active = is_active
        self.is_verified = is_verified
        self.avatar_url = avatar_url
        self.birth_date = birth_date
        self.address = address
        self.raw_is_vip = bool(is_vip)
        self.vip_expires_at = vip_expires_at
        self.is_vip = is_user_vip_active(bool(is_vip), vip_expires_at)
        self.created_at = created_at or datetime.utcnow()
        self.profile = MongoUserProfile(full_name=full_name, avatar_url=avatar_url)

    def __repr__(self):
        return f"<MongoUser id={self.id} email={self.email} role={self.role} is_vip={self.is_vip}>"


def get_db() -> Generator:
    """Relational SQLite database session for non-auth modules."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_token_from_request(
    request: Request,
    bearer_token: Optional[str] = Depends(oauth2_scheme),
) -> Optional[str]:
    # Check Authorization header first
    if bearer_token:
        return bearer_token
    # Check HTTP-only cookie
    cookie_token = request.cookies.get("access_token")
    if cookie_token:
        if cookie_token.startswith("Bearer "):
            return cookie_token[7:]
        return cookie_token
    return None


def _pg_user_to_current_user(pg_user) -> MongoUser:
    profile = pg_user.profile
    return MongoUser(
        id=str(pg_user.id),
        email=pg_user.email,
        full_name=pg_user.full_name,
        role=pg_user.role,
        is_active=bool(pg_user.is_active),
        is_verified=bool(pg_user.is_verified),
        avatar_url=pg_user.avatar_url or (profile.avatar_url if profile else None),
        birth_date=profile.date_of_birth if profile else None,
        address=profile.address if profile else None,
        is_vip=bool(pg_user.is_vip),
        vip_expires_at=pg_user.vip_expires_at,
        created_at=pg_user.created_at,
    )


CurrentUser = MongoUser


async def get_current_user(
    token: Optional[str] = Depends(get_token_from_request),
    db: Session = Depends(get_db),
) -> MongoUser:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Không thể xác thực thông tin tài khoản. Vui lòng đăng nhập lại.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if not token:
        raise credentials_exception

    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id: str = payload.get("sub")
        if not user_id:
            raise credentials_exception
    except Exception:
        raise credentials_exception

    if is_pg_backend():
        pg_user = PGUserRepository.get_by_id(db, user_id)
        if not pg_user:
            raise credentials_exception
        if not pg_user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Tài khoản này đã bị tạm khóa.",
            )
        return _pg_user_to_current_user(pg_user)

    # Legacy MongoDB Atlas path
    try:
        mongo_db = MongoDBManager.get_db()
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Không thể kết nối cơ sở dữ liệu MongoDB Atlas để xác thực tài khoản.",
        )

    # Search by ObjectId or string id
    query_conditions = []
    try:
        query_conditions.append({"_id": ObjectId(user_id)})
    except bson_errors.InvalidId:
        pass
    query_conditions.append({"_id": user_id})

    try:
        user_doc = await mongo_db.users.find_one({"$or": query_conditions})
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Lỗi truy vấn cơ sở dữ liệu MongoDB Atlas.",
        )

    if not user_doc:
        raise credentials_exception

    if not user_doc.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản này đã bị tạm khóa.",
        )

    return MongoUser(
        id=str(user_doc["_id"]),
        email=user_doc.get("email", ""),
        full_name=user_doc.get("full_name", ""),
        role=user_doc.get("role", "USER"),
        is_active=user_doc.get("is_active", True),
        is_verified=user_doc.get("is_verified", False),
        avatar_url=user_doc.get("avatar_url"),
        birth_date=user_doc.get("birth_date"),
        address=user_doc.get("address"),
        is_vip=bool(user_doc.get("is_vip", False)),
        vip_expires_at=user_doc.get("vip_expires_at"),
        created_at=user_doc.get("created_at"),
    )


async def get_current_user_optional(
    token: Optional[str] = Depends(get_token_from_request),
    db: Session = Depends(get_db),
) -> Optional[MongoUser]:
    """Return CurrentUser if valid token is provided, or None for guest requests."""
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id: str = payload.get("sub")
        if not user_id:
            return None
        if is_pg_backend():
            pg_user = PGUserRepository.get_by_id(db, user_id)
            if not pg_user or not pg_user.is_active:
                return None
            return _pg_user_to_current_user(pg_user)
        mongo_db = MongoDBManager.get_db()
        query_conditions = []
        try:
            query_conditions.append({"_id": ObjectId(user_id)})
        except bson_errors.InvalidId:
            pass
        query_conditions.append({"_id": user_id})
        user_doc = await mongo_db.users.find_one({"$or": query_conditions})
        if not user_doc or not user_doc.get("is_active", True):
            return None
        return MongoUser(
            id=str(user_doc["_id"]),
            email=user_doc.get("email", ""),
            full_name=user_doc.get("full_name", ""),
            role=user_doc.get("role", "USER"),
            is_active=user_doc.get("is_active", True),
            is_verified=user_doc.get("is_verified", False),
            avatar_url=user_doc.get("avatar_url"),
            birth_date=user_doc.get("birth_date"),
            address=user_doc.get("address"),
            is_vip=bool(user_doc.get("is_vip", False)),
            vip_expires_at=user_doc.get("vip_expires_at"),
            created_at=user_doc.get("created_at"),
        )
    except Exception:
        return None


def require_vip(current_user: MongoUser = Depends(get_current_user)) -> MongoUser:
    """Server-side VIP entitlement and expiry guard."""
    if not is_user_vip_active(current_user.raw_is_vip, current_user.vip_expires_at):
        if current_user.raw_is_vip and current_user.vip_expires_at is not None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Gói VIP của bạn đã hết hạn. Vui lòng gia hạn tại trang /vip để tiếp tục sử dụng tính năng chuyên sâu.",
            )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tính năng chuyên sâu này chỉ dành cho thành viên VIP. Vui lòng nâng cấp gói VIP tại /vip.",
        )
    return current_user


def require_role(allowed_roles: List[str]):
    def role_checker(current_user: MongoUser = Depends(get_current_user)) -> MongoUser:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Tài khoản không có quyền thực hiện thao tác này. Quyền yêu cầu: {allowed_roles}",
            )
        return current_user

    return role_checker


def require_admin(current_user: MongoUser = Depends(get_current_user)) -> MongoUser:
    """Strict authorization dependency: guarantees caller is an active ADMIN."""
    if current_user.role != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Quyền truy cập bị từ chối. Khu vực này chỉ dành riêng cho Quản trị viên (ADMIN).",
        )
    return current_user


def require_moderator_or_admin(current_user: MongoUser = Depends(get_current_user)) -> MongoUser:
    """Guarantees caller is an active ADMIN or MODERATOR for community moderation."""
    if current_user.role not in ["ADMIN", "MODERATOR"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Quyền truy cập bị từ chối. Chỉ Quản trị viên (ADMIN) hoặc Kiểm duyệt viên (MODERATOR) mới có quyền thực hiện thao tác này.",
        )
    return current_user


def require_professional(current_user: MongoUser = Depends(get_current_user)) -> MongoUser:
    """Guarantees caller is authenticated and has the role == 'PROFESSIONAL'."""
    if current_user.role != "PROFESSIONAL":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Quyền truy cập bị từ chối. Khu vực này chỉ dành riêng cho Người cung cấp dịch vụ Tarot & Thần số học (PROFESSIONAL).",
        )
    return current_user


def require_verified_professional(current_user: MongoUser = Depends(get_current_user)) -> MongoUser:
    """Guarantees caller is an active, approved PROFESSIONAL provider."""
    if current_user.role != "PROFESSIONAL":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Quyền truy cập bị từ chối. Khu vực này chỉ dành riêng cho Người cung cấp dịch vụ Tarot & Thần số học (PROFESSIONAL).",
        )
    if not current_user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hồ sơ dịch vụ Tarot & Thần số học của bạn đang chờ Quản trị viên (Admin) kiểm duyệt. Bạn có thể cập nhật hồ sơ trong khi chờ duyệt.",
        )
    return current_user




