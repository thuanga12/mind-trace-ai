"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  UserCheck,
  Calendar,
  Clock,
  Users,
  Sparkles,
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
  AlertCircle,
  ExternalLink,
  MessageSquare,
} from "lucide-react";
import { professionalApi, ProfessionalStats } from "@/lib/professionalApi";
import { useAuth } from "@/features/auth/AuthContext";

interface ProfessionalSidebarProps {
  onCloseMobile?: () => void;
}

export function ProfessionalSidebar({ onCloseMobile }: ProfessionalSidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const [stats, setStats] = useState<ProfessionalStats | null>(null);

  useEffect(() => {
    professionalApi.getStats()
      .then((data) => setStats(data))
      .catch(() => {});
  }, []);

  const navItems = [
    {
      title: "Tổng quan",
      href: "/professional",
      icon: LayoutDashboard,
      badge: null,
    },
    {
      title: "Hồ sơ Reader",
      href: "/professional/profile",
      icon: UserCheck,
      badge: stats?.is_verified ? "ĐÃ DUYỆT" : "CHỜ DUYỆT",
      badgeColor: stats?.is_verified ? "bg-[#10B981]/20 text-[#10B981]" : "bg-[#FFCB24]/20 text-[#FFCB24]",
    },
    {
      title: "Khung giờ làm việc",
      href: "/professional/schedule",
      icon: Clock,
      badge: typeof stats?.available_slots_count === "number" ? `${stats.available_slots_count}` : null,
      badgeColor: "bg-[#211B38] text-[#49C8DC]",
    },
    {
      title: "Lịch xem của tôi",
      href: "/professional/appointments",
      icon: Calendar,
      badge: (stats?.upcoming_appointments && stats.upcoming_appointments > 0) ? `${stats.upcoming_appointments}` : null,
      badgeColor: "bg-[#6457E8] text-white",
    },
    {
      title: "Khách đặt lịch",
      href: "/professional/clients",
      icon: Users,
      badge: (stats?.unique_clients_count && stats.unique_clients_count > 0) ? `${stats.unique_clients_count}` : null,
      badgeColor: "bg-[#211B38] text-[#A6A0BF]",
    },
    {
      title: "Tin nhắn của khách",
      href: "/professional/chat",
      icon: MessageSquare,
      badge: stats?.unread_messages_count && stats.unread_messages_count > 0 ? `${stats.unread_messages_count} mới` : "1-1",
      badgeColor: "bg-[#49C8DC]/20 text-[#49C8DC]",
    },
  ];

  return (
    <aside className="w-64 h-full bg-[#090813] border-r border-[#302848] flex flex-col justify-between select-none">
      <div>
        {/* Brand Header */}
        <div className="p-5 border-b border-[#302848] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 flex items-center justify-center shrink-0">
              <img
                src="/branding/logotachnen.png"
                alt="MIND TRACE AI Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm tracking-wider text-[#F7F5FF]">MIND TRACE</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#49C8DC]/20 text-[#49C8DC] border border-[#49C8DC]/40">
                  PRO
                </span>
              </div>
              <p className="text-[11px] text-[#A6A0BF]">Cổng Reader Tarot & Thần số</p>
            </div>
          </div>
        </div>

        {/* Verification Status Pill */}
        <div className="p-3 mx-3 my-2 rounded-xl bg-[#171329] border border-[#302848] flex items-center gap-2.5">
          {stats?.is_verified ? (
            <>
              <ShieldCheck className="w-4 h-4 text-[#10B981] flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#10B981]">Hồ sơ đã được duyệt</p>
                <p className="text-[10px] text-[#716A8E] truncate">Đang hiển thị trên danh bạ</p>
              </div>
            </>
          ) : (
            <>
              <AlertCircle className="w-4 h-4 text-[#FFCB24] flex-shrink-0 animate-pulse" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#FFCB24]">Hồ sơ đang chờ duyệt</p>
                <p className="text-[10px] text-[#716A8E] truncate">Admin đang kiểm tra thông tin</p>
              </div>
            </>
          )}
        </div>

        {/* Nav Links */}
        <nav className="p-3 space-y-1">
          <p className="px-3 py-1.5 text-[10px] font-bold text-[#716A8E] tracking-wider uppercase">
            Nghiệp vụ Chuyên môn
          </p>
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? "bg-gradient-to-r from-[#6457E8]/25 to-[#49C8DC]/15 text-[#49C8DC] border border-[#49C8DC]/40 shadow-glow"
                    : "text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#171329]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? "text-[#49C8DC]" : "text-[#716A8E]"}`} />
                  <span>{item.title}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      item.badgeColor || "bg-[#302848] text-[#F7F5FF]"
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

      {/* Footer Return Links */}
      <div className="p-3 border-t border-[#302848] space-y-1.5">
        <Link
          href="/dashboard"
          className="flex items-center justify-between px-3 py-2 rounded-xl text-xs text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#171329] transition-colors"
        >
          <div className="flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" />
            <span>Về App Người dùng</span>
          </div>
          <ExternalLink className="w-3.5 h-3.5 text-[#716A8E]" />
        </Link>
        {user?.role === "ADMIN" && (
          <Link
            href="/admin"
            className="flex items-center justify-between px-3 py-2 rounded-xl text-xs text-[#FFCB24] bg-[#FFCB24]/10 hover:bg-[#FFCB24]/20 transition-colors"
          >
            <span>Quay lại Admin Portal</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>
    </aside>
  );
}
