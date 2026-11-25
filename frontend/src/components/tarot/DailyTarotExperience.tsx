"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import {
  Sparkles,
  RefreshCw,
  AlertCircle,
  Lock,
  LogIn,
  UserPlus,
  X,
  Crown,
  ArrowRight,
  ShieldAlert,
  Loader2,
  Eye,
} from "lucide-react";
import { fetchWithAuth } from "@/lib/api";

export interface DailyTarotCard {
  id: number;
  name_en: string;
  name_vi: string;
  element: string;
  keywords: string[];
  meaning_upright: string;
  reflection_prompt: string;
  image_url: string;
  position?: string;
  drawn_at?: string;
}

interface DailyTarotStatusResponse {
  is_authenticated: boolean;
  is_vip: boolean;
  daily_limit: number | null;
  draws_used: number;
  remaining_draws: number | null;
  date_vn: string;
  timezone: string;
  reset_at: string;
  last_card: DailyTarotCard | null;
  disclaimer: string;
}

interface DailyTarotDrawResponse {
  card: DailyTarotCard;
  is_authenticated: boolean;
  is_vip: boolean;
  daily_limit: number | null;
  draws_used: number;
  remaining_draws: number | null;
  date_vn: string;
  timezone: string;
  reset_at: string;
  disclaimer: string;
}

interface LimitErrorDetail {
  code?: string;
  message?: string;
  daily_limit?: number;
  draws_used?: number;
  remaining_draws?: number;
  date_vn?: string;
  reset_at?: string;
}

interface DailyTarotExperienceProps {
  variant?: "section" | "page";
}

const DECK_SLOTS = [0, 1, 2, 3, 4];

