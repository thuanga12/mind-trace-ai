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

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/auth/login",
    auto_error=False,
)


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
        self.is_vip = is_vip
        self.vip_expires_at = vip_expires_at
        self.created_at = created_at or datetime.utcnow()
        self.profile = MongoUserProfile(full_name=full_name, avatar_url=avatar_url)

    def __repr__(self):
        return f"<MongoUser id={self.id} email={self.email} role={self.role}>"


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


async def get_current_user(
    token: Optional[str] = Depends(get_token_from_request),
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

    # Query MongoDB Atlas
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
        created_at=user_doc.get("created_at"),
    )


async def get_current_user_optional(
    token: Optional[str] = Depends(get_token_from_request),
) -> Optional[MongoUser]:
    """Return MongoUser if valid token is provided, or None for guest requests."""
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id: str = payload.get("sub")
        if not user_id:
            return None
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
            created_at=user_doc.get("created_at"),
        )
    except Exception:
        return None


def require_role(allowed_roles: List[str]):
    def role_checker(current_user: MongoUser = Depends(get_current_user)) -> MongoUser:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Tài khoản không có quyền thực hiện thao tác này. Quyền yêu cầu: {allowed_roles}",
            )
        return current_user

    return role_checker


