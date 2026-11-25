"use client";

import React, { useState, useEffect } from "react";
import {
  Calendar,
  Clock,
  CheckCircle2,
  Check,
  X,
  AlertCircle,
  Search,
} from "lucide-react";
import {
  professionalApi,
  ProfessionalAppointment,
  UpdatableAppointmentStatus,
  getErrorMessage,
} from "@/lib/professionalApi";

export default function ProfessionalAppointmentsPage() {
  const [appointments, setAppointments] = useState<ProfessionalAppointment[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Reject / Cancel Modal state
  const [modalAppt, setModalAppt] = useState<ProfessionalAppointment | null>(null);
  const [modalAction, setModalAction] = useState<"rejected" | "cancelled" | null>(null);
  const [modalReason, setModalReason] = useState("");

  useEffect(() => {
    const loadAppointments = async () => {
      setIsLoading(true);
      setErrorMsg("");
      try {
        const data = await professionalApi.getAppointments(
          filterStatus === "all" ? undefined : filterStatus
        );
        setAppointments(data);
      } catch (err: unknown) {
        setErrorMsg(getErrorMessage(err, "Không thể tải danh sách lịch hẹn."));
      } finally {
        setIsLoading(false);
      }
    };

    void loadAppointments();
  }, [filterStatus]);

  const handleUpdateStatus = async (
    id: string,
    status: UpdatableAppointmentStatus,
    reason?: string
  ) => {
    setActionLoadingId(id);
    setFeedbackMsg("");
    setErrorMsg("");
    try {
      const updated = await professionalApi.updateAppointmentStatus(id, status, reason);
      setAppointments((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: updated.status } : a))
      );
      setFeedbackMsg(`Cập nhật trạng thái thành công: ${status.toUpperCase()}`);
      setTimeout(() => setFeedbackMsg(""), 3000);
      setModalAppt(null);
      setModalReason("");
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err, "Không thể cập nhật trạng thái."));
    } finally {
      setActionLoadingId(null);
    }
  };

  const openActionModal = (appt: ProfessionalAppointment, action: "rejected" | "cancelled") => {
    setModalAppt(appt);
    setModalAction(action);
    setModalReason("");
  };

  const filteredAppointments = appointments.filter((appt) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (appt.user_name && appt.user_name.toLowerCase().includes(q)) ||
      (appt.user_email && appt.user_email.toLowerCase().includes(q)) ||
      (appt.scheduled_time && appt.scheduled_time.toLowerCase().includes(q))
    );
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "confirmed":
        return <span className="px-2.5 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 text-[10px] font-bold uppercase">Đã xác nhận</span>;
      case "pending":
        return <span className="px-2.5 py-0.5 rounded-full bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30 text-[10px] font-bold uppercase">Chờ xử lý</span>;
      case "completed":
        return <span className="px-2.5 py-0.5 rounded-full bg-[#49C8DC]/15 text-[#49C8DC] border border-[#49C8DC]/30 text-[10px] font-bold uppercase">Đã hoàn thành</span>;
      case "rejected":
        return <span className="px-2.5 py-0.5 rounded-full bg-[#FF4D8D]/15 text-[#FF4D8D] border border-[#FF4D8D]/30 text-[10px] font-bold uppercase">Đã từ chối</span>;
      case "cancelled":
        return <span className="px-2.5 py-0.5 rounded-full bg-[#716A8E]/20 text-[#A6A0BF] border border-[#716A8E]/30 text-[10px] font-bold uppercase">Đã hủy</span>;
      default:
        return <span className="px-2.5 py-0.5 rounded-full bg-[#302848] text-[#F7F5FF] text-[10px]">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#F7F5FF]">Quản Lý Lịch Hẹn & Tham Vấn</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Xác nhận yêu cầu đặt hẹn từ khách hàng, thay đổi trạng thái và ghi nhận lý do
          </p>
        </div>

        {/* Search */}
        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm theo tên khách, khung giờ..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#49C8DC]"
          />
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-3.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 text-[#FF4D8D] text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { key: "all", label: "Tất cả" },
          { key: "pending", label: "Chờ xử lý" },
          { key: "confirmed", label: "Đã xác nhận" },
          { key: "completed", label: "Đã hoàn tất" },
          { key: "rejected", label: "Từ chối" },
          { key: "cancelled", label: "Đã hủy" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilterStatus(tab.key)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
              filterStatus === tab.key
                ? "bg-[#6457E8] text-white shadow-glow"
                : "bg-[#171329] text-[#A6A0BF] hover:text-[#F7F5FF] border border-[#302848]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Appointments List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="py-16 text-center text-xs text-[#A6A0BF]">Đang tải danh sách lịch hẹn...</div>
        ) : filteredAppointments.length === 0 ? (
          <div className="astra-card p-12 text-center space-y-2">
            <Calendar className="w-10 h-10 text-[#716A8E] mx-auto opacity-40" />
            <p className="text-sm font-semibold text-[#F7F5FF]">Không có lịch hẹn nào</p>
            <p className="text-xs text-[#716A8E]">Chưa có lịch hẹn nào phù hợp với bộ lọc hiện tại.</p>
          </div>
        ) : (
          filteredAppointments.map((appt) => {
            const isActing = actionLoadingId === appt.id;
            return (
              <div
                key={appt.id}
                className="astra-card p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-[#6457E8]/40 transition-colors"
              >
                {/* Left: User & Booking details */}
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#6457E8] to-[#49C8DC] flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
                    {appt.user_name ? appt.user_name[0].toUpperCase() : "U"}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#F7F5FF]">{appt.user_name || "Khách hàng"}</span>
                      {getStatusBadge(appt.status)}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#A6A0BF]">
                      <span className="flex items-center gap-1 font-mono text-[#FFCB24]">
                        <Clock className="w-3.5 h-3.5" />
                        {appt.scheduled_time}
                      </span>
                      <span className="capitalize text-[#49C8DC]">{appt.format || "Online"}</span>
                      {appt.user_email && <span>{appt.user_email}</span>}
                    </div>
                    {appt.notes && (
                      <p className="text-[11px] text-[#716A8E] italic pt-1">
                        Ghi chú từ khách: &ldquo;{appt.notes}&rdquo;
                      </p>
                    )}
                  </div>
                </div>

                {/* Right: Actions */}
                <div className="flex items-center gap-2 flex-wrap md:flex-nowrap justify-end">
                  {appt.status === "pending" && (
                    <>
                      <button
                        onClick={() => handleUpdateStatus(appt.id, "confirmed")}
                        disabled={isActing}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Xác nhận</span>
                      </button>
                      <button
                        onClick={() => openActionModal(appt, "rejected")}
                        disabled={isActing}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FF4D8D]/20 hover:bg-[#FF4D8D]/30 border border-[#FF4D8D]/40 text-[#FF4D8D] text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Từ chối</span>
                      </button>
                    </>
                  )}

                  {appt.status === "confirmed" && (
                    <>
                      <button
                        onClick={() => handleUpdateStatus(appt.id, "completed")}
                        disabled={isActing}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#49C8DC] hover:bg-[#38b2c4] text-black text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Hoàn tất phiên</span>
                      </button>
                      <button
                        onClick={() => openActionModal(appt, "cancelled")}
                        disabled={isActing}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#171329] hover:bg-[#211B38] border border-[#302848] text-[#FF4D8D] text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <span>Hủy lịch</span>
                      </button>
                    </>
                  )}

                  {appt.status === "completed" && (
                    <span className="text-xs text-[#10B981] font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Phiên đã hoàn tất
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Reject / Cancel Reason Modal */}
      {modalAppt && modalAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md astra-card p-6 space-y-4">
            <h3 className="text-base font-bold text-[#F7F5FF]">
              {modalAction === "rejected" ? "Xác nhận từ chối lịch hẹn" : "Xác nhận hủy lịch hẹn"}
            </h3>
            <p className="text-xs text-[#A6A0BF]">
              Vui lòng nhập lý do để thông báo tới khách hàng ({modalAppt.user_name || "Khách"}):
            </p>
            <textarea
              rows={3}
              value={modalReason}
              onChange={(e) => setModalReason(e.target.value)}
              placeholder="VD: Trùng lịch đột xuất tại bệnh viện, hẹn chuyển sang khung giờ khác..."
              className="w-full px-3 py-2 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#FF4D8D]"
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalAppt(null)}
                className="px-4 py-2 rounded-xl bg-[#171329] text-[#A6A0BF] hover:text-white text-xs font-semibold"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={actionLoadingId === modalAppt.id}
                onClick={() => handleUpdateStatus(modalAppt.id, modalAction, modalReason)}
                className="px-4 py-2 rounded-xl bg-[#FF4D8D] hover:bg-[#e03d7c] text-white text-xs font-semibold shadow-glow"
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
