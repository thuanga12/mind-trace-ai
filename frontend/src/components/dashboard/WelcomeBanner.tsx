"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, Heart, Brain, ArrowUpRight } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";

interface CalmOverview {
  weekly_calm_index: number | null;
  weekly_calm_delta: number | null;
  weekly_checkins_count: number;
}

export function WelcomeBanner() {
  const { user } = useAuth();
  const userName = user?.fullName || "Bạn";
  const [calm, setCalm] = useState<CalmOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadCalmIndex() {
      if (!user?.id) {
        setIsLoading(false);
        return;
      }
      try {
        const res = await fetchWithAuth("/api/v1/dashboard/overview?days=7");
        if (res.ok && active) {
          const data = await res.json();
          setCalm({
            weekly_calm_index:
              typeof data.weekly_calm_index === "number" ? data.weekly_calm_index : null,
            weekly_calm_delta:
              typeof data.weekly_calm_delta === "number" ? data.weekly_calm_delta : null,
            weekly_checkins_count: Number(data.weekly_checkins_count ?? 0),
          });
        }
      } catch {
        // Keep null state gracefully if offline
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void loadCalmIndex();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const renderDeltaText = () => {
    if (isLoading) {
      return <span className="text-[10px] text-[#716A8E] mt-1">Đang tính từ dữ liệu...</span>;
    }
    if (calm === null || calm.weekly_calm_index === null) {
      return <span className="text-[10px] text-[#716A8E] mt-1">Hãy điểm danh cảm xúc hôm nay</span>;
    }
    if (calm.weekly_calm_delta === null) {
      return (
        <span className="text-[10px] text-[#49C8DC] mt-1">
          Từ {calm.weekly_checkins_count} lượt điểm danh tuần này
        </span>
      );
    }
    if (calm.weekly_calm_delta > 0) {
      return (
        <span className="text-[10px] text-[#10B981] mt-1">
          ↑ +{calm.weekly_calm_delta} điểm so với tuần trước
        </span>
      );
    }
    if (calm.weekly_calm_delta < 0) {
      return (
        <span className="text-[10px] text-[#FF4D8D] mt-1">
          ↓ {calm.weekly_calm_delta} điểm so với tuần trước
        </span>
      );
    }
    return <span className="text-[10px] text-[#A6A0BF] mt-1">Ổn định so với tuần trước</span>;
  };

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

        {/* Real Weekly Calm Index calculated from user's emotion check-ins */}
        <div
          className="flex flex-row lg:flex-col items-center justify-between lg:justify-center gap-4 lg:gap-0 p-4 lg:p-5 rounded-2xl bg-[#090813]/60 border border-[#302848] lg:min-w-[210px] text-left lg:text-center"
          title="Tính từ dữ liệu điểm danh 7 ngày gần nhất: 60% Tâm trạng + 30% Năng lượng + 10% Độ đều đặn"
        >
          <div className="w-11 h-11 lg:w-12 lg:h-12 rounded-full bg-[#6457E8]/20 border border-[#6457E8] flex items-center justify-center shrink-0 lg:mb-2">
            <Heart className="w-5 h-5 lg:w-6 lg:h-6 text-[#FF4D8D]" />
          </div>
          <div className="flex-1 lg:flex-none flex flex-col items-start lg:items-center">
            <p className="text-xs text-[#716A8E]">Chỉ số thư thái tuần</p>
            {isLoading ? (
              <div className="h-7 w-24 rounded-lg bg-[#211B38] animate-pulse mt-1" />
            ) : (
              <p className="text-xl lg:text-2xl font-bold text-[#49C8DC] mt-0.5">
                {calm?.weekly_calm_index !== null && calm?.weekly_calm_index !== undefined
                  ? `${calm.weekly_calm_index} / 100`
                  : "— / 100"}
              </p>
            )}
            {renderDeltaText()}
            {!isLoading && calm && calm.weekly_checkins_count > 0 && calm.weekly_calm_delta !== null && (
              <span className="text-[10px] text-[#716A8E] mt-0.5">
                Dựa trên {calm.weekly_checkins_count} lượt điểm danh 7 ngày
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
