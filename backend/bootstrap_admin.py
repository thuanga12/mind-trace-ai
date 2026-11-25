"""
CLI Script to bootstrap the initial ADMIN account for Mind Trace AI.
Usage:
    python bootstrap_admin.py --email admin@mindtrace.ai --password AdminPassword123! --name "Hệ thống Admin"
Or set environment variables in backend/.env:
    BOOTSTRAP_ADMIN_EMAIL=admin@mindtrace.ai
    BOOTSTRAP_ADMIN_PASSWORD=AdminPassword123!
    BOOTSTRAP_ADMIN_NAME="Quản trị viên Hệ thống"
"""

import sys
import os
import argparse
import asyncio
from datetime import datetime

# Add backend directory to sys.path
backend_dir = os.path.dirname(os.path.abspath(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.core.config import settings
from app.core.mongodb import MongoDBManager
from app.core.security import get_password_hash
from app.services.audit_service import record_audit_log


async def bootstrap_admin(email: str, password: str, full_name: str, force_update_password: bool = False):
    print("=" * 60)
    print(" MIND TRACE AI - BOOTSTRAP ADMIN ACCOUNT")
    print("=" * 60)

    email = email.strip().lower()
    if not email or "@" not in email:
        print("[ERROR] Địa chỉ email không hợp lệ.")
        sys.exit(1)

    if len(password) < 8:
        print("[ERROR] Mật khẩu quản trị phải có ít nhất 8 ký tự.")
        sys.exit(1)

    print(f"[*] Đang kết nối tới MongoDB Atlas...")
    await MongoDBManager.connect()
    try:
        db = MongoDBManager.get_db()
    except Exception as e:
        print(f"[ERROR] Không thể kết nối cơ sở dữ liệu: {e}")
        sys.exit(1)

    print(f"[*] Kiểm tra tài khoản email: {email}...")
    existing = await db.users.find_one({"email": email})
    now = datetime.utcnow()

    if existing:
        user_id = str(existing["_id"])
        current_role = existing.get("role", "USER")
        print(f"[*] Tìm thấy tài khoản hiện có (ID: {user_id}, Role hiện tại: {current_role}).")

        update_fields = {
            "role": "ADMIN",
            "is_active": True,
            "is_verified": True,
            "updated_at": now,
        }
        if force_update_password:
            update_fields["password_hash"] = get_password_hash(password)
            print("[*] Đang cập nhật lại mật khẩu mới cho Quản trị viên...")

        await db.users.update_one({"_id": existing["_id"]}, {"$set": update_fields})

        await record_audit_log(
            db=db,
            admin_id=user_id,
            admin_email=email,
            action="BOOTSTRAP_ADMIN_UPGRADE",
            target_type="user",
            target_id=user_id,
            reason="Nâng cấp quyền Quản trị viên đầu tiên qua CLI Bootstrap an toàn.",
            metadata={"previous_role": current_role, "new_role": "ADMIN"},
        )
        print(f"[SUCCESS] Đã nâng cấp tài khoản '{email}' thành công lên vai trò ADMIN tối cao!")
    else:
        print(f"[*] Chưa có tài khoản với email '{email}'. Đang tạo tài khoản Quản trị viên mới...")
        new_user = {
            "email": email,
            "password_hash": get_password_hash(password),
            "full_name": full_name.strip(),
            "role": "ADMIN",
            "is_active": True,
            "is_verified": True,
            "avatar_url": None,
            "is_vip": True,
            "vip_status": "vip_admin",
            "created_at": now,
            "updated_at": now,
        }
        res = await db.users.insert_one(new_user)
        user_id = str(res.inserted_id)

        await record_audit_log(
            db=db,
            admin_id=user_id,
            admin_email=email,
            action="BOOTSTRAP_ADMIN_CREATE",
            target_type="user",
            target_id=user_id,
            reason="Khởi tạo tài khoản Quản trị viên đầu tiên qua CLI Bootstrap an toàn.",
            metadata={"role": "ADMIN"},
        )
        print(f"[SUCCESS] Đã tạo thành công tài khoản ADMIN: {email} (ID: {user_id})!")

    print("=" * 60)
    print(" THÔNG TIN TÀI KHOẢN ADMIN:")
    print(f"  - Email   : {email}")
    print(f"  - Role    : ADMIN")
    print(f"  - Portal  : /admin")
    print("=" * 60)
    await MongoDBManager.close()


def main():
    parser = argparse.ArgumentParser(description="Bootstrap initial Admin for Mind Trace AI")
    parser.add_argument("--email", default=os.getenv("BOOTSTRAP_ADMIN_EMAIL", "admin@mindtrace.ai"), help="Admin email")
    parser.add_argument("--password", default=os.getenv("BOOTSTRAP_ADMIN_PASSWORD", "Admin@MindTrace2026!"), help="Admin password")
    parser.add_argument("--name", default=os.getenv("BOOTSTRAP_ADMIN_NAME", "Quản trị viên Hệ thống"), help="Admin full name")
    parser.add_argument("--update-password", action="store_true", help="Force update password if user exists")

    args = parser.parse_args()
    asyncio.run(bootstrap_admin(
        email=args.email,
        password=args.password,
        full_name=args.name,
        force_update_password=args.update_password or bool(os.getenv("BOOTSTRAP_ADMIN_PASSWORD")),
    ))


if __name__ == "__main__":
    main()
