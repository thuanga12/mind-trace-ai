"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Smile, CheckCircle, Flame, RefreshCw, AlertCircle, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchWithAuth } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthContext";
import { useUserTheme } from "@/features/theme/ThemeContext";

interface MoodOption {
  score: number;
  emoji: string;
  label: "rất tệ" | "buồn" | "bình thường" | "tốt" | "tuyệt vời";
  color: string;
}

interface SlotStatus {
  key: string;
  label: string;
  range: string;
  completed: boolean;
  is_current: boolean;
}

interface CheckinQuota {
  local_day: string;
  used_today: number;
  max_per_day: number;
  current_slot: string;
  current_slot_label: string;
  can_checkin_now: boolean;
  next_slot_label: string;
  next_slot_time: string;
  reason_vi: string;
  slots: SlotStatus[];
}

const MOODS: MoodOption[] = [
  { score: 1, emoji: "🌧️", label: "rất tệ", color: "hover:border-[#FF4D8D]" },
  { score: 2, emoji: "⛅", label: "buồn", color: "hover:border-[#9D4EDD]" },
  { score: 3, emoji: "🌤️", label: "bình thường", color: "hover:border-[#49C8DC]" },
  { score: 4, emoji: "☀️", label: "tốt", color: "hover:border-[#FFCB24]" },
  { score: 5, emoji: "🌟", label: "tuyệt vời", color: "hover:border-[#6457E8]" },
];

