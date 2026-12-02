"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  Users,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  CalendarDays,
  Video,
} from "lucide-react";
import {
  professionalApi,
  ProfessionalStats,
  ProfessionalAppointment,
  getErrorMessage,
} from "@/lib/professionalApi";

export default function ProfessionalDashboardPage() {
  const [stats, setStats] = useState<ProfessionalStats | null>(null);
  const [upcomingAppointments, setUpcomingAppointments] = useState<ProfessionalAppointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      setError("");
      try {
        const statsData = await professionalApi.getStats();
        setStats(statsData);
        if (statsData.is_verified) {
          const apptsData = await professionalApi.getAppointments("confirmed").catch(() => []);
          setUpcomingAppointments(apptsData.slice(0, 5));
        } else {
          setUpcomingAppointments([]);
        }
      } catch (err: unknown) {
        setError(getErrorMessage(err, "Không thể tải dữ liệu thống kê chuyên gia."));
      } finally {
        setIsLoading(false);
      }
    };

    void loadData();
  }, []);

  return (
    <div className="space-y-6">
      {/* Verification Notice Banner if unverified */}
      {stats && !stats.is_verified && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-[#FFCB24]/15 via-[#211B38] to-[#FF4D8D]/15 border border-[#FFCB24]/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-[0_0_30px_rgba(255,203,36,0.15)]">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-[#FFCB24]/20 border border-[#FFCB24]/30 text-[#FFCB24] flex-shrink-0">
              <AlertTriangle className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F7F5FF]">Hồ sơ Reader đang chờ Quản trị viên kiểm duyệt</h3>
              <p className="text-xs text-[#A6A0BF] mt-0.5">
                Hãy hoàn thiện thông tin loại dịch vụ (Tarot / Thần số học), giới thiệu và giá mỗi phiên tại mục Hồ sơ. Sau khi Admin duyệt, hồ sơ của bạn sẽ xuất hiện trên danh bạ công khai và mở nhận lịch đặt.
              </p>
            </div>
          </div>
          <Link
            href="/professional/profile"
            className="px-4 py-2 rounded-xl bg-[#FFCB24] hover:bg-[#FFD652] text-black font-bold text-xs flex items-center gap-2 transition-all flex-shrink-0"
          >
            <span>Cập nhật hồ sơ</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-black tracking-tight text-[var(--text-primary)]">Bảng Điều Khiển Reader</h1>
            {stats?.is_verified && (
              <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Đã duyệt hiển thị
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Tổng quan lịch xem Tarot & Thần số học sắp tới, khung giờ còn trống, khách đặt lịch và tin nhắn của khách
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href="/professional/schedule"
            className="px-4 py-2 rounded-xl bg-[var(--surface)] hover:bg-[var(--surface-secondary)] border border-[var(--border)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2 transition-colors"
          >
            <Clock className="w-4 h-4 text-[#49C8DC]" />
            <span>Khung giờ làm việc</span>
          </Link>
          <Link
            href="/professional/chat"
            className="px-4 py-2 rounded-xl bg-[var(--surface)] hover:bg-[var(--surface-secondary)] border border-[var(--border)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-[#FFCB24]" />
            <span>Tin nhắn khách ({stats?.unread_messages_count ?? 0})</span>
          </Link>
          <Link
            href="/professional/appointments"
            className="px-4 py-2 rounded-xl bg-[#6457E8] hover:bg-[#786DF0] text-xs font-semibold text-white flex items-center gap-2 transition-colors shadow-glow"
          >
            <Calendar className="w-4 h-4" />
            <span>Tất cả lịch xem</span>
          </Link>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 text-[#FF4D8D] text-xs">
          {error}
        </div>
      )}

      {/* KPI Cards Grid (Calm Wellness Light/Dark Surfaces) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Tổng số phiên</span>
            <span className="w-7 h-7 rounded-lg bg-[var(--soft-blue)] text-[var(--primary)] flex items-center justify-center">
              <Calendar className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)]">
            {isLoading ? "..." : stats?.total_appointments ?? 0}
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] mt-1">Tất cả phiên đã đặt</span>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Khung giờ còn trống</span>
            <span className="w-7 h-7 rounded-lg bg-[#FEF6E4] dark:bg-[#3A301C] text-[#B57B14] dark:text-[#F3C969] flex items-center justify-center">
              <Clock className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)]">
            {isLoading ? "..." : stats?.available_slots_count ?? 0}
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] mt-1">
            / {stats?.total_slots_count ?? 0} khung giờ
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Lịch xem sắp tới</span>
            <span className="w-7 h-7 rounded-lg bg-[var(--soft-green)] text-[var(--primary)] flex items-center justify-center">
              <CalendarDays className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-[var(--primary)]">
            {isLoading ? "..." : stats?.upcoming_appointments ?? 0}
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] mt-1">Đã xác nhận</span>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Phiên hoàn tất</span>
            <span className="w-7 h-7 rounded-lg bg-[var(--soft-green)] text-[#3D7A6E] dark:text-[#75B8AC] flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)]">
            {isLoading ? "..." : stats?.completed_appointments ?? 0}
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] mt-1">Đã hoàn thành</span>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Tin nhắn mới</span>
            <span className="w-7 h-7 rounded-lg bg-[#FDEEEF] dark:bg-[#3A2227] text-[#B85463] dark:text-[#E89BA6] flex items-center justify-center">
              <Sparkles className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)]">
            {isLoading ? "..." : stats?.unread_messages_count ?? 0}
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] mt-1">Tin chưa đọc</span>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Khách đặt lịch</span>
            <span className="w-7 h-7 rounded-lg bg-[var(--soft-blue)] text-[var(--primary)] flex items-center justify-center">
              <Users className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)]">
            {isLoading ? "..." : stats?.unique_clients_count ?? 0}
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] mt-1">Khách hàng riêng</span>
        </div>
      </div>

      {/* Quick Action Cards & Upcoming Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upcoming appointments list */}
        <div className="lg:col-span-2 astra-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#302848] pb-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#6457E8]" />
              <h2 className="text-sm font-bold text-[#F7F5FF]">Phiên tư vấn sắp diễn ra</h2>
            </div>
            <Link
              href="/professional/appointments"
              className="text-xs text-[#49C8DC] hover:underline flex items-center gap-1"
            >
              <span>Chi tiết</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <div className="py-8 text-center text-xs text-[#716A8E]">Đang tải lịch hẹn...</div>
          ) : upcomingAppointments.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <CalendarDays className="w-8 h-8 text-[#716A8E] mx-auto opacity-40" />
              <p className="text-xs text-[#A6A0BF]">Chưa có lịch hẹn nào sắp tới.</p>
              <p className="text-[11px] text-[#716A8E]">Khi người dùng đặt lịch và bạn xác nhận, các phiên sẽ xuất hiện tại đây.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {upcomingAppointments.map((appt) => (
                <div
                  key={appt.id}
                  className="p-3.5 rounded-xl bg-[#171329] border border-[#302848] flex items-center justify-between gap-3 hover:border-[#6457E8]/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#6457E8] to-[#49C8DC] flex items-center justify-center text-white text-xs font-bold">
                      {appt.user_name ? appt.user_name[0].toUpperCase() : "U"}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#F7F5FF]">{appt.user_name || "Khách hàng"}</p>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[#A6A0BF]">
                        <span className="text-[#FFCB24] font-medium">{appt.scheduled_time}</span>
                        <span>•</span>
                        <span className="capitalize text-[#49C8DC]">{appt.format || "Online"}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-[10px] font-bold uppercase">
                      Đã xác nhận
                    </span>
                    <Link
                      href="/professional/appointments"
                      className="p-2 rounded-lg bg-[#211B38] hover:bg-[#302848] text-[#F7F5FF] text-xs transition-colors"
                    >
                      <Video className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Professional Workflow Guide & Privacy Notice */}
        <div className="space-y-4">
          <div className="astra-card p-5 space-y-3">
            <h3 className="text-xs font-bold text-[#F7F5FF] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FFCB24]" />
              <span>Quy trình làm việc Chuyên gia</span>
            </h3>
            <ul className="text-xs text-[#A6A0BF] space-y-2.5">
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-[#6457E8]/30 text-[#6457E8] font-bold text-[10px] flex items-center justify-center flex-shrink-0 mt-0.5">
                  1
                </span>
                <span>Cài đặt các khung giờ rảnh trong tuần tại mục <strong>Lịch làm việc</strong>.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-[#6457E8]/30 text-[#6457E8] font-bold text-[10px] flex items-center justify-center flex-shrink-0 mt-0.5">
                  2
                </span>
                <span>Kiểm tra yêu cầu đặt hẹn mới và bấm <strong>Xác nhận</strong> hoặc <strong>Từ chối</strong> kèm lý do.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-[#6457E8]/30 text-[#6457E8] font-bold text-[10px] flex items-center justify-center flex-shrink-0 mt-0.5">
                  3
                </span>
                <span>Tiến hành phiên tư vấn và lưu trữ <strong>Ghi chú chuyên môn bảo mật</strong> cho khách hàng.</span>
              </li>
            </ul>
          </div>

          <div className="p-4 rounded-2xl bg-[#171329] border border-[#302848] space-y-2">
            <h4 className="text-xs font-bold text-[#49C8DC] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#49C8DC]" />
              <span>Cam kết bảo mật dữ liệu y tế</span>
            </h4>
            <p className="text-[11px] text-[#A6A0BF] leading-relaxed">
              Nhật ký cảm xúc riêng tư, câu trả lời bài test sàng lọc và lịch sử trò chuyện AI của người dùng được bảo vệ tuyệt đối và không tự ý chia sẻ cho đến khi người dùng chủ động cho phép.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
