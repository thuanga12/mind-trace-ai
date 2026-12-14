from datetime import datetime, timedelta
from typing import List
import secrets
from bson import ObjectId, errors as bson_errors
from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.errors import DuplicateKeyError

from app.core.config import settings
from app.core.deps import get_current_user, is_user_vip_active, MongoUser
from app.core.mongodb import MongoDBManager
from app.schemas.schemas import (
    VIPStatusOut,
    VIPCheckoutRequest,
    VIPCheckoutResponse,
    VIPOrderOut,
    VIPSimulatePaymentRequest,
    VIPSimulatePaymentResponse,
)

router = APIRouter(prefix="/vip", tags=["VIP Subscription"])

VIP_BENEFITS = [
    "Mở khóa Trải bài Tarot Chuyên sâu 5 lá theo chủ đề (Tình cảm, Công việc, Phát triển bản thân)",
    "Hiển thị phần tổng hợp mối liên hệ giữa 5 lá bài và câu hỏi tự suy ngẫm chuyên sâu",
    "Mở khóa Báo cáo Thần số học Cá nhân (Số Đường đời, Số Ngày sinh, Năm cá nhân theo năm đang xét)",
    "Lưu không giới hạn lịch sử trải bài Tarot 5 lá và báo cáo Thần số học trên MongoDB Atlas",
    "Huy hiệu thành viên VIP trên hồ sơ cá nhân",
]


def _build_user_id_query(user_id: str) -> dict:
    conditions = [{"_id": user_id}]
    try:
        conditions.append({"_id": ObjectId(user_id)})
    except bson_errors.InvalidId:
        pass
    return {"$or": conditions}


def _build_order_query(order_id: str) -> dict:
    conditions = [{"_id": order_id}, {"order_code": order_id}]
    try:
        conditions.append({"_id": ObjectId(order_id)})
    except bson_errors.InvalidId:
        pass
    return {"$or": conditions}


def _format_order_out(doc: dict) -> VIPOrderOut:
    return VIPOrderOut(
        id=str(doc["_id"]),
        order_code=doc.get("order_code", str(doc["_id"])),
        plan_code=doc.get("plan_code", "VIP_MONTHLY"),
        plan_name=doc.get("plan_name", settings.VIP_PLAN_NAME),
        amount=int(doc.get("amount", settings.VIP_PLAN_PRICE)),
        currency=doc.get("currency", settings.VIP_PLAN_CURRENCY),
        duration_days=int(doc.get("duration_days", settings.VIP_PLAN_DURATION_DAYS)),
        status=doc.get("status", "pending"),
        payment_mode=doc.get("payment_mode", "simulation"),
        is_demo_price=bool(doc.get("is_demo_price", settings.VIP_IS_DEMO_PRICE)),
        created_at=doc.get("created_at") or datetime.utcnow(),
        paid_at=doc.get("paid_at"),
    )


@router.get("/status", response_model=VIPStatusOut)
async def get_vip_status(current_user: MongoUser = Depends(get_current_user)):
    """Return current user's VIP entitlement status and plan configuration from backend settings."""
    db = MongoDBManager.get_db()
    user_doc = await db.users.find_one(_build_user_id_query(current_user.id))

    raw_is_vip = bool(user_doc.get("is_vip", False)) if user_doc else False
    vip_expires_at = user_doc.get("vip_expires_at") if user_doc else None
    vip_started_at = user_doc.get("vip_started_at") if user_doc else None

    active_vip = is_user_vip_active(raw_is_vip, vip_expires_at)
    now = datetime.utcnow().replace(microsecond=0)

    is_expired = False
    days_remaining = 0
    if vip_expires_at is not None:
        exp_naive = vip_expires_at.replace(tzinfo=None) if vip_expires_at.tzinfo is not None else vip_expires_at
        if active_vip:
            delta = exp_naive - now
            days_remaining = max(1, delta.days + (1 if delta.seconds > 0 else 0))
        elif raw_is_vip:
            is_expired = True

    vip_status_label = "active" if active_vip else ("expired" if is_expired else "inactive")

    return VIPStatusOut(
        plan="VIP" if active_vip else "FREE",
        status=vip_status_label,
        is_vip=active_vip,
        is_expired=is_expired,
        days_remaining=days_remaining,
        started_at=vip_started_at,
        expires_at=vip_expires_at,
        vip_expires_at=vip_expires_at,
        plan_code="VIP_MONTHLY",
        plan_name=settings.VIP_PLAN_NAME,
        plan_price=settings.VIP_PLAN_PRICE,
        plan_currency=settings.VIP_PLAN_CURRENCY,
        plan_duration_days=settings.VIP_PLAN_DURATION_DAYS,
        is_demo_price=settings.VIP_IS_DEMO_PRICE,
        payment_provider=settings.PAYMENT_PROVIDER,
        payment_simulation_enabled=settings.PAYMENT_SIMULATION_ENABLED,
        benefits=VIP_BENEFITS,
    )


