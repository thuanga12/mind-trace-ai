"use client";

import React, { useState, useEffect } from "react";
import { Calendar, Filter, RefreshCw, AlertCircle, Clock, CheckCircle2, Video } from "lucide-react";
import { adminApi } from "@/lib/adminApi";

export default function AdminAppointmentsPage() {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAppointments = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await adminApi.getAppointments(statusFilter !== "ALL" ? statusFilter : undefined);
      setAppointments(data.items || []);
      setTotal(data.total || 0);
    } catch (err: any) {
      setError(err.message || "Không thể tải danh sách lịch hẹn.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, [statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F7F5FF] tracking-tight flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#FFCB24]" />
            <span>Quản lý Lịch hẹn & Phiên Tham vấn</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Theo dõi tất cả lịch hẹn tư vấn tâm lý được đặt trên hệ thống.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-[#6457E8]"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="confirmed">Đã xác nhận</option>
            <option value="pending">Chờ xử lý</option>
            <option value="cancelled">Đã hủy</option>
          </select>

          <button
            onClick={fetchAppointments}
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

      {/* Table */}
      <div className="rounded-2xl bg-[#171329] border border-[#302848] overflow-hidden shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#090813] border-b border-[#302848] text-[#716A8E] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã lịch hẹn</th>
                <th className="px-4 py-3 font-semibold">User ID</th>
                <th className="px-4 py-3 font-semibold">Chuyên gia ID</th>
                <th className="px-4 py-3 font-semibold">Khung giờ</th>
                <th className="px-4 py-3 font-semibold">Hình thức</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#302848]/60">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-[#716A8E]">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
                    Đang tải danh sách lịch hẹn...
                  </td>
                </tr>
              ) : appointments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-[#716A8E]">
                    Chưa có lịch hẹn nào.
                  </td>
                </tr>
              ) : (
                appointments.map((apt) => (
                  <tr key={apt.id} className="hover:bg-[#211B38]/40 transition-colors">
                    <td className="px-4 py-3 font-mono text-[11px] text-[#A6A0BF]">{apt.id}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#F7F5FF]">{apt.user_id}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#49C8DC]">{apt.professional_id}</td>
                    <td className="px-4 py-3 font-semibold text-[#F7F5FF] whitespace-nowrap">
                      {apt.scheduled_time}
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-1 text-[11px] text-[#A6A0BF]">
                        <Video className="w-3.5 h-3.5 text-[#6457E8]" />
                        <span className="capitalize">{apt.format || "Trực tuyến"}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#49C8DC]/15 text-[#49C8DC] border border-[#49C8DC]/30">
                        {apt.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#716A8E] max-w-xs truncate">
                      {apt.notes || "Không có ghi chú"}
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
