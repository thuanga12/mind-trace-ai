"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ClipboardList,
  Sparkles,
  BookOpen,
  History,
  Users,
  UserCheck,
  Calendar,
  Layers,
  Compass,
  User,
  Settings,
  LogOut,
  BotMessageSquare,
  ShieldCheck,
  HeartHandshake
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { cn } from "@/lib/utils";

interface NavItem {
  name: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
  badgeColor?: string;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout, setRole } = useAuth();

  const navSections: NavSection[] = [
    {
      title: "TỔNG QUAN",
      items: [
        { name: "Bảng điều khiển", href: "/dashboard", icon: LayoutDashboard },
        { name: "Trợ lý AI Tâm sự", href: "/companion", icon: BotMessageSquare, badge: "AI", badgeColor: "bg-[#6457E8]" },
      ],
    },
    {
      title: "SỨC KHỎE TÂM TRÍ",
      items: [
        { name: "Kiểm tra tâm lý", href: "/screening", icon: ClipboardList, badge: "PHQ-9", badgeColor: "bg-[#49C8DC]" },
        { name: "Phân tích cảm xúc AI", href: "/ai-analysis", icon: Sparkles },
        { name: "Nhật ký cảm xúc", href: "/journal", icon: BookOpen },
        { name: "Lịch sử phân tích", href: "/history", icon: History },
      ],
    },
    {
      title: "KẾT NỐI & HỖ TRỢ",
      items: [
        { name: "Cộng đồng chia sẻ", href: "/community", icon: Users },
        { name: "Tìm chuyên gia", href: "/experts", icon: UserCheck, badge: "Uy tín", badgeColor: "bg-[#FFCB24] text-black" },
        { name: "Lịch tư vấn", href: "/appointments", icon: Calendar },
      ],
    },
    {
      title: "KHÁM PHÁ BẢN THÂN",
      items: [
        { name: "Tarot chiêm nghiệm", href: "/tarot", icon: Layers },
        { name: "Thần số học", href: "/numerology", icon: Compass },
      ],
    },
    {
      title: "TÀI KHOẢN",
      items: [
        { name: "Hồ sơ cá nhân", href: "/profile", icon: User },
        { name: "Cài đặt & Quyền riêng tư", href: "/settings", icon: Settings },
      ],
    },
  ];

  return (
    <aside className="w-64 h-screen bg-[#090813] border-r border-[#302848] flex flex-col fixed left-0 top-0 z-40 select-none">
      {/* Brand Header */}
      <div className="p-5 border-b border-[#302848] flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#6457E8] via-[#8B5CF6] to-[#FFCB24] p-[1px] shadow-glow flex items-center justify-center">
          <div className="w-full h-full bg-[#090813] rounded-xl flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-[#FFCB24] animate-pulse" />
          </div>
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-base tracking-wider text-[#F7F5FF]">MIND TRACE</span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#6457E8]/20 text-[#6457E8] border border-[#6457E8]/40">AI</span>
          </div>
          <p className="text-[11px] text-[#A6A0BF]">Tâm Trí & Sức Khỏe Tinh Thần</p>
        </div>
      </div>

      {/* Navigation Links with custom scroll */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {navSections.map((section, idx) => (
          <div key={idx}>
            <p className="px-3 text-[10px] font-semibold text-[#716A8E] tracking-wider uppercase mb-2">
              {section.title}
            </p>
            <div className="space-y-1">
              {section.items.map((item) => {
                const isActive = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-all group",
                      isActive
                        ? "bg-[#211B38] text-[#F7F5FF] border border-[#6457E8]/40 shadow-[0_0_15px_rgba(100,87,232,0.18)]"
                        : "text-[#A6A0BF] hover:bg-[#171329] hover:text-[#F7F5FF]"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <Icon
                        className={cn(
                          "w-4 h-4 transition-colors",
                          isActive ? "text-[#6457E8]" : "text-[#716A8E] group-hover:text-[#F7F5FF]"
                        )}
                      />
                      <span>{item.name}</span>
                    </div>
                    {item.badge && (
                      <span
                        className={cn(
                          "text-[9px] px-1.5 py-0.5 rounded font-bold uppercase",
                          item.badgeColor || "bg-[#6457E8] text-white"
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Role Switcher & User Profile Footer */}
      <div className="p-3 border-t border-[#302848] bg-[#0E0C1C] space-y-2.5">
        {/* Role perspective selector for demo */}
        <div className="flex items-center justify-between px-2 py-1 bg-[#171329] rounded border border-[#302848] text-[10px]">
          <span className="text-[#716A8E] flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-[#6457E8]" /> Vai trò:
          </span>
          <select
            value={user?.role || "USER"}
            onChange={(e) => setRole(e.target.value as any)}
            className="bg-transparent text-[#FFCB24] font-medium outline-none cursor-pointer"
          >
            <option value="USER" className="bg-[#171329] text-[#F7F5FF]">Người dùng (USER)</option>
            <option value="PROFESSIONAL" className="bg-[#171329] text-[#F7F5FF]">Chuyên gia (PRO)</option>
            <option value="MODERATOR" className="bg-[#171329] text-[#F7F5FF]">Điều hành (MOD)</option>
            <option value="ADMIN" className="bg-[#171329] text-[#F7F5FF]">Quản trị (ADMIN)</option>
          </select>
        </div>

        {/* User preview */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full overflow-hidden bg-[#211B38] border border-[#6457E8]/50 flex-shrink-0">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.fullName} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs font-bold text-[#6457E8]">
                  {user?.fullName.charAt(0) || "U"}
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#F7F5FF] truncate">{user?.fullName || "Khách"}</p>
              <p className="text-[10px] text-[#A6A0BF] truncate">{user?.email || "demo@mindtrace.ai"}</p>
            </div>
          </div>
          <button
            onClick={logout}
            title="Đăng xuất"
            className="p-1.5 rounded-lg text-[#716A8E] hover:text-[#FF4D8D] hover:bg-[#211B38] transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

