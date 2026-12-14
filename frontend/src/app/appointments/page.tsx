"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Calendar,
  Video,
  Clock,
  CheckCircle,
  AlertCircle,
  Phone,
  MessageSquare,
  ArrowRight,
  Loader2,
  Trash2,
  RefreshCw,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";
import { Appointment } from "@/types";
import { formatDateVi } from "@/lib/utils";

export default function AppointmentsPage() {
  const { user, isAuthenticated } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Load user appointments from Backend API
  const loadAppointments = useCallback(async () => {
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchWithAuth("/api/v1/professionals/user/appointments");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const mapped: Appointment[] = data.map((a: any) => ({
            id: String(a.id),
            professionalId: String(a.professional_id || ""),
            professionalName: a.professional_name || "Reader",
            professionalTitle: a.professional_title || "Reader Tarot & Thần số học",
            scheduledTime: a.scheduled_time || "",
            format: a.format || "online_video",
            serviceCategory: a.service_category || "TAROT_NUMEROLOGY",
            serviceType: a.service_type || "TAROT",
            status: a.status || "confirmed",
            notes: a.notes,
            isDemonstrationData: Boolean(a.is_demonstration_data ?? false),
            createdAt: a.created_at || new Date().toISOString(),
          }));
          setAppointments(mapped);
        }
      } else {
        setErrorMessage("Không thể tải danh sách lịch hẹn từ máy chủ.");
      }
    } catch {
      setErrorMessage("Lỗi kết nối máy chủ.");
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  // Handle Cancellation
  const handleCancelAppointment = async (appointmentId: string) => {
    if (!window.confirm("Bạn có chắc chắn muốn hủy lịch hẹn này không? Khung giờ sẽ được mở lại cho người khác.")) {
      return;
    }

    setCancellingId(appointmentId);
    setErrorMessage(null);

    try {
      const res = await fetchWithAuth(`/api/v1/professionals/appointments/${appointmentId}/cancel`, {
        method: "POST",
      });

      if (res.ok) {
        setAppointments((prev) =>
          prev.map((a) => (a.id === appointmentId ? { ...a, status: "cancelled" } : a))
        );
        setFeedbackMessage("Đã hủy lịch hẹn thành công. Khung giờ đã được mở lại.");
        setTimeout(() => setFeedbackMessage(null), 3500);
      } else {
        const errData = await res.json().catch(() => ({}));
        setErrorMessage(errData.detail || "Không thể hủy lịch hẹn này.");
      }
    } catch {
      setErrorMessage("Lỗi kết nối khi hủy lịch hẹn.");
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#302848] gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#FFCB24] text-xs font-semibold mb-1">
            <Calendar className="w-4 h-4" />
            <span>LỊCH HẸN TAROT & THẦN SỐ HỌC</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF]">Lịch Hẹn Của Tôi</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Theo dõi các phiên xem Tarot & Thần số học sắp tới, kết nối trò chuyện cùng Reader và quản lý lịch hẹn.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={loadAppointments}
            disabled={isLoading}
            className="p-2.5 rounded-xl border border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-colors"
            title="Làm mới lịch hẹn"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#6457E8]" : ""}`} />
          </button>
          <Link
            href="/experts"
            className="gradient-btn-gold px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2"
          >
            <span>Đặt lịch Tarot & Thần số học</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Feedback & Error alerts */}
      {feedbackMessage && (
        <div className="p-3.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 text-xs text-[#10B981] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {!isAuthenticated ? (
        <div className="astra-card p-12 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-[#FFCB24] mx-auto" />
          <h3 className="text-sm font-bold text-[#F7F5FF]">Bạn chưa đăng nhập</h3>
          <p className="text-xs text-[#A6A0BF]">
            Vui lòng đăng nhập để xem danh sách lịch tư vấn đã đặt của bạn.
          </p>
          <Link
            href="/login"
            className="gradient-btn-primary px-5 py-2 rounded-xl text-xs font-semibold inline-block"
          >
            Đăng nhập ngay
          </Link>
        </div>
      ) : isLoading && appointments.length === 0 ? (
        <div className="astra-card p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 text-[#FFCB24] animate-spin mx-auto" />
          <p className="text-xs text-[#A6A0BF]">Đang tải lịch hẹn từ máy chủ...</p>
        </div>
      ) : appointments.length === 0 ? (
        <div className="astra-card p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#211B38] border border-[#FFCB24]/40 flex items-center justify-center text-[#FFCB24] mx-auto">
            <Calendar className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-[#F7F5FF]">Bạn chưa có lịch hẹn nào</h3>
          <p className="text-xs text-[#A6A0BF] max-w-md mx-auto">
            Khám phá danh bạ Tarot Reader và Numerology Reader đã được kiểm duyệt để đặt phiên chiêm nghiệm phù hợp với bạn.
          </p>
          <div className="pt-2">
            <Link
              href="/experts"
              className="gradient-btn-gold px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
            >
              <span>Xem danh sách Reader</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        /* Appointments List */
        <div className="space-y-4">
          {appointments.map((apt) => (
            <div key={apt.id} className="astra-card p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#302848]">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-[#F7F5FF]">{apt.professionalName}</h3>
                    {apt.serviceCategory === "LEGACY_CONSULTATION" ? (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-500/20 text-slate-300 border border-slate-500/40">
                        Lịch sử tư vấn cũ
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#6457E8]/20 text-[#A79BFF] border border-[#6457E8]/40">
                        {apt.serviceType === "NUMEROLOGY"
                          ? "Thần số học"
                          : apt.serviceType === "BOTH"
                          ? "Tarot & Thần số học"
                          : "Tarot"}
                      </span>
                    )}
                    {apt.isDemonstrationData && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
                        Lịch hẹn mẫu
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#A6A0BF] mt-0.5">{apt.professionalTitle}</p>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${
                      apt.status === "confirmed"
                        ? "bg-[#10B981]/20 text-[#10B981] border-[#10B981]/40"
                        : apt.status === "pending"
                        ? "bg-[#FFCB24]/20 text-[#FFCB24] border-[#FFCB24]/40"
                        : "bg-[#FF4D8D]/15 text-[#FF4D8D] border-[#FF4D8D]/30"
                    }`}
                  >
                    {apt.status === "confirmed"
                      ? "✓ Đã xác nhận"
                      : apt.status === "pending"
                      ? "Chờ xác nhận"
                      : "✕ Đã hủy"}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="flex items-center gap-2 text-[#F7F5FF] bg-[#090813] p-3 rounded-xl border border-[#302848]">
                  <Clock className="w-4 h-4 text-[#FFCB24] flex-shrink-0" />
                  <span>{apt.scheduledTime}</span>
                </div>

                <div className="flex items-center gap-2 text-[#F7F5FF] bg-[#090813] p-3 rounded-xl border border-[#302848]">
                  {apt.format === "online_video" ? (
                    <Video className="w-4 h-4 text-[#49C8DC] flex-shrink-0" />
                  ) : apt.format === "voice_call" ? (
                    <Phone className="w-4 h-4 text-[#10B981] flex-shrink-0" />
                  ) : (
                    <MessageSquare className="w-4 h-4 text-[#9D4EDD] flex-shrink-0" />
                  )}
                  <span>
                    Hình thức:{" "}
                    {apt.format === "online_video"
                      ? "Phòng họp Video trực tuyến"
                      : apt.format === "voice_call"
                      ? "Cuộc gọi thoại bảo mật"
                      : "Trò chuyện trực tiếp (Chat)"}
                  </span>
                </div>
              </div>

              {apt.notes && (
                <p className="text-xs text-[#A6A0BF] bg-[#211B38]/60 p-3 rounded-xl border border-[#302848]">
                  <strong>Ghi chú:</strong> {apt.notes}
                </p>
              )}

              {/* Actions */}
              <div className="flex items-center justify-between pt-2 border-t border-[#302848]">
                <span className="text-[10px] text-[#716A8E]">
                  Đặt lúc: {formatDateVi(apt.createdAt)}
                </span>

                <div className="flex items-center gap-2">
                  {apt.status !== "cancelled" ? (
                    <>
                      <button
                        onClick={() => handleCancelAppointment(apt.id)}
                        disabled={cancellingId === apt.id}
                        className="px-3.5 py-1.5 rounded-xl border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] hover:bg-[#FF4D8D]/10 transition-colors flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {cancellingId === apt.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>Hủy lịch hẹn</span>
                      </button>

                      <button
                        disabled
                        className="px-4 py-1.5 rounded-xl bg-[#6457E8]/20 border border-[#6457E8]/40 text-xs text-[#A6A0BF] flex items-center gap-2 opacity-80"
                      >
                        <Video className="w-3.5 h-3.5 text-[#49C8DC]" />
                        <span>Mở phòng trước 10 phút</span>
                      </button>
                    </>
                  ) : (
                    <span className="text-xs text-[#716A8E] italic">
                      Lịch hẹn đã hủy • Khung giờ đã được mở lại
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
