import time
import pytest
import pytest_asyncio
from bson import ObjectId
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.core.mongodb import MongoDBManager


@pytest_asyncio.fixture
async def mongo_db():
    await MongoDBManager.connect()
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")
    yield MongoDBManager.get_db()
    await MongoDBManager.close()


@pytest.mark.asyncio
async def test_social_friends_and_messenger_flow(mongo_db):
    ts = int(time.time() * 1000)
    email_a = f"mess_a_{ts}@mindtrace.ai"
    email_b = f"mess_b_{ts}@mindtrace.ai"
    email_c = f"mess_c_{ts}@mindtrace.ai"
    pwd = "MessengerPassword123!"
    created_uids = []

    transport = ASGITransport(app=app)
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            for em, name in [(email_a, "An Nguyễn"), (email_b, "Bình Trần"), (email_c, "Chi Lê")]:
                r = await client.post("/api/v1/auth/register", json={"email": em, "password": pwd, "full_name": name})
                assert r.status_code == 201, r.text
                created_uids.append(r.json()["id"])

            uid_a, uid_b, uid_c = created_uids

            async def _login(em: str):
                r = await client.post("/api/v1/auth/login", json={"email": em, "password": pwd})
                assert r.status_code == 200
                return {"Authorization": f"Bearer {r.json()['access_token']}"}

            h_a = await _login(email_a)
            h_b = await _login(email_b)
            h_c = await _login(email_c)

            # 1. Before being friends, User A CANNOT message User B (403)
            denied = await client.post(
                f"/api/v1/social/messages/{uid_b}",
                json={"content": "Chưa kết bạn"},
                headers=h_a,
            )
            assert denied.status_code == 403

            # 2. User A searches for User B and sends friend request
            search_res = await client.get(f"/api/v1/social/users/search?q={email_b}", headers=h_a)
            assert search_res.status_code == 200
            assert any(u["id"] == uid_b and u["friendship_status"] == "NONE" for u in search_res.json())

            req_res = await client.post(
                "/api/v1/social/friends/request",
                json={"target_user_id": uid_b},
                headers=h_a,
            )
            assert req_res.status_code == 201, req_res.text
            req_id = req_res.json()["request_id"]

            # 3. User C CANNOT accept User B's friend request (403)
            assert (
                await client.patch(
                    f"/api/v1/social/friends/requests/{req_id}",
                    json={"action": "ACCEPT"},
                    headers=h_c,
                )
            ).status_code == 403

            # 4. User B sees incoming request and ACCEPTS it
            reqs_b = (await client.get("/api/v1/social/friends/requests", headers=h_b)).json()
            assert any(r["request_id"] == req_id for r in reqs_b["incoming"])

            acc = await client.patch(
                f"/api/v1/social/friends/requests/{req_id}",
                json={"action": "ACCEPT"},
                headers=h_b,
            )
            assert acc.status_code == 200
            assert acc.json()["status"] == "ACCEPTED"

            # 5. Now User A and User B can message each other 2-way!
            m1 = await client.post(
                f"/api/v1/social/messages/{uid_b}",
                json={"content": "Chào Bình, kết bạn thành công rồi nhé!"},
                headers=h_a,
            )
            assert m1.status_code == 201, m1.text

            friends_b = (await client.get("/api/v1/social/friends", headers=h_b)).json()
            friend_a = next(f for f in friends_b if f["friend_id"] == uid_a)
            assert friend_a["unread_count"] == 1

            # User B reads messages -> marks read, replies
            msgs_b = (await client.get(f"/api/v1/social/messages/{uid_a}", headers=h_b)).json()
            assert len(msgs_b) == 1

            m2 = await client.post(
                f"/api/v1/social/messages/{uid_a}",
                json={"content": "Chào An! Rất vui được làm quen."},
                headers=h_b,
            )
            assert m2.status_code == 201

            # User C still CANNOT read or send to A/B (403)
            assert (await client.get(f"/api/v1/social/messages/{uid_a}", headers=h_c)).status_code == 403

            # 6. Unfriend -> messaging blocked again (403)
            unfriend = await client.delete(f"/api/v1/social/friends/{uid_b}", headers=h_a)
            assert unfriend.status_code == 200
            assert (
                await client.post(f"/api/v1/social/messages/{uid_b}", json={"content": "Sau hủy"}, headers=h_a)
            ).status_code == 403
    finally:
        await mongo_db.friendships.delete_many({"$or": [{"requester_id": {"$in": created_uids}}, {"addressee_id": {"$in": created_uids}}]})
        await mongo_db.direct_messages.delete_many({"$or": [{"sender_id": {"$in": created_uids}}, {"recipient_id": {"$in": created_uids}}]})
        await mongo_db.notifications.delete_many({"user_id": {"$in": created_uids}})
        for uid in created_uids:
            await mongo_db.users.delete_many({"_id": ObjectId(uid)})
