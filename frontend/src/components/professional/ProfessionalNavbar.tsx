"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, ShieldCheck, LogOut, User as UserIcon, Calendar } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";

interface ProfessionalNavbarProps {
  onToggleMobileMenu?: () => void;
}

export function ProfessionalNavbar({ onToggleMobileMenu }: ProfessionalNavbarProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const getBreadcrumb = () => {
    switch (pathname) {
      case "/professional":
        return "Tổng quan & Thống kê hoạt động";
      case "/professional/profile":
        return "Hồ sơ Reader & Dịch vụ";
      case "/professional/schedule":
        return "Khung giờ còn trống & Lịch làm việc";
      case "/professional/appointments":
        return "Lịch xem Tarot & Thần số học";
      case "/professional/clients":
        return "Danh sách khách đặt lịch";
      case "/professional/chat":
        return "Tin nhắn của khách 1-1";
      default:
        return "Cổng Reader (Tarot & Thần số học)";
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
          <Link href="/professional" className="flex items-center gap-2 hover:opacity-90 transition-opacity shrink-0">
            <img
              src="/branding/logotachnen.png"
              alt="MIND TRACE AI"
              className="w-7 h-7 object-contain"
            />
            <span className="text-xs text-[var(--text-secondary)] hidden sm:inline">Professional Portal</span>
          </Link>
          <span className="text-xs text-[var(--text-secondary)] hidden sm:inline">/</span>
          <span className="text-sm font-semibold text-[var(--text-primary)] truncate max-w-[160px] sm:max-w-none">{getBreadcrumb()}</span>
        </div>
      </div>

      {/* Right: Theme Switcher, Status & Professional Profile */}
      <div className="flex items-center gap-2.5">
        <ThemeSwitcher variant="compact" />

        {/* Verification Status Pill */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-secondary)] border border-[var(--border)] text-[11px] text-[var(--text-secondary)]">
          <span className="w-2 h-2 rounded-full bg-[var(--primary)]" />
          <span>Sẵn sàng nhận lịch xem</span>
        </div>

        {/* Pro Badge */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--soft-blue)] border border-[var(--border)] text-[var(--soft-blue-text)] text-[10px] font-bold tracking-wider uppercase">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>READER</span>
        </div>

        {/* User Card & Logout */}
        <div className="flex items-center gap-2 pl-2 border-l border-[#302848]">
          <Link
            href="/professional/profile"
            className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-[var(--surface-secondary)] transition-colors"
          >
            <div className="w-8 h-8 rounded-full overflow-hidden border border-[#548E84]/40 bg-gradient-to-tr from-[#6457E8] to-[#49C8DC] flex items-center justify-center text-white text-xs font-bold shrink-0">
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName || "Reader"}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{user?.fullName ? user.fullName[0].toUpperCase() : "R"}</span>
              )}
            </div>
            <div className="hidden md:block text-left">
              <p className="text-xs font-medium text-[var(--text-primary)] leading-tight truncate max-w-[120px]">
                {user?.fullName || "Reader"}
              </p>
              <p className="text-[10px] text-[var(--text-secondary)] truncate max-w-[120px]">{user?.email}</p>
            </div>
          </Link>
          <button
            onClick={logout}
            className="p-1.5 text-[#A6A0BF] hover:text-[#FF4D8D] hover:bg-[#171329] rounded-lg transition-colors"
            title="Đăng xuất"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
