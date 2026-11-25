"use client";

import React from "react";
import { useUserTheme } from "@/features/theme/ThemeContext";

interface BrandLogoProps {
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const SIZE_MAP = {
  xs: "w-7 h-7",
  sm: "w-9 h-9",
  md: "w-11 h-11",
  lg: "w-16 h-16",
};

export function BrandLogo({ size = "md", className = "" }: BrandLogoProps) {
  const { isLight } = useUserTheme();

  return (
    <div className={`${SIZE_MAP[size]} flex items-center justify-center shrink-0 select-none ${className}`}>
      <img
        src="/branding/logotachnen.png"
        alt="MIND TRACE AI Logo"
        className={`w-full h-full object-contain transition-all ${
          isLight
            ? "drop-shadow-[0_1px_2px_rgba(47,53,50,0.08)]"
            : "brightness-110 drop-shadow-[0_0_8px_rgba(141,189,220,0.35)]"
        }`}
      />
    </div>
  );
}
