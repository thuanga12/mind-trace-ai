"use client";

import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { subscribeSlowBackend } from "@/lib/api";

/**
 * Subtle Calm Wellness notice shown only when an API request takes > 3.5s
 * (e.g. Render Free backend waking up from idle sleep). Auto-hides once ready.
 */
export function ColdStartNotice() {
  const [isWakingUp, setIsWakingUp] = useState(false);

  useEffect(() => {
    return subscribeSlowBackend(setIsWakingUp);
  }, []);

  if (!isWakingUp) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:bottom-4 sm:right-4 z-30 sm:max-w-sm rounded-2xl border border-[#2D6A5B]/25 bg-[#FBF9F4]/95 dark:bg-[#161B1A]/95 px-4 py-3 shadow-lg backdrop-blur-md text-sm text-[#2F3532] dark:text-[#EEF3F0]"
    >
      <div className="flex items-start gap-3">
        <Loader2 className="h-4 w-4 mt-0.5 shrink-0 animate-spin text-[#2D6A5B] dark:text-[#7EC4B2]" />
        <div className="space-y-0.5">
          <p className="font-medium leading-snug">Máy chủ đang khởi động lại</p>
          <p className="text-xs text-[#5E6A65] dark:text-[#A3B3AC] leading-relaxed">
            Phiên bản thử nghiệm miễn phí có thể mất 20–40 giây cho yêu cầu đầu tiên sau thời gian nghỉ. Dữ liệu của bạn vẫn an toàn.
          </p>
        </div>
      </div>
    </div>
  );
}
