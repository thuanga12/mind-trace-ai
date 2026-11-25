"use client";

import React from "react";
import { Sun, Moon, Monitor } from "lucide-react";
import { useUserTheme, ThemePreference } from "@/features/theme/ThemeContext";

interface ThemeSwitcherProps {
  variant?: "segmented" | "compact";
  className?: string;
}

export function ThemeSwitcher({ variant = "compact", className = "" }: ThemeSwitcherProps) {
  const { preference, setTheme, cycleTheme, isLight } = useUserTheme();

  if (variant === "segmented") {
    const options: { value: ThemePreference; label: string; icon: React.ElementType }[] = [
      { value: "light", label: "Sáng", icon: Sun },
      { value: "dark", label: "Tối", icon: Moon },
      { value: "system", label: "Hệ thống", icon: Monitor },
    ];

    return (
      <div
        role="group"
        aria-label="Chế độ giao diện"
        className={`inline-flex items-center p-1 rounded-full border transition-colors ${
          isLight
            ? "bg-[#F7F4EC] border-[#DCE7E1]"
            : "bg-[#1A2933] border-[#36515A]"
        } ${className}`}
      >
        {options.map((opt) => {
          const Icon = opt.icon;
          const active = preference === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setTheme(opt.value)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8DBDDC] ${
                active
                  ? isLight
                    ? "bg-[#326F65] text-white shadow-sm"
                    : "bg-[#75B8AC] text-[#111B27] font-semibold"
                  : isLight
                    ? "text-[#52645D] hover:text-[#2F3532]"
                    : "text-[#B5C8C5] hover:text-[#EDF5F2]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  const labelMap: Record<ThemePreference, string> = {
    light: "Giao diện Sáng (bấm để đổi Tối / Hệ thống)",
    dark: "Giao diện Tối (bấm để đổi Hệ thống / Sáng)",
    system: "Theo hệ thống (bấm để đổi Sáng / Tối)",
  };

  return (
    <button
      type="button"
      onClick={cycleTheme}
      title={labelMap[preference]}
      aria-label={labelMap[preference]}
      className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8DBDDC] ${
        isLight
          ? "bg-[#F7F4EC] border-[#DCE7E1] text-[#2F3532] hover:bg-[#DCEDE6]"
          : "bg-[#1A2933] border-[#36515A] text-[#EDF5F2] hover:bg-[#233741]"
      } ${className}`}
    >
      {preference === "light" && <Sun className="w-4 h-4 text-[#548F84]" aria-hidden="true" />}
      {preference === "dark" && <Moon className="w-4 h-4 text-[#75B8AC]" aria-hidden="true" />}
      {preference === "system" && <Monitor className="w-4 h-4 text-[#8DBDDC]" aria-hidden="true" />}
      <span className="hidden xl:inline">
        {preference === "light" ? "Sáng" : preference === "dark" ? "Tối" : "Hệ thống"}
      </span>
    </button>
  );
}
