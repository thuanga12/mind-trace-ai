"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X, Sparkles } from "lucide-react";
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
  BotMessageSquare
} from "lucide-react";
import { cn } from "@/lib/utils";

interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileNav({ isOpen, onClose }: MobileNavProps) {
  const pathname = usePathname();

  if (!isOpen) return null;

  const links = [
    { name: "Bảng điều khiển", href: "/dashboard", icon: LayoutDashboard },
    { name: "Trợ lý AI Tâm sự", href: "/companion", icon: BotMessageSquare },
    { name: "Kiểm tra tâm lý", href: "/screening", icon: ClipboardList },
    { name: "Phân tích cảm xúc AI", href: "/ai-analysis", icon: Sparkles },
    { name: "Nhật ký cảm xúc", href: "/journal", icon: BookOpen },
    { name: "Lịch sử phân tích", href: "/history", icon: History },
    { name: "Cộng đồng chia sẻ", href: "/community", icon: Users },
    { name: "Tìm chuyên gia", href: "/experts", icon: UserCheck },
    { name: "Lịch tư vấn", href: "/appointments", icon: Calendar },
    { name: "Tarot chiêm nghiệm", href: "/tarot", icon: Layers },
    { name: "Thần số học", href: "/numerology", icon: Compass },
    { name: "Hồ sơ cá nhân", href: "/profile", icon: User },
    { name: "Cài đặt", href: "/settings", icon: Settings },
  ];

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Drawer content */}
      <div className="relative w-72 bg-[#090813] border-r border-[#302848] h-full flex flex-col z-10 p-4">
        <div className="flex items-center justify-between pb-4 border-b border-[#302848]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#FFCB24]" />
            <span className="font-bold text-sm tracking-wider text-[#F7F5FF]">MIND TRACE AI</span>
          </div>
          <button onClick={onClose} className="p-1.5 text-[#A6A0BF] hover:text-[#F7F5FF]">
            <X className="w-5 h-5" />
          </button>
        </div>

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
                  isActive
                    ? "bg-[#211B38] text-[#F7F5FF] border border-[#6457E8]/40"
                    : "text-[#A6A0BF] hover:bg-[#171329] hover:text-[#F7F5FF]"
                )}
              >
                <Icon className={cn("w-4 h-4", isActive ? "text-[#6457E8]" : "text-[#716A8E]")} />
                <span>{link.name}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

