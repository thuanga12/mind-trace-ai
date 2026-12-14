"use client";

import React, { useState } from "react";

interface TarotCardSvgProps {
  cardCode?: string;
  name: string;
  nameVi: string;
  arcanaType: string;
  suit?: string | null;
  rankNumber?: number;
  rankLabel?: string;
  isReversed?: boolean;
  compact?: boolean;
  onPreview?: (imageUrl: string) => void;
}

const MAJOR_WIKI_FILES: Record<number, string> = {
  0: "RWS_Tarot_00_Fool.jpg",
  1: "RWS_Tarot_01_Magician.jpg",
  2: "RWS_Tarot_02_High_Priestess.jpg",
  3: "RWS_Tarot_03_Empress.jpg",
  4: "RWS_Tarot_04_Emperor.jpg",
  5: "RWS_Tarot_05_Hierophant.jpg",
  6: "RWS_Tarot_06_Lovers.jpg",
  7: "RWS_Tarot_07_Chariot.jpg",
  8: "RWS_Tarot_08_Strength.jpg",
  9: "RWS_Tarot_09_Hermit.jpg",
  10: "RWS_Tarot_10_Wheel_of_Fortune.jpg",
  11: "RWS_Tarot_11_Justice.jpg",
  12: "RWS_Tarot_12_Hanged_Man.jpg",
  13: "RWS_Tarot_13_Death.jpg",
  14: "RWS_Tarot_14_Temperance.jpg",
  15: "RWS_Tarot_15_Devil.jpg",
  16: "RWS_Tarot_16_Tower.jpg",
  17: "RWS_Tarot_17_Star.jpg",
  18: "RWS_Tarot_18_Moon.jpg",
  19: "RWS_Tarot_19_Sun.jpg",
  20: "RWS_Tarot_20_Judgement.jpg",
  21: "RWS_Tarot_21_World.jpg",
};

const SUIT_WIKI_PREFIX: Record<string, string> = {
  WANDS: "Wands",
  CUPS: "Cups",
  SWORDS: "Swords",
  PENTACLES: "Pents",
};

/**
 * Resolve verified 1909 Rider-Waite-Smith Public Domain scan URL on Wikimedia Commons.
 */
export function getRwsCardImageUrl(
  arcanaType: string,
  suit?: string | null,
  rankNumber?: number,
  cardCode?: string,
  width: number = 360
): string | null {
  let num = typeof rankNumber === "number" ? rankNumber : undefined;
  if (num === undefined && cardCode) {
    const m = cardCode.match(/_(\d{2})_/);
    if (m) num = parseInt(m[1], 10);
  }
  if (num === undefined) return null;

  if (arcanaType === "MAJOR") {
    const file = MAJOR_WIKI_FILES[num];
    return file ? `https://commons.wikimedia.org/wiki/Special:FilePath/${file}?width=${width}` : null;
  }
  const prefix = suit ? SUIT_WIKI_PREFIX[suit.toUpperCase()] : null;
  if (!prefix || num < 1 || num > 14) return null;
  const padded = String(num).padStart(2, "0");
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${prefix}${padded}.jpg?width=${width}`;
}

export function TarotCardSvg({
  cardCode,
  name,
  nameVi,
  arcanaType,
  suit,
  rankNumber,
  rankLabel,
  isReversed = false,
  compact = false,
  onPreview,
}: TarotCardSvgProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const thumbUrl = getRwsCardImageUrl(arcanaType, suit, rankNumber, cardCode, 360);
  const fullUrl = getRwsCardImageUrl(arcanaType, suit, rankNumber, cardCode, 800);

  return (
    <div className="space-y-1.5 select-none">
      <button
        type="button"
        onClick={() => {
          if (fullUrl && onPreview && !imgFailed) onPreview(fullUrl);
        }}
        className={`relative block rounded-xl border-2 border-amber-500/40 bg-[#181426] shadow-md overflow-hidden transition-transform duration-300 hover:scale-[1.03] ${
          compact ? "w-28 h-48" : "w-36 h-60"
        }`}
        title={`${nameVi} (${name}) — ${isReversed ? "Ngược" : "Xuôi"} (Bấm để phóng to)`}
      >
        {thumbUrl && !imgFailed ? (
          <img
            src={thumbUrl}
            alt={`${nameVi} (${name})`}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className={`w-full h-full object-cover transition-transform duration-500 ${
              isReversed ? "rotate-180" : ""
            }`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center text-amber-100">
            <span className="text-[10px] uppercase opacity-75">{rankLabel || arcanaType}</span>
            <span className="text-2xl my-2">✦</span>
            <span className="text-xs font-bold leading-tight">{nameVi}</span>
            <span className="text-[10px] opacity-70">{name}</span>
          </div>
        )}
      </button>

      <div className="leading-tight">
        <p className="text-[11px] font-bold">{nameVi}</p>
        <p className="text-[10px] opacity-75">
          {name} • <span className={isReversed ? "text-amber-500 font-semibold" : "text-emerald-500 font-semibold"}>{isReversed ? "Ngược" : "Xuôi"}</span>
        </p>
      </div>
    </div>
  );
}
