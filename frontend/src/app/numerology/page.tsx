"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Compass,
  Sparkles,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Bookmark,
  History as HistoryIcon,
  Loader2,
  User,
  ListOrdered,
  Crown,
  Lock,
  UserCheck,
  Briefcase,
  Heart,
  TrendingUp,
  Hash,
  Grid3X3,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useUserTheme } from "@/features/theme/ThemeContext";
import { fetchWithAuth } from "@/lib/api";
import { NumerologyResult } from "@/types";
import { formatDateVi, cn } from "@/lib/utils";
import { computeExtendedNumerology } from "@/lib/numerologyInsights";

interface NumerologyVipReport {
  birth_date: string;
  full_name?: string;
  life_path_number: number;
  birth_day_number: number;
  personal_year_number: number;
  analysis_year: number;
  calculation_steps: string[];
  life_path_steps: string[];
  birth_day_steps: string[];
  personal_year_steps: string[];
  life_path_meaning_vi: string;
  birth_day_meaning_vi: string;
  personal_year_meaning_vi: string;
  synthesis_vi: string;
  advanced_interpretation: string;
  strengths_vi: string[];
  growth_areas_vi: string[];
  reflection_questions_vi: string[];
  disclaimer: string;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function NumerologyPage() {
  const { user, isAuthenticated } = useAuth();
  const { isLight } = useUserTheme();
  const isVip = Boolean(user?.isVip);
  const currentYear = new Date().getFullYear();
  const todayStr = getTodayIso();

  const [activeTopicTab, setActiveTopicTab] = useState<
    "personality" | "career" | "relationships" | "cycles" | "naming"
  >("personality");

  const [birthDate, setBirthDate] = useState("1996-08-15");
  const [fullName, setFullName] = useState(user?.fullName || "");
  const [profileBirthDateNote, setProfileBirthDateNote] = useState<string | null>(null);
  const [isFetchingProfileDate, setIsFetchingProfileDate] = useState(false);

  // Free calculation state
  const [result, setResult] = useState<NumerologyResult | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [calcError, setCalcError] = useState<string | null>(null);

  // VIP report state
  const [analysisYear, setAnalysisYear] = useState<number>(currentYear);
  const [vipReport, setVipReport] = useState<NumerologyVipReport | null>(null);
  const [isLoadingVipReport, setIsLoadingVipReport] = useState(false);
  const [vipReportError, setVipReportError] = useState<string | null>(null);

  // Save states
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccessMsg, setSavedSuccessMsg] = useState<string | null>(null);
  const [savedErrorMsg, setSavedErrorMsg] = useState<string | null>(null);

