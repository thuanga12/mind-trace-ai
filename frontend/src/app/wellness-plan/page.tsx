"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  HeartHandshake,
  BotMessageSquare,
  BatteryLow,
  SlidersHorizontal,
  PauseCircle,
  PlayCircle,
  CheckCircle2,
  RefreshCw,
  SkipForward,
  ShieldAlert,
  CalendarDays,
  CalendarRange,
  Sun,
  History,
  Info,
  Check,
} from "lucide-react";
import { fetchWithAuth } from "@/lib/api";
import { useUserTheme } from "@/features/theme/ThemeContext";
import { cn } from "@/lib/utils";

interface ActivityItem {
  id: string;
  title: string;
  category: string;
  duration_minutes: number;
  energy_required: string;
  intensity: string;
  short_description: string;
  guide_steps: string[];
  status?: string;
}

interface PendingAdjustment {
  id: string;
  proposal_type: string;
  status: string;
  reason_vi: string;
  reflection_prompt_vi?: string;
  ai_generated: boolean;
  proposed_payload: {
    activities?: ActivityItem[];
    weekly_goals?: { id: string; title: string; focus_area: string }[];
    monthly_goals?: { id: string; title: string; focus_area: string }[];
  };
}

interface SafetyInfo {
  level: "normal" | "encourage_support" | "crisis";
  is_crisis: boolean;
  encourage_professional: boolean;
  message_vi: string;
  emergency_contacts?: { phone?: string; emergency_phone?: string } | null;
  disclaimer_vi: string;
}

interface WellnessOverview {
  plan: {
    id: string;
    status: "active" | "paused";
    current_version: number;
    needs_profile: {
      focus_areas: string[];
      daily_time_minutes: number;
      preferred_pace: string;
      personal_note?: string;
    };
    baseline_plan: {
      summary_vi: string;
      dass_context_note?: string;
      non_diagnostic_note?: string;
    };
    weekly_goals: { id: string; title: string; focus_area: string; review_note?: string }[];
    monthly_goals: { id: string; title: string; focus_area: string; review_note?: string }[];
  };
  daily_plan: {
    id: string;
    local_day: string;
    status: "active" | "low_energy_rest" | "paused";
    mood_score?: number;
    mood_label?: string;
    energy_level?: number;
    available_minutes?: number;
    activities: ActivityItem[];
  };
  pending_adjustments: PendingAdjustment[];
  weekly_review: {
    activity_summary: { completed: number; swapped: number; skipped: number; paused: number };
    helpful_activities: string[];
    unfit_activities: string[];
    mood_trend_available: boolean;
    mood_trend?: {
      checkins_count: number;
      average_mood: number;
      average_energy: number;
      note_vi: string;
    } | null;
    analytics_consent: boolean;
    suggested_adjustment_vi: string;
    non_recovery_disclaimer_vi: string;
  };
  monthly_review: {
    monthly_goals: { id: string; title: string }[];
    plan_adjustments_in_month: number;
    dass_history: {
      id: string;
      questionnaire_code: string;
      score?: number;
      max_score?: number;
      severity_label_vi?: string;
      created_at?: string;
    }[];
    support_reassessment_prompt_vi: string;
    disclaimer_vi: string;
  };
  safety: SafetyInfo;
  activity_library: ActivityItem[];
  disclaimer_vi: string;
}

const FOCUS_OPTIONS = [
  { id: "calm_mind", label: "Làm dịu căng thẳng" },
  { id: "sleep_rest", label: "Ngủ & nghỉ ngơi tốt hơn" },
  { id: "daily_rhythm", label: "Nhịp sinh hoạt vừa sức" },
  { id: "emotional_clarity", label: "Gọi tên & hiểu cảm xúc" },
  { id: "social_connection", label: "Kết nối & ranh giới lành mạnh" },
];

const MOOD_OPTIONS = [
  { score: 5, label: "Nhẹ nhõm" },
  { score: 4, label: "Tốt" },
  { score: 3, label: "Bình thường" },
  { score: 2, label: "Mệt mỏi" },
  { score: 1, label: "Quá tải" },
];

