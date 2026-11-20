import pytest
from datetime import datetime
from bson import ObjectId
from app.core.security import get_password_hash, verify_password, create_access_token, decode_access_token
from app.core.mongodb import mask_mongo_uri
from app.core.deps import MongoUser


def test_mask_mongo_uri():
    raw_uri = "mongodb+srv://admin_user:super_secret_p%40ssword@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority"
    masked = mask_mongo_uri(raw_uri)
    assert "super_secret" not in masked
    assert ":*****@" in masked
    assert "admin_user" in masked
    assert "cluster0.abcde.mongodb.net" in masked


def test_mongo_user_class_compatibility():
    user_id = str(ObjectId())
    user = MongoUser(
        id=user_id,
        email="test@mindtrace.ai",
        full_name="Nguyễn Văn Test",
        role="USER",
        is_active=True,
        is_verified=False,
    )
    assert user.id == user_id
    assert user.email == "test@mindtrace.ai"
    assert user.profile.full_name == "Nguyễn Văn Test"
    assert user.profile.avatar_url is None
    assert user.role == "USER"


def test_password_hashing_and_verification():
    raw = "SecureP@ss2026"
    hashed = get_password_hash(raw)
    assert hashed != raw
    assert verify_password(raw, hashed) is True
    assert verify_password("WrongPassword", hashed) is False


def test_jwt_token_with_mongo_object_id():
    fake_oid = str(ObjectId())
    token = create_access_token(subject=fake_oid, role="USER")
    payload = decode_access_token(token)
    assert payload is not None
    assert payload["sub"] == fake_oid
    assert payload["role"] == "USER"
