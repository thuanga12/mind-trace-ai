"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Users,
  UserCheck,
  ShieldAlert,
  ClipboardCheck,
  Calendar,
  Crown,
  FileText,
  Sparkles,
  ArrowUpRight,
  RefreshCw,
  AlertCircle,
  Activity,
  ScrollText,
} from "lucide-react";
import { adminApi, AdminStats } from "@/lib/adminApi";

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await adminApi.getDashboardStats();
      setStats(data);
    } catch (err: any) {
      setError(err.message || "Không thể tải thống kê bảng điều khiển.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-[#211B38] via-[#171329] to-[#090813] border border-[#302848] shadow-card relative overflow-hidden">
        <div className="space-y-1 relative z-10">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
              TRUNG TÂM ĐIỀU HÀNH
            </span>
            <span className="text-xs text-[#716A8E]">Hệ thống Mind Trace AI</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF] tracking-tight">
            Bảng điều khiển Quản trị viên
          </h1>
          <p className="text-xs text-[#A6A0BF] max-w-xl">
            Tổng hợp dữ liệu thời gian thực từ cơ sở dữ liệu MongoDB Atlas. Giám sát an toàn sức khỏe tinh thần và vận hành hệ thống.
          </p>
        </div>

        <div className="flex items-center gap-3 relative z-10">
          <button
            onClick={fetchStats}
            disabled={isLoading}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Error Notice */}
      {error && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-3 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Users */}
        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] shadow-card relative overflow-hidden group hover:border-[#6457E8]/60 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#A6A0BF]">Tổng tài khoản</span>
            <div className="p-2 rounded-xl bg-[#6457E8]/15 text-[#6457E8]">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#F7F5FF]">
            {isLoading ? "..." : (stats?.total_users ?? 0).toLocaleString("vi-VN")}
          </div>
          <div className="flex items-center gap-2 mt-2 text-[11px] text-[#A6A0BF]">
            <span className="text-[#49C8DC] font-semibold">+{stats?.new_users_today ?? 0}</span>
            <span>hôm nay</span>
            <span className="text-[#716A8E]">|</span>
            <span className="text-[#49C8DC] font-semibold">+{stats?.new_users_this_week ?? 0}</span>
            <span>tuần này</span>
          </div>
        </div>

        {/* Screenings */}
        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] shadow-card relative overflow-hidden group hover:border-[#49C8DC]/60 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#A6A0BF]">Bài sàng lọc hoàn tất</span>
            <div className="p-2 rounded-xl bg-[#49C8DC]/15 text-[#49C8DC]">
              <ClipboardCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#F7F5FF]">
            {isLoading ? "..." : (stats?.completed_screenings ?? 0).toLocaleString("vi-VN")}
          </div>
          <p className="text-[11px] text-[#716A8E] mt-2">
            Đánh giá chuẩn hóa PHQ-9, GAD-7, ISI
          </p>
        </div>

        {/* Appointments */}
        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] shadow-card relative overflow-hidden group hover:border-[#FFCB24]/60 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#A6A0BF]">Lịch hẹn tham vấn</span>
            <div className="p-2 rounded-xl bg-[#FFCB24]/15 text-[#FFCB24]">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#F7F5FF]">
            {isLoading ? "..." : (stats?.total_appointments ?? 0).toLocaleString("vi-VN")}
          </div>
          <p className="text-[11px] text-[#716A8E] mt-2">
            Kết nối chuyên gia tâm lý học
          </p>
        </div>

        {/* Pending Reports */}
        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] shadow-card relative overflow-hidden group hover:border-[#FF4D8D]/60 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#A6A0BF]">Báo cáo chờ xử lý</span>
            <div className="p-2 rounded-xl bg-[#FF4D8D]/15 text-[#FF4D8D]">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#FF4D8D]">
            {isLoading ? "..." : (stats?.pending_reports ?? 0).toLocaleString("vi-VN")}
          </div>
          <Link
            href="/admin/moderation"
            className="flex items-center gap-1 text-[11px] text-[#FF4D8D] font-semibold mt-2 hover:underline"
          >
            <span>Xem danh sách kiểm duyệt</span>
            <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Secondary Metrics & Quick Links */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* VIP & Community Stats */}
        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] shadow-card space-y-4">
          <h2 className="text-sm font-bold text-[#F7F5FF] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#6457E8]" />
            <span>Chỉ số cộng đồng & Gói VIP</span>
          </h2>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#090813] border border-[#302848]/60">
              <div className="flex items-center gap-2.5">
                <Crown className="w-4 h-4 text-[#FFCB24]" />
                <span className="text-xs text-[#A6A0BF]">Thành viên VIP đang hoạt động</span>
              </div>
              <span className="text-sm font-bold text-[#FFCB24]">
                {isLoading ? "..." : (stats?.active_vip_users ?? 0)}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#090813] border border-[#302848]/60">
              <div className="flex items-center gap-2.5">
                <FileText className="w-4 h-4 text-[#49C8DC]" />
                <span className="text-xs text-[#A6A0BF]">Tổng bài viết cộng đồng</span>
              </div>
              <span className="text-sm font-bold text-[#F7F5FF]">
                {isLoading ? "..." : (stats?.total_community_posts ?? 0)}
              </span>
            </div>
          </div>

          <div className="pt-2">
            <Link
              href="/admin/vip"
              className="text-xs text-[#49C8DC] hover:underline flex items-center gap-1 font-semibold"
            >
              <span>Xem chi tiết đơn hàng VIP</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Quick Actions Panel */}
        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] shadow-card space-y-4 lg:col-span-2">
          <h2 className="text-sm font-bold text-[#F7F5FF] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#FFCB24]" />
            <span>Lối tắt quản trị nghiệp vụ</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link
              href="/admin/users"
              className="p-3.5 rounded-xl bg-[#211B38]/50 hover:bg-[#211B38] border border-[#302848] hover:border-[#6457E8]/60 transition-all flex items-center justify-between group"
            >
              <div>
                <p className="text-xs font-semibold text-[#F7F5FF] group-hover:text-[#FFCB24] transition-colors">
                  Quản lý Người dùng
                </p>
                <p className="text-[11px] text-[#A6A0BF] mt-0.5">
                  Tìm kiếm, xem hồ sơ, khóa tài khoản, phân quyền
                </p>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[#716A8E] group-hover:text-[#F7F5FF] group-hover:translate-x-0.5 transition-all" />
            </Link>

            <Link
              href="/admin/moderation"
              className="p-3.5 rounded-xl bg-[#211B38]/50 hover:bg-[#211B38] border border-[#302848] hover:border-[#FF4D8D]/60 transition-all flex items-center justify-between group"
            >
              <div>
                <p className="text-xs font-semibold text-[#F7F5FF] group-hover:text-[#FF4D8D] transition-colors">
                  Kiểm duyệt Cộng đồng
                </p>
                <p className="text-[11px] text-[#A6A0BF] mt-0.5">
                  Xử lý nội dung bị báo cáo, ẩn bài viết vi phạm
                </p>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[#716A8E] group-hover:text-[#F7F5FF] group-hover:translate-x-0.5 transition-all" />
            </Link>

            <Link
              href="/admin/notifications"
              className="p-3.5 rounded-xl bg-[#211B38]/50 hover:bg-[#211B38] border border-[#302848] hover:border-[#49C8DC]/60 transition-all flex items-center justify-between group"
            >
              <div>
                <p className="text-xs font-semibold text-[#F7F5FF] group-hover:text-[#49C8DC] transition-colors">
                  Phát Thông báo Hệ thống
                </p>
                <p className="text-[11px] text-[#A6A0BF] mt-0.5">
                  Gửi thông báo broadcast tới toàn bộ người dùng
                </p>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[#716A8E] group-hover:text-[#F7F5FF] group-hover:translate-x-0.5 transition-all" />
            </Link>

            <Link
              href="/admin/audit-logs"
              className="p-3.5 rounded-xl bg-[#211B38]/50 hover:bg-[#211B38] border border-[#302848] hover:border-[#FFCB24]/60 transition-all flex items-center justify-between group"
            >
              <div>
                <p className="text-xs font-semibold text-[#F7F5FF] group-hover:text-[#FFCB24] transition-colors">
                  Nhật ký Hệ thống (Audit Logs)
                </p>
                <p className="text-[11px] text-[#A6A0BF] mt-0.5">
                  Theo dõi lịch sử mọi thao tác quản trị bảo mật
                </p>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[#716A8E] group-hover:text-[#F7F5FF] group-hover:translate-x-0.5 transition-all" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
