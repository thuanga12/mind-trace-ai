"use client";

import React, { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/features/auth/AuthContext";
import { ShieldAlert, Sparkles, ArrowLeft, UserCheck } from "lucide-react";
import Link from "next/link";

export function ProfessionalRoute({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
  }, [isLoading, isAuthenticated, router, pathname]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#07060D] flex flex-col items-center justify-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#6457E8] via-[#7C3AED] to-[#FFCB24] p-[1px] animate-pulse shadow-glow">
          <div className="w-full h-full bg-[#0B0916] rounded-2xl flex items-center justify-center">
            <Sparkles className="w-6 h-6 text-[#FFCB24] animate-spin" />
          </div>
        </div>
        <p className="text-xs text-[#A6A0BF]">Đang xác thực quyền Chuyên gia (PROFESSIONAL)...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  // 403 Forbidden if not PROFESSIONAL (ADMIN uses dedicated Admin Portal)
  if (user?.role !== "PROFESSIONAL") {
    return (
      <div className="min-h-screen bg-[#07060D] text-[#F7F5FF] flex flex-col items-center justify-center p-6 text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-radial-gradient opacity-30 pointer-events-none" />
        <div className="p-4 rounded-3xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 mb-6 shadow-[0_0_40px_rgba(255,77,141,0.25)] relative z-10">
          <ShieldAlert className="w-16 h-16 text-[#FF4D8D]" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#F7F5FF] mb-2 relative z-10">
          403 - Quyền truy cập bị từ chối
        </h1>
        <p className="text-sm text-[#A6A0BF] max-w-lg mb-6 leading-relaxed relative z-10">
          Cổng thông tin Chuyên gia (Professional Portal) chỉ dành riêng cho các Chuyên gia tâm lý, Bác sĩ & Tham vấn viên (
          <span className="text-[#FFCB24] font-semibold">PROFESSIONAL</span>). Tài khoản hiện tại của bạn (
          <span className="text-[#49C8DC]">{user?.email}</span> - vai trò{" "}
          <span className="font-semibold text-[#FF4D8D]">{user?.role}</span>) không có thẩm quyền truy cập.
        </p>
        <div className="flex items-center gap-3 relative z-10">
          <Link
            href="/"
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6457E8] hover:bg-[#6457E8]/80 text-white font-semibold text-xs transition-colors shadow-glow"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay về trang người dùng</span>
          </Link>
          <Link
            href="/profile"
            className="px-5 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-[#A6A0BF] hover:text-white text-xs font-semibold transition-colors"
          >
            Hồ sơ cá nhân
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
