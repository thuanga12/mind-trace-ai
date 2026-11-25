import io
import time
import pytest
import pytest_asyncio
from bson import ObjectId
from fastapi import HTTPException
from httpx import AsyncClient, ASGITransport
from PIL import Image

from app.main import app
from app.core.deps import MongoUser, require_moderator_or_admin
from app.core.mongodb import MongoDBManager
from app.services.image_service import (
    CloudinaryImageService,
    MAX_IMAGE_SIZE_BYTES,
    validate_and_sanitize_image,
)


def _make_test_image_bytes(fmt: str = "JPEG", size=(200, 150), with_exif: bool = False) -> bytes:
    buf = io.BytesIO()
    mode = "RGBA" if fmt == "PNG" else "RGB"
    img = Image.new(mode, size, color=(73, 200, 220))
    if with_exif and fmt == "JPEG":
        exif = img.getexif()
        exif[271] = "SecretCameraMake"  # Make tag
        img.save(buf, format=fmt, exif=exif)
    else:
        img.save(buf, format=fmt)
    return buf.getvalue()


# ============================================================
# 1. UNIT TESTS (Pure image validation & RBAC)
# ============================================================

def test_validate_and_sanitize_image_accepts_jpg_png_webp_and_strips_exif():
    # JPEG with EXIF -> sanitized WebP with NO EXIF
    jpg_bytes = _make_test_image_bytes("JPEG", size=(2000, 1000), with_exif=True)
    clean_bytes, meta = validate_and_sanitize_image(jpg_bytes, "photo.jpg")
    assert meta["format"] == "webp"
    assert meta["width"] <= 1600
    assert meta["height"] <= 1600
    with Image.open(io.BytesIO(clean_bytes)) as out_img:
        assert len(out_img.getexif()) == 0

    # PNG and WebP accepted
    for fmt, fname in [("PNG", "pic.png"), ("WEBP", "pic.webp")]:
        raw = _make_test_image_bytes(fmt, size=(300, 200))
        out, m = validate_and_sanitize_image(raw, fname)
        assert len(out) > 0
        assert m["format"] == "webp"


def test_validate_and_sanitize_image_rejects_oversized_and_fake_extension():
    # Oversized (> 3MB)
    huge = b"\xff\xd8\xff" + b"0" * (MAX_IMAGE_SIZE_BYTES + 10)
    with pytest.raises(HTTPException) as exc_size:
        validate_and_sanitize_image(huge, "huge.jpg")
    assert exc_size.value.status_code == 400
    assert "3 MB" in exc_size.value.detail

    # Text file renamed to .jpg (magic bytes + Pillow reject)
    fake_jpg = b"<html><script>alert(1)</script></html>"
    with pytest.raises(HTTPException) as exc_fake:
        validate_and_sanitize_image(fake_jpg, "evil.jpg")
    assert exc_fake.value.status_code == 400

    # GIF rejected
    buf = io.BytesIO()
    Image.new("RGB", (50, 50)).save(buf, format="GIF")
    with pytest.raises(HTTPException) as exc_gif:
        validate_and_sanitize_image(buf.getvalue(), "anim.gif")
    assert exc_gif.value.status_code == 400


def test_require_moderator_or_admin_unit():
    for allowed_role in ("ADMIN", "MODERATOR"):
        u = MongoUser(id=str(ObjectId()), email=f"{allowed_role.lower()}@mt.ai", full_name="Mod", role=allowed_role)
        assert require_moderator_or_admin(current_user=u).role == allowed_role

    for blocked_role in ("USER", "PROFESSIONAL"):
        u = MongoUser(id=str(ObjectId()), email=f"{blocked_role.lower()}@mt.ai", full_name="U", role=blocked_role)
        with pytest.raises(HTTPException) as exc:
            require_moderator_or_admin(current_user=u)
        assert exc.value.status_code == 403


# ============================================================
# 2. INTEGRATION TESTS (Isolated mind_trace_ai_test DB + Mocked Cloudinary)
# ============================================================

@pytest_asyncio.fixture
async def mongo_db():
    await MongoDBManager.connect()
    if not MongoDBManager.is_connected:
        pytest.skip("MongoDB Atlas is not reachable in this test sandbox.")
    yield MongoDBManager.get_db()
    await MongoDBManager.close()


