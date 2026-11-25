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
async def test_community_e2e_atlas_flow():
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Register User A and User B
        import time
        ts = int(time.time() * 1000)
        email_a = f"comm_user_a_{ts}@example.com"
        email_b = f"comm_user_b_{ts}@example.com"
        pwd = "TestPassword123!"

        res_a = await client.post(
            "/api/v1/auth/register",
            json={"email": email_a, "password": pwd, "full_name": "Nguyen Van A"}
        )
        assert res_a.status_code == 201, res_a.text

        res_login_a = await client.post(
            "/api/v1/auth/login",
            json={"email": email_a, "password": pwd}
        )
        assert res_login_a.status_code == 200, res_login_a.text
        token_a = res_login_a.json()["access_token"]
        headers_a = {"Authorization": f"Bearer {token_a}"}

        res_b = await client.post(
            "/api/v1/auth/register",
            json={"email": email_b, "password": pwd, "full_name": "Tran Thi B"}
        )
        assert res_b.status_code == 201, res_b.text

        res_login_b = await client.post(
            "/api/v1/auth/login",
            json={"email": email_b, "password": pwd}
        )
        assert res_login_b.status_code == 200, res_login_b.text
        token_b = res_login_b.json()["access_token"]
        headers_b = {"Authorization": f"Bearer {token_b}"}

        # 1. User A creates a post -> defaults to PENDING
        post_data = {
            "title": f"Chia sẻ về vượt qua áp lực deadline {ts}",
            "content": "Hôm nay mình đã tìm được cách chia nhỏ mục tiêu và cảm thấy dễ thở hơn nhiều.",
            "tags": ["Chia sẻ", "Động lực"],
            "is_anonymous": False,
        }
        res_post = await client.post("/api/v1/community/posts", json=post_data, headers=headers_a)
        assert res_post.status_code == 201, res_post.text
        post_obj = res_post.json()
        post_id = post_obj["id"]
        assert post_obj["title"] == post_data["title"]
        assert post_obj["author_name"] == "Nguyen Van A"
        assert post_obj["is_anonymous"] is False
        assert post_obj["status"] == "PENDING"

        # 1b. Admin approves the post so it appears in public feed
        res_admin = await client.post(
            "/api/v1/auth/login",
            json={"email": "admin@mindtrace.ai", "password": "Admin@MindTrace2026!"},
        )
        assert res_admin.status_code == 200
        admin_headers = {"Authorization": f"Bearer {res_admin.json()['access_token']}"}
        res_approve = await client.patch(
            f"/api/v1/admin/moderation/posts/{post_id}/review",
            json={"action": "APPROVE"},
            headers=admin_headers,
        )
        assert res_approve.status_code == 200, res_approve.text

        # 2. User B gets posts list and verifies User A's approved post is at the top
        res_list = await client.get("/api/v1/community/posts?limit=10", headers=headers_b)
        assert res_list.status_code == 200
        posts = res_list.json()
        assert len(posts) > 0
        found_post = next((p for p in posts if p["id"] == post_id), None)
        assert found_post is not None
        assert found_post["author_id"] == post_obj["author_id"]

        # 3. User B comments on User A's post
        comment_payload = {
            "content": "Cảm ơn bạn đã chia sẻ, mình cũng đang áp dụng phương pháp này!",
            "is_anonymous": False
        }
        res_comment = await client.post(
            f"/api/v1/community/posts/{post_id}/comments",
            json=comment_payload,
            headers=headers_b,
        )
        assert res_comment.status_code == 200, res_comment.text
        comment_resp = res_comment.json()
        assert "comment" in comment_resp
        assert comment_resp["comment"]["author_name"] == "Tran Thi B"

        # 4. User B likes the post
        res_like = await client.post(f"/api/v1/community/posts/{post_id}/like", headers=headers_b)
        assert res_like.status_code == 200
        assert res_like.json()["is_liked"] is True
        assert res_like.json()["likes_count"] == 1

        # 5. User B reports the post
        report_payload = {
            "reason": "Nội dung spam hoặc quảng cáo thương mại trái phép",
            "details": "Kiểm tra kiểm duyệt thử nghiệm."
        }
        res_report = await client.post(
            f"/api/v1/community/posts/{post_id}/report",
            json=report_payload,
            headers=headers_b,
        )
        assert res_report.status_code == 200, res_report.text
        assert "report_id" in res_report.json()

        # 6. Verify report is persisted in MongoDB Atlas
        db = MongoDBManager.get_db()
        saved_report = await db.community_reports.find_one({"post_id": post_id})
        assert saved_report is not None
        assert saved_report["reason"] == report_payload["reason"]
        assert saved_report["reporter_email"] == email_b

        # 7. Verify post reload contains the comment and updated like count
        res_reload = await client.get("/api/v1/community/posts?limit=10", headers=headers_b)
        assert res_reload.status_code == 200
        reloaded_post = next(p for p in res_reload.json() if p["id"] == post_id)
        assert reloaded_post["comments_count"] >= 1
        assert reloaded_post["likes_count"] == 1
        assert reloaded_post["is_liked_by_user"] is True
        assert len(reloaded_post["comments"]) >= 1
        assert reloaded_post["comments"][-1]["content"] == comment_payload["content"]

        # 8. User B attempts to DELETE User A's post -> MUST be forbidden (403)
        res_del_forbidden = await client.delete(
            f"/api/v1/community/posts/{post_id}",
            headers=headers_b,
        )
        assert res_del_forbidden.status_code == 403, "User B must not be allowed to delete User A's post"

        # 9. User A deletes own post -> MUST succeed (200)
        res_del_ok = await client.delete(
            f"/api/v1/community/posts/{post_id}",
            headers=headers_a,
        )
        assert res_del_ok.status_code == 200, res_del_ok.text

        # 10. Verify post is deleted
        res_verify_gone = await client.get("/api/v1/community/posts?limit=10")
        assert not any(p["id"] == post_id for p in res_verify_gone.json())
