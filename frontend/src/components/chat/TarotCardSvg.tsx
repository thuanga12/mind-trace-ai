"use client";

import React from "react";

interface TarotCardSvgProps {
  name: string;
  nameVi: string;
  arcanaType: string;
  suit?: string | null;
  rankLabel?: string;
  isReversed?: boolean;
  compact?: boolean;
}

const SUIT_ICON: Record<string, { symbol: string; color: string; bg: string }> = {
  WANDS: { symbol: "🜂", color: "#D97706", bg: "from-amber-900/90 to-orange-950" },
  CUPS: { symbol: "🜄", color: "#0EA5E9", bg: "from-sky-900/90 to-indigo-950" },
  SWORDS: { symbol: "🜁", color: "#94A3B8", bg: "from-slate-800/90 to-slate-950" },
  PENTACLES: { symbol: "🜃", color: "#10B981", bg: "from-emerald-900/90 to-teal-950" },
  MAJOR: { symbol: "✦", color: "#F59E0B", bg: "from-[#1F1B3A] to-[#0E1726]" },
};

export function TarotCardSvg({
  name,
  nameVi,
  arcanaType,
  suit,
  rankLabel,
  isReversed = false,
  compact = false,
}: TarotCardSvgProps) {
  const key = arcanaType === "MAJOR" ? "MAJOR" : (suit || "MAJOR");
  const style = SUIT_ICON[key] || SUIT_ICON.MAJOR;

  return (
    <div
      className={`relative rounded-xl border border-amber-400/40 bg-gradient-to-b ${style.bg} text-amber-50 shadow-md overflow-hidden select-none transition-transform duration-500 ${
        compact ? "w-24 h-36 p-2" : "w-32 h-48 p-3"
      } ${isReversed ? "rotate-180" : ""}`}
      title={`${nameVi} (${name}) — ${isReversed ? "Ngược" : "Xuôi"}`}
    >
      <div className="w-full h-full rounded-lg border border-amber-300/30 flex flex-col items-center justify-between p-1.5 text-center">
        <span className="text-[9px] uppercase tracking-widest text-amber-200/80 font-semibold">
          {rankLabel || (arcanaType === "MAJOR" ? "MAJOR" : suit)}
        </span>
        <div className="flex flex-col items-center justify-center my-auto">
          <span className={compact ? "text-2xl" : "text-3xl"} style={{ color: style.color }}>
            {style.symbol}
          </span>
        </div>
        <div className={isReversed ? "rotate-180" : ""}>
          <p className="text-[10px] font-bold leading-tight line-clamp-2 text-amber-100">{nameVi}</p>
          <p className="text-[8px] text-amber-200/70 truncate">{name}</p>
        </div>
      </div>
    </div>
  );
}