@pytest.fixture
def mock_cloudinary(monkeypatch):
    deleted_ids = []
    promoted_ids = []
    counter = {"n": 0}

    def fake_upload(sanitized_bytes: bytes, uploader_id: str):
        counter["n"] += 1
        pid = f"mind-trace-ai/community/pending/test_{uploader_id[:6]}_{counter['n']}_{int(time.time()*1000)}"
        return {
            "public_id": pid,
            "version": 1,
            "format": "webp",
            "width": 200,
            "height": 150,
            "bytes": len(sanitized_bytes),
            "delivery_type": "authenticated",
        }

    def fake_signed(public_id: str, version=None):
        return f"https://res.cloudinary.com/demo/image/authenticated/s--signed--/{public_id}.webp"

    def fake_public(public_id: str, version=None):
        return f"https://res.cloudinary.com/demo/image/upload/{public_id}.webp"

    def fake_promote(img_meta: dict):
        promoted_ids.append(img_meta["public_id"])
        new_pid = img_meta["public_id"].replace("/pending/", "/public/")
        return {**img_meta, "public_id": new_pid, "delivery_type": "upload"}

    def fake_delete(public_id: str, delivery_type: str = "authenticated"):
        deleted_ids.append((public_id, delivery_type))
        return True

    monkeypatch.setattr(CloudinaryImageService, "is_configured", staticmethod(lambda: True))
    monkeypatch.setattr(CloudinaryImageService, "upload_pending_image", classmethod(lambda cls, b, uploader_id: fake_upload(b, uploader_id)))
    monkeypatch.setattr(CloudinaryImageService, "generate_signed_url", classmethod(lambda cls, pid, version=None: fake_signed(pid, version)))
    monkeypatch.setattr(CloudinaryImageService, "generate_public_url", classmethod(lambda cls, pid, version=None: fake_public(pid, version)))
    monkeypatch.setattr(CloudinaryImageService, "promote_to_public", classmethod(lambda cls, m: fake_promote(m)))
    monkeypatch.setattr(CloudinaryImageService, "delete_image", classmethod(lambda cls, pid, delivery_type="authenticated": fake_delete(pid, delivery_type)))

    return {"deleted": deleted_ids, "promoted": promoted_ids}


