from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status, Response
from pymongo.errors import DuplicateKeyError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import get_current_user, get_db, is_pg_backend, is_user_vip_active, MongoUser
from app.core.mongodb import MongoDBManager
from app.core.security import verify_password, get_password_hash, create_access_token
from app.repositories.user_repository import PGUserRepository
from app.schemas.schemas import UserCreate, UserLogin, UserOut, Token

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def register(user_in: UserCreate, db: Session = Depends(get_db)):
    normalized_email = user_in.email.strip().lower()

    if is_pg_backend():
        if PGUserRepository.get_by_email(db, normalized_email):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email này đã được đăng ký trên hệ thống.",
            )
        try:
            pg_user = PGUserRepository.create_user(
                db,
                email=normalized_email,
                hashed_password=get_password_hash(user_in.password),
                full_name=user_in.full_name.strip(),
                role="USER",
            )
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email này đã được đăng ký trên hệ thống.",
            )
        return UserOut(
            id=pg_user.id,
            email=pg_user.email,
            full_name=pg_user.full_name,
            role=pg_user.role,
            avatar_url=pg_user.avatar_url,
            is_verified=bool(pg_user.is_verified),
            is_vip=False,
            vip_status="free",
            vip_expires_at=None,
            created_at=pg_user.created_at,
        )

    try:
        mongo_db = MongoDBManager.get_db()
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Không thể kết nối đến cơ sở dữ liệu MongoDB Atlas. Vui lòng kiểm tra MONGODB_URI và kết nối mạng.",
        )

    # Check duplicate email
    try:
        existing = await mongo_db.users.find_one({"email": normalized_email})
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Lỗi kết nối cơ sở dữ liệu khi kiểm tra email.",
        )

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email này đã được đăng ký trên hệ thống.",
        )

    now = datetime.utcnow()
    # Password hashed securely with Bcrypt; password_hash is never exposed in response
    doc = {
        "email": normalized_email,
        "password_hash": get_password_hash(user_in.password),
        "full_name": user_in.full_name.strip(),
        "role": "USER",
        "is_active": True,
        "is_verified": False,
        "avatar_url": None,
        "created_at": now,
        "updated_at": now,
    }

    try:
        result = await mongo_db.users.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email này đã được đăng ký trên hệ thống.",
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Lỗi ghi dữ liệu người dùng vào MongoDB Atlas.",
        )

    user_id = str(result.inserted_id)

    return UserOut(
        id=user_id,
        email=normalized_email,
        full_name=doc["full_name"],
        role=doc["role"],
        avatar_url=None,
        is_verified=doc["is_verified"],
        is_vip=False,
        vip_status="free",
        vip_expires_at=None,
        created_at=doc["created_at"],
    )


@router.post("/login", response_model=Token)
async def login(response: Response, login_data: UserLogin, db: Session = Depends(get_db)):
    normalized_email = login_data.email.strip().lower()

    if is_pg_backend():
        pg_user = PGUserRepository.get_by_email(db, normalized_email)
        if not pg_user or not verify_password(login_data.password, pg_user.hashed_password or ""):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Email hoặc mật khẩu không chính xác.",
            )
        if not pg_user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Tài khoản này đã bị khóa.",
            )
        token = create_access_token(subject=pg_user.id, role=pg_user.role)
        is_https_env = settings.ENV.lower() in ("staging", "production")
        response.set_cookie(
            key="access_token",
            value=f"Bearer {token}",
            httponly=True,
            secure=is_https_env,
            samesite="none" if is_https_env else "lax",
            max_age=60 * 60 * 24 * 7,
        )
        active_vip = is_user_vip_active(bool(pg_user.is_vip), pg_user.vip_expires_at)
        return Token(
            access_token=token,
            token_type="bearer",
            user=UserOut(
                id=pg_user.id,
                email=pg_user.email,
                full_name=pg_user.full_name or normalized_email.split("@")[0],
                role=pg_user.role,
                avatar_url=pg_user.avatar_url,
                is_verified=bool(pg_user.is_verified),
                is_vip=active_vip,
                vip_status="vip" if active_vip else "free",
                vip_expires_at=pg_user.vip_expires_at,
                created_at=pg_user.created_at or datetime.utcnow(),
            ),
        )

    try:
        mongo_db = MongoDBManager.get_db()
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Không thể kết nối đến cơ sở dữ liệu MongoDB Atlas. Vui lòng kiểm tra MONGODB_URI và kết nối mạng.",
        )

    try:
        user = await mongo_db.users.find_one({"email": normalized_email})
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Lỗi truy vấn cơ sở dữ liệu MongoDB Atlas khi đăng nhập.",
        )

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email hoặc mật khẩu không chính xác.",
        )

    pwd_hash = user.get("password_hash") or user.get("hashed_password", "")
    if not verify_password(login_data.password, pwd_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email hoặc mật khẩu không chính xác.",
        )

    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản này đã bị khóa.",
        )

    user_id = str(user["_id"])
    role = user.get("role", "USER")
    token = create_access_token(subject=user_id, role=role)

    # Set HTTP-only cookie for secure browser access
    response.set_cookie(
        key="access_token",
        value=f"Bearer {token}",
        httponly=True,
        secure=False,  # Set to True in HTTPS production
        samesite="lax",
        max_age=60 * 60 * 24 * 7,
    )

    full_name = user.get("full_name") or normalized_email.split("@")[0]
    avatar_url = user.get("avatar_url")
    created_at = user.get("created_at") or datetime.utcnow()
    vip_expires_at = user.get("vip_expires_at")
    active_vip = is_user_vip_active(bool(user.get("is_vip", False)), vip_expires_at)

    return Token(
        access_token=token,
        token_type="bearer",
        user=UserOut(
            id=user_id,
            email=user["email"],
            full_name=full_name,
            role=role,
            avatar_url=avatar_url,
            is_verified=user.get("is_verified", False),
            is_vip=active_vip,
            vip_status="vip" if active_vip else "free",
            vip_expires_at=vip_expires_at,
            created_at=created_at,
        ),
    )


@router.post("/logout")
def logout(response: Response):
    is_https_env = settings.ENV.lower() in ("staging", "production")
    response.delete_cookie(
        key="access_token",
        secure=is_https_env,
        samesite="none" if is_https_env else "lax",
    )
    return {"message": "Đăng xuất thành công."}


@router.get("/me", response_model=UserOut)
async def get_me(current_user: MongoUser = Depends(get_current_user)):
    return UserOut(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        avatar_url=current_user.avatar_url,
        is_verified=current_user.is_verified,
        is_vip=current_user.is_vip,
        vip_status="vip" if current_user.is_vip else "free",
        vip_expires_at=current_user.vip_expires_at,
        created_at=current_user.created_at,
    )
