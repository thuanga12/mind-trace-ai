"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Layers, Compass, Sparkles } from "lucide-react";
import { LandingHeader } from "@/components/layout/LandingHeader";
import { DailyTarotExperience } from "@/components/tarot/DailyTarotExperience";

export default function DailyTarotPage() {
  return (
    <div className="min-h-screen bg-[#0B0B14] text-[#F7F5FF] relative overflow-x-hidden">
      {/* Ambient Cosmic Glows */}
      <div className="absolute top-20 left-1/3 w-[520px] h-[420px] bg-[#6457E8]/15 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-10 right-1/4 w-[420px] h-[380px] bg-[#49C8DC]/10 rounded-full blur-[140px] pointer-events-none" />

      <LandingHeader />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10 relative z-10">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#A6A0BF] hover:text-[#F7F5FF] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay về Trang chủ</span>
          </Link>
        </div>

        <DailyTarotExperience variant="page" />

        {/* Explore Deeper Self-Discovery */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
          <Link
            href="/tarot"
            className="p-5 rounded-2xl bg-[#110E22] border border-[#302848] hover:border-[#6457E8]/60 transition-all flex items-start gap-4 group"
          >
            <div className="w-11 h-11 rounded-xl bg-[#6457E8]/20 border border-[#6457E8]/40 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-[#A78BFA]" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F7F5FF] group-hover:text-[#49C8DC] transition-colors flex items-center gap-2">
                <span>Tarot chuyên sâu (3 lá & 5 lá VIP)</span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
                  USER / VIP
                </span>
              </h3>
              <p className="text-xs text-[#A6A0BF] mt-1 leading-relaxed">
                Đăng nhập để lưu lịch sử trải bài và mở khóa trải bài 5 lá theo chủ đề Tình cảm, Công việc & Phát triển bản thân.
              </p>
            </div>
          </Link>

          <Link
            href="/numerology"
            className="p-5 rounded-2xl bg-[#110E22] border border-[#302848] hover:border-[#49C8DC]/60 transition-all flex items-start gap-4 group"
          >
            <div className="w-11 h-11 rounded-xl bg-[#49C8DC]/15 border border-[#49C8DC]/40 flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5 text-[#49C8DC]" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F7F5FF] group-hover:text-[#49C8DC] transition-colors flex items-center gap-2">
                <span>Thần số học cá nhân</span>
                <Sparkles className="w-3.5 h-3.5 text-[#FFCB24]" />
              </h3>
              <p className="text-xs text-[#A6A0BF] mt-1 leading-relaxed">
                Khám phá con số chủ đạo, sứ mệnh và biểu đồ ngày sinh để hiểu sâu hơn xu hướng năng lượng của chính mình.
              </p>
            </div>
          </Link>
        </section>
      </main>
    </div>
  );
}
