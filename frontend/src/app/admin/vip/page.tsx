"use client";

import React, { useState, useEffect } from "react";
import { Crown, DollarSign, RefreshCw, AlertCircle, CheckCircle, Clock } from "lucide-react";
import { adminApi } from "@/lib/adminApi";

export default function AdminVipPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOrders = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await adminApi.getVipOrders(statusFilter !== "ALL" ? statusFilter : undefined);
      setOrders(data.items || []);
      setTotal(data.total || 0);
    } catch (err: any) {
      setError(err.message || "Không thể tải danh sách đơn hàng VIP.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F7F5FF] tracking-tight flex items-center gap-2">
            <Crown className="w-5 h-5 text-[#FFCB24]" />
            <span>Quản lý Gói Thành viên VIP & Đơn hàng</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Theo dõi doanh thu, giao dịch kích hoạt gói thành viên VIP và lịch sử đăng ký.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-[#6457E8]"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="paid">Đã thanh toán (paid)</option>
            <option value="pending">Chờ thanh toán (pending)</option>
            <option value="cancelled">Đã hủy (cancelled)</option>
          </select>

          <button
            onClick={fetchOrders}
            disabled={isLoading}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-3 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Orders Table */}
      <div className="rounded-2xl bg-[#171329] border border-[#302848] overflow-hidden shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#090813] border-b border-[#302848] text-[#716A8E] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã đơn hàng</th>
                <th className="px-4 py-3 font-semibold">Gói đăng ký</th>
                <th className="px-4 py-3 font-semibold">Số tiền</th>
                <th className="px-4 py-3 font-semibold">Phương thức</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold">Thời gian tạo</th>
                <th className="px-4 py-3 font-semibold">Thời gian thanh toán</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#302848]/60">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-[#716A8E]">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
                    Đang tải danh sách đơn hàng...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-[#716A8E]">
                    Chưa có đơn hàng nào trong trạng thái này.
                  </td>
                </tr>
              ) : (
                orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#211B38]/40 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-[#F7F5FF]">{ord.order_code}</td>
                    <td className="px-4 py-3 font-semibold text-[#FFCB24]">{ord.plan_name || ord.plan_code}</td>
                    <td className="px-4 py-3 font-semibold text-[#49C8DC]">
                      {ord.amount ? ord.amount.toLocaleString("vi-VN") : "0"} {ord.currency || "VND"}
                    </td>
                    <td className="px-4 py-3 text-[#A6A0BF] uppercase text-[11px]">
                      {ord.payment_mode || "simulation"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ord.status === "paid"
                            ? "bg-[#49C8DC]/15 text-[#49C8DC] border border-[#49C8DC]/30"
                            : "bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30"
                        }`}
                      >
                        {ord.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#716A8E] text-[11px]">
                      {ord.created_at ? new Date(ord.created_at).toLocaleString("vi-VN") : "N/A"}
                    </td>
                    <td className="px-4 py-3 text-[#716A8E] text-[11px]">
                      {ord.paid_at ? new Date(ord.paid_at).toLocaleString("vi-VN") : "Chưa thanh toán"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
