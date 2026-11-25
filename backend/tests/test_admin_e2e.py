import time
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.core.mongodb import MongoDBManager


@pytest_asyncio.fixture(autouse=True)
async def setup_mongo():
    await MongoDBManager.connect()
    yield
    await MongoDBManager.close()


@pytest.mark.asyncio
async def test_admin_and_user_rbac_e2e():
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")

    db = MongoDBManager.get_db()
    ts = int(time.time() * 1000)
    user_email = f"test_user_{ts}@mindtrace.ai"
    pwd = "TestUserPassword123!"

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Register regular User
        reg_res = await client.post(
            "/api/v1/auth/register",
            json={"email": user_email, "password": pwd, "full_name": "User Bình Thường"},
        )
        assert reg_res.status_code == 201, reg_res.text
        user_data = reg_res.json()
        user_id = user_data["id"]
        assert user_data["role"] == "USER"

        # 2. Login as regular User
        user_login = await client.post(
            "/api/v1/auth/login",
            json={"email": user_email, "password": pwd},
        )
        assert user_login.status_code == 200
        user_token = user_login.json()["access_token"]
        user_headers = {"Authorization": f"Bearer {user_token}"}

        # 3. Regular User calling /api/v1/admin/dashboard/stats MUST BE 403 Forbidden!
        denied_stats = await client.get("/api/v1/admin/dashboard/stats", headers=user_headers)
        assert denied_stats.status_code == 403, denied_stats.text
        assert "ADMIN" in denied_stats.json().get("detail", "")

        # 4. Regular User calling /api/v1/admin/users MUST BE 403 Forbidden!
        denied_users = await client.get("/api/v1/admin/users", headers=user_headers)
        assert denied_users.status_code == 403

        # 5. Login as bootstrapped Admin
        admin_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "admin@mindtrace.ai", "password": "Admin@MindTrace2026!"},
        )
        assert admin_login.status_code == 200, "Admin account should exist via bootstrap script"
        admin_data = admin_login.json()["user"]
        assert admin_data["role"] == "ADMIN"
        admin_token = admin_login.json()["access_token"]
        admin_headers = {"Authorization": f"Bearer {admin_token}"}

        # 6. Admin calling /api/v1/admin/dashboard/stats MUST SUCCEED (200 OK)
        stats_res = await client.get("/api/v1/admin/dashboard/stats", headers=admin_headers)
        assert stats_res.status_code == 200
        stats = stats_res.json()
        assert "total_users" in stats
        assert stats["total_users"] >= 2

        # 7. Admin calling /api/v1/admin/users MUST SUCCEED (200 OK)
        users_res = await client.get("/api/v1/admin/users?limit=10", headers=admin_headers)
        assert users_res.status_code == 200
        users_list = users_res.json()["items"]
        assert any(u["id"] == user_id for u in users_list)

        # 8. Admin locks test user
        lock_res = await client.patch(
            f"/api/v1/admin/users/{user_id}/status",
            headers=admin_headers,
            json={"is_active": False, "reason": "Kiểm thử khóa tài khoản tự động"},
        )
        assert lock_res.status_code == 200
        assert lock_res.json()["is_active"] is False

        # 9. Verify locked user CANNOT access protected user API (403 Forbidden)
        locked_access = await client.get("/api/v1/profile/me", headers=user_headers)
        assert locked_access.status_code == 403
        assert "khóa" in locked_access.json().get("detail", "").lower()

        # 10. Admin unlocks test user
        unlock_res = await client.patch(
            f"/api/v1/admin/users/{user_id}/status",
            headers=admin_headers,
            json={"is_active": True, "reason": "Mở khóa sau khi hoàn tất kiểm tra"},
        )
        assert unlock_res.status_code == 200
        assert unlock_res.json()["is_active"] is True

        # 11. Unlocked user can access profile again
        unlocked_access = await client.get("/api/v1/profile/me", headers=user_headers)
        assert unlocked_access.status_code == 200

        # 12. Admin attempts to lock themselves -> Guard prevents self-lock (400 Bad Request)
        self_lock_res = await client.patch(
            f"/api/v1/admin/users/{admin_data['id']}/status",
            headers=admin_headers,
            json={"is_active": False, "reason": "Thử tự khóa chính mình"},
        )
        assert self_lock_res.status_code == 400
        assert "chính mình" in self_lock_res.json().get("detail", "")

        # 13. Audit logs verification: ensure actions were recorded in MongoDB Atlas
        audit_res = await client.get("/api/v1/admin/audit-logs?limit=5", headers=admin_headers)
        assert audit_res.status_code == 200
        logs = audit_res.json()
        assert len(logs) > 0
        actions = [l["action"] for l in logs]
        assert "LOCK_USER" in actions or "UNLOCK_USER" in actions

        # 14. Admin broadcasts notification
        broadcast_res = await client.post(
            "/api/v1/admin/notifications/broadcast?title=Test%20Broadcast&message=Nội%20dung%20thử%20nghiệm",
            headers=admin_headers,
        )
        assert broadcast_res.status_code == 200
        assert broadcast_res.json()["recipients_count"] >= 1
