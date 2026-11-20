"use client";

import React from "react";
import Link from "next/link";
import { Sparkles, Heart, Brain, ArrowUpRight } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";

export function WelcomeBanner() {
  const { user } = useAuth();
  const userName = user?.fullName || "Bạn";

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#302848] bg-gradient-to-r from-[#171329] via-[#211B38] to-[#120E22] p-6 lg:p-8 shadow-card">
      {/* Decorative background glow circles */}
      <div className="absolute -top-12 -right-12 w-64 h-64 rounded-full bg-[#6457E8]/20 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 w-48 h-48 rounded-full bg-[#FFCB24]/10 blur-2xl pointer-events-none" />

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#6457E8]/20 border border-[#6457E8]/40 text-[#49C8DC] text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-[#FFCB24]" />
            <span>MIND TRACE AI • HỆ SINH THÁI TÂM TRÍ VÀ CẢM XÚC</span>
          </div>

          <h1 className="text-2xl lg:text-3xl font-extrabold text-[#F7F5FF] tracking-tight">
            Xin chào, <span className="gradient-text-gold">{userName}</span>!
          </h1>

          <p className="text-sm text-[#A6A0BF] leading-relaxed">
            Hôm nay tâm trí bạn đang cảm thấy như thế nào? Dành một vài phút tĩnh lặng để lắng nghe chính mình, ghi chép nhật ký hoặc làm bài kiểm tra sàng lọc sức khỏe tinh thần.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/screening"
              className="gradient-btn-primary px-4 py-2 rounded-xl text-xs flex items-center gap-2"
            >
              <Brain className="w-4 h-4" />
              <span>Làm bài test</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>

            <Link
              href="/ai-analysis"
              className="px-4 py-2 rounded-xl text-xs font-medium bg-[#211B38] text-[#F7F5FF] border border-[#302848] hover:border-[#6457E8] transition-colors flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-[#FFCB24]" />
              <span>Phân tích ngay</span>
            </Link>

            <Link
              href="/tarot"
              className="px-4 py-2 rounded-xl text-xs font-medium bg-[#211B38]/60 text-[#FFCB24] border border-[#FFCB24]/30 hover:border-[#FFCB24] transition-colors flex items-center gap-2"
            >
              <span>Lá bài Tarot hôm nay</span>
            </Link>
          </div>
        </div>

        {/* Quick status badge on the right */}
        <div className="hidden lg:flex flex-col items-center justify-center p-5 rounded-2xl bg-[#090813]/60 border border-[#302848] min-w-[200px] text-center">
          <div className="w-12 h-12 rounded-full bg-[#6457E8]/20 border border-[#6457E8] flex items-center justify-center mb-2">
            <Heart className="w-6 h-6 text-[#FF4D8D]" />
          </div>
          <p className="text-xs text-[#716A8E]">Chỉ số thư thái tuần</p>
          <p className="text-2xl font-bold text-[#49C8DC] mt-0.5">78 / 100</p>
          <span className="text-[10px] text-[#10B981] mt-1">↑ +5% so với tuần trước</span>
        </div>
      </div>
    </div>
  );
}

