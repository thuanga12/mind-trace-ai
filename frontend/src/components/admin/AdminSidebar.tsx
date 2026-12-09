"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  ShieldAlert,
  UserCheck,
  Calendar,
  ClipboardCheck,
  Sparkles,
  Crown,
  FileText,
  Bell,
  ScrollText,
  ArrowLeft,
  ChevronRight,
  Shield,
  ExternalLink,
  MessageCircle,
  Newspaper,
  FileCheck2,
} from "lucide-react";
import { adminApi } from "@/lib/adminApi";

interface AdminSidebarProps {
  onCloseMobile?: () => void;
}

export function AdminSidebar({ onCloseMobile }: AdminSidebarProps) {
  const pathname = usePathname();
  const [pendingReports, setPendingReports] = useState<number>(0);

  useEffect(() => {
    adminApi.getDashboardStats()
      .then((data) => setPendingReports(data.pending_reports || 0))
      .catch(() => {});
  }, []);

  const navItems = [
    {
      title: "Tổng quan",
      href: "/admin",
      icon: LayoutDashboard,
      badge: null,
    },
    {
      title: "Quản lý người dùng",
      href: "/admin/users",
      icon: Users,
      badge: null,
    },
    {
      title: "Kiểm duyệt cộng đồng",
      href: "/admin/moderation",
      icon: ShieldAlert,
      badge: pendingReports > 0 ? `${pendingReports}` : null,
      badgeColor: "bg-[#FF4D8D] text-white",
    },
    {
      title: "Quản lý bài viết",
      href: "/admin/articles",
      icon: Newspaper,
      badge: null,
    },
    {
      title: "Đơn đăng ký Reader",
      href: "/admin/reader-applications",
      icon: FileCheck2,
      badge: null,
    },
    {
      title: "Chuyên gia tư vấn",
      href: "/admin/professionals",
      icon: UserCheck,
      badge: null,
    },
    {
      title: "Lịch hẹn tham vấn",
      href: "/admin/appointments",
      icon: Calendar,
      badge: null,
    },
    {
      title: "Hội thoại tư vấn",
      href: "/admin/conversations",
      icon: MessageCircle,
      badge: null,
    },
    {
      title: "Sàng lọc tâm lý",
      href: "/admin/screening",
      icon: ClipboardCheck,
      badge: null,
    },
    {
      title: "Giám sát & AI",
      href: "/admin/ai",
      icon: Sparkles,
      badge: null,
    },
    {
      title: "Gói VIP & Đơn hàng",
      href: "/admin/vip",
      icon: Crown,
      badge: null,
    },
    {
      title: "Quản trị nội dung",
      href: "/admin/content",
      icon: FileText,
      badge: null,
    },
    {
      title: "Phát thông báo",
      href: "/admin/notifications",
      icon: Bell,
      badge: null,
    },
    {
      title: "Nhật ký hệ thống",
      href: "/admin/audit-logs",
      icon: ScrollText,
      badge: null,
    },
  ];

  return (
    <aside className="w-64 h-screen sticky top-0 bg-[#090813] border-r border-[#302848] flex flex-col justify-between p-4 z-40 select-none">
      <div>
        {/* Logo & Admin Badge */}
        <div className="flex items-center gap-3 px-2 py-3 mb-4 border-b border-[#302848]/80">
          <div className="w-10 h-10 flex items-center justify-center shrink-0">
            <img
              src="/branding/logotachnen.png"
              alt="MIND TRACE AI Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-sm tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-[#F7F5FF] to-[#A6A0BF]">
                MIND TRACE
              </span>
              <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-[#6457E8]/20 text-[#A78BFA] border border-[#6457E8]/40">
                AI
              </span>
            </div>
            <span className="text-[10px] font-bold tracking-widest text-[#FFCB24] uppercase">
              ADMIN PORTAL
            </span>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1 overflow-y-auto max-h-[calc(100vh-210px)] scrollbar-thin pr-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                  isActive
                    ? "bg-[#211B38] text-[#F7F5FF] border border-[#6457E8]/50 shadow-[0_2px_12px_rgba(100,87,232,0.18)]"
                    : "text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#171329]"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      isActive ? "text-[#FFCB24]" : "text-[#716A8E]"
                    }`}
                  />
                  <span className="truncate">{item.title}</span>
                </div>
                {item.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      item.badgeColor || "bg-[#6457E8] text-white"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Switch back to User Portal button */}
      <div className="pt-3 border-t border-[#302848]">
        <Link
          href="/"
          className="flex items-center justify-between w-full px-3 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8]/50 transition-all text-xs group"
        >
          <div className="flex items-center gap-2">
            <ArrowLeft className="w-3.5 h-3.5 text-[#FFCB24] group-hover:-translate-x-0.5 transition-transform" />
            <span className="font-semibold text-[11px]">Về giao diện người dùng</span>
          </div>
          <ExternalLink className="w-3.5 h-3.5 text-[#716A8E]" />
        </Link>
      </div>
    </aside>
  );
}