export function DailyTarotExperience({ variant = "page" }: DailyTarotExperienceProps) {
  const [statusData, setStatusData] = useState<DailyTarotStatusResponse | null>(null);
  const [currentCard, setCurrentCard] = useState<DailyTarotCard | null>(null);
  const [selectedDeckIndex, setSelectedDeckIndex] = useState<number | null>(null);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [isLoadingStatus, setIsLoadingStatus] = useState<boolean>(true);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [showLimitModal, setShowLimitModal] = useState<boolean>(false);
  const [limitMessage, setLimitMessage] = useState<string>(
    "Bạn đã sử dụng hết 3 lượt rút Tarot miễn phí hôm nay. Đăng nhập hoặc tạo tài khoản miễn phí để tiếp tục khám phá!"
  );

  // Ref guard prevents duplicate concurrent POST requests from rapid double-clicks
  const drawingLockRef = useRef<boolean>(false);

  const loadStatus = useCallback(async () => {
    setIsLoadingStatus(true);
    setNetworkError(null);
    try {
      const res = await fetchWithAuth("/api/v1/tarot/daily/status");
      if (!res.ok) {
        throw new Error("Không thể kết nối máy chủ để kiểm tra lượt rút bài hôm nay.");
      }
      const data = (await res.json()) as DailyTarotStatusResponse;
      setStatusData(data);
      if (data.last_card) {
        setCurrentCard(data.last_card);
        setIsFlipped(true);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Mất kết nối mạng. Vui lòng kiểm tra đường truyền và thử lại.";
      setNetworkError(msg);
    } finally {
      setIsLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleDrawCard = async (deckIndex?: number) => {
    if (drawingLockRef.current || isDrawing) return;

    // If server already reports 0 remaining draws for a guest, show modal immediately
    if (
      statusData &&
      !statusData.is_authenticated &&
      statusData.remaining_draws !== null &&
      statusData.remaining_draws <= 0
    ) {
      setShowLimitModal(true);
      return;
    }

    drawingLockRef.current = true;
    setIsDrawing(true);
    setNetworkError(null);
    setSelectedDeckIndex(deckIndex ?? 2);
    setIsFlipped(false);

    try {
      const res = await fetchWithAuth("/api/v1/tarot/daily/draw", {
        method: "POST",
      });

      if (res.status === 429) {
        let detailMsg = limitMessage;
        try {
          const errBody = (await res.json()) as { detail?: LimitErrorDetail | string };
          if (typeof errBody.detail === "string") {
            detailMsg = errBody.detail;
          } else if (errBody.detail && typeof errBody.detail === "object") {
            if (errBody.detail.message) detailMsg = errBody.detail.message;
            setStatusData((prev) =>
              prev
                ? {
                    ...prev,
                    draws_used: errBody.detail && typeof errBody.detail === "object" ? (errBody.detail.draws_used ?? 3) : 3,
                    remaining_draws: 0,
                  }
                : prev
            );
          }
        } catch {
          // Use default limit message
        }
        setLimitMessage(detailMsg);
        setShowLimitModal(true);
        return;
      }

      if (!res.ok) {
        throw new Error("Máy chủ tạm thời bận. Vui lòng thử rút lại sau ít giây.");
      }

      const data = (await res.json()) as DailyTarotDrawResponse;

      // Brief delay to allow smooth flip-in visual transition
      setCurrentCard(data.card);
      setStatusData({
        is_authenticated: data.is_authenticated,
        is_vip: data.is_vip,
        daily_limit: data.daily_limit,
        draws_used: data.draws_used,
        remaining_draws: data.remaining_draws,
        date_vn: data.date_vn,
        timezone: data.timezone,
        reset_at: data.reset_at,
        last_card: data.card,
        disclaimer: data.disclaimer,
      });

      setTimeout(() => {
        setIsFlipped(true);
      }, 160);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể kết nối mạng để rút bài. Vui lòng thử lại.";
      setNetworkError(msg);
    } finally {
      setIsDrawing(false);
      drawingLockRef.current = false;
    }
  };

  const isGuestOutOfDraws = Boolean(
    statusData &&
      !statusData.is_authenticated &&
      statusData.remaining_draws !== null &&
      statusData.remaining_draws <= 0
  );

  return (
    <div className="space-y-6">
      {/* Header & Server Quota Pill */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#6457E8]/15 border border-[#6457E8]/40 text-[#A78BFA] text-[11px] font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-[#FFCB24]" />
            <span>Tarot Chiêm Nghiệm Hàng Ngày</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F7F5FF] font-['Plus_Jakarta_Sans']">
            Thông điệp Tarot hôm nay
          </h2>
          <p className="text-xs sm:text-sm text-[#A6A0BF] max-w-2xl">
            Hít thở sâu, nghĩ về điều bạn đang trăn trở và chọn một lá bài để nhận lời gợi mở tích cực cho ngày mới.
          </p>
        </div>

        {/* Server-driven Quota Status */}
        <div className="flex flex-wrap items-center gap-2.5">
          {isLoadingStatus ? (
            <div className="px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#A6A0BF] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#49C8DC]" />
              <span>Đang đồng bộ lượt rút...</span>
            </div>
          ) : statusData?.is_authenticated ? (
            <div className="px-3.5 py-2 rounded-xl bg-[#10B981]/15 border border-[#10B981]/35 text-[#10B981] text-xs font-semibold flex items-center gap-2">
              <Crown className="w-3.5 h-3.5 text-[#FFCB24]" />
              <span>
                {statusData.is_vip
                  ? "Thành viên VIP • Rút không giới hạn"
                  : "Đã đăng nhập • Rút 1 lá miễn phí"}
              </span>
            </div>
          ) : (
            <div
              className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                isGuestOutOfDraws
                  ? "bg-[#FF4D8D]/15 border-[#FF4D8D]/40 text-[#FF4D8D]"
                  : "bg-[#171329] border-[#FFCB24]/40 text-[#FFCB24]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                Còn {statusData?.remaining_draws ?? 0}/{statusData?.daily_limit ?? 3} lượt miễn phí hôm nay
              </span>
              {statusData?.date_vn && (
                <span className="text-[10px] text-[#A6A0BF] font-normal hidden sm:inline">
                  ({statusData.date_vn} • GMT+7)
                </span>
              )}
            </div>
          )}

          {variant === "section" && (
            <Link
              href="/tarot/daily"
              className="px-3.5 py-2 rounded-xl bg-[#171329] hover:bg-[#211B38] border border-[#302848] text-xs font-semibold text-[#49C8DC] flex items-center gap-1.5 transition-colors"
            >
              <span>Mở toàn màn hình</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Network Error Banner */}
      {networkError && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#FF4D8D]">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{networkError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="px-3 py-1.5 rounded-lg bg-[#FF4D8D]/20 hover:bg-[#FF4D8D]/30 text-[#F7F5FF] font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {/* Main Interactive Deck + Revealed Card Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Interactive Deck Selection */}
        <div className="lg:col-span-5 astra-card p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-1.5 text-center">
            <h3 className="text-sm font-bold text-[#F7F5FF]">Chọn một lá bài từ bộ bài hôm nay</h3>
            <p className="text-[11px] text-[#A6A0BF]">
              Nhấn trực tiếp vào một lá bài bất kỳ hoặc bấm nút bên dưới để lật lá bài của bạn
            </p>
          </div>

          {/* Interactive 5-card fan */}
          <div className="flex items-center justify-center py-4">
            <div className="flex items-center justify-center -space-x-6 sm:-space-x-5">
              {DECK_SLOTS.map((idx) => {
                const rotation = (idx - 2) * 7;
                const translateY = Math.abs(idx - 2) * 6;
                const isSelected = selectedDeckIndex === idx && isDrawing;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={isDrawing}
                    onClick={() => void handleDrawCard(idx)}
                    aria-label={`Chọn lá bài Tarot số ${idx + 1}`}
                    style={{
                      transform: `rotate(${rotation}deg) translateY(${isSelected ? -14 : translateY}px)`,
                    }}
                    className={`relative w-20 h-32 sm:w-24 sm:h-36 rounded-xl bg-gradient-to-br from-[#231B45] via-[#130E29] to-[#1D173C] border-2 transition-all duration-300 shadow-[0_8px_24px_rgba(0,0,0,0.55)] flex flex-col items-center justify-center p-2 group focus:outline-none focus:ring-2 focus:ring-[#49C8DC] ${
                      isSelected
                        ? "border-[#FFCB24] shadow-[0_0_25px_rgba(255,203,36,0.45)] z-20"
                        : "border-[#6457E8]/60 hover:border-[#FFCB24] hover:-translate-y-3 hover:z-20"
                    } ${isDrawing ? "cursor-wait opacity-80" : "cursor-pointer"}`}
                  >
                    <div className="w-full h-full rounded-lg border border-[#FFCB24]/30 flex flex-col items-center justify-center gap-1.5 bg-[#0B0916]/60">
                      <img
                        src="/branding/logotachnen.png"
                        alt=""
                        className="w-9 h-9 object-contain opacity-95 group-hover:scale-110 transition-transform"
                      />
                      <span className="text-[8px] font-bold tracking-widest text-[#FFCB24]/80 uppercase">
                        TAROT
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Draw Action */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={isDrawing || isLoadingStatus}
              onClick={() => void handleDrawCard()}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#6457E8] via-[#7C3AED] to-[#49C8DC] hover:opacity-95 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-glow transition-all disabled:opacity-50"
            >
              {isDrawing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang lật lá bài...</span>
                </>
              ) : isGuestOutOfDraws ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Đã hết 3 lượt hôm nay • Đăng nhập để tiếp tục</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-[#FFCB24]" />
                  <span>{currentCard ? "Rút thêm 1 lá bài mới" : "Rút 1 lá bài hôm nay"}</span>
                </>
              )}
            </button>

            <div className="flex items-center justify-between text-[11px] text-[#716A8E]">
              <span>Làm mới lượt lúc 00:00 (Asia/Ho_Chi_Minh)</span>
              <Link href="/tarot" className="text-[#49C8DC] hover:underline font-medium">
                Trải bài 3 & 5 lá →
              </Link>
            </div>
          </div>
        </div>

        {/* Right: 3D Card Flip & Detailed Reflection Result */}
        <div className="lg:col-span-7 astra-card p-6 flex flex-col justify-between">
          {!currentCard ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 space-y-3">
              <div className="w-20 h-28 rounded-xl border border-dashed border-[#6457E8]/50 bg-[#171329]/70 flex items-center justify-center">
                <Eye className="w-7 h-7 text-[#6457E8]/70" />
              </div>
              <h3 className="text-sm font-bold text-[#F7F5FF]">Lá bài của bạn đang chờ được lật</h3>
              <p className="text-xs text-[#A6A0BF] max-w-sm leading-relaxed">
                Hãy chọn 1 lá bài ở bộ bài bên cạnh. Kết quả sẽ hiển thị ý nghĩa tổng quan, từ khóa năng lượng và câu hỏi gợi mở cho bạn suy ngẫm.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
              {/* 3D Flip Card Preview */}
              <div className="sm:col-span-4 flex justify-center" style={{ perspective: "1000px" }}>
                <div
                  className="relative w-44 h-64 transition-transform duration-700"
                  style={{
                    transformStyle: "preserve-3d",
                    transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
                  }}
                >
                  {/* Back Face */}
                  <div
                    className="absolute inset-0 rounded-2xl bg-gradient-to-br from-[#231B45] to-[#0B0916] border-2 border-[#FFCB24]/60 flex flex-col items-center justify-center p-4"
                    style={{ backfaceVisibility: "hidden" }}
                  >
                    <img
                      src="/branding/logotachnen.png"
                      alt="Mặt sau lá bài Tarot"
                      className="w-16 h-16 object-contain mb-2"
                    />
                    <span className="text-[10px] font-bold tracking-widest text-[#FFCB24] uppercase">
                      MIND TRACE TAROT
                    </span>
                  </div>

                  {/* Front Face */}
                  <div
                    className="absolute inset-0 rounded-2xl overflow-hidden border-2 border-[#49C8DC]/70 bg-[#0F0D1E] shadow-[0_0_30px_rgba(73,200,220,0.25)] flex flex-col"
                    style={{
                      backfaceVisibility: "hidden",
                      transform: "rotateY(180deg)",
                    }}
                  >
                    <div className="relative flex-1 overflow-hidden">
                      <img
                        src={currentCard.image_url}
                        alt={currentCard.name_vi}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#090813] via-transparent to-transparent" />
                      <span className="absolute top-2 right-2 text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#090813]/80 text-[#FFCB24] border border-[#FFCB24]/40">
                        Nguyên tố: {currentCard.element}
                      </span>
                    </div>
                    <div className="p-2.5 bg-[#090813] text-center border-t border-[#302848]">
                      <p className="text-xs font-extrabold text-[#F7F5FF] truncate">{currentCard.name_en}</p>
                      <p className="text-[10px] text-[#49C8DC] truncate">{currentCard.name_vi}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card Interpretation */}
              <div className="sm:col-span-8 space-y-3.5">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#FFCB24]">
                    {currentCard.position || "Thông điệp Tarot hôm nay"}
                  </span>
                  <h3 className="text-lg font-extrabold text-[#F7F5FF] mt-0.5">
                    {currentCard.name_vi}
                  </h3>
                </div>

                {/* Keywords */}
                <div className="flex flex-wrap gap-1.5">
                  {currentCard.keywords.map((kw) => (
                    <span
                      key={kw}
                      className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#6457E8]/20 text-[#C4B5FD] border border-[#6457E8]/35"
                    >
                      #{kw}
                    </span>
                  ))}
                </div>

                {/* Meaning */}
                <p className="text-xs sm:text-sm text-[#D7D2EC] leading-relaxed">
                  {currentCard.meaning_upright}
                </p>

                {/* Reflection Prompt */}
                <div className="p-3.5 rounded-xl bg-[#171329] border border-[#49C8DC]/30 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#49C8DC]">
                    Câu hỏi tự chiêm nghiệm
                  </span>
                  <p className="text-xs text-[#F7F5FF] italic leading-relaxed">
                    &ldquo;{currentCard.reflection_prompt}&rdquo;
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Non-medical Disclaimer */}
          <div className="mt-5 pt-3.5 border-t border-[#302848]/70 flex items-start gap-2 text-[11px] text-[#716A8E]">
            <ShieldAlert className="w-4 h-4 text-[#FFCB24] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              {statusData?.disclaimer ||
                "Thông điệp Tarot chỉ mang tính chất chiêm nghiệm cá nhân và thư giãn tinh thần, KHÔNG PHẢI công cụ chẩn đoán hay đánh giá bệnh tâm lý."}
            </p>
          </div>
        </div>
      </div>

      {/* Limit Reached Modal (Login / Register Prompt) */}
      {showLimitModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tarot-limit-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <div className="w-full max-w-md astra-card p-6 space-y-5 relative border border-[#6457E8]/50 shadow-[0_0_40px_rgba(100,87,232,0.3)]">
            <button
              type="button"
              onClick={() => setShowLimitModal(false)}
              aria-label="Đóng thông báo"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#171329]"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFCB24]/15 border border-[#FFCB24]/40 flex items-center justify-center">
                <Lock className="w-7 h-7 text-[#FFCB24]" />
              </div>
              <h3 id="tarot-limit-modal-title" className="text-lg font-extrabold text-[#F7F5FF]">
                Bạn đã dùng hết 3 lượt miễn phí hôm nay
              </h3>
              <p className="text-xs text-[#A6A0BF] leading-relaxed">{limitMessage}</p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#171329] border border-[#302848] space-y-1.5 text-xs text-[#D7D2EC]">
              <p className="font-semibold text-[#49C8DC]">Khi đăng nhập tài khoản Mind Trace AI:</p>
              <ul className="list-disc list-inside text-[11px] text-[#A6A0BF] space-y-1">
                <li>Rút Tarot 1 lá & trải bài 3 lá lưu lịch sử chiêm nghiệm</li>
                <li>Trải bài chuyên sâu 5 lá theo chủ đề dành cho thành viên VIP</li>
                <li>Sử dụng Nhật ký cảm xúc, Sàng lọc PHQ-9/GAD-7 & Trợ lý AI</li>
              </ul>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Link
                href="/login?redirect=/tarot"
                className="py-2.5 px-4 rounded-xl bg-[#171329] hover:bg-[#211B38] border border-[#6457E8]/50 text-[#F7F5FF] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5 text-[#49C8DC]" />
                <span>Đăng nhập</span>
              </Link>
              <Link
                href="/register"
                className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#6457E8] to-[#8B5CF6] hover:opacity-95 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-glow transition-opacity"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Đăng ký miễn phí</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
