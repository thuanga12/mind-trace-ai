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
  HeartHandshake,
  Crown,
  ShieldAlert,
  ArrowUpRight,
  MessageSquare,
  Newspaper,
  Award,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useUserTheme } from "@/features/theme/ThemeContext";
import { BrandLogo } from "@/components/ui/BrandLogo";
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
  const { user, logout } = useAuth();
  const { isLight } = useUserTheme();

  const navSections: NavSection[] = [
    {
      title: "TỔNG QUAN",
      items: [
        { name: "Bảng điều khiển", href: "/dashboard", icon: LayoutDashboard },
        {
          name: "Trợ lý AI Tâm sự",
          href: "/companion",
          icon: BotMessageSquare,
          badge: "AI",
          badgeColor: isLight ? "bg-[#326F65] text-white" : "bg-[#75B8AC] text-[#111B27]",
        },
      ],
    },
    {
      title: "SỨC KHỎE TÂM TRÍ",
      items: [
        {
          name: "Kiểm tra tâm lý",
          href: "/screening",
          icon: ClipboardList,
          badge: "DASS-21",
          badgeColor: isLight ? "bg-[#326F65] text-white" : "bg-[#75B8AC] text-[#111B27]",
        },
        {
          name: "Lộ trình chăm sóc",
          href: "/wellness-plan",
          icon: HeartHandshake,
          badge: "Thích ứng",
          badgeColor: isLight ? "bg-[#DCEDE6] text-[#28594F]" : "bg-[#1E3634] text-[#CBEAE2]",
        },
        { name: "Phân tích cảm xúc AI", href: "/ai-analysis", icon: Sparkles },
        { name: "Nhật ký cảm xúc", href: "/journal", icon: BookOpen },
        { name: "Lịch sử phân tích", href: "/history", icon: History },
        {
          name: "Cơ sở hỗ trợ tâm lý",
          href: "/support-centers",
          icon: ShieldCheck,
          badge: "Xác minh",
          badgeColor: isLight ? "bg-[#DCEDE6] text-[#28594F]" : "bg-[#1E3634] text-[#CBEAE2]",
        },
      ],
    },
    {
      title: "KẾT NỐI CỘNG ĐỒNG",
      items: [
        { name: "Cộng đồng chia sẻ", href: "/community", icon: Users },
        { name: "Tin tức & Kiến thức", href: "/news", icon: Newspaper },
        {
          name: "Tin nhắn & Bạn bè",
          href: "/messages",
          icon: MessageSquare,
          badge: "MỚI",
          badgeColor: isLight ? "bg-[#D5E7F2] text-[#244F68]" : "bg-[#1C3140] text-[#CBE4F5]",
        },
      ],
    },
    {
      title: "TAROT & THẦN SỐ HỌC",
      items: [
        { name: "Tarot chiêm nghiệm", href: "/tarot", icon: Layers },
        { name: "Thần số học", href: "/numerology", icon: Compass },
        {
          name: "Đặt lịch Tarot & Thần số",
          href: "/experts",
          icon: UserCheck,
          badge: "1-1",
          badgeColor: isLight ? "bg-[#E9DFC3] text-[#5C4917]" : "bg-[#FFCB24]/20 text-[#FFCB24]",
        },
        { name: "Lịch hẹn của tôi", href: "/appointments", icon: Calendar },
        {
          name: "Nhắn tin Reader",
          href: "/chat",
          icon: MessageSquare,
          badge: "Riêng tư",
          badgeColor: isLight ? "bg-[#D5E7F2] text-[#244F68]" : "bg-[#1C3140] text-[#CBE4F5]",
        },
      ],
    },
    {
      title: "TÀI KHOẢN",
      items: [
        {
          name: "Nâng cấp VIP",
          href: "/vip",
          icon: Crown,
          badge: user?.isVip ? "ACTIVE" : "VIP",
          badgeColor: user?.isVip
            ? isLight
              ? "bg-[#548E84] text-white"
              : "bg-[#10B981] text-black"
            : isLight
              ? "bg-[#E9DFC3] text-[#5C4917]"
              : "bg-[#FFCB24] text-black",
        },
        { name: "Hồ sơ cá nhân", href: "/profile", icon: User },
        ...(user?.role === "USER"
          ? [{ name: "Đăng ký trở thành Reader", href: "/become-reader", icon: Award, badge: "MỚI", badgeColor: isLight ? "bg-[#E9DFC3] text-[#5C4917]" : "bg-[#FFCB24]/20 text-[#FFCB24]" }]
          : []),
        { name: "Cài đặt & Quyền riêng tư", href: "/settings", icon: Settings },
      ],
    },
  ];

  return (
    <aside
      className={cn(
        "w-64 h-screen border-r flex flex-col fixed left-0 top-0 z-40 select-none transition-colors duration-200 motion-reduce:transition-none",
        isLight
          ? "bg-[#FBF9F4] border-[#DCE7E1] text-[#2F3532]"
          : "bg-[#090813] border-[#302848] text-[#F7F5FF]"
      )}
    >
      {/* Brand Header */}
      <div
        className={cn(
          "p-5 border-b flex items-center gap-3",
          isLight ? "border-[#DCE7E1]" : "border-[#302848]"
        )}
      >
        <BrandLogo size="md" />
        <div>
          <div className="flex items-center gap-1.5">
            <span
              className={cn(
                "font-bold text-base tracking-wider",
                isLight ? "text-[#2F3532]" : "text-[#F7F5FF]"
              )}
            >
              MIND TRACE
            </span>
            <span
              className={cn(
                "text-[10px] font-semibold px-1.5 py-0.5 rounded border",
                isLight
                  ? "bg-[#E6F4EE] text-[#548E84] border-[#A9C4AE]"
                  : "bg-[#6457E8]/20 text-[#6457E8] border-[#6457E8]/40"
              )}
            >
              AI
            </span>
          </div>
          <p className={cn("text-[11px]", isLight ? "text-[#6D756F]" : "text-[#A6A0BF]")}>
            Tâm Trí &amp; Sức Khỏe Tinh Thần
          </p>
        </div>
      </div>

      {/* Admin Fast Switch Banner */}
      {user?.role === "ADMIN" && (
        <div
          className={cn(
            "p-3 border-b",
            isLight
              ? "border-[#DCE7E1] bg-[#F7F4EC]"
              : "border-[#302848] bg-gradient-to-r from-[#6457E8]/20 via-[#211B38] to-[#FFCB24]/10"
          )}
        >
          <Link
            href="/admin"
            className={cn(
              "flex items-center justify-between px-3 py-2 rounded-xl border font-bold text-xs transition-all",
              isLight
                ? "bg-[#FFFFFF] border-[#DCE7E1] text-[#2F3532] hover:border-[#548E84]"
                : "bg-[#FFCB24]/15 border-[#FFCB24]/40 text-[#FFCB24] hover:bg-[#FFCB24]/25 shadow-glow"
            )}
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className={cn("w-4 h-4", isLight ? "text-[#548E84]" : "text-[#FFCB24] animate-pulse")} />
              <span>Vào Portal Admin</span>
            </div>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Professional Fast Switch Banner */}
      {user?.role === "PROFESSIONAL" && (
        <div
          className={cn(
            "p-3 border-b",
            isLight
              ? "border-[#DCE7E1] bg-[#F7F4EC]"
              : "border-[#302848] bg-gradient-to-r from-[#6457E8]/20 via-[#211B38] to-[#49C8DC]/10"
          )}
        >
          <Link
            href="/professional"
            className={cn(
              "flex items-center justify-between px-3 py-2 rounded-xl border font-bold text-xs transition-all",
              isLight
                ? "bg-[#FFFFFF] border-[#DCE7E1] text-[#2F3532] hover:border-[#548E84]"
                : "bg-[#49C8DC]/15 border-[#49C8DC]/40 text-[#49C8DC] hover:bg-[#49C8DC]/25 shadow-glow"
            )}
          >
            <div className="flex items-center gap-2">
              <UserCheck className={cn("w-4 h-4", isLight ? "text-[#548E84]" : "text-[#49C8DC] animate-pulse")} />
              <span>Vào Portal Chuyên gia</span>
            </div>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Navigation Links with custom scroll */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {navSections.map((section, idx) => (
          <div key={idx}>
            <p
              className={cn(
                "px-3 text-[10px] font-semibold tracking-wider uppercase mb-2",
                isLight ? "text-[#7A847D]" : "text-[#716A8E]"
              )}
            >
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
                      "flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all group",
                      isLight
                        ? isActive
                          ? "bg-[#E6F4EE] text-[#2F3532] border border-[#A9C4AE]/70 font-semibold"
                          : "text-[#57615A] hover:bg-[#F1F6F3] hover:text-[#2F3532]"
                        : isActive
                          ? "bg-[#211B38] text-[#F7F5FF] border border-[#6457E8]/40 shadow-[0_0_15px_rgba(100,87,232,0.18)]"
                          : "text-[#A6A0BF] hover:bg-[#171329] hover:text-[#F7F5FF]"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <Icon
                        className={cn(
                          "w-4 h-4 transition-colors",
                          isLight
                            ? isActive
                              ? "text-[#548E84]"
                              : "text-[#7A847D] group-hover:text-[#548E84]"
                            : isActive
                              ? "text-[#6457E8]"
                              : "text-[#716A8E] group-hover:text-[#F7F5FF]"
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

      {/* User Profile Footer */}
      <div
        className={cn(
          "p-3 border-t",
          isLight ? "border-[#DCE7E1] bg-[#F5F2EA]" : "border-[#302848] bg-[#0E0C1C]"
        )}
      >
        {/* User preview */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={cn(
                "w-8 h-8 rounded-full overflow-hidden border flex-shrink-0",
                isLight ? "bg-[#E6F4EE] border-[#A9C4AE]" : "bg-[#211B38] border-[#6457E8]/50"
              )}
            >
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.fullName} className="w-full h-full object-cover" />
              ) : (
                <div
                  className={cn(
                    "w-full h-full flex items-center justify-center text-xs font-bold",
                    isLight ? "text-[#548E84]" : "text-[#6457E8]"
                  )}
                >
                  {user?.fullName.charAt(0) || "U"}
                </div>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p
                  className={cn(
                    "text-xs font-medium truncate",
                    isLight ? "text-[#2F3532]" : "text-[#F7F5FF]"
                  )}
                >
                  {user?.fullName || "Khách"}
                </p>
                {user?.isVip && (
                  <span
                    className={cn(
                      "text-[9px] px-1.5 py-0.2 rounded border font-bold flex-shrink-0",
                      isLight
                        ? "bg-[#E9DFC3] text-[#5C4917] border-[#D8C79A]"
                        : "bg-[#FFCB24]/20 text-[#FFCB24] border-[#FFCB24]/40"
                    )}
                  >
                    VIP
                  </span>
                )}
              </div>
              <p className={cn("text-[10px] truncate", isLight ? "text-[#6D756F]" : "text-[#A6A0BF]")}>
                {user?.email || "demo@mindtrace.ai"}
              </p>
            </div>
          </div>
          <button
            onClick={logout}
            title="Đăng xuất"
            className={cn(
              "p-1.5 rounded-lg transition-colors",
              isLight
                ? "text-[#6D756F] hover:text-[#B94A48] hover:bg-[#EAE5D9]"
                : "text-[#716A8E] hover:text-[#FF4D8D] hover:bg-[#211B38]"
            )}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