@router.post("/orders", response_model=VIPCheckoutResponse, status_code=status.HTTP_201_CREATED)
async def create_vip_order(
    req: VIPCheckoutRequest = VIPCheckoutRequest(),
    current_user: MongoUser = Depends(get_current_user),
):
    """Create a pending VIP order. Blocked until real payment gateway is enabled (PAYMENTS_ENABLED=True)."""
    if not settings.PAYMENTS_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tính năng thanh toán VIP đang tạm khóa để hoàn thiện cổng thanh toán chính thức. Hệ thống không tự kích hoạt VIP khi chưa có giao dịch hợp lệ.",
        )
    db = MongoDBManager.get_db()
    now = datetime.utcnow().replace(microsecond=0)

    # Check idempotency key if supplied
    if req.idempotency_key:
        existing = await db.vip_orders.find_one(
            {"idempotency_key": req.idempotency_key, "user_id": current_user.id}
        )
        if existing:
            return VIPCheckoutResponse(
                order_id=str(existing["_id"]),
                order_code=existing["order_code"],
                plan_code=existing["plan_code"],
                amount=int(existing["amount"]),
                currency=existing["currency"],
                duration_days=int(existing["duration_days"]),
                status=existing["status"],
                payment_mode=existing.get("payment_mode", "simulation"),
                is_demo=existing.get("payment_mode", "simulation") == "simulation",
                is_demo_price=bool(existing.get("is_demo_price", settings.VIP_IS_DEMO_PRICE)),
                message="Đơn hàng VIP đã tồn tại với khóa giao dịch này.",
            )

    order_code = f"VIP-{now.strftime('%Y%m%d%H%M%S')}-{secrets.token_hex(3).upper()}"
    payment_mode = "simulation" if settings.PAYMENT_PROVIDER == "simulation" else "real"

    doc = {
        "order_code": order_code,
        "user_id": current_user.id,
        "user_email": current_user.email,
        "plan_code": req.plan_code or "VIP_MONTHLY",
        "plan_name": settings.VIP_PLAN_NAME,
        "amount": settings.VIP_PLAN_PRICE,
        "currency": settings.VIP_PLAN_CURRENCY,
        "duration_days": settings.VIP_PLAN_DURATION_DAYS,
        "status": "pending",
        "payment_mode": payment_mode,
        "payment_provider": settings.PAYMENT_PROVIDER,
        "is_demo_price": settings.VIP_IS_DEMO_PRICE,
        "created_at": now,
        "updated_at": now,
        "paid_at": None,
    }
    if req.idempotency_key:
        doc["idempotency_key"] = req.idempotency_key

    try:
        res = await db.vip_orders.insert_one(doc)
        order_id = str(res.inserted_id)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Mã đơn hàng hoặc khóa giao dịch đã tồn tại. Vui lòng thử lại.",
        )

    return VIPCheckoutResponse(
        order_id=order_id,
        order_code=order_code,
        plan_code=doc["plan_code"],
        amount=doc["amount"],
        currency=doc["currency"],
        duration_days=doc["duration_days"],
        status="pending",
        payment_mode=payment_mode,
        is_demo=payment_mode == "simulation",
        is_demo_price=settings.VIP_IS_DEMO_PRICE,
        message=(
            "Đã tạo đơn hàng VIP ở chế độ Thanh toán mô phỏng. Vui lòng xác nhận thanh toán mô phỏng để kích hoạt gói."
            if payment_mode == "simulation"
            else "Đã tạo đơn hàng VIP. Vui lòng hoàn tất thanh toán qua cổng thanh toán."
        ),
    )


