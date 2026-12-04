"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Crown,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Clock,
  CreditCard,
  Layers,
  Compass,
  Info,
  Receipt,
  Lock,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";
import { VipStatus, VipOrder } from "@/types";
import { formatDateVi, formatDateOnlyVi } from "@/lib/utils";

function formatVnd(amount: number, currency = "VND"): string {
  if (currency === "VND") {
    return `${amount.toLocaleString("vi-VN")} đ`;
  }
  return `${amount.toLocaleString("vi-VN")} ${currency}`;
}

export default function VipPage() {
  const { isAuthenticated, refreshUser } = useAuth();

  const [vipStatus, setVipStatus] = useState<VipStatus | null>(null);
  const [orders, setOrders] = useState<VipOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Checkout & simulation states
  const [pendingOrder, setPendingOrder] = useState<{
    order_id: string;
    order_code: string;
    amount: number;
    currency: string;
    duration_days: number;
    payment_mode: string;
    is_demo_price: boolean;
  } | null>(null);
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [isConfirmingPayment, setIsConfirmingPayment] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadVipData = useCallback(async () => {
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [statusRes, ordersRes] = await Promise.all([
        fetchWithAuth("/api/v1/vip/status"),
        fetchWithAuth("/api/v1/vip/orders"),
      ]);

      if (statusRes.ok) {
        const st: VipStatus = await statusRes.json();
        setVipStatus(st);
      }
      if (ordersRes.ok) {
        const list: VipOrder[] = await ordersRes.json();
        setOrders(Array.isArray(list) ? list : []);
      }
    } catch {
      setErrorMsg("Không thể tải trạng thái gói VIP từ máy chủ.");
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadVipData();
  }, [loadVipData]);

  const handleCreateOrder = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsCreatingOrder(true);
    try {
      const idempotencyKey = `vip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await fetchWithAuth("/api/v1/vip/orders", {
        method: "POST",
        body: JSON.stringify({
          plan_code: vipStatus?.plan_code || "VIP_MONTHLY",
          idempotency_key: idempotencyKey,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.detail || "Không thể tạo đơn hàng VIP.");
        return;
      }
      setPendingOrder({
        order_id: data.order_id,
        order_code: data.order_code,
        amount: data.amount,
        currency: data.currency || "VND",
        duration_days: data.duration_days,
        payment_mode: data.payment_mode || "simulation",
        is_demo_price: Boolean(data.is_demo_price),
      });
      await loadVipData();
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi tạo đơn hàng.");
    } finally {
      setIsCreatingOrder(false);
    }
  };

  const handleSimulatePayment = async (orderId: string, amount: number) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsConfirmingPayment(true);
    try {
      const res = await fetchWithAuth("/api/v1/vip/simulate-payment", {
        method: "POST",
        body: JSON.stringify({
          order_id: orderId,
          amount,
          payment_status: "paid",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.detail || "Xác nhận thanh toán mô phỏng thất bại.");
        return;
      }

      setSuccessMsg(data.message || "Kích hoạt gói VIP thành công!");
      setPendingOrder(null);
      await Promise.all([loadVipData(), refreshUser()]);
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi xác nhận thanh toán mô phỏng.");
    } finally {
      setIsConfirmingPayment(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <div className="astra-card p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-[#FFCB24] mx-auto" />
          <h1 className="text-xl font-bold text-[#F7F5FF]">Đăng nhập để nâng cấp VIP</h1>
          <p className="text-xs text-[#A6A0BF]">
            Vui lòng đăng nhập vào tài khoản Mind Trace AI để xem trạng thái và kích hoạt gói VIP.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl gradient-btn-gold text-xs font-bold"
          >
            Đi tới trang đăng nhập
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="border-b border-[#302848] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#FFCB24] text-xs font-semibold mb-1">
            <Crown className="w-4 h-4" />
            <span>THÀNH VIÊN CAO CẤP • KHÁM PHÁ BẢN THÂN CHUYÊN SÂU</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF]">Gói Thành Viên VIP</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Mở khóa Trải bài Tarot 5 lá chuyên sâu theo chủ đề và Báo cáo Thần số học cá nhân chi tiết.
          </p>
        </div>

        {vipStatus && (
          <div
            className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 self-start sm:self-auto ${
              vipStatus.is_vip
                ? "bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]"
                : vipStatus.is_expired
                  ? "bg-[#FF4D8D]/15 border-[#FF4D8D]/40 text-[#FF4D8D]"
                  : "bg-[#211B38] border-[#302848] text-[#A6A0BF]"
            }`}
          >
            <Crown className="w-4 h-4 text-[#FFCB24]" />
            <span>
              {vipStatus.is_vip
                ? `Đang hoạt động (Còn ${vipStatus.days_remaining} ngày)`
                : vipStatus.is_expired
                  ? "Gói VIP đã hết hạn"
                  : "Tài khoản Miễn phí (FREE)"}
            </span>
          </div>
        )}
      </div>

      {/* Simulation Mode Disclaimer */}
      <div className="p-4 rounded-2xl bg-[#FFCB24]/10 border border-[#FFCB24]/30 flex items-start gap-3">
        <Info className="w-5 h-5 text-[#FFCB24] flex-shrink-0 mt-0.5" />
        <div className="text-xs text-[#A6A0BF] leading-relaxed space-y-1">
          <p className="font-bold text-[#FFCB24]">
            CHẾ ĐỘ THANH TOÁN MÔ PHỎNG (MÔI TRƯỜNG PHÁT TRIỂN / DEMO):
          </p>
          <p>
            Hệ thống hiện chưa kết nối cổng thu tiền thật. Giá hiển thị là{" "}
            <strong>giá minh họa từ cấu hình backend</strong>. Luồng mua vẫn tạo đơn hàng thật trên hệ thống,
            đối chiếu mã đơn & số tiền và xử lý chống gia hạn lặp (idempotent) ở backend.
          </p>
          <p className="text-[11px] text-[#716A8E]">
            Để thu tiền thật trong production: cấu hình cổng thanh toán (VNPay / MoMo / Stripe) qua biến môi trường
            backend, xác minh chữ ký webhook từ nhà cung cấp, tắt{" "}
            <code className="text-[#F7F5FF]">PAYMENT_SIMULATION_ENABLED=false</code> và đặt giá chính thức{" "}
            <code className="text-[#F7F5FF]">VIP_IS_DEMO_PRICE=false</code>.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 text-xs text-[#10B981] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/tarot"
              className="px-3 py-1.5 rounded-lg bg-[#211B38] border border-[#FFCB24]/40 text-[#FFCB24] font-semibold flex items-center gap-1"
            >
              <Layers className="w-3.5 h-3.5" /> Mở Tarot VIP
            </Link>
            <Link
              href="/numerology"
              className="px-3 py-1.5 rounded-lg bg-[#211B38] border border-[#49C8DC]/40 text-[#49C8DC] font-semibold flex items-center gap-1"
            >
              <Compass className="w-3.5 h-3.5" /> Mở Thần số học VIP
            </Link>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="astra-card p-10 text-center space-y-3">
          <Loader2 className="w-7 h-7 text-[#FFCB24] animate-spin mx-auto" />
          <p className="text-xs text-[#A6A0BF]">Đang tải cấu hình gói VIP từ hệ thống...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Plan Details Card */}
          <div className="lg:col-span-3 astra-card p-6 md:p-8 border-[#FFCB24]/40 space-y-6 relative overflow-hidden">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FFCB24] text-black uppercase">
                    {vipStatus?.is_demo_price ? "Giá minh họa · Demo" : "Gói chính thức"}
                  </span>
                  <span className="text-[11px] text-[#49C8DC] font-semibold">
                    Thời hạn {vipStatus?.plan_duration_days || 30} ngày
                  </span>
                </div>
                <h2 className="text-xl font-extrabold text-[#F7F5FF]">
                  {vipStatus?.plan_name || "Mind Trace VIP"}
                </h2>
              </div>

              <div className="text-right">
                <p className="text-2xl font-black text-[#FFCB24]">
                  {formatVnd(vipStatus?.plan_price ?? 99000, vipStatus?.plan_currency || "VND")}
                </p>
                <p className="text-[10px] text-[#716A8E]">/ {vipStatus?.plan_duration_days || 30} ngày</p>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#302848]">
              <p className="text-xs font-bold text-[#F7F5FF] uppercase tracking-wider">Quyền lợi bao gồm:</p>
              <ul className="space-y-2.5">
                {(vipStatus?.benefits || []).map((benefit, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-[#A6A0BF]">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] flex-shrink-0 mt-0.5" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Active VIP Expiry Box */}
            {vipStatus?.is_vip && vipStatus.vip_expires_at && (
              <div className="p-4 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-[#10B981]" />
                  <div>
                    <p className="text-xs font-bold text-[#10B981]">Gói VIP của bạn đang hoạt động</p>
                    <p className="text-[11px] text-[#A6A0BF]">
                      Hiệu lực đến: <strong className="text-[#F7F5FF]">{formatDateVi(vipStatus.vip_expires_at)}</strong>
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-[#10B981]">{vipStatus.days_remaining} ngày</span>
              </div>
            )}

            {/* Create Order / Pending Order Action */}
            {!vipStatus?.payment_simulation_enabled ? (
              <div className="p-4 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-2 text-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFCB24]/15 border border-[#FFCB24]/30 text-[#B48200] dark:text-[#FFCB24] text-[11px] font-bold">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Thanh toán VIP đang tạm ngưng (MVP)</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Tính năng thanh toán ngân hàng & nâng cấp VIP đang tạm khóa trong giai đoạn thử nghiệm người dùng thật. Hệ thống không tự kích hoạt VIP khi chưa có cổng thanh toán chính thức.
                </p>
              </div>
            ) : !pendingOrder ? (
              <button
                onClick={handleCreateOrder}
                disabled={isCreatingOrder || !vipStatus?.payment_simulation_enabled}
                className="w-full py-3 rounded-xl gradient-btn-gold text-xs font-bold flex items-center justify-center gap-2 shadow-glow-gold disabled:opacity-50"
              >
                {isCreatingOrder ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang tạo đơn hàng trên máy chủ...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {vipStatus?.is_vip
                        ? `Gia hạn thêm ${vipStatus.plan_duration_days} ngày (Thanh toán mô phỏng)`
                        : "Mua gói VIP (Thanh toán mô phỏng)"}
                    </span>
                  </>
                )}
              </button>
            ) : (
              <div className="p-4 rounded-xl bg-[#090813] border border-[#FFCB24]/50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#FFCB24] flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4" /> Đơn hàng chờ xác nhận thanh toán
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-[#FFCB24]/20 text-[#FFCB24] font-semibold">
                    Chế độ mô phỏng
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-[#A6A0BF]">
                  <div>
                    Mã đơn: <strong className="text-[#F7F5FF]">{pendingOrder.order_code}</strong>
                  </div>
                  <div>
                    Số tiền:{" "}
                    <strong className="text-[#FFCB24]">
                      {formatVnd(pendingOrder.amount, pendingOrder.currency)}
                    </strong>
                  </div>
                  <div>
                    Thời hạn: <strong className="text-[#F7F5FF]">{pendingOrder.duration_days} ngày</strong>
                  </div>
                  <div>
                    Trạng thái: <strong className="text-[#49C8DC]">Chờ thanh toán</strong>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    onClick={() => handleSimulatePayment(pendingOrder.order_id, pendingOrder.amount)}
                    disabled={isConfirmingPayment}
                    className="flex-1 py-2.5 rounded-xl gradient-btn-gold text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isConfirmingPayment ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang xác minh & kích hoạt VIP...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Xác nhận thanh toán (Mô phỏng)</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingOrder(null)}
                    disabled={isConfirmingPayment}
                    className="px-4 py-2.5 rounded-xl border border-[#302848] text-xs text-[#A6A0BF] hover:text-[#F7F5FF]"
                  >
                    Hủy bước này
                  </button>
                </div>
              </div>
            )}

            <p className="text-[11px] text-[#716A8E] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#49C8DC] flex-shrink-0" />
              Quyền VIP được kiểm tra trực tiếp tại hệ thống bảo mật. Các tính năng sức khỏe tâm lý cốt lõi (PHQ-9,
              GAD-7, Nhật ký, Cộng đồng) luôn miễn phí và độc lập với gói VIP.
            </p>
          </div>

          {/* Right Column: Order History */}
          <div className="lg:col-span-2 astra-card p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#302848]">
              <Receipt className="w-4 h-4 text-[#49C8DC]" />
              <h3 className="text-sm font-bold text-[#F7F5FF]">Lịch sử đơn hàng VIP</h3>
            </div>

            {orders.length === 0 ? (
              <p className="text-xs text-[#716A8E] italic text-center py-8">
                Bạn chưa có đơn hàng VIP nào trên hệ thống.
              </p>
            ) : (
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-3.5 rounded-xl bg-[#090813] border border-[#302848] space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#F7F5FF] truncate">{ord.order_code}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          ord.status === "paid"
                            ? "bg-[#10B981]/20 text-[#10B981]"
                            : "bg-[#FFCB24]/20 text-[#FFCB24]"
                        }`}
                      >
                        {ord.status === "paid" ? "Đã thanh toán" : "Chờ xử lý"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#A6A0BF]">
                      <span>{formatVnd(ord.amount, ord.currency)} · {ord.duration_days} ngày</span>
                      <span>{ord.payment_mode === "simulation" ? "Mô phỏng" : "Cổng thật"}</span>
                    </div>
                    <p className="text-[10px] text-[#716A8E]">
                      Tạo lúc: {formatDateVi(ord.created_at)}
                      {ord.paid_at ? ` · Kích hoạt: ${formatDateOnlyVi(ord.paid_at)}` : ""}
                    </p>
                    {ord.status === "pending" && vipStatus?.payment_simulation_enabled && (
                      <button
                        onClick={() => handleSimulatePayment(ord.id, ord.amount)}
                        disabled={isConfirmingPayment}
                        className="mt-1 w-full py-1.5 rounded-lg bg-[#FFCB24]/15 border border-[#FFCB24]/40 text-[#FFCB24] text-[11px] font-semibold hover:bg-[#FFCB24]/25"
                      >
                        Xác nhận thanh toán mô phỏng
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