export default function AdaptiveWellnessPlanPage() {
  const { isLight } = useUserTheme();
  const [activeTab, setActiveTab] = useState<"today" | "week" | "month">("today");
  const [overview, setOverview] = useState<WellnessOverview | null>(null);
  const [versions, setVersions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Check-in / adjustment modal state
  const [showCheckin, setShowCheckin] = useState(false);
  const [moodScore, setMoodScore] = useState(3);
  const [moodLabel, setMoodLabel] = useState("Bình thường");
  const [energyLevel, setEnergyLevel] = useState(3);
  const [availableMinutes, setAvailableMinutes] = useState(10);
  const [checkinNote, setCheckinNote] = useState("");
  const [wantsAdjustment, setWantsAdjustment] = useState(true);

  // Swap picker state
  const [swapPickerForAdj, setSwapPickerForAdj] = useState<string | null>(null);
  const [swapPickerForAct, setSwapPickerForAct] = useState<string | null>(null);
  const [expandedActId, setExpandedActId] = useState<string | null>(null);

  // Baseline edit state
  const [showBaselineForm, setShowBaselineForm] = useState(false);
  const [selectedFocus, setSelectedFocus] = useState<string[]>(["calm_mind", "daily_rhythm"]);
  const [dailyTime, setDailyTime] = useState(10);
  const [preferredPace, setPreferredPace] = useState<"ultra_gentle" | "gentle" | "moderate">("gentle");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [planRes, verRes] = await Promise.all([
        fetchWithAuth("/api/v1/wellness/plan"),
        fetchWithAuth("/api/v1/wellness/versions?limit=10"),
      ]);
      if (!planRes.ok) {
        throw new Error("Vui lòng đăng nhập để xem lộ trình tự chăm sóc của bạn.");
      }
      const planData: WellnessOverview = await planRes.json();
      setOverview(planData);
      setSelectedFocus(planData.plan.needs_profile?.focus_areas || ["calm_mind", "daily_rhythm"]);
      setDailyTime(planData.plan.needs_profile?.daily_time_minutes || 10);
      if (verRes.ok) {
        const vData = await verRes.json();
        setVersions(vData.items || []);
      }
    } catch (err: any) {
      setError(err.message || "Không thể tải lộ trình tự chăm sóc.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  };

  const handleDailyCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetchWithAuth("/api/v1/wellness/daily/checkin", {
        method: "POST",
        body: JSON.stringify({
          mood_score: moodScore,
          mood_label: moodLabel,
          energy_level: energyLevel,
          available_minutes: availableMinutes,
          note: checkinNote || null,
          wants_adjustment: wantsAdjustment,
        }),
      });
      if (!res.ok) throw new Error("Không thể ghi nhận check-in lúc này.");
      const data = await res.json();
      setShowCheckin(false);
      setCheckinNote("");
      showNotice(data.message_vi || "Đã ghi nhận trạng thái hôm nay.");
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResolveAdjustment = async (
    adjustmentId: string,
    action: "apply" | "swap" | "keep_current",
    swapActivityId?: string
  ) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetchWithAuth(`/api/v1/wellness/adjustments/${adjustmentId}/resolve`, {
        method: "POST",
        body: JSON.stringify({
          action,
          swap_activity_id: swapActivityId || null,
          replace_index: 0,
        }),
      });
      if (!res.ok) throw new Error("Không thể xử lý lựa chọn này.");
      setSwapPickerForAdj(null);
      if (action === "apply") showNotice("Đã áp dụng điều chỉnh và lưu phiên bản cũ vào lịch sử.");
      if (action === "swap") showNotice("Đã đổi sang hoạt động phù hợp hơn cho bạn.");
      if (action === "keep_current") showNotice("Đã giữ nguyên kế hoạch hiện tại của bạn.");
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleActivityAction = async (
    activityId: string,
    outcome: "completed" | "swapped" | "skipped" | "paused",
    fitRating?: "helpful" | "too_hard" | "not_relevant" | "neutral",
    swapActivityId?: string
  ) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetchWithAuth(`/api/v1/wellness/daily/activities/${activityId}/feedback`, {
        method: "POST",
        body: JSON.stringify({
          outcome,
          fit_rating: fitRating || null,
          swap_activity_id: swapActivityId || null,
        }),
      });
      if (!res.ok) throw new Error("Không thể cập nhật hoạt động.");
      setSwapPickerForAct(null);
      if (outcome === "completed") showNotice("Đã ghi nhận hoạt động. Cảm ơn bạn đã chăm sóc chính mình.");
      if (outcome === "swapped") showNotice("Đã đổi hoạt động và lưu lịch sử phiên bản trước.");
      if (outcome === "skipped") showNotice("Đã bỏ qua hoạt động này cho hôm nay — hoàn toàn không sao cả.");
      if (outcome === "paused") showNotice("Đã tạm nghỉ hoạt động này.");
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLowEnergy = async () => {
    setBusy(true);
    try {
      const res = await fetchWithAuth("/api/v1/wellness/daily/low-energy", { method: "POST" });
      if (!res.ok) throw new Error("Không thể chuyển chế độ nghỉ ngơi.");
      const data = await res.json();
      showNotice(data.message_vi);
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePause = async () => {
    if (!overview) return;
    setBusy(true);
    try {
      const endpoint = overview.plan.status === "paused" ? "/api/v1/wellness/resume" : "/api/v1/wellness/pause";
      const res = await fetchWithAuth(endpoint, { method: "POST" });
      if (!res.ok) throw new Error("Không thể cập nhật trạng thái tạm nghỉ.");
      const data = await res.json();
      showNotice(data.message_vi);
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBaseline = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetchWithAuth("/api/v1/wellness/baseline", {
        method: "POST",
        body: JSON.stringify({
          focus_areas: selectedFocus,
          daily_time_minutes: dailyTime,
          preferred_pace: preferredPace,
        }),
      });
      if (!res.ok) throw new Error("Không thể cập nhật mục tiêu nền.");
      setShowBaselineForm(false);
      showNotice("Đã cập nhật mục tiêu nền và lưu phiên bản cũ vào lịch sử.");
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleProposeReview = async (kind: "weekly" | "monthly") => {
    setBusy(true);
    try {
      const res = await fetchWithAuth(`/api/v1/wellness/reviews/${kind}/propose`, {
        method: "POST",
        body: JSON.stringify({ focus_areas: selectedFocus }),
      });
      if (!res.ok) throw new Error("Không thể tạo đề xuất điều chỉnh.");
      showNotice(
        kind === "weekly"
          ? "Đã tạo gợi ý điều chỉnh tuần tới. Kế hoạch chỉ thay đổi khi bạn xác nhận."
          : "Đã tạo gợi ý kế hoạch tháng mới. Kế hoạch chỉ thay đổi khi bạn xác nhận."
      );
      setActiveTab("today");
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const pageBg = isLight ? "bg-[#F7F4EC] text-[#2F3532]" : "bg-[#111B27] text-[#EDF5F2]";
  const cardCls = isLight
    ? "bg-white border border-[#DCE7E1] shadow-sm"
    : "bg-[#1A2933] border border-[#36515A]";
  const subText = isLight ? "text-[#52645D]" : "text-[#B5C8C5]";
  const primaryBtn = isLight
    ? "bg-[#326F65] hover:bg-[#285A52] text-white"
    : "bg-[#75B8AC] hover:bg-[#62a599] text-[#111B27]";
  const softGreenBtn = isLight
    ? "bg-[#DCEDE6] hover:bg-[#cde4da] text-[#28594F]"
    : "bg-[#1E3634] hover:bg-[#264643] text-[#CBEAE2]";
  const softBlueBtn = isLight
    ? "bg-[#D5E7F2] hover:bg-[#c5dfee] text-[#244F68]"
    : "bg-[#1C3140] hover:bg-[#243f52] text-[#CBE4F5]";

  return (
    <div className={cn("min-h-screen px-4 py-6 sm:px-6 lg:px-8 font-sans", pageBg)}>
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className={cn("text-xs font-semibold uppercase tracking-wider", isLight ? "text-[#326F65]" : "text-[#75B8AC]")}>
              Lộ trình tự chăm sóc thích ứng
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight">
              Kế hoạch chăm sóc tinh thần của bạn
            </h1>
            <p className={cn("mt-1 text-sm", subText)}>
              Linh hoạt theo cảm xúc & mức năng lượng mỗi ngày — không ép chuỗi, không trách móc.
            </p>
          </div>
          {overview && (
            <span
              className={cn(
                "inline-flex items-center gap-2 self-start rounded-full px-3.5 py-1.5 text-xs font-semibold",
                overview.plan.status === "paused"
                  ? isLight
                    ? "bg-[#EFECE4] text-[#52645D]"
                    : "bg-[#233440] text-[#B5C8C5]"
                  : isLight
                  ? "bg-[#DCEDE6] text-[#28594F]"
                  : "bg-[#1E3634] text-[#CBEAE2]"
              )}
            >
              {overview.plan.status === "paused" ? "Đang tạm nghỉ" : `Đang hoạt động • Phiên bản v${overview.plan.current_version}`}
            </span>
          )}
        </div>

        {/* Compassionate Action Bar (5 required buttons) */}
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleLowEnergy}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition",
              softBlueBtn
            )}
          >
            <BatteryLow className="h-4 w-4" />
            Hôm nay mình không đủ sức
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => setShowCheckin((v) => !v)}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition",
              primaryBtn
            )}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Điều chỉnh kế hoạch
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleTogglePause}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition",
              softGreenBtn
            )}
          >
            {overview?.plan.status === "paused" ? (
              <>
                <PlayCircle className="h-4 w-4" /> Tiếp tục lộ trình
              </>
            ) : (
              <>
                <PauseCircle className="h-4 w-4" /> Tạm nghỉ
              </>
            )}
          </button>

          <Link
            href="/companion"
            className={cn(
              "inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition",
              isLight
                ? "border-[#DCE7E1] bg-white hover:bg-[#FAFCFA] text-[#2F3532]"
                : "border-[#36515A] bg-[#1A2933] hover:bg-[#223542] text-[#EDF5F2]"
            )}
          >
            <BotMessageSquare className="h-4 w-4" />
            Trò chuyện với AI
          </Link>

          <Link
            href="/experts"
            className={cn(
              "inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition",
              isLight
                ? "border-[#DCE7E1] bg-white hover:bg-[#FAFCFA] text-[#28594F]"
                : "border-[#36515A] bg-[#1A2933] hover:bg-[#223542] text-[#75B8AC]"
            )}
          >
            <HeartHandshake className="h-4 w-4" />
            Kết nối chuyên gia
          </Link>
        </div>

        {/* Toast & Error */}
        {toast && (
          <div className={cn("rounded-2xl px-4 py-3 text-sm font-medium", isLight ? "bg-[#DCEDE6] text-[#28594F]" : "bg-[#1E3634] text-[#CBEAE2]")}>
            {toast}
          </div>
        )}
        {error && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {/* Independent Safety Banner */}
        {overview?.safety && overview.safety.level !== "normal" && (
          <div
            className={cn(
              "rounded-2xl border p-4 sm:p-5",
              overview.safety.is_crisis
                ? "border-rose-300 bg-rose-50 text-rose-900"
                : isLight
                ? "border-[#8DBDDC] bg-[#EAF4FA] text-[#244F68]"
                : "border-[#36515A] bg-[#1C3140] text-[#CBE4F5]"
            )}
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="space-y-2 text-sm">
                <p className="font-semibold">
                  {overview.safety.is_crisis
                    ? "Ưu tiên an toàn của bạn ngay lúc này"
                    : "Gợi ý hỗ trợ đồng hành cùng chuyên gia"}
                </p>
                <p>{overview.safety.message_vi}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href="/experts"
                    className={cn("inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold", primaryBtn)}
                  >
                    <HeartHandshake className="h-3.5 w-3.5" />
                    Tìm chuyên gia ngay
                  </Link>
                  <Link
                    href="/companion"
                    className={cn("inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold", softGreenBtn)}
                  >
                    <BotMessageSquare className="h-3.5 w-3.5" />
                    Trò chuyện với AI
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Daily Check-in & Adaptation Form */}
        {showCheckin && (
          <form onSubmit={handleDailyCheckin} className={cn("rounded-3xl p-5 sm:p-6 space-y-5", cardCls)}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Check-in nhanh để điều chỉnh kế hoạch hôm nay</h2>
              <button type="button" onClick={() => setShowCheckin(false)} className={cn("text-xs underline", subText)}>
                Đóng
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Trạng thái cảm xúc tự báo cáo hôm nay</label>
              <div className="flex flex-wrap gap-2">
                {MOOD_OPTIONS.map((m) => (
                  <button
                    key={m.score}
                    type="button"
                    onClick={() => {
                      setMoodScore(m.score);
                      setMoodLabel(m.label);
                    }}
                    className={cn(
                      "rounded-xl px-3.5 py-2 text-sm font-medium border transition",
                      moodScore === m.score
                        ? isLight
                          ? "bg-[#326F65] text-white border-[#326F65]"
                          : "bg-[#75B8AC] text-[#111B27] border-[#75B8AC]"
                        : isLight
                        ? "bg-[#FAFCFA] border-[#DCE7E1] text-[#2F3532]"
                        : "bg-[#111B27] border-[#36515A] text-[#EDF5F2]"
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">Mức năng lượng hiện tại: {energyLevel}/5</label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={energyLevel}
                  onChange={(e) => setEnergyLevel(Number(e.target.value))}
                  className="w-full accent-[#326F65]"
                />
                <div className={cn("flex justify-between text-xs", subText)}>
                  <span>Rất thấp</span>
                  <span>Vừa phải</span>
                  <span>Dồi dào</span>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Thời gian bạn có thể dành hôm nay</label>
                <div className="flex flex-wrap gap-2">
                  {[5, 10, 15, 20].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setAvailableMinutes(mins)}
                      className={cn(
                        "rounded-xl px-3.5 py-2 text-sm font-medium border transition",
                        availableMinutes === mins
                          ? isLight
                            ? "bg-[#DCEDE6] text-[#28594F] border-[#326F65]"
                            : "bg-[#1E3634] text-[#CBEAE2] border-[#75B8AC]"
                          : isLight
                          ? "bg-[#FAFCFA] border-[#DCE7E1]"
                          : "bg-[#111B27] border-[#36515A]"
                      )}
                    >
                      {mins} phút
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Ghi chú ngắn (không bắt buộc)</label>
              <textarea
                rows={2}
                value={checkinNote}
                onChange={(e) => setCheckinNote(e.target.value)}
                placeholder="Hôm nay có điều gì khiến bạn thấy nặng lòng hoặc cần nghỉ ngơi hơn không?"
                className={cn(
                  "w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none",
                  isLight
                    ? "border-[#DCE7E1] bg-[#FAFCFA] text-[#2F3532]"
                    : "border-[#36515A] bg-[#111B27] text-[#EDF5F2]"
                )}
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={wantsAdjustment}
                onChange={(e) => setWantsAdjustment(e.target.checked)}
                className="h-4 w-4 accent-[#326F65]"
              />
              <span>Đề xuất điều chỉnh kế hoạch hôm nay cho phù hợp hơn (chỉ thay đổi sau khi bạn xác nhận)</span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCheckin(false)}
                className={cn("rounded-xl px-4 py-2 text-sm font-medium", softGreenBtn)}
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className={cn("rounded-xl px-5 py-2 text-sm font-semibold", primaryBtn)}
              >
                {busy ? "Đang tạo gợi ý..." : "Lưu check-in"}
              </button>
            </div>
          </form>
        )}

        {/* Pending Adjustment Proposals (3 explicit choices: Áp dụng / Chọn hoạt động khác / Giữ kế hoạch hiện tại) */}
        {overview && overview.pending_adjustments.length > 0 && (
          <div className="space-y-4">
            {overview.pending_adjustments.map((adj) => (
              <div
                key={adj.id}
                className={cn(
                  "rounded-3xl border-2 p-5 sm:p-6 space-y-4",
                  isLight ? "border-[#548F84] bg-white shadow-sm" : "border-[#75B8AC] bg-[#1A2933]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className={cn("h-5 w-5", isLight ? "text-[#326F65]" : "text-[#75B8AC]")} />
                    <h3 className="text-base font-semibold">
                      Đề xuất điều chỉnh kế hoạch (chờ bạn xác nhận)
                    </h3>
                  </div>
                  <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", softBlueBtn)}>
                    {adj.ai_generated ? "Gợi ý cùng Gemini AI" : "Gợi ý thích ứng"}
                  </span>
                </div>

                <p className="text-sm leading-relaxed">{adj.reason_vi}</p>
                {adj.reflection_prompt_vi && (
                  <p className={cn("text-xs italic", subText)}>Câu hỏi gợi mở: {adj.reflection_prompt_vi}</p>
                )}

                {adj.proposed_payload?.activities && adj.proposed_payload.activities.length > 0 && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {adj.proposed_payload.activities.map((act) => (
                      <div
                        key={act.id}
                        className={cn(
                          "rounded-2xl border p-3.5 text-sm",
                          isLight ? "border-[#DCE7E1] bg-[#FAFCFA]" : "border-[#36515A] bg-[#111B27]"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{act.title}</span>
                          <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs", softGreenBtn)}>
                            {act.duration_minutes} phút
                          </span>
                        </div>
                        <p className={cn("mt-1 text-xs", subText)}>{act.short_description}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* 3 Required Confirmation Choices */}
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleResolveAdjustment(adj.id, "apply")}
                    className={cn("inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold", primaryBtn)}
                  >
                    <Check className="h-4 w-4" />
                    Áp dụng
                  </button>

                  {adj.proposal_type === "daily_adapt" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setSwapPickerForAdj(swapPickerForAdj === adj.id ? null : adj.id)}
                      className={cn("inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium", softBlueBtn)}
                    >
                      <RefreshCw className="h-4 w-4" />
                      Chọn hoạt động khác
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleResolveAdjustment(adj.id, "keep_current")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-medium",
                      isLight ? "border-[#DCE7E1] text-[#52645D] hover:bg-[#FAFCFA]" : "border-[#36515A] text-[#B5C8C5]"
                    )}
                  >
                    Giữ kế hoạch hiện tại
                  </button>
                </div>

                {swapPickerForAdj === adj.id && overview.activity_library && (
                  <div className={cn("mt-3 rounded-2xl border p-3.5 space-y-2", isLight ? "border-[#DCE7E1] bg-[#FAFCFA]" : "border-[#36515A] bg-[#111B27]")}>
                    <p className="text-xs font-semibold">Chọn một hoạt động từ thư viện đã kiểm duyệt:</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {overview.activity_library.slice(0, 8).map((libAct) => (
                        <button
                          key={libAct.id}
                          type="button"
                          onClick={() => handleResolveAdjustment(adj.id, "swap", libAct.id)}
                          className={cn(
                            "rounded-xl border p-2.5 text-left text-xs transition",
                            isLight ? "border-[#DCE7E1] bg-white hover:border-[#326F65]" : "border-[#36515A] bg-[#1A2933] hover:border-[#75B8AC]"
                          )}
                        >
                          <div className="font-semibold">{libAct.title}</div>
                          <div className={subText}>{libAct.duration_minutes} phút • {libAct.short_description}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Tabs: Hôm nay | Tuần này | Tháng này */}
        <div className={cn("inline-flex rounded-2xl border p-1", isLight ? "border-[#DCE7E1] bg-white" : "border-[#36515A] bg-[#1A2933]")}>
          {[
            { id: "today", label: "Hôm nay", icon: Sun },
            { id: "week", label: "Tuần này", icon: CalendarDays },
            { id: "month", label: "Tháng này", icon: CalendarRange },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition",
                  active
                    ? isLight
                      ? "bg-[#326F65] text-white"
                      : "bg-[#75B8AC] text-[#111B27]"
                    : subText
                )}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Loading */}
        {loading && (
          <div className={cn("rounded-3xl p-8 text-center text-sm", cardCls, subText)}>
            Đang tải lộ trình tự chăm sóc của bạn...
          </div>
        )}

        {/* TAB 1: HÔM NAY */}
        {!loading && overview && activeTab === "today" && (
          <div className="space-y-4">
            <div className={cn("rounded-3xl p-5 sm:p-6 space-y-4", cardCls)}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">Hoạt động nhẹ nhàng cho hôm nay ({overview.daily_plan.local_day})</h2>
                  <p className={cn("text-xs mt-0.5", subText)}>
                    {overview.daily_plan.status === "low_energy_rest"
                      ? "Đang ở chế độ nghỉ ngơi nhẹ — bạn chỉ cần làm khi thấy thực sự thoải mái."
                      : "Chọn 1–3 bước nhỏ phù hợp nhất với sức lực của bạn. Bạn luôn có thể đổi hoặc bỏ qua."}
                  </p>
                </div>
                {overview.daily_plan.energy_level && (
                  <span className={cn("rounded-full px-3 py-1 text-xs font-medium", softGreenBtn)}>
                    Năng lượng: {overview.daily_plan.energy_level}/5 • {overview.daily_plan.available_minutes || 10} phút
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {overview.daily_plan.activities.map((act) => {
                  const isDone = act.status === "completed";
                  const isSkipped = act.status === "skipped";
                  const isPaused = act.status === "paused";
                  return (
                    <div
                      key={act.id}
                      className={cn(
                        "rounded-2xl border p-4 transition",
                        isDone
                          ? isLight
                            ? "border-[#548F84] bg-[#F2FAF7]"
                            : "border-[#75B8AC] bg-[#1E3634]"
                          : isLight
                          ? "border-[#DCE7E1] bg-[#FAFCFA]"
                          : "border-[#36515A] bg-[#111B27]"
                      )}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className={cn("font-semibold text-base", isSkipped && "line-through opacity-60")}>
                              {act.title}
                            </h3>
                            <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", softBlueBtn)}>
                              {act.duration_minutes} phút
                            </span>
                            {isDone && (
                              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", softGreenBtn)}>
                                Đã thực hiện
                              </span>
                            )}
                            {isSkipped && <span className={cn("text-xs", subText)}>Đã bỏ qua hôm nay</span>}
                            {isPaused && <span className={cn("text-xs", subText)}>Đang tạm nghỉ</span>}
                          </div>
                          <p className={cn("text-sm", subText)}>{act.short_description}</p>
                          <button
                            type="button"
                            onClick={() => setExpandedActId(expandedActId === act.id ? null : act.id)}
                            className={cn("text-xs font-medium underline", isLight ? "text-[#326F65]" : "text-[#75B8AC]")}
                          >
                            {expandedActId === act.id ? "Ẩn hướng dẫn" : "Xem hướng dẫn nhẹ nhàng"}
                          </button>
                          {expandedActId === act.id && (
                            <ul className={cn("mt-2 list-disc pl-5 space-y-1 text-xs", subText)}>
                              {act.guide_steps.map((step, i) => (
                                <li key={i}>{step}</li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 shrink-0">
                          {!isDone && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleActivityAction(act.id, "completed", "helpful")}
                              className={cn("inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold", primaryBtn)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Hoàn thành
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setSwapPickerForAct(swapPickerForAct === act.id ? null : act.id)}
                            className={cn("inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium", softBlueBtn)}
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Đổi
                          </button>
                          {!isSkipped && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleActivityAction(act.id, "skipped", "not_relevant")}
                              className={cn("inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium", softGreenBtn)}
                            >
                              <SkipForward className="h-3.5 w-3.5" />
                              Bỏ qua
                            </button>
                          )}
                        </div>
                      </div>

                      {swapPickerForAct === act.id && (
                        <div className="mt-3 pt-3 border-t border-[#DCE7E1]/50 space-y-2">
                          <p className="text-xs font-semibold">Chọn hoạt động thay thế (lịch sử cũ luôn được giữ):</p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {overview.activity_library
                              .filter((a) => a.id !== act.id)
                              .slice(0, 6)
                              .map((alt) => (
                                <button
                                  key={alt.id}
                                  type="button"
                                  onClick={() => handleActivityAction(act.id, "swapped", "too_hard", alt.id)}
                                  className={cn(
                                    "rounded-xl border p-2.5 text-left text-xs transition",
                                    isLight ? "border-[#DCE7E1] bg-white hover:border-[#326F65]" : "border-[#36515A] bg-[#1A2933]"
                                  )}
                                >
                                  <div className="font-semibold">{alt.title}</div>
                                  <div className={subText}>{alt.duration_minutes} phút</div>
                                </button>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TUẦN NÀY */}
        {!loading && overview && activeTab === "week" && (
          <div className="space-y-4">
            <div className={cn("rounded-3xl p-5 sm:p-6 space-y-5", cardCls)}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">Tổng kết & Mục tiêu tuần này</h2>
                  <p className={cn("text-xs mt-0.5", subText)}>{overview.weekly_review.non_recovery_disclaimer_vi}</p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleProposeReview("weekly")}
                  className={cn("rounded-xl px-4 py-2 text-xs font-semibold", primaryBtn)}
                >
                  Gợi ý điều chỉnh tuần tới
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: "Đã thực hiện", value: overview.weekly_review.activity_summary.completed },
                  { label: "Đã đổi cho vừa sức", value: overview.weekly_review.activity_summary.swapped },
                  { label: "Đã bỏ qua", value: overview.weekly_review.activity_summary.skipped },
                  { label: "Đã tạm nghỉ", value: overview.weekly_review.activity_summary.paused },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className={cn("rounded-2xl border p-3.5", isLight ? "border-[#DCE7E1] bg-[#FAFCFA]" : "border-[#36515A] bg-[#111B27]")}
                  >
                    <div className="text-xl font-bold">{stat.value}</div>
                    <div className={cn("text-xs mt-0.5", subText)}>{stat.label}</div>
                  </div>
                ))}
              </div>

              {overview.weekly_review.mood_trend_available && overview.weekly_review.mood_trend ? (
                <div className={cn("rounded-2xl p-4 text-sm space-y-1", isLight ? "bg-[#EAF4FA] text-[#244F68]" : "bg-[#1C3140] text-[#CBE4F5]")}>
                  <p className="font-semibold">
                    Xu hướng cảm xúc 7 ngày ({overview.weekly_review.mood_trend.checkins_count} lượt check-in):
                    Cảm xúc TB {overview.weekly_review.mood_trend.average_mood}/5 • Năng lượng TB{" "}
                    {overview.weekly_review.mood_trend.average_energy}/5
                  </p>
                  <p className="text-xs opacity-90">{overview.weekly_review.mood_trend.note_vi}</p>
                </div>
              ) : (
                <p className={cn("text-xs", subText)}>
                  {overview.weekly_review.analytics_consent
                    ? "Chưa đủ dữ liệu check-in trong 7 ngày qua để hiển thị xu hướng."
                    : "Xu hướng cảm xúc đang ẩn theo lựa chọn quyền riêng tư (analytics consent)."}
                </p>
              )}

              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold">Mục tiêu nền tuần này</h3>
                {overview.plan.weekly_goals.map((g) => (
                  <div
                    key={g.id}
                    className={cn("rounded-2xl border p-3.5 text-sm", isLight ? "border-[#DCE7E1] bg-[#FAFCFA]" : "border-[#36515A] bg-[#111B27]")}
                  >
                    <p className="font-medium">{g.title}</p>
                    {g.review_note && <p className={cn("text-xs mt-1", subText)}>{g.review_note}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: THÁNG NÀY */}
        {!loading && overview && activeTab === "month" && (
          <div className="space-y-4">
            <div className={cn("rounded-3xl p-5 sm:p-6 space-y-5", cardCls)}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">Tổng kết tháng & Mục tiêu nền</h2>
                  <p className={cn("text-xs mt-0.5", subText)}>
                    {overview.monthly_review.support_reassessment_prompt_vi}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBaselineForm((v) => !v)}
                    className={cn("rounded-xl px-3.5 py-2 text-xs font-medium", softGreenBtn)}
                  >
                    Cập nhật nhu cầu nền
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleProposeReview("monthly")}
                    className={cn("rounded-xl px-3.5 py-2 text-xs font-semibold", primaryBtn)}
                  >
                    Đề xuất kế hoạch tháng mới
                  </button>
                </div>
              </div>

              {showBaselineForm && (
                <form
                  onSubmit={handleSaveBaseline}
                  className={cn("rounded-2xl border p-4 space-y-4", isLight ? "border-[#DCE7E1] bg-[#FAFCFA]" : "border-[#36515A] bg-[#111B27]")}
                >
                  <p className="text-sm font-semibold">Chọn nhu cầu bạn muốn ưu tiên (tối đa 3)</p>
                  <div className="flex flex-wrap gap-2">
                    {FOCUS_OPTIONS.map((opt) => {
                      const active = selectedFocus.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (active) {
                              setSelectedFocus(selectedFocus.filter((x) => x !== opt.id));
                            } else if (selectedFocus.length < 3) {
                              setSelectedFocus([...selectedFocus, opt.id]);
                            }
                          }}
                          className={cn(
                            "rounded-xl border px-3 py-1.5 text-xs font-medium transition",
                            active
                              ? isLight
                                ? "bg-[#326F65] text-white border-[#326F65]"
                                : "bg-[#75B8AC] text-[#111B27] border-[#75B8AC]"
                              : isLight
                              ? "border-[#DCE7E1] bg-white"
                              : "border-[#36515A] bg-[#1A2933]"
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="flex items-center gap-2">
                      <span>Quỹ thời gian/ngày:</span>
                      <select
                        value={dailyTime}
                        onChange={(e) => setDailyTime(Number(e.target.value))}
                        className={cn("rounded-lg border px-2 py-1", isLight ? "border-[#DCE7E1] bg-white" : "border-[#36515A] bg-[#1A2933]")}
                      >
                        <option value={5}>5 phút</option>
                        <option value={10}>10 phút</option>
                        <option value={15}>15 phút</option>
                        <option value={20}>20 phút</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-2">
                      <span>Nhịp độ:</span>
                      <select
                        value={preferredPace}
                        onChange={(e) => setPreferredPace(e.target.value as any)}
                        className={cn("rounded-lg border px-2 py-1", isLight ? "border-[#DCE7E1] bg-white" : "border-[#36515A] bg-[#1A2933]")}
                      >
                        <option value="ultra_gentle">Cực nhẹ</option>
                        <option value="gentle">Nhẹ nhàng</option>
                        <option value="moderate">Vừa phải</option>
                      </select>
                    </label>
                  </div>
                  <button type="submit" disabled={busy} className={cn("rounded-xl px-4 py-2 text-xs font-semibold", primaryBtn)}>
                    Lưu mục tiêu nền
                  </button>
                </form>
              )}

              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold">Mục tiêu tháng này</h3>
                {overview.plan.monthly_goals.map((g) => (
                  <div
                    key={g.id}
                    className={cn("rounded-2xl border p-3.5 text-sm", isLight ? "border-[#DCE7E1] bg-[#FAFCFA]" : "border-[#36515A] bg-[#111B27]")}
                  >
                    {g.title}
                  </div>
                ))}
              </div>

              {/* DASS-21 History (Read-only, non-diagnostic) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Lịch sử sàng lọc DASS-21 gần đây (tham khảo)</h3>
                  <Link href="/screening" className={cn("text-xs font-medium underline", isLight ? "text-[#326F65]" : "text-[#75B8AC]")}>
                    Làm lại DASS-21
                  </Link>
                </div>
                {overview.monthly_review.dass_history.length === 0 ? (
                  <p className={cn("text-xs", subText)}>Chưa có bài DASS-21 nào được lưu.</p>
                ) : (
                  <div className="space-y-2">
                    {overview.monthly_review.dass_history.map((d) => (
                      <div
                        key={d.id}
                        className={cn("flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs", isLight ? "border-[#DCE7E1] bg-[#FAFCFA]" : "border-[#36515A] bg-[#111B27]")}
                      >
                        <span className="font-medium">
                          {d.questionnaire_code} — {d.severity_label_vi || "Đã ghi nhận"}
                        </span>
                        <span className={subText}>
                          {d.created_at ? new Date(d.created_at).toLocaleDateString("vi-VN") : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Version History */}
              {versions.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="flex items-center gap-1.5 text-sm font-semibold">
                    <History className="h-4 w-4" />
                    Lịch sử phiên bản kế hoạch ({versions.length} bản lưu gần nhất)
                  </div>
                  <div className="space-y-1.5">
                    {versions.slice(0, 5).map((v) => (
                      <div
                        key={v.id}
                        className={cn("flex items-center justify-between rounded-xl border px-3 py-2 text-xs", isLight ? "border-[#DCE7E1] bg-white" : "border-[#36515A] bg-[#111B27]")}
                      >
                        <span>
                          <strong>v{v.version_number}</strong> • {v.summary_vi}
                        </span>
                        <span className={subText}>
                          {v.created_at ? new Date(v.created_at).toLocaleDateString("vi-VN") : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Non-diagnostic Footer Disclaimer */}
        <div className={cn("flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs", isLight ? "border-[#DCE7E1] bg-white text-[#52645D]" : "border-[#36515A] bg-[#1A2933] text-[#B5C8C5]")}>
          <Info className="h-4 w-4 shrink-0 mt-0.5" />
          <p>{overview?.disclaimer_vi || "Lộ trình tự chăm sóc không thay thế chẩn đoán hay điều trị y khoa. Bạn có thể kết nối chuyên gia bất cứ lúc nào."}</p>
        </div>
      </div>
    </div>
  );
}
