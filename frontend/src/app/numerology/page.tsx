"use client";

import React, { useState, useEffect, useCallback } from "react";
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
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";
import { NumerologyResult } from "@/types";
import { formatDateVi } from "@/lib/utils";

export default function NumerologyPage() {
  const { user, isAuthenticated } = useAuth();

  const [birthDate, setBirthDate] = useState("1996-08-15");
  const [fullName, setFullName] = useState(user?.fullName || "Nguyễn Minh Khang");
  const [result, setResult] = useState<NumerologyResult | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [calcError, setCalcError] = useState<string | null>(null);

  // Save states
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccessMsg, setSavedSuccessMsg] = useState<string | null>(null);
  const [savedErrorMsg, setSavedErrorMsg] = useState<string | null>(null);

  // History state
  const [historyList, setHistoryList] = useState<NumerologyResult[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // Load history from Atlas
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

  // Client-side date validation before API call
  const validateDateInput = (val: string): boolean => {
    if (!val || !/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      setCalcError("Vui lòng nhập ngày sinh hợp lệ theo định dạng YYYY-MM-DD (Ví dụ: 1996-08-15).");
      return false;
    }
    const [y, m, d] = val.split("-").map(Number);
    const dateObj = new Date(y, m - 1, d);
    if (dateObj.getFullYear() !== y || dateObj.getMonth() !== m - 1 || dateObj.getDate() !== d) {
      setCalcError("Ngày sinh không tồn tại trên lịch (Vui lòng kiểm tra lại ngày và tháng).");
      return false;
    }
    const currentYear = new Date().getFullYear();
    if (y < 1900 || y > currentYear) {
      setCalcError(`Năm sinh phải nằm trong khoảng từ 1900 đến ${currentYear}.`);
      return false;
    }
    return true;
  };

  // Calculate Life Path via FastAPI
  const handleCalculate = async () => {
    setCalcError(null);
    setSavedSuccessMsg(null);
    setSavedErrorMsg(null);

    if (!validateDateInput(birthDate)) return;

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

  // Explicit Save to Atlas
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
        setSavedSuccessMsg("Đã lưu kết quả thần số học vào hồ sơ cá nhân thành công!");
        loadHistory();
      } else {
        const err = await res.json().catch(() => ({}));
        setSavedErrorMsg(err.detail || "Không thể lưu kết quả.");
      }
    } catch {
      setSavedErrorMsg("Lỗi kết nối máy chủ khi lưu hồ sơ.");
    } finally {
      setIsSaving(false);
    }
  };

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

        {isAuthenticated && (
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="px-4 py-2.5 rounded-xl border border-[#302848] text-xs font-semibold text-[#F7F5FF] hover:border-[#49C8DC] transition-colors flex items-center gap-2 self-start sm:self-auto"
          >
            <HistoryIcon className="w-4 h-4 text-[#49C8DC]" />
            <span>{showHistory ? "Đóng lịch sử" : "Lịch sử đã lưu"}</span>
          </button>
        )}
      </div>

      {/* Mandatory Disclaimer */}
      <div className="p-4 rounded-2xl bg-[#49C8DC]/10 border border-[#49C8DC]/30 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#49C8DC] flex-shrink-0 mt-0.5" />
        <div className="text-xs text-[#A6A0BF] leading-relaxed">
          <p className="font-semibold text-[#49C8DC] mb-0.5">LƯU Ý ĐỊNH HƯỚNG TỰ KHÁM PHÁ:</p>
          Thần số học nằm trong mục <strong>Khám phá bản thân</strong>, được định vị nghiêm túc là hoạt động tự khám phá mang tính <strong>biểu trưng và giải trí</strong>. Kết quả này <strong>hoàn toàn độc lập với hệ thống sàng lọc y tế</strong> và dữ liệu phân tích cảm xúc của nền tảng.
        </div>
      </div>

      {/* Form Input */}
      <div className="astra-card p-6 md:p-8 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">
              Họ và tên của bạn:
            </label>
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
                onChange={(e) => {
                  setBirthDate(e.target.value);
                  setCalcError(null);
                }}
                className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#49C8DC]"
              />
            </div>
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
                <span>Đang tính toán qua FastAPI...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[#FFCB24]" />
                <span>Tính toán Con số Đường đời (Life Path Number)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Results Display */}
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

          {/* Calculation Steps Display */}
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

          {/* Meaning */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-[#A6A0BF] uppercase tracking-wider">Ý nghĩa chủ đạo:</h4>
            <p className="text-xs text-[#F7F5FF] leading-relaxed bg-[#211B38]/60 p-4 rounded-xl border border-[#302848]">
              {result.lifePathMeaningVi}
            </p>
          </div>

          {/* Strengths & Growth Areas */}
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

          {/* Reflection Prompts */}
          {result.reflectionQuestionsVi && result.reflectionQuestionsVi.length > 0 && (
            <div className="p-4 rounded-xl bg-[#211B38] border border-[#6457E8]/40 space-y-2">
              <h5 className="text-xs font-bold text-[#49C8DC]">Câu hỏi gợi mở suy ngẫm:</h5>
              <p className="text-xs text-[#F7F5FF] italic">
                "{result.reflectionQuestionsVi[0]}"
              </p>
            </div>
          )}

          {/* Save Result Section */}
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
                * Chỉ lưu ngày sinh vào cơ sở dữ liệu nếu bạn chủ động bấm nút lưu bên phải.
              </p>
              <button
                onClick={handleSaveResult}
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl gradient-btn-gold text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang lưu lên Atlas...</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Lưu kết quả vào hồ sơ</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <p className="text-[10px] text-[#716A8E] text-center italic">
            {result.disclaimer}
          </p>
        </div>
      )}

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
              <p className="text-xs text-[#A6A0BF] mt-2">Đang tải lịch sử từ Atlas...</p>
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
                    <span className="font-bold text-[#FFCB24]">
                      Con số Đường đời: {item.lifePathNumber}
                    </span>
                    <span className="text-[10px] text-[#716A8E]">
                      {item.createdAt ? formatDateVi(item.createdAt) : ""}
                    </span>
                  </div>

                  <p className="text-xs text-[#A6A0BF]">
                    Ngày sinh: <strong>{item.birthDate}</strong> • Họ tên: {item.fullName || "Người dùng"}
                  </p>

                  <p className="text-xs text-[#F7F5FF] leading-relaxed line-clamp-2">
                    {item.lifePathMeaningVi}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
