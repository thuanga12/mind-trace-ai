"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useUserTheme } from "@/features/theme/ThemeContext";

const SPARKLES = [
  { top: "14%", left: "18%", size: 10, delay: "0s" },
  { top: "20%", right: "16%", size: 8, delay: "1.4s" },
  { bottom: "32%", left: "12%", size: 7, delay: "2.7s" },
  { bottom: "28%", right: "14%", size: 9, delay: "3.9s" },
];

export function AnimatedLogo3D() {
  const { isLight } = useUserTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(true);

  // Pause CSS animations automatically when Hero scrolls out of viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      aria-label="Biểu tượng 3D Mind Trace AI"
      className={`relative mx-auto flex flex-col items-center justify-center w-[280px] h-[310px] sm:w-[360px] sm:h-[390px] lg:w-[440px] lg:h-[460px] select-none ${
        !isInView ? "hero-anim-paused" : ""
      }`}
      style={{ perspective: "1000px" }}
    >
      {/* 1. Ambient Soft Glow behind logo */}
      <div
        aria-hidden="true"
        className={`hero-ambient-glow pointer-events-none absolute inset-6 rounded-full blur-3xl ${
          isLight
            ? "bg-[radial-gradient(circle_at_50%_45%,rgba(141,189,220,0.42),rgba(169,196,174,0.34)_52%,transparent_76%)]"
            : "bg-[radial-gradient(circle_at_50%_45%,rgba(117,184,172,0.22),rgba(91,146,184,0.16)_52%,transparent_76%)]"
        }`}
      />

      {/* 2. Orbit Light Rings (behind logo so brain & dove remain unobstructed) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center z-0"
        style={{ transformStyle: "preserve-3d" }}
      >
        {/* Primary Orbit Ring */}
        <div
          className={`hero-orbit-primary absolute w-[248px] h-[248px] sm:w-[320px] sm:h-[320px] lg:w-[390px] lg:h-[390px] rounded-full border ${
            isLight
              ? "border-[#5B92B8]/35 shadow-[0_0_16px_rgba(91,146,184,0.18)]"
              : "border-[#75B8AC]/28 shadow-[0_0_14px_rgba(117,184,172,0.16)]"
          }`}
        >
          <span
            className={`absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full ${
              isLight
                ? "bg-[#5B92B8]/70 shadow-[0_0_10px_rgba(91,146,184,0.65)]"
                : "bg-[#75B8AC]/75 shadow-[0_0_10px_rgba(117,184,172,0.6)]"
            }`}
          />
        </div>

        {/* Secondary Subtle Orbit Ring */}
        <div
          className={`hero-orbit-secondary hidden sm:block absolute w-[280px] h-[280px] lg:w-[344px] lg:h-[344px] rounded-full border ${
            isLight ? "border-[#326F65]/20" : "border-[#8DBDDC]/18"
          }`}
        >
          <span
            className={`absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full ${
              isLight ? "bg-[#326F65]/55" : "bg-[#8DBDDC]/60"
            }`}
          />
        </div>
      </div>

      {/* 3. Subtle Staggered Sparkles (4 gentle points) */}
      {SPARKLES.map((sp, i) => (
        <svg
          key={i}
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="hero-sparkle pointer-events-none absolute z-10"
          style={{
            top: sp.top,
            bottom: sp.bottom,
            left: sp.left,
            right: sp.right,
            width: sp.size,
            height: sp.size,
            animationDelay: sp.delay,
          }}
        >
          <path
            d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z"
            fill={isLight ? "#5B92B8" : "#8DBDDC"}
          />
        </svg>
      ))}

      {/* 4. Floating 3D Transparent Logo */}
      <div
        className="hero-logo-float relative z-20 w-[210px] h-[210px] sm:w-[275px] sm:h-[275px] lg:w-[330px] lg:h-[330px] -mt-6"
        style={{ transformStyle: "preserve-3d" }}
      >
        <Image
          src="/branding/logotachnen.png"
          alt="Logo Mind Trace AI — Hai bàn tay nâng đỡ tâm trí và chim hạc bình an"
          width={360}
          height={360}
          priority
          className={`w-full h-full object-contain ${
            isLight
              ? "drop-shadow-[0_14px_22px_rgba(40,89,79,0.16)]"
              : "brightness-110 drop-shadow-[0_14px_24px_rgba(117,184,172,0.22)]"
          }`}
        />
      </div>

      {/* 5. Minimalist Circular 3D Platform underneath logo */}
      <div
        aria-hidden="true"
        className="relative z-10 -mt-5 sm:-mt-6 flex items-center justify-center"
        style={{ perspective: "650px" }}
      >
        {/* Pearl-white / soft-blue elliptical pedestal */}
        <div
          className={`relative w-[200px] h-[54px] sm:w-[260px] sm:h-[66px] lg:w-[310px] lg:h-[76px] rounded-full border transition-colors ${
            isLight
              ? "bg-[radial-gradient(ellipse_at_50%_38%,#FFFFFF_0%,#EEF6F4_62%,#DCEBE7_100%)] border-[#A9C4AE]/70 shadow-[0_18px_36px_-10px_rgba(50,111,101,0.22),inset_0_2px_6px_rgba(255,255,255,0.95)]"
              : "bg-[radial-gradient(ellipse_at_50%_38%,#233741_0%,#1A2933_65%,#132029_100%)] border-[#75B8AC]/35 shadow-[0_18px_38px_-10px_rgba(0,0,0,0.6),inset_0_1px_5px_rgba(141,189,220,0.18)]"
          }`}
        >
          {/* Subtle teal rim light along platform edge */}
          <div
            className={`absolute inset-1.5 rounded-full border ${
              isLight ? "border-[#8DBDDC]/40" : "border-[#75B8AC]/25"
            }`}
          />

          {/* Synced soft floating shadow directly beneath logo */}
          <div
            className={`hero-platform-shadow absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[56%] h-[42%] rounded-full blur-md ${
              isLight ? "bg-[#326F65]/35" : "bg-[#081018]/75"
            }`}
          />
        </div>
      </div>
    </div>
  );
}
