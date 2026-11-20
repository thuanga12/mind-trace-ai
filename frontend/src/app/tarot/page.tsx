"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Sparkles,
  Eye,
  RefreshCw,
  AlertCircle,
  Layers,
  Bookmark,
  CheckCircle2,
  Clock,
  History as HistoryIcon,
  HelpCircle,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";
import { formatDateVi } from "@/lib/utils";

interface DrawnCardItem {
  id: number;
  nameEn: string;
  nameVi: string;
  element: string;
  keywords: string[];
  meaningUpright: string;
  reflectionPrompt: string;
  imageUrl: string;
  position: string;
}

interface SavedTarotReading {
  id: string;
  reading_type: string;
  question?: string;
  cards: any[];
  reflection_guidance: string;
  created_at: string;
}

export default function TarotPage() {
  const { user, isAuthenticated } = useAuth();

  const [mode, setMode] = useState<"daily" | "single" | "three">("single");
  const [userQuestion, setUserQuestion] = useState("");
  const [drawnCards, setDrawnCards] = useState<DrawnCardItem[]>([]);
  const [reflectionGuidance, setReflectionGuidance] = useState<string>("");
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawError, setDrawError] = useState<string | null>(null);

  // Save state
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccessMsg, setSavedSuccessMsg] = useState<string | null>(null);
  const [savedErrorMsg, setSavedErrorMsg] = useState<string | null>(null);

  // History state
  const [historyList, setHistoryList] = useState<SavedTarotReading[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // Load history from MongoDB Atlas
  const loadHistory = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsLoadingHistory(true);
    try {
      const res = await fetchWithAuth("/api/v1/tarot/history");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setHistoryList(data);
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

  // Handle Draw Cards via FastAPI
  const handleDrawCards = async () => {
    setIsDrawing(true);
    setDrawError(null);
    setSavedSuccessMsg(null);
    setSavedErrorMsg(null);

    try {
      const res = await fetchWithAuth("/api/v1/tarot/reading", {
        method: "POST",
        body: JSON.stringify({
          reading_type: mode,
          question: userQuestion.trim() || undefined,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const mappedCards: DrawnCardItem[] = (data.cards || []).map((c: any) => ({
          id: c.id,
          nameEn: c.name_en || c.nameEn,
          nameVi: c.name_vi || c.nameVi,
          element: c.element || "Không khí",
          keywords: c.keywords || [],
          meaningUpright: c.meaning_upright || c.meaningUpright || "",
          reflectionPrompt: c.reflection_prompt || c.reflectionPrompt || "",
          imageUrl: c.image_url || c.imageUrl || "https://images.unsplash.com/photo-1633511090164-b43840ea1607?w=300&auto=format&fit=crop&q=80",
          position: c.position || "Góc nhìn phản chiếu",
        }));

        setDrawnCards(mappedCards);
        setReflectionGuidance(data.reflection_guidance || "");
      } else {
        const err = await res.json().catch(() => ({}));
        setDrawError(err.detail || "Không thể thực hiện trải bài. Vui lòng thử lại.");
      }
    } catch {
      setDrawError("Lỗi kết nối máy chủ khi rút bài Tarot.");
    } finally {
      setIsDrawing(false);
    }
  };

  // Handle Save to Atlas
  const handleSaveReading = async () => {
    if (drawnCards.length === 0) return;
    if (!isAuthenticated) {
      setSavedErrorMsg("Vui lòng đăng nhập để lưu kết quả vào lịch sử chiêm nghiệm cá nhân.");
      return;
    }

    setIsSaving(true);
    setSavedSuccessMsg(null);
    setSavedErrorMsg(null);

    const cardsPayload = drawnCards.map((c) => ({
      id: c.id,
      name_en: c.nameEn,
      name_vi: c.nameVi,
      element: c.element,
      keywords: c.keywords,
      meaning_upright: c.meaningUpright,
      reflection_prompt: c.reflectionPrompt,
      image_url: c.imageUrl,
      position: c.position,
    }));

    try {
      const res = await fetchWithAuth("/api/v1/tarot/history", {
        method: "POST",
        body: JSON.stringify({
          reading_type: mode,
          question: userQuestion.trim() || undefined,
          cards: cardsPayload,
          reflection_guidance: reflectionGuidance,
        }),
      });

      if (res.status === 201) {
        setSavedSuccessMsg("Đã lưu trải bài vào lịch sử chiêm nghiệm cá nhân thành công!");
        loadHistory();
      } else {
        const err = await res.json().catch(() => ({}));
        setSavedErrorMsg(err.detail || "Không thể lưu trải bài vào lịch sử.");
      }
    } catch {
      setSavedErrorMsg("Lỗi kết nối máy chủ khi lưu kết quả.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#302848] gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#FFCB24] text-xs font-semibold mb-1">
            <Sparkles className="w-4 h-4 text-[#FFCB24]" />
            <span>KHÁM PHÁ BẢN THÂN • CHIÊM NGHIỆM TÂM TRÍ & TRỰC GIÁC NỘI TÂM</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF]">Tarot Tự Khám Phá</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Sử dụng biểu tượng của các lá bài Tarot như một công cụ gợi mở suy ngẫm, khám phá cảm xúc và góc nhìn cá nhân.
          </p>
        </div>

        {isAuthenticated && (
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="px-4 py-2.5 rounded-xl border border-[#302848] text-xs font-semibold text-[#F7F5FF] hover:border-[#FFCB24] transition-colors flex items-center gap-2 self-start sm:self-auto"
          >
            <HistoryIcon className="w-4 h-4 text-[#FFCB24]" />
            <span>{showHistory ? "Đóng lịch sử" : "Lịch sử rút bài"}</span>
          </button>
        )}
      </div>

      {/* Mandatory Framing Disclaimer */}
      <div className="p-4 rounded-2xl bg-[#FFCB24]/10 border border-[#FFCB24]/30 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#FFCB24] flex-shrink-0 mt-0.5" />
        <div className="text-xs text-[#A6A0BF] leading-relaxed">
          <p className="font-semibold text-[#FFCB24] mb-0.5">QUY ƯỚC & GIỚI HẠN CHIÊM NGHIỆM:</p>
          Tarot nằm trong mục <strong>Khám phá bản thân</strong>, được diễn giải hoàn toàn theo hướng <strong>giải trí và gợi mở tự suy ngẫm</strong>. Kết quả rút bài <strong>tuyệt đối độc lập với điểm sàng lọc lâm sàng</strong> (PHQ-9/GAD-7) và dữ liệu phân tích cảm xúc AI.
        </div>
      </div>

      {/* Mode Selector */}
      <div className="astra-card p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { id: "daily", label: "Lá bài trong ngày", desc: "1 lá truyền cảm hứng mỗi sáng" },
            { id: "single", label: "Trải bài 1 lá", desc: "Góc nhìn phản chiếu 1 câu hỏi cụ thể" },
            { id: "three", label: "Trải bài 3 lá", desc: "Quá khứ • Hiện tại • Lời gợi mở (3 lá khác nhau)" },
          ].map((m) => {
            const isSelected = mode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => {
                  setMode(m.id as any);
                  setDrawnCards([]);
                  setSavedSuccessMsg(null);
                  setSavedErrorMsg(null);
                }}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  isSelected
                    ? "bg-[#211B38] border-[#FFCB24] shadow-[0_0_15px_rgba(255,203,36,0.25)]"
                    : "bg-[#090813] border-[#302848] text-[#A6A0BF] hover:bg-[#171329]"
                }`}
              >
                <p className="text-xs font-bold text-[#F7F5FF] mb-0.5">{m.label}</p>
                <p className="text-[10px] text-[#716A8E]">{m.desc}</p>
              </button>
            );
          })}
        </div>

        {mode !== "daily" && (
          <div>
            <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">
              Câu hỏi hoặc chủ đề bạn đang muốn suy ngẫm (Tùy chọn):
            </label>
            <input
              type="text"
              value={userQuestion}
              onChange={(e) => setUserQuestion(e.target.value)}
              placeholder="Ví dụ: Tôi nên tiếp cận áp lực công việc hiện tại với tâm thế nào?..."
              className="w-full bg-[#090813] border border-[#302848] rounded-xl px-4 py-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#FFCB24]"
            />
          </div>
        )}

        {drawError && (
          <div className="p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{drawError}</span>
          </div>
        )}

        <div className="flex justify-center pt-2">
          <button
            onClick={handleDrawCards}
            disabled={isDrawing}
            className="px-8 py-3 rounded-xl gradient-btn-gold text-xs font-bold flex items-center gap-2 shadow-glow-gold disabled:opacity-50"
          >
            {isDrawing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Đang kết nối năng lượng & trải bài...</span>
              </>
            ) : (
              <>
                <Eye className="w-4 h-4" />
                <span>Bắt đầu rút bài qua FastAPI</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Cards Display Grid */}
      {drawnCards.length > 0 && (
        <div className="space-y-6 animate-in fade-in duration-500">
          <div
            className={`grid gap-6 ${
              drawnCards.length === 3 ? "grid-cols-1 md:grid-cols-3" : "grid-cols-1 max-w-md mx-auto"
            }`}
          >
            {drawnCards.map((item, idx) => (
              <div key={idx} className="astra-card p-5 flex flex-col items-center text-center space-y-4">
                <span className="text-[11px] font-bold text-[#FFCB24] uppercase tracking-wider">
                  {item.position}
                </span>

                {/* Card visual */}
                <div className="w-44 h-64 rounded-2xl overflow-hidden border-2 border-[#FFCB24]/50 shadow-[0_0_25px_rgba(255,203,36,0.25)] relative group">
                  <img
                    src={item.imageUrl}
                    alt={item.nameVi}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-3">
                    <span className="text-xs font-bold text-[#F7F5FF]">{item.nameEn}</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-[#F7F5FF]">{item.nameVi}</h3>
                  <p className="text-[10px] text-[#49C8DC] mt-0.5">Nguyên tố: {item.element}</p>
                </div>

                {/* Keywords */}
                <div className="flex flex-wrap justify-center gap-1">
                  {item.keywords.map((kw, i) => (
                    <span
                      key={i}
                      className="text-[9px] px-2 py-0.5 rounded-md bg-[#211B38] text-[#A6A0BF] border border-[#302848]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>

                {/* Interpretation */}
                <div className="text-left w-full space-y-2 bg-[#090813] p-3.5 rounded-xl border border-[#302848]">
                  <p className="text-[11px] text-[#F7F5FF] leading-relaxed">
                    <strong>Thông điệp:</strong> {item.meaningUpright}
                  </p>
                  <div className="pt-2 border-t border-[#302848] text-[11px] text-[#FFCB24] leading-relaxed">
                    💡 <strong>Câu hỏi gợi mở:</strong> "{item.reflectionPrompt}"
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Reflection summary & Save Button */}
          <div className="astra-card p-6 space-y-4">
            <p className="text-xs text-[#A6A0BF] leading-relaxed text-center">
              {reflectionGuidance ||
                "Bạn có thể dùng thông điệp của lá bài như một lời gợi mở để suy nghĩ về cảm xúc và lựa chọn của mình."}
            </p>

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

            <div className="flex justify-center pt-1">
              <button
                onClick={handleSaveReading}
                disabled={isSaving}
                className="px-6 py-2.5 rounded-xl gradient-btn-primary text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang lưu lên MongoDB Atlas...</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-4 h-4" />
                    <span>Lưu trải bài vào lịch sử chiêm nghiệm</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* History Modal / Drawer */}
      {showHistory && (
        <div className="astra-card p-6 space-y-4 border-[#FFCB24]/40 animate-in fade-in duration-300">
          <div className="flex items-center justify-between pb-3 border-b border-[#302848]">
            <div className="flex items-center gap-2">
              <HistoryIcon className="w-4 h-4 text-[#FFCB24]" />
              <h3 className="text-sm font-bold text-[#F7F5FF]">Lịch sử chiêm nghiệm Tarot đã lưu</h3>
            </div>
            <button onClick={() => setShowHistory(false)} className="text-xs text-[#A6A0BF] hover:text-[#F7F5FF]">
              Đóng
            </button>
          </div>

          {isLoadingHistory ? (
            <div className="text-center py-6">
              <Loader2 className="w-6 h-6 text-[#FFCB24] animate-spin mx-auto" />
              <p className="text-xs text-[#A6A0BF] mt-2">Đang tải lịch sử từ Atlas...</p>
            </div>
          ) : historyList.length === 0 ? (
            <p className="text-xs text-[#716A8E] italic text-center py-4">
              Bạn chưa có bản ghi Tarot nào được lưu. Hãy rút bài và nhấn "Lưu trải bài" để ghi nhớ.
            </p>
          ) : (
            <div className="space-y-3">
              {historyList.map((item) => (
                <div key={item.id} className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#FFCB24] uppercase">
                      {item.reading_type === "three" ? "Trải bài 3 lá" : item.reading_type === "daily" ? "Lá bài ngày" : "Trải bài 1 lá"}
                    </span>
                    <span className="text-[10px] text-[#716A8E]">{formatDateVi(item.created_at)}</span>
                  </div>

                  {item.question && (
                    <p className="text-xs text-[#A6A0BF] italic">
                      "Câu hỏi: {item.question}"
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {(item.cards || []).map((c: any, i: number) => (
                      <span key={i} className="text-[11px] px-2.5 py-1 rounded-lg bg-[#211B38] text-[#F7F5FF] border border-[#302848]">
                        {c.name_vi || c.nameVi} ({c.position})
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
