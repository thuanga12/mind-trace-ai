"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Search,
  Bell,
  Sparkles,
  PhoneCall,
  ChevronDown,
  Menu,
  X,
  ShieldAlert,
  Heart,
  CalendarCheck
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { CRISIS_HOTLINE_VI } from "@/lib/utils";

interface NavbarProps {
  onToggleMobileMenu?: () => void;
}

export function Navbar({ onToggleMobileMenu }: NavbarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showCrisisModal, setShowCrisisModal] = useState(false);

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
      case "/experts":
        return "Danh bạ chuyên gia tư vấn";
      case "/appointments":
        return "Lịch tư vấn cá nhân";
      case "/tarot":
        return "Tarot chiêm nghiệm nội tâm";
      case "/numerology":
        return "Thần số học & Khám phá bản thân";
      case "/profile":
        return "Hồ sơ cá nhân";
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

  const notifications = [
    {
      id: 1,
      title: "Nhắc nhở theo dõi cảm xúc",
      message: "Bạn chưa ghi nhận tâm trạng hôm nay. Hãy dành 1 phút để lắng nghe bản thân!",
      time: "10 phút trước",
      icon: Heart,
      color: "text-[#6457E8]",
    },
    {
      id: 2,
      title: "Lịch tư vấn sắp tới",
      message: "Phiên tham vấn trực tuyến với ThS. Lê Thanh Hà vào Thứ 7 tuần này.",
      time: "2 giờ trước",
      icon: CalendarCheck,
      color: "text-[#49C8DC]",
    },
    {
      id: 3,
      title: "Thông điệp tích cực hôm nay",
      message: "Hãy đối xử dịu dàng với chính mình, bạn đã làm rất tốt ngày hôm nay.",
      time: "Hôm qua",
      icon: Sparkles,
      color: "text-[#FFCB24]",
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 h-16 bg-[#090813]/90 backdrop-blur-md border-b border-[#302848] px-4 lg:px-8 flex items-center justify-between">
        {/* Left: Mobile Toggle & Breadcrumb */}
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleMobileMenu}
            className="lg:hidden p-2 text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#171329] rounded-lg"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#716A8E]">Mind Trace</span>
            <span className="text-xs text-[#716A8E]">/</span>
            <span className="text-sm font-semibold text-[#F7F5FF]">{getBreadcrumbTitle()}</span>
          </div>
        </div>

        {/* Center: Search input */}
        <div className="hidden md:flex items-center flex-1 max-w-md mx-6">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm kiếm nhật ký, chuyên gia, trắc nghiệm tâm lý..."
              className="w-full bg-[#171329] border border-[#302848] text-[#F7F5FF] placeholder-[#716A8E] text-xs rounded-xl pl-9 pr-4 py-2 focus:outline-none focus:border-[#6457E8] transition-colors"
            />
          </div>
        </div>

        {/* Right Action Icons */}
        <div className="flex items-center gap-2.5">
          {/* Crisis Hotline Button */}
          <button
            onClick={() => setShowCrisisModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 text-[#FF4D8D] text-xs font-semibold hover:bg-[#FF4D8D]/25 transition-all shadow-[0_0_12px_rgba(255,77,141,0.2)]"
          >
            <PhoneCall className="w-3.5 h-3.5 animate-pulse" />
            <span className="hidden sm:inline">Khẩn cấp: 1900 599 930</span>
            <span className="sm:hidden">1900 599 930</span>
          </button>

          {/* AI Shortcut Button */}
          <Link
            href="/companion"
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#211B38] border border-[#6457E8]/50 text-[#F7F5FF] text-xs font-medium hover:border-[#6457E8] transition-colors shadow-glow"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FFCB24]" />
            <span>Trợ lý AI</span>
          </Link>

          {/* Notifications Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className="p-2 text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#171329] rounded-lg transition-colors relative"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#6457E8] ring-2 ring-[#090813]" />
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 bg-[#171329] border border-[#302848] rounded-2xl shadow-card p-3 z-50">
                <div className="flex items-center justify-between pb-2 border-b border-[#302848] mb-2">
                  <span className="text-xs font-semibold text-[#F7F5FF]">Thông báo</span>
                  <span className="text-[10px] text-[#49C8DC] cursor-pointer hover:underline">Đã đọc tất cả</span>
                </div>
                <div className="space-y-2">
                  {notifications.map((n) => {
                    const Icon = n.icon;
                    return (
                      <div
                        key={n.id}
                        className="p-2.5 rounded-xl bg-[#211B38]/60 hover:bg-[#211B38] border border-[#302848]/60 transition-colors flex gap-2.5 text-left"
                      >
                        <div className="p-1.5 rounded-lg bg-[#090813] h-fit">
                          <Icon className={`w-4 h-4 ${n.color}`} />
                        </div>
                        <div>
                          <p className="text-xs font-medium text-[#F7F5FF]">{n.title}</p>
                          <p className="text-[11px] text-[#A6A0BF] mt-0.5 line-clamp-2">{n.message}</p>
                          <span className="text-[9px] text-[#716A8E] mt-1 block">{n.time}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* User Avatar & Menu */}
          <Link
            href="/profile"
            className="flex items-center gap-2 pl-2 border-l border-[#302848] text-left hover:opacity-90 transition-opacity"
          >
            <div className="w-8 h-8 rounded-full overflow-hidden bg-[#211B38] border border-[#6457E8]/60">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.fullName} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs font-bold text-[#6457E8]">
                  {user?.fullName.charAt(0) || "U"}
                </div>
              )}
            </div>
            <div className="hidden xl:block">
              <p className="text-xs font-medium text-[#F7F5FF] leading-tight">{user?.fullName || "Người dùng"}</p>
              <span className="text-[10px] text-[#49C8DC] font-medium">{user?.role || "USER"}</span>
            </div>
          </Link>
        </div>
      </header>

      {/* Emergency Helpline Modal */}
      {showCrisisModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#171329] border border-[#FF4D8D]/40 rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowCrisisModal(false)}
              className="absolute top-4 right-4 text-[#A6A0BF] hover:text-[#F7F5FF]"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3 text-[#FF4D8D] mb-4">
              <ShieldAlert className="w-7 h-7" />
              <h3 className="text-lg font-bold">Hỗ trợ khẩn cấp 24/7</h3>
            </div>
            <p className="text-xs text-[#A6A0BF] leading-relaxed mb-4">
              Nếu bạn hoặc người thân đang ở trong trạng thái nguy hiểm, suy nghĩ tiêu cực nghiêm trọng hoặc có ý định tự hại, xin vui lòng KHÔNG chịu đựng một mình. Hãy liên hệ ngay:
            </p>
            <div className="space-y-3 bg-[#090813] p-4 rounded-xl border border-[#302848] mb-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#716A8E]">Đường dây nóng hỗ trợ tâm lý</p>
                  <p className="text-lg font-bold text-[#FFCB24]">{CRISIS_HOTLINE_VI.phone}</p>
                </div>
                <a
                  href={`tel:${CRISIS_HOTLINE_VI.phone}`}
                  className="px-3 py-1.5 rounded-lg bg-[#FFCB24] text-black font-semibold text-xs"
                >
                  Gọi ngay
                </a>
              </div>
              <div className="border-t border-[#302848] pt-2 flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#716A8E]">Cấp cứu Y tế Quốc gia</p>
                  <p className="text-lg font-bold text-[#FF4D8D]">{CRISIS_HOTLINE_VI.emergencyPhone}</p>
                </div>
                <a
                  href={`tel:${CRISIS_HOTLINE_VI.emergencyPhone}`}
                  className="px-3 py-1.5 rounded-lg bg-[#FF4D8D] text-white font-semibold text-xs"
                >
                  Gọi 115
                </a>
              </div>
            </div>
            <p className="text-[11px] text-[#716A8E] text-center">
              MIND TRACE AI là công cụ hỗ trợ sức khỏe tinh thần, không thay thế cho can thiệp y tế khẩn cấp.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

