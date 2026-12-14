"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, PlayCircle, ShieldCheck, Sparkles, Lock } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useUserTheme } from "@/features/theme/ThemeContext";
import { AnimatedLogo3D } from "@/components/landing/AnimatedLogo3D";

export function HeroSection() {
  const { user, isAuthenticated } = useAuth();
  const { isLight } = useUserTheme();

  const primaryHref = isAuthenticated
    ? user?.role === "ADMIN"
      ? "/admin"
      : user?.role === "PROFESSIONAL"
        ? "/professional"
        : "/dashboard"
    : "/register";

  const handleScrollToHowItWorks = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const target = document.getElementById("how-it-works");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <section className="relative overflow-x-clip">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-[75vh] lg:min-h-[82vh] py-8 sm:py-12 lg:py-14 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* LEFT COLUMN (~48% on desktop): Headline, Intro & CTAs */}
          <div className="lg:col-span-6 lg:pr-6 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--soft-green)] border border-[var(--border)] text-[var(--soft-green-text)] text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>HỆ SINH THÁI CHĂM SÓC SỨC KHỎE TINH THẦN</span>
            </div>

            <h1 className="text-[30px]/[1.3] sm:text-[36px]/[1.3] lg:text-[42px]/[1.3] xl:text-[46px]/[1.3] font-bold tracking-tight text-[var(--text-primary)]">
              <span className="block">Lắng Nghe Tâm Trí • Thấu Hiểu Cảm Xúc</span>
              <span
                className={`block mt-3 py-0.5 bg-clip-text text-transparent ${
                  isLight
                    ? "bg-gradient-to-r from-[#245C7A] via-[#326F65] to-[#6E8F5E]"
                    : "bg-gradient-to-r from-[#8DBDDC] via-[#75B8AC] to-[#CBE0A8]"
                }`}
              >
                Chăm Sóc Sức Khỏe Tinh Thần Cùng AI
              </span>
            </h1>

            <p className="text-[15px] sm:text-base text-[var(--text-secondary)] max-w-xl mx-auto lg:mx-0 leading-[1.65]">
              Không gian dịu nhẹ giúp bạn tự theo dõi trạng thái cảm xúc qua thang đánh giá DASS-21, viết nhật ký riêng
              tư, trò chuyện cùng Trợ lý AI đồng cảm và kết nối chuyên gia tâm lý khi cần.
            </p>

            {/* Primary & Secondary CTA Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-3 pt-1">
              <Link
                href={primaryHref}
                className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full bg-[#326F65] hover:bg-[#285A52] text-white text-sm sm:text-[15px] font-semibold whitespace-nowrap shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8DBDDC]"
              >
                <span>{isAuthenticated ? "Tiếp tục hành trình của bạn" : "Bắt đầu hành trình miễn phí"}</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>

              <a
                href="#how-it-works"
                onClick={handleScrollToHowItWorks}
                className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full bg-[var(--surface)] hover:bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-sm sm:text-[15px] font-semibold whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8DBDDC]"
              >
                <PlayCircle className="w-4 h-4 text-[var(--primary)] shrink-0" aria-hidden="true" />
                <span>Xem cách hoạt động</span>
              </a>
            </div>

            {/* Grounded Trust Highlights (No unverified claims) */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2.5 pt-2 text-xs sm:text-[13px] text-[var(--text-secondary)]">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--primary)] shrink-0" aria-hidden="true" />
                <span>Tự đánh giá DASS-21 chuẩn hóa</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-[var(--primary)] shrink-0" aria-hidden="true" />
                <span>Nhật ký riêng tư có kiểm soát</span>
              </div>
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[var(--primary)] shrink-0" aria-hidden="true" />
                <span>Hỗ trợ tham khảo, không thay thế chuyên gia</span>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN (~52% on desktop): Minimalist 3D Animated Logo */}
          <div className="lg:col-span-6 flex items-center justify-center">
            <AnimatedLogo3D />
          </div>
        </div>
      </div>
    </section>
  );
}
