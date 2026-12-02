"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  Bell,
  Sparkles,
  ChevronDown,
  Menu,
  ShieldAlert,
  Heart,
  CalendarCheck,
  CheckCheck
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useUserTheme } from "@/features/theme/ThemeContext";
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { notificationApi } from "@/lib/api";
import { AppNotification } from "@/types";

interface NavbarProps {
  onToggleMobileMenu?: () => void;
}

function formatRelativeTime(dateString: string): string {
  try {
    const now = new Date();
    const past = new Date(dateString);
    const diffMs = now.getTime() - past.getTime();
    if (diffMs < 0) return "Vừa xong";
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Vừa xong";
    if (diffMins < 60) return `${diffMins} phút trước`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} giờ trước`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return "Hôm qua";
    if (diffDays < 7) return `${diffDays} ngày trước`;
    return past.toLocaleDateString("vi-VN");
  } catch {
    return "Gần đây";
  }
}

function getNotificationMeta(type: string) {
  switch (type) {
    case "reminder":
      return { icon: Heart, color: "text-[#6457E8]" };
    case "appointment":
      return { icon: CalendarCheck, color: "text-[#49C8DC]" };
    case "positive_quote":
      return { icon: Sparkles, color: "text-[#FFCB24]" };
    default:
      return { icon: Bell, color: "text-[#A6A0BF]" };
  }
}

export function Navbar({ onToggleMobileMenu }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { isLight } = useUserTheme();
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      setIsLoading(true);
      const data = await notificationApi.getNotifications();
      setNotifications(data.items || []);
      setUnreadCount(data.unread_count || 0);
    } catch (err) {
      console.error("Error loading notifications:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, [user]);

  // Click outside to close dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
    }
    if (showNotifications) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showNotifications]);

  const handleMarkAllRead = async () => {
    try {
      await notificationApi.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error("Error marking all notifications as read:", err);
    }
  };

  const handleNotificationClick = async (n: AppNotification) => {
    if (!n.is_read) {
      try {
        await notificationApi.markAsRead(n.id);
        setNotifications((prev) =>
          prev.map((item) => (item.id === n.id ? { ...item, is_read: true } : item))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch (err) {
        console.error("Error marking notification read:", err);
      }
    }
    setShowNotifications(false);
    if (n.link) {
      router.push(n.link);
    }
  };

  // Derive breadcrumb from pathname
  const getBreadcrumbTitle = () => {
    switch (pathname) {
      case "/":
        return "Tổng quan";
      case "/companion":
        return "Trợ lý AI Tâm sự";
      case "/screening":
        return "Kiểm tra tâm lý chuẩn hóa";
      case "/ai-analysis":
        return "Phân tích cảm xúc & Ngôn ngữ AI";
      case "/journal":
        return "Nhật ký cảm xúc riêng tư";
      case "/history":
        return "Lịch sử phân tích & Sàng lọc";
      case "/community":
        return "Cộng đồng chia sẻ tích cực";
      case "/messages":
        return "Tin nhắn & Bạn bè";
      case "/experts":
        return "Danh bạ chuyên gia tư vấn";
      case "/appointments":
        return "Lịch tư vấn cá nhân";
      case "/chat":
        return "Trò chuyện cùng Chuyên gia";
      case "/tarot":
        return "Tarot chiêm nghiệm nội tâm";
      case "/numerology":
        return "Thần số học & Khám phá bản thân";
      case "/profile":
        return "Hồ sơ cá nhân";
      case "/vip":
        return "Gói thành viên VIP";
      case "/settings":
        return "Cài đặt & Bảo mật";
      case "/login":
        return "Đăng nhập";
      case "/register":
        return "Đăng ký";
      default:
        return "MIND TRACE AI";
    }
  };

  return (
    <>
      <header
        className={`sticky top-0 z-30 h-16 backdrop-blur-md border-b px-4 lg:px-8 flex items-center justify-between transition-colors duration-200 motion-reduce:transition-none ${
          isLight
            ? "bg-[#FFFFFF]/90 border-[#DCE7E1] text-[#2F3532]"
            : "bg-[#090813]/90 border-[#302848] text-[#F7F5FF]"
        }`}
      >
        {/* Left: Mobile Toggle & Breadcrumb */}
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleMobileMenu}
            className={`lg:hidden p-2 rounded-lg transition-colors ${
              isLight
                ? "text-[#57615A] hover:text-[#2F3532] hover:bg-[#F1F6F3]"
                : "text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#171329]"
            }`}
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/dashboard" className="flex items-center gap-2 hover:opacity-90 transition-opacity shrink-0">
              <BrandLogo size="xs" />
              <span className={`text-xs font-medium hidden sm:inline whitespace-nowrap ${isLight ? "text-[#5D6C66]" : "text-[#B5C8C5]"}`}>
                Mind Trace
              </span>
            </Link>
            <span className={`text-xs hidden sm:inline ${isLight ? "text-[#A0ABA4]" : "text-[#716A8E]"}`}>/</span>
            <span
              className={`text-sm font-semibold truncate max-w-[160px] sm:max-w-[220px] lg:max-w-none ${
                isLight ? "text-[#2F3532]" : "text-[#EDF5F2]"
              }`}
            >
              {getBreadcrumbTitle()}
            </span>
          </div>
        </div>

        {/* Center: Search input */}
        <div className="hidden md:flex items-center flex-1 max-w-sm lg:max-w-md mx-4 lg:mx-6">
          <div className="relative w-full">
            <Search
              className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${
                isLight ? "text-[#6D756F]" : "text-[#716A8E]"
              }`}
            />
            <input
              type="text"
              placeholder="Tìm kiếm nhật ký, chuyên gia, trắc nghiệm tâm lý..."
              className={`w-full border text-xs rounded-xl pl-9 pr-4 py-2 focus:outline-none transition-colors ${
                isLight
                  ? "bg-[#F7F4EC] border-[#DCE7E1] text-[#2F3532] placeholder-[#6D756F] focus:border-[#548E84]"
                  : "bg-[#171329] border-[#302848] text-[#F7F5FF] placeholder-[#716A8E] focus:border-[#6457E8]"
              }`}
            />
          </div>
        </div>

        {/* Right Action Icons */}
        <div className="flex items-center gap-2">
          {/* Global Light / Dark / System Mode Switcher */}
          <ThemeSwitcher variant="compact" />

          {/* Admin Portal Shortcut Button for ADMIN */}
          {user?.role === "ADMIN" && (
            <Link
              href="/admin"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${
                isLight
                  ? "bg-[#F7F4EC] border-[#DCE7E1] text-[#2F3532] hover:border-[#548E84]"
                  : "bg-[#FFCB24]/15 border-[#FFCB24]/50 text-[#FFCB24] hover:bg-[#FFCB24]/25 shadow-glow"
              }`}
            >
              <ShieldAlert className={`w-3.5 h-3.5 ${isLight ? "text-[#548E84]" : "text-[#FFCB24]"}`} />
              <span className="hidden sm:inline">Admin Portal</span>
              <span className="sm:hidden">Admin</span>
            </Link>
          )}

          {/* AI Shortcut Button */}
          <Link
            href="/companion"
            className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
              isLight
                ? "bg-[#E6F4EE] border-[#A9C4AE] text-[#2F3532] hover:bg-[#DAEDE5]"
                : "bg-[#211B38] border-[#6457E8]/50 text-[#F7F5FF] hover:border-[#6457E8] shadow-glow"
            }`}
          >
            <Sparkles className={`w-3.5 h-3.5 ${isLight ? "text-[#548E84]" : "text-[#FFCB24]"}`} />
            <span>Trợ lý AI</span>
          </Link>

          {/* Notifications Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => {
                setShowNotifications(!showNotifications);
                if (!showNotifications) {
                  fetchNotifications();
                }
              }}
              className={`p-2 rounded-lg transition-colors relative ${
                isLight
                  ? "text-[#57615A] hover:text-[#2F3532] hover:bg-[#F1F6F3]"
                  : "text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#171329]"
              }`}
              aria-label="Thông báo"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span
                  className={`absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold text-white flex items-center justify-center ring-2 ${
                    isLight ? "bg-[#548E84] ring-white" : "bg-[#6457E8] ring-[#090813]"
                  }`}
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div
                className={`absolute right-0 mt-2 w-80 sm:w-96 border rounded-2xl shadow-xl p-3 z-50 ${
                  isLight ? "bg-[#FFFFFF] border-[#DCE7E1]" : "bg-[#171329] border-[#302848] shadow-card"
                }`}
              >
                <div
                  className={`flex items-center justify-between pb-2 border-b mb-2.5 ${
                    isLight ? "border-[#DCE7E1]" : "border-[#302848]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold ${isLight ? "text-[#2F3532]" : "text-[#F7F5FF]"}`}>
                      Thông báo
                    </span>
                    {unreadCount > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          isLight ? "bg-[#E6F4EE] text-[#548E84]" : "bg-[#6457E8]/20 text-[#6457E8]"
                        }`}
                      >
                        {unreadCount} mới
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className={`text-[11px] font-medium cursor-pointer transition-colors ${
                        isLight ? "text-[#548E84] hover:opacity-80" : "text-[#49C8DC] hover:text-[#49C8DC]/80"
                      }`}
                    >
                      Đã đọc tất cả
                    </button>
                  )}
                </div>

                <div className="max-h-[380px] overflow-y-auto space-y-2 pr-0.5 scrollbar-thin">
                  {isLoading && notifications.length === 0 ? (
                    <div className={`py-8 text-center text-xs ${isLight ? "text-[#6D756F]" : "text-[#716A8E]"}`}>
                      Đang tải thông báo...
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className={`py-8 text-center text-xs ${isLight ? "text-[#6D756F]" : "text-[#716A8E]"}`}>
                      Bạn chưa có thông báo nào.
                    </div>
                  ) : (
                    notifications.map((n) => {
                      const meta = getNotificationMeta(n.notification_type);
                      const Icon = meta.icon;
                      return (
                        <div
                          key={n.id}
                          onClick={() => handleNotificationClick(n)}
                          className={`p-2.5 rounded-xl border transition-all cursor-pointer flex gap-2.5 text-left relative group ${
                            isLight
                              ? !n.is_read
                                ? "bg-[#F3F8F5] border-[#A9C4AE] hover:border-[#548E84]"
                                : "bg-[#FFFFFF] hover:bg-[#F7F4EC] border-[#DCE7E1]"
                              : !n.is_read
                                ? "bg-[#211B38] border-[#6457E8]/40 hover:border-[#6457E8]"
                                : "bg-[#211B38]/40 hover:bg-[#211B38]/80 border-[#302848]/60 opacity-85 hover:opacity-100"
                          }`}
                        >
                          {!n.is_read && (
                            <span
                              className={`absolute top-2.5 right-2.5 w-1.5 h-1.5 rounded-full ${
                                isLight ? "bg-[#548E84]" : "bg-[#6457E8]"
                              }`}
                            />
                          )}
                          <div className={`p-1.5 rounded-lg h-fit shrink-0 ${isLight ? "bg-[#E6F4EE]" : "bg-[#090813]"}`}>
                            <Icon className={`w-4 h-4 ${isLight ? "text-[#548E84]" : meta.color}`} />
                          </div>
                          <div className="flex-1 min-w-0 pr-3">
                            <p className={`text-xs font-semibold truncate ${isLight ? "text-[#2F3532]" : "text-[#F7F5FF]"}`}>
                              {n.title}
                            </p>
                            <p
                              className={`text-[11px] mt-0.5 line-clamp-2 leading-relaxed ${
                                isLight ? "text-[#6D756F]" : "text-[#A6A0BF]"
                              }`}
                            >
                              {n.message}
                            </p>
                            <span className={`text-[9px] mt-1.5 block ${isLight ? "text-[#7A847D]" : "text-[#716A8E]"}`}>
                              {formatRelativeTime(n.created_at)}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* User Avatar & Menu */}
          <Link
            href="/profile"
            className={`flex items-center gap-2 pl-2 border-l text-left hover:opacity-90 transition-opacity ${
              isLight ? "border-[#DCE7E1]" : "border-[#302848]"
            }`}
          >
            <div
              className={`w-8 h-8 rounded-full overflow-hidden border ${
                isLight ? "bg-[#E6F4EE] border-[#A9C4AE]" : "bg-[#211B38] border-[#6457E8]/60"
              }`}
            >
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.fullName} className="w-full h-full object-cover" />
              ) : (
                <div
                  className={`w-full h-full flex items-center justify-center text-xs font-bold ${
                    isLight ? "text-[#548E84]" : "text-[#6457E8]"
                  }`}
                >
                  {user?.fullName.charAt(0) || "U"}
                </div>
              )}
            </div>
            <div className="hidden xl:block">
              <div className="flex items-center gap-1.5">
                <p className={`text-xs font-medium leading-tight ${isLight ? "text-[#2F3532]" : "text-[#F7F5FF]"}`}>
                  {user?.fullName || "Người dùng"}
                </p>
                {user?.isVip && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#FFCB24] text-black font-extrabold leading-none">
                    VIP
                  </span>
                )}
              </div>
              <span className={`text-[10px] font-medium ${isLight ? "text-[#548E84]" : "text-[#49C8DC]"}`}>
                {user?.role || "USER"}
              </span>
            </div>
          </Link>
        </div>
      </header>
    </>
  );
}

