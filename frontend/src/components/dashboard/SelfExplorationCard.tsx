"use client";

import React from "react";
import Link from "next/link";
import { Layers, Compass, Sparkles, ArrowRight, Eye } from "lucide-react";
import { TAROT_DECK } from "@/lib/mockData";

export function SelfExplorationCard() {
  const dailyCard = TAROT_DECK[0]; // The Fool

  return (
    <div className="astra-card p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-[#302848] mb-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-[#FFCB24]/20 text-[#FFCB24]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F7F5FF]">Tự Khám Phá & Chiêm Nghiệm</h3>
              <p className="text-[11px] text-[#A6A0BF]">Tarot & Thần số học dẫn lối suy ngẫm</p>
            </div>
          </div>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#6457E8]/20 text-[#6457E8] border border-[#6457E8]/40">
            Chiêm nghiệm
          </span>
        </div>

        {/* Daily Card Preview */}
        <div className="p-3.5 rounded-xl bg-gradient-to-r from-[#211B38] to-[#090813] border border-[#FFCB24]/30 mb-4 flex items-center gap-3.5">
          <div className="w-14 h-20 rounded-lg overflow-hidden border border-[#FFCB24]/50 flex-shrink-0 shadow-[0_0_12px_rgba(255,203,36,0.2)]">
            <img src={dailyCard.imageUrl} alt={dailyCard.nameVi} className="w-full h-full object-cover" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] text-[#FFCB24] font-semibold uppercase tracking-wider block">
              Lá bài hôm nay
            </span>
            <h4 className="text-xs font-bold text-[#F7F5FF] truncate">{dailyCard.nameVi}</h4>
            <p className="text-[10px] text-[#A6A0BF] line-clamp-2 mt-1 leading-relaxed">
              "{dailyCard.reflectionPrompt}"
            </p>
          </div>
        </div>

        {/* Two module buttons */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          <Link
            href="/tarot"
            className="p-3 rounded-xl bg-[#090813] border border-[#302848] hover:border-[#6457E8] transition-colors flex flex-col items-center text-center group"
          >
            <Layers className="w-5 h-5 text-[#6457E8] mb-1 group-hover:scale-110 transition-transform" />
            <span className="text-xs font-semibold text-[#F7F5FF]">Trải bài Tarot</span>
            <span className="text-[9px] text-[#716A8E]">1 lá / 3 lá</span>
          </Link>

          <Link
            href="/numerology"
            className="p-3 rounded-xl bg-[#090813] border border-[#302848] hover:border-[#FFCB24] transition-colors flex flex-col items-center text-center group"
          >
            <Compass className="w-5 h-5 text-[#FFCB24] mb-1 group-hover:scale-110 transition-transform" />
            <span className="text-xs font-semibold text-[#F7F5FF]">Thần số học</span>
            <span className="text-[9px] text-[#716A8E]">Con số đường đời</span>
          </Link>
        </div>
      </div>

      <div className="space-y-2">
        <Link
          href="/tarot"
          className="w-full py-2.5 rounded-xl text-xs font-semibold gradient-btn-primary flex items-center justify-center gap-2"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Bắt đầu phiên rút bài chiêm nghiệm</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
        <p className="text-[9px] text-[#716A8E] text-center italic">
          Nội dung mang tính giải trí & gợi mở phản chiếu nội tâm, không phải chẩn đoán tâm lý.
        </p>
      </div>
    </div>
  );
}