export function EmotionalCheckinCard() {
  const { isAuthenticated, isDemoMode } = useAuth();
  const { isLight } = useUserTheme();
  const [selectedMood, setSelectedMood] = useState<number>(4);
  const [energyLevel, setEnergyLevel] = useState<number>(4);
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quota, setQuota] = useState<CheckinQuota | null>(null);

  const selectedOption = MOODS.find((m) => m.score === selectedMood) || MOODS[3];

  const loadQuota = useCallback(async () => {
    if (!isAuthenticated || isDemoMode) return;
    try {
      const res = await fetchWithAuth("/api/v1/dashboard/checkin-status");
      if (res.ok) {
        const data: CheckinQuota = await res.json();
        setQuota(data);
      }
    } catch {
      // Non-blocking quota check
    }
  }, [isAuthenticated, isDemoMode]);

  useEffect(() => {
    void loadQuota();
  }, [loadQuota]);

  const isLocked = quota !== null && !quota.can_checkin_now;

  const handleSave = async () => {
    if (isLocked) return;
    setIsSaving(true);
    setErrorMsg(null);

    const payload = {
      mood_score: selectedMood,
      mood_label: selectedOption.label,
      energy_level: energyLevel,
      note: note.trim() || null,
      tags: [],
    };

    if (!isAuthenticated || isDemoMode) {
      setIsSaving(false);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3500);
      return;
    }

    try {
      const res = await fetchWithAuth("/api/v1/dashboard/checkin", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsSaved(true);
        setNote("");
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("mindtrace_checkin_updated"));
        }
        await loadQuota();
        setTimeout(() => setIsSaved(false), 3500);
      } else {
        const err = await res.json().catch(() => null);
        setErrorMsg(err?.detail || "Không thể lưu điểm danh. Vui lòng thử lại.");
        await loadQuota();
      }
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi lưu điểm danh. Vui lòng thử lại.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="astra-card p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border)] mb-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-[var(--soft-green)] text-[var(--primary)]">
              <Smile className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Điểm danh Cảm xúc hôm nay</h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Tối đa 4 lần/ngày theo khung giờ (Sáng • Trưa • Chiều • Tối)
              </p>
            </div>
          </div>
          <span
            className={cn(
              "text-[11px] font-semibold px-2.5 py-0.5 rounded-full border",
              isLight
                ? "bg-[#DCEDE6] text-[#28594F] border-[#548F84]/30"
                : "bg-[#1E3634] text-[#CBEAE2] border-[#75B8AC]/30"
            )}
          >
            {quota ? `${quota.used_today}/${quota.max_per_day} hôm nay` : "Hằng ngày"}
          </span>
        </div>

        {/* 4 Time-Slot Pills */}
        {quota && (
          <div className="grid grid-cols-4 gap-2 mb-4">
            {quota.slots.map((slot) => (
              <div
                key={slot.key}
                title={slot.range}
                className={cn(
                  "rounded-xl border px-2 py-1.5 text-center text-[11px] font-medium transition-colors",
                  slot.completed
                    ? isLight
                      ? "bg-[#DCEDE6] border-[#548F84]/40 text-[#28594F]"
                      : "bg-[#1E3634] border-[#75B8AC]/40 text-[#CBEAE2]"
                    : slot.is_current
                    ? isLight
                      ? "bg-[#EAF4FA] border-[#8DBDDC] text-[#244F68]"
                      : "bg-[#1C3140] border-[#8DBDDC]/50 text-[#CBE4F5]"
                    : isLight
                    ? "bg-[#FAFCFA] border-[#DCE7E1] text-[#586B64]"
                    : "bg-[#111B27] border-[#36515A] text-[#9AB2B0]"
                )}
              >
                <div className="flex items-center justify-center gap-1">
                  {slot.completed && <CheckCircle className="w-3 h-3 shrink-0" />}
                  <span>{slot.label}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Friendly locked notice when already checked in for current slot or 4/4 reached */}
        {isLocked && quota?.reason_vi && (
          <div
            className={cn(
              "mb-4 p-3 rounded-xl border text-xs flex items-start gap-2",
              isLight
                ? "bg-[#EAF4FA] border-[#D5E7F2] text-[#244F68]"
                : "bg-[#1C3140] border-[#36515A] text-[#CBE4F5]"
            )}
          >
            <Clock className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{quota.reason_vi}</span>
          </div>
        )}

        {/* Error message */}
        {errorMsg && (
          <div className="mb-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-[11px] text-rose-600 dark:text-rose-300 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 5 Mood Emojis */}
        <p className="text-xs text-[var(--text-secondary)] mb-2 font-medium">1. Tâm trạng hiện tại của bạn:</p>
        <div className="grid grid-cols-5 gap-2 mb-4">
          {MOODS.map((m) => {
            const isSelected = selectedMood === m.score;
            return (
              <button
                key={m.score}
                type="button"
                disabled={isLocked}
                onClick={() => setSelectedMood(m.score)}
                className={cn(
                  "flex flex-col items-center justify-center p-2.5 rounded-xl border transition-all text-center disabled:opacity-50",
                  isSelected
                    ? isLight
                      ? "bg-[#DCEDE6] border-[#326F65] text-[#28594F] scale-105"
                      : "bg-[#1E3634] border-[#75B8AC] text-[#EDF5F2] scale-105"
                    : isLight
                    ? "bg-[#FAFCFA] border-[#DCE7E1] text-[#52645D] hover:bg-white"
                    : "bg-[#111B27] border-[#36515A] text-[#B5C8C5]"
                )}
              >
                <span className="text-2xl mb-1">{m.emoji}</span>
                <span className="text-[10px] font-medium capitalize truncate w-full">
                  {m.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Energy Level Slider */}
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] mb-1.5 font-medium">
            <span className="flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              2. Mức năng lượng cơ thể:
            </span>
            <span className="text-[var(--primary)] font-bold">{energyLevel} / 5</span>
          </div>
          <input
            type="range"
            min="1"
            max="5"
            disabled={isLocked}
            value={energyLevel}
            onChange={(e) => setEnergyLevel(Number(e.target.value))}
            className="w-full accent-[#326F65] h-1.5 rounded-lg cursor-pointer disabled:opacity-50"
          />
          <div className="flex justify-between text-[9px] text-[var(--text-secondary)] mt-1">
            <span>Kiệt sức (1)</span>
            <span>Ổn định (3)</span>
            <span>Tràn đầy năng lượng (5)</span>
          </div>
        </div>

        {/* Note field */}
        <div className="mb-4">
          <input
            type="text"
            disabled={isLocked}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú nhanh: Điều gì đang diễn ra với bạn? (Tùy chọn)"
            className={cn(
              "w-full border rounded-xl px-3 py-2 text-xs outline-none disabled:opacity-50",
              isLight
                ? "bg-[#FAFCFA] border-[#DCE7E1] text-[#2F3532] placeholder-[#7C8F88] focus:border-[#326F65]"
                : "bg-[#111B27] border-[#36515A] text-[#EDF5F2] placeholder-[#7F989D] focus:border-[#75B8AC]"
            )}
          />
        </div>
      </div>

      <div>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || isSaved || isLocked}
          className={cn(
            "w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-60",
            isSaved
              ? "bg-[#326F65] text-white"
              : isLocked
              ? isLight
                ? "bg-[#DCE7E1] text-[#52645D] cursor-not-allowed"
                : "bg-[#223542] text-[#9AB2B0] cursor-not-allowed"
              : isLight
              ? "bg-[#326F65] hover:bg-[#285A52] text-white"
              : "bg-[#75B8AC] hover:bg-[#62a599] text-[#111B27]"
          )}
        >
          {isSaving ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Đang lưu điểm danh...</span>
            </>
          ) : isSaved ? (
            <>
              <CheckCircle className="w-4 h-4" />
              <span>Đã lưu điểm danh cảm xúc!</span>
            </>
          ) : isLocked ? (
            <>
              <Clock className="w-4 h-4" />
              <span>
                {quota && quota.used_today >= quota.max_per_day
                  ? `Đã hoàn thành ${quota.max_per_day}/${quota.max_per_day} lần hôm nay`
                  : `Đã điểm danh ${quota?.current_slot_label || "khung giờ này"}`}
              </span>
            </>
          ) : (
            <span>Lưu điểm danh cảm xúc</span>
          )}
        </button>
      </div>
    </div>
  );
}