@router.post("/simulate-payment", response_model=VIPSimulatePaymentResponse)
async def simulate_vip_payment(
    req: VIPSimulatePaymentRequest,
    current_user: MongoUser = Depends(get_current_user),
):
    """
    DEV/DEMO ONLY: Simulate payment provider callback/verification.
    - Blocked when PAYMENT_SIMULATION_ENABLED is False.
    - Verifies order ownership, order ID, amount, and payment status.
    - Atomic idempotent update: duplicate callbacks NEVER double-grant or double-extend VIP expiry.
    """
    if not settings.PAYMENT_SIMULATION_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chế độ thanh toán mô phỏng đang bị tắt trong cấu hình hệ thống.",
        )

    db = MongoDBManager.get_db()
    order = await db.vip_orders.find_one(_build_order_query(req.order_id))
    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy đơn hàng VIP tương ứng.",
        )

    if str(order.get("user_id")) != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền xác nhận đơn hàng của tài khoản khác.",
        )

    expected_amount = int(order.get("amount", settings.VIP_PLAN_PRICE))
    if req.amount is not None and int(req.amount) != expected_amount:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Số tiền thanh toán không khớp với đơn hàng (yêu cầu {expected_amount} {order.get('currency', 'VND')}).",
        )

    if req.payment_status.lower() not in {"paid", "succeeded", "success"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Trạng thái thanh toán không hợp lệ để kích hoạt VIP.",
        )

    now = datetime.utcnow().replace(microsecond=0)

    # Atomic state transition: only the FIRST callback transitions pending -> paid
    updated_order = await db.vip_orders.find_one_and_update(
        {"_id": order["_id"], "status": "pending"},
        {
            "$set": {
                "status": "paid",
                "paid_at": now,
                "updated_at": now,
                "verified_via": "simulation_callback",
            }
        },
        return_document=True,
    )

    user_query = _build_user_id_query(current_user.id)

    if updated_order is None:
        # Already processed (idempotent replay)
        latest_order = await db.vip_orders.find_one({"_id": order["_id"]})
        user_doc = await db.users.find_one(user_query)
        vip_expires_at = user_doc.get("vip_expires_at") if user_doc else None
        active_vip = is_user_vip_active(bool(user_doc.get("is_vip", False)) if user_doc else False, vip_expires_at)

        if latest_order and latest_order.get("status") == "paid":
            return VIPSimulatePaymentResponse(
                message="Đơn hàng này đã được xử lý trước đó. Thời hạn VIP giữ nguyên (không gia hạn lặp).",
                already_processed=True,
                order=_format_order_out(latest_order),
                is_vip=active_vip,
                vip_expires_at=vip_expires_at,
            )

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Đơn hàng không ở trạng thái chờ thanh toán (trạng thái hiện tại: {latest_order.get('status') if latest_order else 'unknown'}).",
        )

    # First-time paid transition -> grant or extend VIP expiry
    user_doc = await db.users.find_one(user_query)
    duration_days = int(updated_order.get("duration_days", settings.VIP_PLAN_DURATION_DAYS))

    existing_expires = user_doc.get("vip_expires_at") if user_doc else None
    existing_started = user_doc.get("vip_started_at") if user_doc else None

    if existing_expires is not None:
        exp_naive = existing_expires.replace(tzinfo=None) if existing_expires.tzinfo is not None else existing_expires
        base_time = exp_naive if exp_naive > now else now
    else:
        base_time = now

    new_expires_at = base_time + timedelta(days=duration_days)

    await db.users.update_one(
        user_query,
        {
            "$set": {
                "is_vip": True,
                "vip_status": "vip",
                "vip_started_at": existing_started or now,
                "vip_expires_at": new_expires_at,
                "updated_at": now,
            }
        },
    )

    return VIPSimulatePaymentResponse(
        message=f"Thanh toán mô phỏng thành công! Gói VIP đã được kích hoạt thêm {duration_days} ngày.",
        already_processed=False,
        order=_format_order_out(updated_order),
        is_vip=True,
        vip_expires_at=new_expires_at,
    )


@router.get("/orders", response_model=List[VIPOrderOut])
async def get_my_vip_orders(current_user: MongoUser = Depends(get_current_user)):
    """List VIP orders belonging to the authenticated user."""
    db = MongoDBManager.get_db()
    cursor = db.vip_orders.find({"user_id": current_user.id}).sort("created_at", -1).limit(20)
    docs = await cursor.to_list(length=20)
    return [_format_order_out(d) for d in docs]