  // History state
  const [historyList, setHistoryList] = useState<NumerologyResult[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    if (user?.fullName && !fullName) {
      setFullName(user.fullName);
    }
  }, [user?.fullName, fullName]);

  const loadHistory = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsLoadingHistory(true);
    try {
      const res = await fetchWithAuth("/api/v1/numerology/history");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const mapped: NumerologyResult[] = data.map((d: any) => ({
            id: String(d.id),
            birthDate: d.birth_date,
            fullName: d.full_name,
            lifePathNumber: d.life_path_number,
            calculationSteps: d.calculation_steps || [],
            lifePathMeaningVi: d.life_path_meaning_vi,
            strengthsVi: d.strengths_vi || [],
            growthAreasVi: d.growth_areas_vi || [],
            reflectionQuestionsVi: d.reflection_questions_vi || [],
            disclaimer: d.disclaimer,
            createdAt: d.created_at,
          }));
          setHistoryList(mapped);
        }
      }
    } catch {
      // Ignore background load error
    } finally {
      setIsLoadingHistory(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (showHistory) {
      loadHistory();
    }
  }, [showHistory, loadHistory]);

  // Fill birth date from authenticated user's private profile (read-only; never mutates profile)
  const handleUseProfileBirthDate = async () => {
    if (!isAuthenticated) {
      setProfileBirthDateNote("Vui lòng đăng nhập để lấy ngày sinh từ hồ sơ cá nhân.");
      return;
    }
    setIsFetchingProfileDate(true);
    setProfileBirthDateNote(null);
    setCalcError(null);
    setVipReportError(null);
    try {
      const res = await fetchWithAuth("/api/v1/profile/me");
      if (res.ok) {
        const prof = await res.json();
        if (prof.birth_date) {
          setBirthDate(prof.birth_date);
          if (prof.full_name) setFullName(prof.full_name);
          setProfileBirthDateNote(
            `Đã điền ngày sinh (${prof.birth_date}) từ hồ sơ cá nhân. Bạn vẫn có thể sửa ô này để tính thử mà không ghi đè hồ sơ.`
          );
        } else {
          setProfileBirthDateNote(
            "Hồ sơ của bạn chưa có ngày sinh. Bạn có thể cập nhật tại trang Hồ sơ cá nhân hoặc nhập trực tiếp vào ô trên."
          );
        }
      } else {
        setProfileBirthDateNote("Không thể đọc ngày sinh từ hồ sơ lúc này.");
      }
    } catch {
      setProfileBirthDateNote("Lỗi kết nối khi lấy ngày sinh từ hồ sơ.");
    } finally {
      setIsFetchingProfileDate(false);
    }
  };

  // Client-side date validation before API call
  const validateDateInput = (val: string, setErr: (msg: string | null) => void): boolean => {
    if (!val || !/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      setErr("Vui lòng nhập ngày sinh hợp lệ theo định dạng YYYY-MM-DD (Ví dụ: 1996-08-15).");
      return false;
    }
    const [y, m, d] = val.split("-").map(Number);
    const dateObj = new Date(y, m - 1, d);
    if (dateObj.getFullYear() !== y || dateObj.getMonth() !== m - 1 || dateObj.getDate() !== d) {
      setErr("Ngày sinh không tồn tại trên lịch (Vui lòng kiểm tra lại ngày và tháng).");
      return false;
    }
    if (y < 1900) {
      setErr("Năm sinh phải từ năm 1900 trở đi.");
      return false;
    }
    if (val > todayStr) {
      setErr("Ngày sinh không được ở tương lai.");
      return false;
    }
    return true;
  };

  // Free calculation: Life Path Number
  const handleCalculate = async () => {
    setCalcError(null);
    setSavedSuccessMsg(null);
    setSavedErrorMsg(null);

    if (!validateDateInput(birthDate, setCalcError)) return;

    setIsCalculating(true);
    try {
      const res = await fetchWithAuth("/api/v1/numerology/calculate", {
        method: "POST",
        body: JSON.stringify({
          birth_date: birthDate,
          full_name: fullName.trim() || undefined,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setResult({
          birthDate: data.birth_date,
          fullName: data.full_name,
          lifePathNumber: data.life_path_number,
          calculationSteps: data.calculation_steps || [],
          lifePathMeaningVi: data.life_path_meaning_vi,
          strengthsVi: data.strengths_vi || [],
          growthAreasVi: data.growth_areas_vi || [],
          reflectionQuestionsVi: data.reflection_questions_vi || [],
          disclaimer: data.disclaimer,
        });
      } else {
        const err = await res.json().catch(() => ({}));
        setCalcError(err.detail || "Không thể tính toán thần số học. Vui lòng kiểm tra lại ngày sinh.");
      }
    } catch {
      setCalcError("Lỗi kết nối máy chủ khi tính toán thần số học.");
    } finally {
      setIsCalculating(false);
    }
  };

  // VIP Personal Report
  const handleGenerateVipReport = async () => {
    setVipReportError(null);
    if (!validateDateInput(birthDate, setVipReportError)) return;

    setIsLoadingVipReport(true);
    try {
      const res = await fetchWithAuth("/api/v1/numerology/vip-report", {
        method: "POST",
        body: JSON.stringify({
          birth_date: birthDate,
          full_name: fullName.trim() || undefined,
          analysis_year: analysisYear,
        }),
      });

      if (res.ok) {
        const data: NumerologyVipReport = await res.json();
        setVipReport(data);
      } else {
        const err = await res.json().catch(() => ({}));
        setVipReportError(err.detail || "Không thể tạo báo cáo cá nhân VIP.");
      }
    } catch {
      setVipReportError("Lỗi kết nối máy chủ khi tạo báo cáo VIP.");
    } finally {
      setIsLoadingVipReport(false);
    }
  };

  // Explicit Save to Backend
  const handleSaveResult = async () => {
    if (!result) return;
    if (!isAuthenticated) {
      setSavedErrorMsg("Vui lòng đăng nhập để lưu kết quả vào hồ sơ cá nhân.");
      return;
    }

    setIsSaving(true);
    setSavedSuccessMsg(null);
    setSavedErrorMsg(null);

    try {
      const res = await fetchWithAuth("/api/v1/numerology/save", {
        method: "POST",
        body: JSON.stringify({
          birth_date: result.birthDate,
          full_name: result.fullName || fullName.trim() || undefined,
          life_path_number: result.lifePathNumber,
          calculation_steps: result.calculationSteps || [],
          life_path_meaning_vi: result.lifePathMeaningVi,
          strengths_vi: result.strengthsVi,
          growth_areas_vi: result.growthAreasVi,
          reflection_questions_vi: result.reflectionQuestionsVi,
        }),
      });

      if (res.status === 201) {
        setSavedSuccessMsg("Đã lưu kết quả thần số học vào lịch sử cá nhân thành công!");
        loadHistory();
      } else {
        const err = await res.json().catch(() => ({}));
        setSavedErrorMsg(err.detail || "Không thể lưu kết quả.");
      }
    } catch {
      setSavedErrorMsg("Lỗi kết nối máy chủ khi lưu kết quả.");
    } finally {
      setIsSaving(false);
    }
  };

  const extended = useMemo(() => {
    if (!result) return null;
    return computeExtendedNumerology(
      result.birthDate,
      result.fullName || fullName,
      result.lifePathNumber,
      analysisYear
    );
  }, [result, fullName, analysisYear]);

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#302848] gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#49C8DC] text-xs font-semibold mb-1">
            <Compass className="w-4 h-4 text-[#49C8DC]" />
            <span>KHÁM PHÁ BẢN THÂN • TỰ KHÁM PHÁ QUA CÁC CON SỐ BIỂU TRƯNG</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF]">Thần Số Học & Con Số Đường Đời</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Khám phá những năng lượng biểu trưng qua ngày sinh của bạn như một nguồn cảm hứng suy ngẫm nội tâm.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {!isVip && (
            <Link
              href="/vip"
              className="px-3.5 py-2.5 rounded-xl bg-[#FFCB24]/15 border border-[#FFCB24]/40 text-xs font-bold text-[#FFCB24] hover:bg-[#FFCB24]/25 flex items-center gap-1.5"
            >
              <Crown className="w-4 h-4" />
              <span>Nâng cấp VIP</span>
            </Link>
          )}
          {isAuthenticated && (
            <button
              onClick={() => setShowHistory(!showHistory)}
              className="px-4 py-2.5 rounded-xl border border-[#302848] text-xs font-semibold text-[#F7F5FF] hover:border-[#49C8DC] transition-colors flex items-center gap-2"
            >
              <HistoryIcon className="w-4 h-4 text-[#49C8DC]" />
              <span>{showHistory ? "Đóng lịch sử" : "Lịch sử đã lưu"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mandatory Disclaimer */}
      <div className="p-4 rounded-2xl bg-[#49C8DC]/10 border border-[#49C8DC]/30 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#49C8DC] flex-shrink-0 mt-0.5" />
        <div className="text-xs text-[#A6A0BF] leading-relaxed">
          <p className="font-semibold text-[#49C8DC] mb-0.5">LƯU Ý ĐỊNH HƯỚNG TỰ KHÁM PHÁ:</p>
          Thần số học nằm trong mục <strong>Khám phá bản thân</strong>, được định vị là hoạt động tự khám phá mang
          tính <strong>biểu trưng, giải trí và tự suy ngẫm</strong>. Kết quả này{" "}
          <strong>hoàn toàn độc lập với điểm sàng lọc tâm lý</strong> và dữ liệu sức khỏe của nền tảng.
        </div>
      </div>

      {/* Form Input */}
      <div className="astra-card p-6 md:p-8 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#302848]">
          <p className="text-xs font-bold text-[#F7F5FF]">Nhập thông tin tính toán (Miễn phí & VIP)</p>
          {isAuthenticated && (
            <button
              type="button"
              onClick={handleUseProfileBirthDate}
              disabled={isFetchingProfileDate}
              className="px-3.5 py-1.5 rounded-lg bg-[#211B38] border border-[#49C8DC]/40 text-xs font-semibold text-[#49C8DC] hover:border-[#49C8DC] flex items-center gap-1.5 self-start sm:self-auto transition-colors disabled:opacity-50"
            >
              {isFetchingProfileDate ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <UserCheck className="w-3.5 h-3.5" />
              )}
              <span>Dùng ngày sinh trong hồ sơ</span>
            </button>
          )}
        </div>

        {profileBirthDateNote && (
          <div className="p-3 rounded-xl bg-[#49C8DC]/10 border border-[#49C8DC]/30 text-xs text-[#A6A0BF] flex items-center justify-between gap-2">
            <span>{profileBirthDateNote}</span>
            {profileBirthDateNote.includes("chưa có ngày sinh") && (
              <Link href="/profile" className="text-[#49C8DC] underline font-semibold flex-shrink-0">
                Cập nhật hồ sơ
              </Link>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">Họ và tên của bạn:</label>
            <div className="relative">
              <User className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nhập họ tên..."
                className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#49C8DC]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">
              Ngày tháng năm sinh (Dương lịch): <span className="text-[#FF4D8D]">*</span>
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="date"
                value={birthDate}
                max={todayStr}
                min="1900-01-01"
                onChange={(e) => {
                  setBirthDate(e.target.value);
                  setCalcError(null);
                  setVipReportError(null);
                }}
                className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#49C8DC]"
              />
            </div>
            <p className="text-[10px] text-[#716A8E] mt-1">
              Bạn có thể nhập ngày sinh bất kỳ để tính thử. Tính thử không làm thay đổi ngày sinh trong hồ sơ của bạn.
            </p>
          </div>
        </div>

        {calcError && (
          <div className="p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{calcError}</span>
          </div>
        )}

        <div className="pt-2">
          <button
            onClick={handleCalculate}
            disabled={isCalculating || !birthDate}
            className="w-full py-2.5 rounded-xl gradient-btn-primary text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isCalculating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#FFCB24]" />
                <span>Đang phân tích các chỉ số Thần số học...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[#FFCB24]" />
                <span>Khám phá Bản đồ Thần số học (Miễn phí)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Free Results Display */}
      {result && (
        <div className="astra-card p-6 md:p-8 space-y-6 animate-in fade-in duration-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#302848] gap-4">
            <div>
              <span className="text-[10px] text-[#49C8DC] font-semibold uppercase tracking-wider">
                HỒ SƠ TỰ KHÁM PHÁ • {result.fullName || "NGƯỜI DÙNG"} • NGÀY SINH: {result.birthDate}
              </span>
              <h2 className="text-lg font-bold text-[#F7F5FF] mt-0.5">Con Số Đường Đời Của Bạn</h2>
            </div>
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#6457E8] to-[#49C8DC] p-[1px] shadow-glow">
              <div className="w-full h-full bg-[#090813] rounded-2xl flex items-center justify-center text-3xl font-black text-[#FFCB24]">
                {result.lifePathNumber}
              </div>
            </div>
          </div>

          {result.calculationSteps && result.calculationSteps.length > 0 && (
            <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#49C8DC]">
                <ListOrdered className="w-4 h-4" />
                <span>Các bước tính toán chi tiết:</span>
              </div>
              <div className="space-y-1 pl-6 text-xs text-[#A6A0BF] font-mono">
                {result.calculationSteps.map((step, idx) => (
                  <p key={idx}>{step}</p>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-xs font-bold text-[#A6A0BF] uppercase tracking-wider">Ý nghĩa chủ đạo:</h4>
            <p className="text-xs text-[#F7F5FF] leading-relaxed bg-[#211B38]/60 p-4 rounded-xl border border-[#302848]">
              {result.lifePathMeaningVi}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-2">
              <h5 className="text-xs font-bold text-[#10B981]">Thế mạnh tiềm năng:</h5>
              <ul className="space-y-1 text-xs text-[#A6A0BF]">
                {result.strengthsVi.map((s, idx) => (
                  <li key={idx}>• {s}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-2">
              <h5 className="text-xs font-bold text-[#FFCB24]">Bài học phát triển:</h5>
              <ul className="space-y-1 text-xs text-[#A6A0BF]">
                {result.growthAreasVi.map((g, idx) => (
                  <li key={idx}>• {g}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* 4 Core Numerology Indices */}
          {extended && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Số Đường Đời", sub: "Số Chủ Đạo", val: extended.lifePath },
                  { label: "Số Vận Mệnh", sub: "Từ họ tên", val: extended.destiny ?? "—" },
                  { label: "Số Linh Hồn", sub: "Khát vọng nội tâm", val: extended.soulUrge ?? "—" },
                  { label: "Số Nhân Cách", sub: "Ấn tượng bên ngoài", val: extended.personality ?? "—" },
                ].map((idxItem) => (
                  <div
                    key={idxItem.label}
                    className={cn(
                      "rounded-2xl border p-4 text-center space-y-1",
                      isLight ? "bg-[#FAFCFA] border-[#DCE7E1]" : "bg-[#111B27] border-[#36515A]"
                    )}
                  >
                    <p className={cn("text-[11px] font-semibold", isLight ? "text-[#326F65]" : "text-[#75B8AC]")}>
                      {idxItem.label}
                    </p>
                    <p className="text-3xl font-black text-[var(--text-primary)]">{idxItem.val}</p>
                    <p className="text-[10px] text-[var(--text-secondary)]">{idxItem.sub}</p>
                  </div>
                ))}
              </div>

              {/* 3x3 Birth Chart (1..9) */}
              <div
                className={cn(
                  "rounded-2xl border p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center",
                  isLight ? "bg-[#FAFCFA] border-[#DCE7E1]" : "bg-[#111B27] border-[#36515A]"
                )}
              >
                <div className="md:col-span-5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--primary)]">
                    <Grid3X3 className="w-4 h-4" />
                    <span>Biểu đồ Ngày sinh (1 – 9)</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 max-w-[220px]">
                    {[3, 6, 9, 2, 5, 8, 1, 4, 7].map((digit) => {
                      const cnt = extended.birthChart.counts[digit] || 0;
                      const display = cnt > 0 ? String(digit).repeat(cnt) : "—";
                      return (
                        <div
                          key={digit}
                          className={cn(
                            "h-14 rounded-xl border flex flex-col items-center justify-center",
                            cnt > 0
                              ? isLight
                                ? "bg-[#DCEDE6] border-[#548F84]/40 text-[#28594F]"
                                : "bg-[#1E3634] border-[#75B8AC]/40 text-[#CBEAE2]"
                              : isLight
                              ? "bg-white border-[#DCE7E1] text-[#9EB0A8]"
                              : "bg-[#1A2933] border-[#36515A] text-[#5B727A]"
                          )}
                        >
                          <span className="text-sm font-extrabold tracking-wider">{display}</span>
                          <span className="text-[9px] opacity-75">Số {digit}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="md:col-span-7 space-y-2.5 text-xs">
                  <p className="font-semibold text-[var(--text-primary)]">
                    Các con số hiện diện:{" "}
                    <span className="text-[var(--primary)]">{extended.birthChart.present.join(", ") || "—"}</span>
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    Con số còn thiếu (bài học rèn luyện):{" "}
                    <strong className="text-[var(--text-primary)]">
                      {extended.birthChart.missing.join(", ") || "Không thiếu số nào"}
                    </strong>
                  </p>
                  {extended.birthChart.arrows.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {extended.birthChart.arrows.map((arrow, i) => (
                        <p key={i} className="text-[11px] text-[var(--text-secondary)]">
                          • {arrow}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 5 Main Thematic Exploration Tabs (Free + VIP Deep Dive) */}
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: "personality", label: "Tính cách & Nội tâm", icon: User },
                    { id: "career", label: "Sự nghiệp & Tài chính", icon: Briefcase },
                    { id: "relationships", label: "Mối quan hệ & Tương hợp", icon: Heart },
                    { id: "cycles", label: "Vận trình & Giai đoạn", icon: TrendingUp },
                    { id: "naming", label: "Tên gọi & Con số", icon: Hash },
                  ].map((t) => {
                    const Icon = t.icon;
                    const active = activeTopicTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTopicTab(t.id as any)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors",
                          active
                            ? isLight
                              ? "bg-[#326F65] border-[#326F65] text-white"
                              : "bg-[#75B8AC] border-[#75B8AC] text-[#111B27]"
                            : isLight
                            ? "bg-white border-[#DCE7E1] text-[#52645D] hover:bg-[#DCEDE6]"
                            : "bg-[#111B27] border-[#36515A] text-[#B5C8C5]"
                        )}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div
                  className={cn(
                    "rounded-2xl border p-5 space-y-3 text-xs leading-relaxed",
                    isLight ? "bg-[#FAFCFA] border-[#DCE7E1]" : "bg-[#111B27] border-[#36515A]"
                  )}
                >
                  {activeTopicTab === "personality" && (
                    <>
                      <p className="font-bold text-sm text-[var(--text-primary)]">
                        Tính cách & Nội tâm — {extended.themes.personalityInner.summary}
                      </p>
                      <p><strong>Xu hướng hành động:</strong> {extended.themes.personalityInner.actionStyle}</p>
                      <p><strong>Mong muốn sâu bên trong:</strong> {extended.themes.personalityInner.innerDesire}</p>
                      <p><strong>Cách thể hiện ra bên ngoài:</strong> {extended.themes.personalityInner.outerImpression}</p>
                    </>
                  )}

                  {activeTopicTab === "career" && (
                    <>
                      <p className="font-bold text-sm text-[var(--text-primary)]">Định hướng Sự nghiệp & Tài chính</p>
                      <div className="flex flex-wrap gap-1.5">
                        {extended.themes.careerFinance.industries.map((ind) => (
                          <span
                            key={ind}
                            className={cn(
                              "rounded-full px-2.5 py-1 text-[11px] font-medium",
                              isLight ? "bg-[#DCEDE6] text-[#28594F]" : "bg-[#1E3634] text-[#CBEAE2]"
                            )}
                          >
                            {ind}
                          </span>
                        ))}
                      </div>
                      <p><strong>Môi trường phù hợp:</strong> {extended.themes.careerFinance.workEnvironment}</p>
                      <p><strong>Quản lý tài chính:</strong> {extended.themes.careerFinance.financeStyle}</p>
                      {isVip ? (
                        <div className={cn("p-3 rounded-xl border", isLight ? "bg-[#EAF4FA] border-[#D5E7F2] text-[#244F68]" : "bg-[#1C3140] border-[#36515A] text-[#CBE4F5]")}>
                          <strong>Chiến lược phát triển chuyên sâu (VIP):</strong> {extended.themes.careerFinance.vipStrategy}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2 p-3 rounded-xl border border-amber-400/40 bg-amber-500/10">
                          <span className="flex items-center gap-1.5 text-[11px] font-medium">
                            <Lock className="w-3.5 h-3.5 shrink-0" /> Mở khóa Chiến lược bứt phá sự nghiệp chuyên sâu với gói VIP.
                          </span>
                          <Link href="/vip" className="text-[11px] font-bold underline shrink-0">Nâng cấp VIP</Link>
                        </div>
                      )}
                    </>
                  )}

                  {activeTopicTab === "relationships" && (
                    <>
                      <p className="font-bold text-sm text-[var(--text-primary)]">Mối quan hệ & Tương hợp</p>
                      <p><strong>Phong cách gắn kết:</strong> {extended.themes.relationships.loveStyle}</p>
                      <p>
                        <strong>Nhóm con số dễ hòa hợp:</strong>{" "}
                        <span className="font-bold text-[var(--primary)]">
                          Số {extended.themes.relationships.compatibleNumbers.join(", ")}
                        </span>
                      </p>
                      <p><strong>Gợi ý giao tiếp:</strong> {extended.themes.relationships.communicationTip}</p>
                      {isVip ? (
                        <div className={cn("p-3 rounded-xl border", isLight ? "bg-[#EAF4FA] border-[#D5E7F2] text-[#244F68]" : "bg-[#1C3140] border-[#36515A] text-[#CBE4F5]")}>
                          <strong>Phân tích tương hợp chuyên sâu (VIP):</strong> {extended.themes.relationships.vipPartnerInsight}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2 p-3 rounded-xl border border-amber-400/40 bg-amber-500/10">
                          <span className="flex items-center gap-1.5 text-[11px] font-medium">
                            <Lock className="w-3.5 h-3.5 shrink-0" /> Mở khóa Phân tích tương hợp sâu cho tình yêu & đối tác với gói VIP.
                          </span>
                          <Link href="/vip" className="text-[11px] font-bold underline shrink-0">Nâng cấp VIP</Link>
                        </div>
                      )}
                    </>
                  )}

                  {activeTopicTab === "cycles" && (
                    <>
                      <p className="font-bold text-sm text-[var(--text-primary)]">
                        Vận trình & Giai đoạn cuộc đời • Năm cá nhân {analysisYear}: Số {extended.personalYear}
                      </p>
                      <p>{extended.themes.lifeCycles.personalYearMeaning}</p>
                      <p className="text-[var(--text-secondary)]">{extended.themes.lifeCycles.cycleAdvice}</p>
                      {isVip ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                          {extended.pinnacles.map((p) => (
                            <div
                              key={p.stage}
                              className={cn(
                                "rounded-xl border p-3",
                                isLight ? "bg-white border-[#DCE7E1]" : "bg-[#1A2933] border-[#36515A]"
                              )}
                            >
                              <div className="flex items-center justify-between font-bold">
                                <span>Đỉnh cao {p.stage} ({p.ageRange})</span>
                                <span className="text-[var(--primary)]">Số {p.number}</span>
                              </div>
                              <p className="text-[11px] text-[var(--text-secondary)] mt-1">{p.theme}</p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2 p-3 rounded-xl border border-amber-400/40 bg-amber-500/10">
                          <span className="flex items-center gap-1.5 text-[11px] font-medium">
                            <Lock className="w-3.5 h-3.5 shrink-0" /> Mở khóa 4 Đỉnh cao & Giai đoạn chuyển dịch cuộc đời với gói VIP.
                          </span>
                          <Link href="/vip" className="text-[11px] font-bold underline shrink-0">Nâng cấp VIP</Link>
                        </div>
                      )}
                    </>
                  )}

                  {activeTopicTab === "naming" && (
                    <>
                      <p className="font-bold text-sm text-[var(--text-primary)]">Tên gọi & Con số xung quanh</p>
                      <p>{extended.themes.nameAndNumbers.nameEnergy}</p>
                      <p>
                        <strong>Nhóm con số hài hòa tham khảo:</strong>{" "}
                        <span className="font-bold text-[var(--primary)]">
                          {extended.themes.nameAndNumbers.harmoniousNumbers.join(", ")}
                        </span>
                      </p>
                      {isVip ? (
                        <div className={cn("p-3 rounded-xl border", isLight ? "bg-[#EAF4FA] border-[#D5E7F2] text-[#244F68]" : "bg-[#1C3140] border-[#36515A] text-[#CBE4F5]")}>
                          <strong>Gợi ý đặt tên & con số ứng dụng (VIP):</strong> {extended.themes.nameAndNumbers.vipNamingTip}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2 p-3 rounded-xl border border-amber-400/40 bg-amber-500/10">
                          <span className="flex items-center gap-1.5 text-[11px] font-medium">
                            <Lock className="w-3.5 h-3.5 shrink-0" /> Mở khóa Gợi ý chọn tên dự án, thương hiệu & con số hài hòa với gói VIP.
                          </span>
                          <Link href="/vip" className="text-[11px] font-bold underline shrink-0">Nâng cấp VIP</Link>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {result.reflectionQuestionsVi && result.reflectionQuestionsVi.length > 0 && (
            <div className="p-4 rounded-xl bg-[#211B38] border border-[#6457E8]/40 space-y-2">
              <h5 className="text-xs font-bold text-[#49C8DC]">Câu hỏi gợi mở suy ngẫm:</h5>
              <p className="text-xs text-[#F7F5FF] italic">"{result.reflectionQuestionsVi[0]}"</p>
            </div>
          )}

          <div className="pt-2 border-t border-[#302848] space-y-3">
            {savedSuccessMsg && (
              <div className="p-3 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 text-xs text-[#10B981] flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span>{savedSuccessMsg}</span>
              </div>
            )}

            {savedErrorMsg && (
              <div className="p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center justify-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{savedErrorMsg}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-[11px] text-[#716A8E]">
                * Chỉ lưu ngày sinh vào lịch sử nếu bạn chủ động bấm nút lưu bên phải.
              </p>
              <button
                onClick={handleSaveResult}
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl gradient-btn-gold text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang lưu dữ liệu...</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Lưu kết quả vào lịch sử</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <p className="text-[10px] text-[#716A8E] text-center italic">{result.disclaimer}</p>
        </div>
      )}

      {/* VIP Personal Report Section */}
      <div className="astra-card p-6 md:p-8 border-[#FFCB24]/40 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#302848]">
          <div>
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#FFCB24]" />
              <h2 className="text-lg font-extrabold text-[#F7F5FF]">Báo cáo cá nhân · VIP</h2>
              <span className="text-[10px] px-2 py-0.5 rounded bg-[#FFCB24] text-black font-extrabold">VIP</span>
            </div>
            <p className="text-xs text-[#A6A0BF] mt-1">
              Phân tích đầy đủ Số Đường đời, Số Ngày sinh, Năm cá nhân kèm công thức tính chi tiết và phần tổng hợp.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-[#A6A0BF]">Năm đang xét:</label>
            <select
              value={analysisYear}
              onChange={(e) => setAnalysisYear(Number(e.target.value))}
              className="bg-[#090813] border border-[#302848] rounded-lg px-2.5 py-1.5 text-xs text-[#FFCB24] font-bold focus:outline-none focus:border-[#FFCB24]"
            >
              {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
                <option key={yr} value={yr}>
                  Năm {yr}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!isVip ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 opacity-80">
              {[
                { title: "Số Ngày Sinh", desc: "Tố chất tự nhiên & phong cách ứng xử hàng ngày" },
                { title: `Năm Cá Nhân ${analysisYear}`, desc: "Chủ đề trọng tâm & nhịp năng lượng năm đang xét" },
                { title: "Tổng Hợp Cá Nhân", desc: "Kết nối 3 chỉ số + câu hỏi tự suy ngẫm chuyên sâu" },
              ].map((card, i) => (
                <div key={i} className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#F7F5FF]">{card.title}</span>
                    <Lock className="w-3.5 h-3.5 text-[#FFCB24]" />
                  </div>
                  <p className="text-[11px] text-[#716A8E]">{card.desc}</p>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-xl bg-[#211B38]/70 border border-[#FFCB24]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#A6A0BF]">
                Nâng cấp tài khoản VIP để mở khóa toàn bộ <strong className="text-[#F7F5FF]">Báo cáo cá nhân · VIP</strong>{" "}
                cho năm {analysisYear}.
              </p>
              <Link
                href="/vip"
                className="px-5 py-2.5 rounded-xl gradient-btn-gold text-xs font-bold flex items-center justify-center gap-2 shadow-glow-gold flex-shrink-0"
              >
                <Crown className="w-4 h-4" />
                <span>Nâng cấp VIP</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {vipReportError && (
              <div className="p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{vipReportError}</span>
              </div>
            )}

            <button
              onClick={handleGenerateVipReport}
              disabled={isLoadingVipReport || !birthDate}
              className="w-full py-3 rounded-xl gradient-btn-gold text-xs font-bold flex items-center justify-center gap-2 shadow-glow-gold disabled:opacity-50"
            >
              {isLoadingVipReport ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang tạo Báo cáo cá nhân VIP...</span>
                </>
              ) : (
                <>
                  <Crown className="w-4 h-4" />
                  <span>Tạo Báo cáo cá nhân · VIP (Năm {analysisYear})</span>
                </>
              )}
            </button>

            {vipReport && (
              <div className="space-y-5 pt-2 animate-in fade-in duration-300">
                {/* Summary header strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl bg-[#090813] border border-[#6457E8]/40 text-center space-y-1">
                    <p className="text-[10px] text-[#A6A0BF] uppercase font-semibold">Con số Đường đời</p>
                    <p className="text-3xl font-black text-[#FFCB24]">{vipReport.life_path_number}</p>
                    <p className="text-[10px] text-[#716A8E]">Ngày sinh: {vipReport.birth_date}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#090813] border border-[#49C8DC]/40 text-center space-y-1">
                    <p className="text-[10px] text-[#A6A0BF] uppercase font-semibold">Số Ngày sinh</p>
                    <p className="text-3xl font-black text-[#49C8DC]">{vipReport.birth_day_number}</p>
                    <p className="text-[10px] text-[#716A8E]">Tố chất bẩm sinh</p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#090813] border border-[#FFCB24]/40 text-center space-y-1">
                    <p className="text-[10px] text-[#A6A0BF] uppercase font-semibold">
                      Năm cá nhân ({vipReport.analysis_year})
                    </p>
                    <p className="text-3xl font-black text-[#10B981]">{vipReport.personal_year_number}</p>
                    <p className="text-[10px] text-[#716A8E]">Năm đang xét: {vipReport.analysis_year}</p>
                  </div>
                </div>

                {/* Detailed sections */}
                <div className="space-y-4">
                  {/* Birth Day Number */}
                  <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-2">
                    <h4 className="text-xs font-bold text-[#49C8DC]">
                      1. Diễn giải Số Ngày sinh ({vipReport.birth_day_number})
                    </h4>
                    <p className="text-xs text-[#F7F5FF] leading-relaxed">{vipReport.birth_day_meaning_vi}</p>
                    <div className="pt-2 border-t border-[#302848] text-[11px] text-[#A6A0BF] font-mono space-y-0.5">
                      {vipReport.birth_day_steps.map((s, idx) => (
                        <p key={idx}>• {s}</p>
                      ))}
                    </div>
                  </div>

                  {/* Personal Year Number */}
                  <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-2">
                    <h4 className="text-xs font-bold text-[#10B981]">
                      2. Diễn giải Năm cá nhân {vipReport.analysis_year} (Số {vipReport.personal_year_number})
                    </h4>
                    <p className="text-xs text-[#F7F5FF] leading-relaxed">{vipReport.personal_year_meaning_vi}</p>
                    <div className="pt-2 border-t border-[#302848] text-[11px] text-[#A6A0BF] font-mono space-y-0.5">
                      {vipReport.personal_year_steps.map((s, idx) => (
                        <p key={idx}>• {s}</p>
                      ))}
                    </div>
                  </div>

                  {/* Life Path Recap */}
                  <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-2">
                    <h4 className="text-xs font-bold text-[#FFCB24]">
                      3. Nền tảng Con số Đường đời ({vipReport.life_path_number})
                    </h4>
                    <p className="text-xs text-[#F7F5FF] leading-relaxed">{vipReport.life_path_meaning_vi}</p>
                    <div className="pt-2 border-t border-[#302848] text-[11px] text-[#A6A0BF] font-mono space-y-0.5">
                      {vipReport.life_path_steps.map((s, idx) => (
                        <p key={idx}>• {s}</p>
                      ))}
                    </div>
                  </div>

                  {/* Synthesis */}
                  <div className="p-5 rounded-xl bg-gradient-to-br from-[#211B38] to-[#090813] border border-[#FFCB24]/40 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#FFCB24] uppercase">
                      <Sparkles className="w-4 h-4" />
                      <span>Tổng hợp báo cáo cá nhân ({vipReport.analysis_year})</span>
                    </div>
                    <p className="text-xs text-[#F7F5FF] leading-relaxed">
                      {vipReport.synthesis_vi || vipReport.advanced_interpretation}
                    </p>
                  </div>

                  {/* Deep Reflection Questions */}
                  <div className="p-4 rounded-xl bg-[#211B38]/60 border border-[#6457E8]/40 space-y-2">
                    <h5 className="text-xs font-bold text-[#49C8DC]">Câu hỏi tự suy ngẫm dành cho bạn:</h5>
                    <ul className="space-y-1.5 text-xs text-[#F7F5FF]">
                      {vipReport.reflection_questions_vi.map((q, idx) => (
                        <li key={idx} className="italic">
                          • "{q}"
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <p className="text-[10px] text-[#716A8E] text-center italic">{vipReport.disclaimer}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* History Modal / Drawer */}
      {showHistory && (
        <div className="astra-card p-6 space-y-4 border-[#49C8DC]/40 animate-in fade-in duration-300">
          <div className="flex items-center justify-between pb-3 border-b border-[#302848]">
            <div className="flex items-center gap-2">
              <HistoryIcon className="w-4 h-4 text-[#49C8DC]" />
              <h3 className="text-sm font-bold text-[#F7F5FF]">Lịch sử tính toán thần số học đã lưu</h3>
            </div>
            <button onClick={() => setShowHistory(false)} className="text-xs text-[#A6A0BF] hover:text-[#F7F5FF]">
              Đóng
            </button>
          </div>

          {isLoadingHistory ? (
            <div className="text-center py-6">
              <Loader2 className="w-6 h-6 text-[#49C8DC] animate-spin mx-auto" />
              <p className="text-xs text-[#A6A0BF] mt-2">Đang tải lịch sử...</p>
            </div>
          ) : historyList.length === 0 ? (
            <p className="text-xs text-[#716A8E] italic text-center py-4">
              Bạn chưa có bản ghi thần số học nào được lưu. Hãy tính toán và nhấn "Lưu kết quả" nếu muốn ghi nhớ.
            </p>
          ) : (
            <div className="space-y-3">
              {historyList.map((item) => (
                <div key={item.id} className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#FFCB24]">Con số Đường đời: {item.lifePathNumber}</span>
                    <span className="text-[10px] text-[#716A8E]">
                      {item.createdAt ? formatDateVi(item.createdAt) : ""}
                    </span>
                  </div>

                  <p className="text-xs text-[#A6A0BF]">
                    Ngày sinh: <strong>{item.birthDate}</strong> • Họ tên: {item.fullName || "Người dùng"}
                  </p>

                  <p className="text-xs text-[#F7F5FF] leading-relaxed line-clamp-2">{item.lifePathMeaningVi}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
