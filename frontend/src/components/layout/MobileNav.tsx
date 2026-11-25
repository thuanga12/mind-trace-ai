"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X, Sparkles, ShieldAlert } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useUserTheme } from "@/features/theme/ThemeContext";
import {
  LayoutDashboard,
  ClipboardList,
  BookOpen,
  History,
  Users,
  UserCheck,
  Calendar,
  Layers,
  Compass,
  User,
  Settings,
  BotMessageSquare,
  Crown,
  MessageSquare
} from "lucide-react";
import { cn } from "@/lib/utils";

interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileNav({ isOpen, onClose }: MobileNavProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { isLight } = useUserTheme();

  if (!isOpen) return null;

  const links = [
    { name: "Bảng điều khiển", href: "/dashboard", icon: LayoutDashboard },
    { name: "Trợ lý AI Tâm sự", href: "/companion", icon: BotMessageSquare },
    { name: "Kiểm tra tâm lý", href: "/screening", icon: ClipboardList },
    { name: "Phân tích cảm xúc AI", href: "/ai-analysis", icon: Sparkles },
    { name: "Nhật ký cảm xúc", href: "/journal", icon: BookOpen },
    { name: "Lịch sử phân tích", href: "/history", icon: History },
    { name: "Cộng đồng chia sẻ", href: "/community", icon: Users },
    { name: "Tin nhắn & Bạn bè", href: "/messages", icon: MessageSquare },
    { name: "Tìm chuyên gia", href: "/experts", icon: UserCheck },
    { name: "Lịch tư vấn", href: "/appointments", icon: Calendar },
    { name: "Nhắn tin Chuyên gia", href: "/chat", icon: MessageSquare },
    { name: "Tarot chiêm nghiệm", href: "/tarot", icon: Layers },
    { name: "Thần số học", href: "/numerology", icon: Compass },
    { name: "Nâng cấp VIP", href: "/vip", icon: Crown },
    { name: "Hồ sơ cá nhân", href: "/profile", icon: User },
    { name: "Cài đặt", href: "/settings", icon: Settings },
  ];

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Drawer content */}
      <div
        className={cn(
          "relative w-72 border-r h-full flex flex-col z-10 p-4",
          isLight
            ? "bg-[#FBF9F4] border-[#DCE7E1] text-[#2F3532]"
            : "bg-[#090813] border-[#302848] text-[#F7F5FF]"
        )}
      >
        <div
          className={cn(
            "flex items-center justify-between pb-4 border-b",
            isLight ? "border-[#DCE7E1]" : "border-[#302848]"
          )}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 flex items-center justify-center shrink-0">
              <img
                src="/branding/logotachnen.png"
                alt="MIND TRACE AI Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <span
                className={cn(
                  "font-bold text-sm tracking-wider block leading-tight",
                  isLight ? "text-[#2F3532]" : "text-[#F7F5FF]"
                )}
              >
                MIND TRACE AI
              </span>
              <span className={cn("text-[10px]", isLight ? "text-[#6D756F]" : "text-[#A6A0BF]")}>
                Tâm Trí &amp; Sức Khỏe Tinh Thần
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className={cn("p-1.5", isLight ? "text-[#6D756F] hover:text-[#2F3532]" : "text-[#A6A0BF] hover:text-[#F7F5FF]")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {user?.role === "ADMIN" && (
          <div className={cn("py-2 border-b", isLight ? "border-[#DCE7E1]" : "border-[#302848]")}>
            <Link
              href="/admin"
              onClick={onClose}
              className={cn(
                "flex items-center justify-between px-3 py-2 rounded-xl border font-bold text-xs",
                isLight
                  ? "bg-[#FFFFFF] border-[#DCE7E1] text-[#2F3532]"
                  : "bg-[#FFCB24]/15 border-[#FFCB24]/40 text-[#FFCB24]"
              )}
            >
              <div className="flex items-center gap-2">
                <ShieldAlert className={cn("w-4 h-4", isLight ? "text-[#548E84]" : "text-[#FFCB24]")} />
                <span>Vào Portal Admin</span>
              </div>
            </Link>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto py-4 space-y-1">
          {links.map((link) => {
            const Icon = link.icon;
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={onClose}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors",
                  isLight
                    ? isActive
                      ? "bg-[#E6F4EE] text-[#2F3532] border border-[#A9C4AE]/70 font-semibold"
                      : "text-[#57615A] hover:bg-[#F1F6F3] hover:text-[#2F3532]"
                    : isActive
                      ? "bg-[#211B38] text-[#F7F5FF] border border-[#6457E8]/40"
                      : "text-[#A6A0BF] hover:bg-[#171329] hover:text-[#F7F5FF]"
                )}
              >
                <Icon
                  className={cn(
                    "w-4 h-4",
                    isLight
                      ? isActive
                        ? "text-[#548E84]"
                        : "text-[#7A847D]"
                      : isActive
                        ? "text-[#6457E8]"
                        : "text-[#716A8E]"
                  )}
                />
                <span>{link.name}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