@pytest.mark.asyncio
async def test_community_media_and_moderation_e2e_flow(mongo_db, mock_cloudinary):
    ts = int(time.time() * 1000)
    email_a = f"mod_author_{ts}@mindtrace.ai"
    email_b = f"mod_other_{ts}@mindtrace.ai"
    pwd = "TestPassword123!"
    created_user_ids = []
    created_post_ids = []

    transport = ASGITransport(app=app)
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Register & login User A, User B, and Admin
            for em, name in [(email_a, "Author A"), (email_b, "Viewer B")]:
                r = await client.post("/api/v1/auth/register", json={"email": em, "password": pwd, "full_name": name})
                assert r.status_code == 201, r.text
                created_user_ids.append(r.json()["id"])

            login_a = await client.post("/api/v1/auth/login", json={"email": email_a, "password": pwd})
            headers_a = {"Authorization": f"Bearer {login_a.json()['access_token']}"}
            login_b = await client.post("/api/v1/auth/login", json={"email": email_b, "password": pwd})
            headers_b = {"Authorization": f"Bearer {login_b.json()['access_token']}"}
            login_admin = await client.post(
                "/api/v1/auth/login",
                json={"email": "admin@mindtrace.ai", "password": "Admin@MindTrace2026!"},
            )
            assert login_admin.status_code == 200
            headers_admin = {"Authorization": f"Bearer {login_admin.json()['access_token']}"}

            # 1. Upload 3 valid images (JPG, PNG, WebP) + reject fake file
            fake_res = await client.post(
                "/api/v1/community/media/upload",
                files={"file": ("evil.jpg", b"not-an-image", "image/jpeg")},
                headers=headers_a,
            )
            assert fake_res.status_code == 400

            uploaded_pids = []
            for fmt, fname, mime in [
                ("JPEG", "a.jpg", "image/jpeg"),
                ("PNG", "b.png", "image/png"),
                ("WEBP", "c.webp", "image/webp"),
            ]:
                up_res = await client.post(
                    "/api/v1/community/media/upload",
                    files={"file": (fname, _make_test_image_bytes(fmt), mime)},
                    headers=headers_a,
                )
                assert up_res.status_code == 201, up_res.text
                up_data = up_res.json()
                assert up_data["delivery_type"] == "authenticated"
                assert "authenticated" in up_data["url"]
                uploaded_pids.append(up_data["public_id"])

            # 2. Post with 0 images + attempt to spoof status="APPROVED" -> MUST stay PENDING!
            post0_res = await client.post(
                "/api/v1/community/posts",
                json={
                    "title": f"Post 0 ảnh {ts}",
                    "content": "Nội dung thử nghiệm không ảnh.",
                    "tags": ["Chia sẻ"],
                    "is_anonymous": True,
                    "status": "APPROVED",
                    "reviewed_by": "hacker@evil.com",
                },
                headers=headers_a,
            )
            assert post0_res.status_code == 201, post0_res.text
            p0 = post0_res.json()
            created_post_ids.append(p0["id"])
            assert p0["status"] == "PENDING"
            assert p0["reviewed_by"] is None
            assert len(p0["images"]) == 0

            # 3. Post with 3 images (anonymous) -> PENDING
            post3_res = await client.post(
                "/api/v1/community/posts",
                json={
                    "title": f"Post 3 ảnh ẩn danh {ts}",
                    "content": "Chia sẻ kèm 3 bức ảnh tích cực.",
                    "tags": ["Hình ảnh"],
                    "is_anonymous": True,
                    "image_public_ids": uploaded_pids,
                },
                headers=headers_a,
            )
            assert post3_res.status_code == 201, post3_res.text
            p3 = post3_res.json()
            created_post_ids.append(p3["id"])
            assert p3["status"] == "PENDING"
            assert len(p3["images"]) == 3

            # 4. PENDING post MUST NOT appear in public feed
            pub_feed = await client.get("/api/v1/community/posts?limit=50", headers=headers_b)
            assert pub_feed.status_code == 200
            assert not any(p["id"] == p3["id"] for p in pub_feed.json())

            # 5. Another user (User B) CANNOT view signed URL for PENDING image (403)
            denied_img = await client.get(
                f"/api/v1/community/media/signed-url?public_id={uploaded_pids[0]}",
                headers=headers_b,
            )
            assert denied_img.status_code == 403

            # Author A and Admin CAN view signed URL for PENDING image (200)
            author_img = await client.get(
                f"/api/v1/community/media/signed-url?public_id={uploaded_pids[0]}",
                headers=headers_a,
            )
            assert author_img.status_code == 200
            admin_img = await client.get(
                f"/api/v1/community/media/signed-url?public_id={uploaded_pids[0]}",
                headers=headers_admin,
            )
            assert admin_img.status_code == 200

            # 6. Regular USER CANNOT call moderation review API (403)
            user_review = await client.patch(
                f"/api/v1/admin/moderation/posts/{p3['id']}/review",
                json={"action": "APPROVE"},
                headers=headers_a,
            )
            assert user_review.status_code == 403

            # 7. Admin REJECTS p0 without reason -> 400; WITH reason -> 200 + notification
            rej_no_reason = await client.patch(
                f"/api/v1/admin/moderation/posts/{p0['id']}/review",
                json={"action": "REJECT", "reason": "   "},
                headers=headers_admin,
            )
            assert rej_no_reason.status_code == 400

            rej_ok = await client.patch(
                f"/api/v1/admin/moderation/posts/{p0['id']}/review",
                json={"action": "REJECT", "reason": "Nội dung quá ngắn"},
                headers=headers_admin,
            )
            assert rej_ok.status_code == 200
            assert rej_ok.json()["status"] == "REJECTED"

            # Author sees REJECTED post with rejection_reason in /posts/me
            my_posts = await client.get("/api/v1/community/posts/me", headers=headers_a)
            assert my_posts.status_code == 200
            found_p0 = next(p for p in my_posts.json() if p["id"] == p0["id"])
            assert found_p0["status"] == "REJECTED"
            assert found_p0["rejection_reason"] == "Nội dung quá ngắn"

            # 8. Admin APPROVES p3 -> images promoted to public, appears in public feed, anonymous hides author_id!
            app_ok = await client.patch(
                f"/api/v1/admin/moderation/posts/{p3['id']}/review",
                json={"action": "APPROVE"},
                headers=headers_admin,
            )
            assert app_ok.status_code == 200, app_ok.text
            assert app_ok.json()["status"] == "APPROVED"
            assert len(mock_cloudinary["promoted"]) == 3

            pub_after = await client.get("/api/v1/community/posts?limit=50", headers=headers_b)
            assert pub_after.status_code == 200
            found_p3 = next((p for p in pub_after.json() if p["id"] == p3["id"]), None)
            assert found_p3 is not None
            assert found_p3["author_name"] == "Thành viên Ẩn danh"
            assert found_p3["author_id"] == ""  # Anonymous privacy preserved!
            assert len(found_p3["images"]) == 3
            assert found_p3["images"][0]["delivery_type"] == "upload"

            # 9. Verify notifications were created for Author A
            notifs = await mongo_db.notifications.find({"user_id": created_user_ids[0]}).to_list(length=20)
            titles = [n.get("title", "") for n in notifs]
            assert any("đang chờ kiểm duyệt" in t for t in titles)
            assert any("chưa được duyệt" in t for t in titles)
            assert any("đã được phê duyệt" in t for t in titles)

            # 10. Author edits APPROVED post -> resets to PENDING and leaves public feed!
            edit_res = await client.put(
                f"/api/v1/community/posts/{p3['id']}",
                json={"content": "Nội dung mới sau khi chỉnh sửa."},
                headers=headers_a,
            )
            assert edit_res.status_code == 200
            assert edit_res.json()["status"] == "PENDING"

            pub_after_edit = await client.get("/api/v1/community/posts?limit=50", headers=headers_b)
            assert not any(p["id"] == p3["id"] for p in pub_after_edit.json())

            # 11. Author deletes post -> cleans up Cloudinary images
            del_res = await client.delete(f"/api/v1/community/posts/{p3['id']}", headers=headers_a)
            assert del_res.status_code == 200
            assert len(mock_cloudinary["deleted"]) >= 3
    finally:
        for pid in created_post_ids:
            try:
                await mongo_db.community_posts.delete_many({"_id": ObjectId(pid)})
            except Exception:
                pass
        await mongo_db.community_media_uploads.delete_many({"uploader_id": {"$in": created_user_ids}})
        await mongo_db.notifications.delete_many({"user_id": {"$in": created_user_ids}})
        for uid in created_user_ids:
            await mongo_db.users.delete_many({"_id": ObjectId(uid)})
