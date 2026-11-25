import pytest
from datetime import datetime
from bson import ObjectId
from fastapi import HTTPException

from app.core.deps import MongoUser, require_admin
from app.core.security import create_access_token, decode_access_token
from app.services.audit_service import record_audit_log


def test_require_admin_with_admin_role():
    admin_user = MongoUser(
        id=str(ObjectId()),
        email="admin@mindtrace.ai",
        full_name="Quản trị viên Hệ thống",
        role="ADMIN",
        is_active=True,
    )
    result = require_admin(current_user=admin_user)
    assert result.role == "ADMIN"
    assert result.email == "admin@mindtrace.ai"


def test_require_admin_blocks_regular_user():
    normal_user = MongoUser(
        id=str(ObjectId()),
        email="user@mindtrace.ai",
        full_name="Người dùng bình thường",
        role="USER",
        is_active=True,
    )
    with pytest.raises(HTTPException) as exc_info:
        require_admin(current_user=normal_user)
    assert exc_info.value.status_code == 403
    assert "ADMIN" in exc_info.value.detail


def test_require_admin_blocks_moderator_and_pro():
    mod_user = MongoUser(
        id=str(ObjectId()),
        email="mod@mindtrace.ai",
        full_name="Kiểm duyệt viên",
        role="MODERATOR",
        is_active=True,
    )
    with pytest.raises(HTTPException) as exc_info:
        require_admin(current_user=mod_user)
    assert exc_info.value.status_code == 403

    pro_user = MongoUser(
        id=str(ObjectId()),
        email="pro@mindtrace.ai",
        full_name="Chuyên gia tâm lý",
        role="PROFESSIONAL",
        is_active=True,
    )
    with pytest.raises(HTTPException) as exc_info:
        require_admin(current_user=pro_user)
    assert exc_info.value.status_code == 403


def test_jwt_admin_role_preservation():
    admin_id = str(ObjectId())
    token = create_access_token(subject=admin_id, role="ADMIN")
    payload = decode_access_token(token)
    assert payload is not None
    assert payload["sub"] == admin_id
    assert payload["role"] == "ADMIN"


@pytest.mark.asyncio
async def test_audit_log_filters_sensitive_fields():
    class MockCollection:
        def __init__(self):
            self.docs = []
        async def insert_one(self, doc):
            self.docs.append(doc)
            class Result:
                inserted_id = ObjectId()
            return Result()

    class MockDB:
        def __init__(self):
            self.audit_logs = MockCollection()

    mock_db = MockDB()
    logged = await record_audit_log(
        db=mock_db,
        admin_id="admin-123",
        admin_email="admin@mindtrace.ai",
        action="CHANGE_USER_ROLE",
        target_type="user",
        target_id="user-456",
        reason="Nâng quyền kiểm duyệt viên",
        metadata={
            "password": "super-secret-password-should-be-omitted",
            "token": "secret-token-should-be-omitted",
            "safe_note": "Approved by board",
        },
    )

    assert len(mock_db.audit_logs.docs) == 1
    doc = mock_db.audit_logs.docs[0]
    assert doc["action"] == "CHANGE_USER_ROLE"
    assert "password" not in doc["metadata"]
    assert "token" not in doc["metadata"]
    assert doc["metadata"]["safe_note"] == "Approved by board"
