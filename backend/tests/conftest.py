import os
from datetime import datetime
import pytest
from app.core.config import settings
from app.core.mongodb import MongoDBManager
from app.core.security import get_password_hash

# Force an isolated test database for all pytest runs.
# Never allow tests to write to or modify the production database 'mind_trace_ai'.
TEST_DB_NAME = os.environ.get("MONGODB_TEST_DB_NAME", "mind_trace_ai_test")
if TEST_DB_NAME == "mind_trace_ai":
    raise RuntimeError(
        "Refusing to run pytest against production database 'mind_trace_ai'. "
        "Set MONGODB_TEST_DB_NAME to a separate test database."
    )

settings.MONGODB_DB_NAME = TEST_DB_NAME
MongoDBManager.db_name = TEST_DB_NAME

_original_connect = MongoDBManager.connect.__func__


@classmethod
async def _test_connect(cls):
    settings.MONGODB_DB_NAME = TEST_DB_NAME
    cls.db_name = TEST_DB_NAME
    await _original_connect(cls)
    if cls.is_connected and cls.client is not None:
        db = cls.client[TEST_DB_NAME]
        # Ensure test admin exists in the isolated test DB for admin E2E tests
        existing_admin = await db.users.find_one({"email": "admin@mindtrace.ai"})
        if not existing_admin:
            now = datetime.utcnow()
            await db.users.insert_one({
                "email": "admin@mindtrace.ai",
                "full_name": "Quản trị viên Test",
                "hashed_password": get_password_hash("Admin@MindTrace2026!"),
                "role": "ADMIN",
                "is_active": True,
                "is_verified": True,
                "is_vip": True,
                "created_at": now,
                "updated_at": now,
            })


MongoDBManager.connect = _test_connect
