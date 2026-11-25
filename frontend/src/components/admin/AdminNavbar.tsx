"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu,
  Shield,
  Activity,
  LogOut,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";

interface AdminNavbarProps {
  onToggleMobileMenu?: () => void;
}

export function AdminNavbar({ onToggleMobileMenu }: AdminNavbarProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const getBreadcrumb = () => {
    switch (pathname) {
      case "/admin":
        return "Tổng quan hệ thống";
      case "/admin/users":
        return "Quản lý người dùng & Phân quyền";
      case "/admin/moderation":
        return "Kiểm duyệt nội dung & Báo cáo cộng đồng";
      case "/admin/professionals":
        return "Quản lý danh bạ Chuyên gia tâm lý";
      case "/admin/appointments":
        return "Quản lý Lịch hẹn & Phiên tham vấn";
      case "/admin/conversations":
        return "Quản lý Hội thoại Tư vấn (Bảo mật)";
      case "/admin/screening":
        return "Thống kê Sàng lọc tâm lý (PHQ-9 / GAD-7 / ISI)";
      case "/admin/ai":
        return "Giám sát & Thống kê Tác vụ AI";
      case "/admin/vip":
        return "Quản lý Đơn hàng & Thành viên VIP";
      case "/admin/content":
        return "Quản trị Bài viết & Nội dung cộng đồng";
      case "/admin/notifications":
        return "Quản lý & Phát thông báo hệ thống";
      case "/admin/audit-logs":
        return "Nhật ký kiểm toán & Giám sát bảo mật";
      default:
        return "Bảng điều khiển Quản trị";
    }
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-[var(--surface)]/92 backdrop-blur-md border-b border-[var(--border)] px-4 lg:px-8 flex items-center justify-between transition-colors duration-200">
      {/* Left: Mobile Toggle & Breadcrumb */}
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleMobileMenu}
          className="lg:hidden p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-secondary)] rounded-lg"
          aria-label="Mở menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <Link href="/admin" className="flex items-center gap-2 hover:opacity-90 transition-opacity shrink-0">
            <img
              src="/branding/logotachnen.png"
              alt="MIND TRACE AI"
              className="w-7 h-7 object-contain"
            />
            <span className="text-xs text-[var(--text-secondary)] hidden sm:inline">Admin Portal</span>
          </Link>
          <span className="text-xs text-[var(--text-secondary)] hidden sm:inline">/</span>
          <span className="text-sm font-semibold text-[var(--text-primary)] truncate max-w-[160px] sm:max-w-none">{getBreadcrumb()}</span>
        </div>
      </div>

      {/* Right: Status, Theme Switcher & Admin Profile */}
      <div className="flex items-center gap-2.5">
        <ThemeSwitcher variant="compact" />

        {/* System Health / MongoDB Live Indicator */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-secondary)] border border-[var(--border)] text-[11px] text-[var(--text-secondary)]">
          <span className="w-2 h-2 rounded-full bg-[var(--primary)]" />
          <span>MongoDB Atlas: Trực tuyến</span>
        </div>

        {/* Admin Badge */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--soft-green)] border border-[var(--border)] text-[var(--soft-green-text)] text-[10px] font-bold tracking-wider uppercase">
          <Shield className="w-3 h-3" />
          <span>ADMIN</span>
        </div>

        {/* User Chip & Logout */}
        <div className="flex items-center gap-2 pl-2 border-l border-[#302848]">
          <div className="w-8 h-8 rounded-full overflow-hidden bg-[#211B38] border border-[#FFCB24]/50 flex items-center justify-center text-xs font-bold text-[#FFCB24]">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.fullName} className="w-full h-full object-cover" />
            ) : (
              <span>{user?.fullName?.charAt(0) || "A"}</span>
            )}
          </div>
          <div className="hidden md:block text-left">
            <p className="text-xs font-semibold text-[#F7F5FF] leading-tight truncate max-w-[130px]">
              {user?.fullName || "Quản trị viên"}
            </p>
            <p className="text-[10px] text-[#A6A0BF] truncate max-w-[130px]">{user?.email}</p>
          </div>
          <button
            onClick={() => logout()}
            title="Đăng xuất"
            className="p-1.5 text-[#A6A0BF] hover:text-[#FF4D8D] hover:bg-[#171329] rounded-lg transition-colors ml-1"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
