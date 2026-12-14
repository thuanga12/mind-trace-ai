"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  X,
  Sparkles,
  ShieldAlert,
  ShieldCheck,
  HeartHandshake,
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
  MessageSquare,
  LogOut,
  Newspaper,
  Award,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useUserTheme } from "@/features/theme/ThemeContext";
import { cn } from "@/lib/utils";

interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
}

interface MobileNavItem {
  name: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
}

interface MobileNavSection {
  title: string;
  items: MobileNavItem[];
}

export function MobileNav({ isOpen, onClose }: MobileNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { isLight } = useUserTheme();

  // Prevent background page scroll while mobile drawer is open
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const sections: MobileNavSection[] = [
    {
      title: "TỔNG QUAN",
      items: [
        { name: "Bảng điều khiển", href: "/dashboard", icon: LayoutDashboard },
        { name: "Trợ lý AI Tâm sự", href: "/companion", icon: BotMessageSquare, badge: "AI" },
      ],
    },
    {
      title: "SỨC KHỎE TÂM TRÍ",
      items: [
        { name: "Kiểm tra tâm lý", href: "/screening", icon: ClipboardList, badge: "DASS-21" },
        { name: "Lộ trình chăm sóc", href: "/wellness-plan", icon: HeartHandshake },
        { name: "Phân tích cảm xúc AI", href: "/ai-analysis", icon: Sparkles },
        { name: "Nhật ký cảm xúc", href: "/journal", icon: BookOpen },
        { name: "Lịch sử phân tích", href: "/history", icon: History },
        { name: "Cơ sở hỗ trợ tâm lý", href: "/support-centers", icon: ShieldCheck },
      ],
    },
    {
      title: "KẾT NỐI CỘNG ĐỒNG",
      items: [
        { name: "Cộng đồng chia sẻ", href: "/community", icon: Users },
        { name: "Tin tức & Kiến thức", href: "/news", icon: Newspaper },
        { name: "Tin nhắn & Bạn bè", href: "/messages", icon: MessageSquare },
      ],
    },
    {
      title: "TAROT & THẦN SỐ HỌC",
      items: [
        { name: "Tarot chiêm nghiệm", href: "/tarot", icon: Layers },
        { name: "Thần số học", href: "/numerology", icon: Compass },
        { name: "Đặt lịch Tarot & Thần số", href: "/experts", icon: UserCheck, badge: "1-1" },
        { name: "Lịch hẹn của tôi", href: "/appointments", icon: Calendar },
        { name: "Nhắn tin Reader", href: "/chat", icon: MessageSquare },
      ],
    },
    {
      title: "TÀI KHOẢN",
      items: [
        { name: "Nâng cấp VIP", href: "/vip", icon: Crown, badge: user?.isVip ? "ACTIVE" : "VIP" },
        { name: "Hồ sơ cá nhân", href: "/profile", icon: User },
        ...(user?.role === "USER"
          ? [{ name: "Đăng ký trở thành Reader", href: "/become-reader", icon: Award, badge: "MỚI" }]
          : []),
        { name: "Cài đặt & Quyền riêng tư", href: "/settings", icon: Settings },
      ],
    },
  ];

  const handleLogout = async () => {
    onClose();
    await logout();
    router.push("/login");
  };

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Drawer content — 100dvh keeps bottom logout visible above iOS Safari address bar */}
      <div
        className={cn(
          "relative w-[82vw] max-w-[300px] border-r h-[100dvh] flex flex-col z-10 shadow-2xl",
          isLight
            ? "bg-[#FBF9F4] border-[#DCE7E1] text-[#2F3532]"
            : "bg-[#090813] border-[#302848] text-[#F7F5FF]"
        )}
      >
        {/* Header */}
        <div
          className={cn(
            "flex items-center justify-between px-4 py-3.5 border-b shrink-0",
            isLight ? "border-[#DCE7E1]" : "border-[#302848]"
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 flex items-center justify-center shrink-0">
              <img
                src="/branding/logotachnen.png"
                alt="MIND TRACE AI Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <span
                className={cn(
                  "font-bold text-sm tracking-wider block leading-tight truncate",
                  isLight ? "text-[#2F3532]" : "text-[#F7F5FF]"
                )}
              >
                MIND TRACE AI
              </span>
              <span className={cn("text-[10px] block truncate", isLight ? "text-[#6D756F]" : "text-[#A6A0BF]")}>
                Tâm Trí &amp; Sức Khỏe Tinh Thần
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng menu"
            className={cn(
              "p-2 rounded-lg shrink-0 transition-colors",
              isLight
                ? "text-[#6D756F] hover:text-[#2F3532] hover:bg-[#F1F6F3]"
                : "text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#171329]"
            )}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Role Portal Shortcuts */}
        {user?.role === "ADMIN" && (
          <div className={cn("px-3 py-2 border-b shrink-0", isLight ? "border-[#DCE7E1]" : "border-[#302848]")}>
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

        {user?.role === "PROFESSIONAL" && (
          <div className={cn("px-3 py-2 border-b shrink-0", isLight ? "border-[#DCE7E1]" : "border-[#302848]")}>
            <Link
              href="/professional"
              onClick={onClose}
              className={cn(
                "flex items-center justify-between px-3 py-2 rounded-xl border font-bold text-xs",
                isLight
                  ? "bg-[#E6F4EE] border-[#A9C4AE] text-[#28594F]"
                  : "bg-[#6457E8]/20 border-[#6457E8]/40 text-[#49C8DC]"
              )}
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                <span>Vào Portal Reader</span>
              </div>
            </Link>
          </div>
        )}

        {/* Scrollable Navigation Sections */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {sections.map((section) => (
            <div key={section.title} className="space-y-1">
              <p
                className={cn(
                  "px-3 text-[10px] font-bold tracking-wider uppercase",
                  isLight ? "text-[#7A847D]" : "text-[#716A8E]"
                )}
              >
                {section.title}
              </p>
              {section.items.map((link) => {
                const Icon = link.icon;
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={onClose}
                    className={cn(
                      "flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors",
                      isLight
                        ? isActive
                          ? "bg-[#E6F4EE] text-[#2F3532] border border-[#A9C4AE]/70 font-semibold"
                          : "text-[#57615A] hover:bg-[#F1F6F3] hover:text-[#2F3532]"
                        : isActive
                          ? "bg-[#211B38] text-[#F7F5FF] border border-[#6457E8]/40"
                          : "text-[#A6A0BF] hover:bg-[#171329] hover:text-[#F7F5FF]"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={cn(
                          "w-4 h-4 shrink-0",
                          isLight
                            ? isActive
                              ? "text-[#548E84]"
                              : "text-[#7A847D]"
                            : isActive
                              ? "text-[#6457E8]"
                              : "text-[#716A8E]"
                        )}
                      />
                      <span className="truncate">{link.name}</span>
                    </div>
                    {link.badge && (
                      <span
                        className={cn(
                          "text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0",
                          isLight
                            ? "bg-[#DCEDE6] text-[#28594F]"
                            : "bg-[#6457E8]/25 text-[#CBEAE2]"
                        )}
                      >
                        {link.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Pinned User Profile & Logout Footer */}
        <div
          className={cn(
            "p-3 border-t shrink-0 space-y-2.5",
            isLight ? "border-[#DCE7E1] bg-[#F7F4EC]/70" : "border-[#302848] bg-[#120E22]"
          )}
        >
          {user && (
            <Link
              href="/profile"
              onClick={onClose}
              className="flex items-center gap-2.5 px-1.5 py-1 rounded-xl hover:opacity-90 transition-opacity"
            >
              <div
                className={cn(
                  "w-9 h-9 rounded-full overflow-hidden border shrink-0 flex items-center justify-center text-xs font-bold",
                  isLight
                    ? "bg-[#E6F4EE] border-[#A9C4AE] text-[#2D6A5B]"
                    : "bg-[#211B38] border-[#6457E8]/60 text-[#49C8DC]"
                )}
              >
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt={user.fullName} className="w-full h-full object-cover" />
                ) : (
                  user.fullName.charAt(0).toUpperCase() || "U"
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className={cn("text-xs font-semibold truncate", isLight ? "text-[#2F3532]" : "text-[#F7F5FF]")}>
                  {user.fullName}
                </p>
                <p className={cn("text-[10px] truncate", isLight ? "text-[#6D756F]" : "text-[#A6A0BF]")}>
                  {user.email}
                </p>
              </div>
            </Link>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className={cn(
              "w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold border transition-colors",
              isLight
                ? "bg-white border-rose-200 text-rose-600 hover:bg-rose-50"
                : "bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20"
            )}
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>
    </div>
  );
}
