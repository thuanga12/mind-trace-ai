"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Sparkles,
  Eye,
  RefreshCw,
  AlertCircle,
  Bookmark,
  CheckCircle2,
  History as HistoryIcon,
  Loader2,
  Crown,
  Lock,
  Heart,
  Briefcase,
  TrendingUp,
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
  positionMeaning?: string;
}

interface SavedTarotReading {
  id: string;
  reading_type: string;
  question?: string;
  topic?: string;
  topic_label_vi?: string;
  cards: any[];
  synthesis?: string;
  reflection_guidance: string;
  is_premium?: boolean;
  created_at: string;
}

const VIP_TOPICS = [
  { id: "love", label: "Tình cảm", desc: "Kết nối, cảm xúc & ranh giới mối quan hệ", icon: Heart },
  { id: "career", label: "Công việc", desc: "Định hướng sự nghiệp, áp lực & bước đi mới", icon: Briefcase },
  { id: "growth", label: "Phát triển bản thân", desc: "Nội tâm, thói quen & hành trình trưởng thành", icon: TrendingUp },
] as const;

const VIP_PREVIEW_POSITIONS = [
  "1. Tình huống & Năng lượng hiện tại",
  "2. Thách thức hoặc rào cản ẩn",
  "3. Nền tảng & Nguồn lực bên trong",
  "4. Hướng hành động gợi mở",
  "5. Kết quả & Triển vọng tiềm năng",
];

export default function TarotPage() {
  const { user, isAuthenticated } = useAuth();
  const isVip = Boolean(user?.isVip);

  const [mode, setMode] = useState<"daily" | "single" | "five">("single");
  const [vipTopic, setVipTopic] = useState<"love" | "career" | "growth">("growth");
  const [userQuestion, setUserQuestion] = useState("");

  const [drawnCards, setDrawnCards] = useState<DrawnCardItem[]>([]);
  const [pendingCards, setPendingCards] = useState<DrawnCardItem[]>([]);
  const [drawStage, setDrawStage] = useState<"idle" | "shuffling" | "picking" | "revealed">("idle");
  const [pickedFanIndices, setPickedFanIndices] = useState<number[]>([]);
  const [reflectionGuidance, setReflectionGuidance] = useState<string>("");
  const [synthesisText, setSynthesisText] = useState<string | null>(null);
  const [resultTopicLabel, setResultTopicLabel] = useState<string | null>(null);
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

  const handleDrawCards = async () => {
    setIsDrawing(true);
    setDrawStage("shuffling");
    setDrawnCards([]);
    setPendingCards([]);
    setPickedFanIndices([]);
    setDrawError(null);
    setSavedSuccessMsg(null);
    setSavedErrorMsg(null);
    setSynthesisText(null);
    setResultTopicLabel(null);

    try {
      const endpoint = mode === "five" ? "/api/v1/tarot/vip-reading" : "/api/v1/tarot/reading";
      const payload: Record<string, any> = {
        reading_type: mode,
        question: userQuestion.trim() || undefined,
      };
      if (mode === "five") {
        payload.topic = vipTopic;
      }

      // Run real API request in parallel with minimum 900ms calm shuffle animation
      const [res] = await Promise.all([
        fetchWithAuth(endpoint, {
          method: "POST",
          body: JSON.stringify(payload),
        }),
        new Promise((resolve) => setTimeout(resolve, 900)),
      ]);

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
          imageUrl:
            c.image_url ||
            c.imageUrl ||
            "https://images.unsplash.com/photo-1633511090164-b43840ea1607?w=300&auto=format&fit=crop&q=80",
          position: c.position || "Góc nhìn phản chiếu",
          positionMeaning: c.position_meaning || undefined,
        }));

        setPendingCards(mappedCards);
        setReflectionGuidance(data.reflection_guidance || "");
        setSynthesisText(data.synthesis || data.advanced_interpretation || null);
        setResultTopicLabel(data.topic_label_vi || null);
        setDrawStage("picking");
      } else {
        const err = await res.json().catch(() => ({}));
        setDrawError(err.detail || "Không thể thực hiện trải bài. Vui lòng thử lại.");
        setDrawStage("idle");
      }
    } catch {
      setDrawError("Lỗi kết nối máy chủ khi rút bài Tarot.");
      setDrawStage("idle");
    } finally {
      setIsDrawing(false);
    }
  };

  const handlePickFanCard = (fanIndex: number) => {
    if (drawStage !== "picking" || pickedFanIndices.includes(fanIndex)) return;
    const needed = pendingCards.length || 1;
    const nextPicked = [...pickedFanIndices, fanIndex];
    setPickedFanIndices(nextPicked);

    if (nextPicked.length >= needed) {
      setTimeout(() => {
        setDrawnCards(pendingCards);
        setDrawStage("revealed");
      }, 320);
    }
  };

  const handleRevealAllNow = () => {
    if (pendingCards.length === 0) return;
    setDrawnCards(pendingCards);
    setDrawStage("revealed");
  };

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
      position_meaning: c.positionMeaning,
    }));

    try {
      const res = await fetchWithAuth("/api/v1/tarot/history", {
        method: "POST",
        body: JSON.stringify({
          reading_type: mode,
          question: userQuestion.trim() || undefined,
          topic: mode === "five" ? vipTopic : undefined,
          cards: cardsPayload,
          reflection_guidance: reflectionGuidance,
          synthesis: synthesisText || undefined,
          advanced_interpretation: synthesisText || undefined,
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
              className="px-4 py-2.5 rounded-xl border border-[#302848] text-xs font-semibold text-[#F7F5FF] hover:border-[#FFCB24] transition-colors flex items-center gap-2"
            >
              <HistoryIcon className="w-4 h-4 text-[#FFCB24]" />
              <span>{showHistory ? "Đóng lịch sử" : "Lịch sử rút bài"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mandatory Framing Disclaimer */}
      <div className="p-4 rounded-2xl bg-[#FFCB24]/10 border border-[#FFCB24]/30 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#FFCB24] flex-shrink-0 mt-0.5" />
        <div className="text-xs text-[#A6A0BF] leading-relaxed">
          <p className="font-semibold text-[#FFCB24] mb-0.5">QUY ƯỚC & GIỚI HẠN CHIÊM NGHIỆM:</p>
          Tarot nằm trong mục <strong>Khám phá bản thân</strong>, được diễn giải hoàn toàn theo hướng{" "}
          <strong>giải trí và gợi mở tự suy ngẫm</strong>. Kết quả rút bài{" "}
          <strong>tuyệt đối độc lập với điểm sàng lọc lâm sàng</strong> (DASS-21) và dữ liệu sức khỏe tinh thần.
        </div>
      </div>

      {/* Mode Selector (3 modes — removed 3-card spread) */}
      <div className="astra-card p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { id: "daily", label: "Lá bài trong ngày", desc: "Miễn phí • 1 lá truyền cảm hứng", vip: false },
            { id: "single", label: "Trải bài 1 lá", desc: "Miễn phí • Góc nhìn phản chiếu", vip: false },
            { id: "five", label: "Trải bài chuyên sâu · VIP", desc: "5 lá theo chủ đề + Tổng hợp liên hệ", vip: true },
          ].map((m) => {
            const isSelected = mode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => {
                  setMode(m.id as any);
                  setDrawnCards([]);
                  setPendingCards([]);
                  setPickedFanIndices([]);
                  setDrawStage("idle");
                  setSynthesisText(null);
                  setResultTopicLabel(null);
                  setDrawError(null);
                  setSavedSuccessMsg(null);
                  setSavedErrorMsg(null);
                }}
                className={`p-3.5 rounded-xl border text-left transition-all relative ${
                  isSelected
                    ? "bg-[#211B38] border-[#FFCB24] shadow-[0_0_15px_rgba(255,203,36,0.25)]"
                    : m.vip
                      ? "bg-[#171329] border-[#FFCB24]/30 text-[#A6A0BF] hover:border-[#FFCB24]/60"
                      : "bg-[#090813] border-[#302848] text-[#A6A0BF] hover:bg-[#171329]"
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <p className="text-xs font-bold text-[#F7F5FF]">{m.label}</p>
                  {m.vip && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#FFCB24] text-black font-extrabold flex items-center gap-0.5">
                      {isVip ? <Crown className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />} VIP
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-[#716A8E]">{m.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Topic Selector for VIP 5-card spread */}
        {mode === "five" && (
          <div className="space-y-3 pt-2 border-t border-[#302848]">
            <label className="text-xs text-[#FFCB24] font-bold block">
              Chọn chủ đề cho trải bài chuyên sâu 5 lá:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {VIP_TOPICS.map((t) => {
                const Icon = t.icon;
                const active = vipTopic === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setVipTopic(t.id)}
                    className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                      active
                        ? "bg-[#211B38] border-[#6457E8] text-[#F7F5FF]"
                        : "bg-[#090813] border-[#302848] text-[#A6A0BF] hover:bg-[#171329]"
                    }`}
                  >
                    <Icon className={`w-4 h-4 mt-0.5 flex-shrink-0 ${active ? "text-[#FFCB24]" : "text-[#716A8E]"}`} />
                    <div>
                      <p className="text-xs font-bold text-[#F7F5FF]">{t.label}</p>
                      <p className="text-[10px] text-[#716A8E] mt-0.5">{t.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Question input */}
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
          <div className="p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{drawError}</span>
            </div>
            {mode === "five" && !isVip && (
              <Link href="/vip" className="underline font-bold text-[#FFCB24] flex-shrink-0">
                Nâng cấp VIP
              </Link>
            )}
          </div>
        )}

        {/* Free user VIP Preview Gate */}
        {mode === "five" && !isVip ? (
          <div className="p-5 rounded-2xl bg-[#090813] border border-[#FFCB24]/40 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#FFCB24]">
                  <Lock className="w-3.5 h-3.5" /> BẢN XEM TRƯỚC • TRẢI BÀI CHUYÊN SÂU 5 LÁ (VIP)
                </span>
                <p className="text-xs text-[#A6A0BF] mt-1">
                  Nâng cấp VIP để rút 5 lá bài không trùng nhau theo chủ đề đã chọn, kèm diễn giải từng vị trí và phần
                  tổng hợp mối liên hệ giữa 5 lá bài.
                </p>
              </div>
              <Link
                href="/vip"
                className="px-5 py-2.5 rounded-xl gradient-btn-gold text-xs font-bold flex items-center justify-center gap-2 shadow-glow-gold flex-shrink-0"
              >
                <Crown className="w-4 h-4" />
                <span>Nâng cấp VIP</span>
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 opacity-75">
              {VIP_PREVIEW_POSITIONS.map((pos, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-[#171329] border border-[#302848] flex flex-col items-center text-center gap-2"
                >
                  <div className="w-10 h-14 rounded-lg bg-[#211B38] border border-[#FFCB24]/30 flex items-center justify-center">
                    <Lock className="w-4 h-4 text-[#FFCB24]" />
                  </div>
                  <p className="text-[10px] font-semibold text-[#A6A0BF] leading-snug">{pos}</p>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-xl bg-[#211B38]/60 border border-[#302848] text-[11px] text-[#716A8E] italic">
              🔒 Phần tổng hợp mối liên hệ 5 lá bài & câu hỏi tự suy ngẫm theo chủ đề sẽ được mở khóa ngay khi tài
              khoản có gói VIP còn hiệu lực.
            </div>
          </div>
        ) : (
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
                  <span>
                    {mode === "five"
                      ? "Xào bài & Trải 5 lá Chuyên sâu (VIP)"
                      : "Xào bài & Rút lá bài"}
                  </span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Interactive Shuffle & Fan-Pick Animation Stage */}
      {(drawStage === "shuffling" || drawStage === "picking") && (
        <div className="astra-card p-6 sm:p-8 text-center space-y-5 overflow-hidden">
          <style>{`
            @keyframes tarotShuffleLeft {
              0%, 100% { transform: translateX(0) rotate(0deg); }
              50% { transform: translateX(-34px) rotate(-9deg); }
            }
            @keyframes tarotShuffleRight {
              0%, 100% { transform: translateX(0) rotate(0deg); }
              50% { transform: translateX(34px) rotate(9deg); }
            }
            @keyframes tarotCardFlipIn {
              0% { opacity: 0; transform: perspective(900px) rotateY(90deg) scale(0.92); }
              100% { opacity: 1; transform: perspective(900px) rotateY(0deg) scale(1); }
            }
          `}</style>

          {drawStage === "shuffling" ? (
            <div className="py-6 flex flex-col items-center gap-5">
              <div className="relative w-36 h-52 flex items-center justify-center">
                <div
                  className="absolute w-28 h-44 rounded-2xl border-2 border-[#548F84]/60 bg-gradient-to-br from-[#28594F] via-[#326F65] to-[#244F68] shadow-lg flex items-center justify-center"
                  style={{ animation: "tarotShuffleLeft 0.55s ease-in-out infinite" }}
                >
                  <div className="w-12 h-12 rounded-full bg-[#F7F4EC]/95 p-1.5 shadow-sm flex items-center justify-center">
                    <img src="/branding/logotachnen.png" alt="Mind Trace AI" className="w-full h-full object-contain" />
                  </div>
                </div>
                <div
                  className="absolute w-28 h-44 rounded-2xl border-2 border-[#8DBDDC]/70 bg-gradient-to-br from-[#244F68] via-[#326F65] to-[#548F84] shadow-lg flex items-center justify-center"
                  style={{ animation: "tarotShuffleRight 0.55s ease-in-out infinite" }}
                >
                  <div className="w-12 h-12 rounded-full bg-[#F7F4EC]/95 p-1.5 shadow-sm flex items-center justify-center">
                    <img src="/branding/logotachnen.png" alt="Mind Trace AI" className="w-full h-full object-contain" />
                  </div>
                </div>
                <div className="relative w-28 h-44 rounded-2xl border-2 border-[#FFCB24]/60 bg-gradient-to-br from-[#326F65] to-[#1E3634] shadow-xl flex flex-col items-center justify-center gap-2">
                  <div className="w-14 h-14 rounded-full bg-[#F7F4EC] p-2 shadow-md flex items-center justify-center">
                    <img src="/branding/logotachnen.png" alt="Mind Trace AI" className="w-full h-full object-contain" />
                  </div>
                  <span className="text-[9px] font-semibold tracking-widest text-[#F7F4EC]/90 uppercase">
                    Mind Trace
                  </span>
                </div>
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Đang xào bộ bài... Hãy hít thở chậm và nghĩ về điều bạn muốn chiêm nghiệm
              </p>
            </div>
          ) : (
            <div className="space-y-5 py-2">
              <div>
                <p className="text-base font-bold text-[var(--text-primary)]">
                  Hãy chạm để chọn {pendingCards.length === 5 ? `5 lá bài (${pickedFanIndices.length}/5)` : "1 lá bài"} bạn thấy kết nối nhất
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Bộ bài được chọn lọc theo hướng trung lập, tích cực và nâng đỡ tinh thần — hoàn toàn không có lá tiêu cực.
                </p>
              </div>

              {/* Full Interactive Curved Spread with Brand Logo on Card Backs */}
              <div className="w-full overflow-x-auto pt-6 pb-4 px-2 space-y-2">
                {[0, 1].map((rowIdx) => (
                  <div
                    key={rowIdx}
                    className="flex items-center justify-center min-w-[640px] -space-x-10 sm:-space-x-9 lg:-space-x-8 mx-auto pt-2 pb-3"
                  >
                    {Array.from({ length: 18 }, (_, colIdx) => {
                      const idx = rowIdx * 18 + colIdx;
                      const mid = 8.5;
                      const offset = colIdx - mid;
                      const angle = offset * 2.2;
                      const lift = Math.abs(offset) * Math.abs(offset) * 0.35;
                      const isPicked = pickedFanIndices.includes(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handlePickFanCard(idx)}
                          disabled={isPicked}
                          aria-label="Chọn một lá bài Tarot"
                          style={{
                            transform: isPicked
                              ? `translateY(-24px) rotate(${angle}deg) scale(1.08)`
                              : `translateY(${lift}px) rotate(${angle}deg)`,
                          }}
                          className={`w-14 h-24 sm:w-16 sm:h-28 rounded-xl border-2 transition-all duration-300 flex flex-col items-center justify-center shadow-md cursor-pointer focus:outline-none shrink-0 ${
                            isPicked
                              ? "border-[#FFCB24] bg-gradient-to-br from-[#326F65] to-[#244F68] ring-4 ring-[#FFCB24]/30 z-30"
                              : "border-[#548F84]/60 bg-gradient-to-br from-[#28594F] via-[#326F65] to-[#244F68] hover:-translate-y-5 hover:scale-110 hover:border-[#FFCB24] hover:shadow-xl hover:z-30"
                          }`}
                        >
                          <div className="w-[82%] h-[84%] rounded-lg border border-[#F7F4EC]/30 flex items-center justify-center">
                            <div
                              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#F7F4EC]/95 p-1 flex items-center justify-center shadow-sm transition-transform ${
                                isPicked ? "scale-110 ring-2 ring-[#FFCB24]" : ""
                              }`}
                            >
                              <img
                                src="/branding/logotachnen.png"
                                alt="Mind Trace AI"
                                className="w-full h-full object-contain"
                              />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>

              {pendingCards.length > 1 && (
                <div>
                  <button
                    type="button"
                    onClick={handleRevealAllNow}
                    className="text-xs font-semibold underline text-[var(--primary)] hover:opacity-80"
                  >
                    Lật mở nhanh cả {pendingCards.length} lá ngay
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Cards Display Grid */}
      {drawnCards.length > 0 && (
        <div className="space-y-6 animate-in fade-in duration-500">
          <style>{`
            @keyframes tarotCardFlipIn {
              0% { opacity: 0; transform: perspective(900px) rotateY(90deg) scale(0.92); }
              100% { opacity: 1; transform: perspective(900px) rotateY(0deg) scale(1); }
            }
          `}</style>
          {resultTopicLabel && (
            <div className="flex items-center justify-center">
              <span className="px-4 py-1.5 rounded-full bg-[#FFCB24]/15 border border-[#FFCB24]/40 text-xs font-bold text-[#FFCB24] flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5" /> Trải bài Chuyên sâu 5 lá • Chủ đề: {resultTopicLabel}
              </span>
            </div>
          )}

          <div
            className={`grid gap-5 ${
              drawnCards.length === 5
                ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
                : "grid-cols-1 max-w-md mx-auto"
            }`}
          >
            {drawnCards.map((item, idx) => (
              <div
                key={idx}
                style={{
                  animation: `tarotCardFlipIn 0.55s cubic-bezier(0.22, 1, 0.36, 1) ${idx * 120}ms both`,
                }}
                className="astra-card p-5 flex flex-col items-center text-center space-y-3.5"
              >
                <span className="text-[11px] font-bold text-[#FFCB24] uppercase tracking-wider">
                  {item.position}
                </span>

                {item.positionMeaning && (
                  <p className="text-[11px] text-[#49C8DC] leading-snug">{item.positionMeaning}</p>
                )}

                {/* Card visual */}
                <div className="w-40 h-56 rounded-2xl overflow-hidden border-2 border-[#FFCB24]/50 shadow-[0_0_25px_rgba(255,203,36,0.25)] relative group">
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

          {/* VIP Synthesis Box */}
          {synthesisText && (
            <div className="astra-card p-6 border-[#FFCB24]/40 bg-gradient-to-br from-[#211B38]/80 to-[#090813] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#FFCB24] uppercase tracking-wider">
                <Crown className="w-4 h-4" />
                <span>Tổng hợp mối liên hệ giữa 5 lá bài</span>
              </div>
              <p className="text-xs text-[#F7F5FF] leading-relaxed">{synthesisText}</p>
            </div>
          )}

          {/* Reflection summary & Save Button */}
          <div className="astra-card p-6 space-y-4">
            <div className="p-4 rounded-xl bg-[#211B38] border border-[#6457E8]/40 text-center space-y-1">
              <p className="text-[11px] font-bold text-[#49C8DC] uppercase">Câu hỏi tự suy ngẫm</p>
              <p className="text-xs text-[#F7F5FF] italic leading-relaxed">
                "{reflectionGuidance ||
                  "Bạn có thể dùng thông điệp của lá bài như một lời gợi mở để suy nghĩ về cảm xúc và lựa chọn của mình."}"
              </p>
            </div>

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
                    <span>Đang lưu dữ liệu...</span>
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
              <p className="text-xs text-[#A6A0BF] mt-2">Đang tải lịch sử...</p>
            </div>
          ) : historyList.length === 0 ? (
            <p className="text-xs text-[#716A8E] italic text-center py-4">
              Bạn chưa có bản ghi Tarot nào được lưu. Hãy rút bài và nhấn "Lưu trải bài" để ghi nhớ.
            </p>
          ) : (
            <div className="space-y-3">
              {historyList.map((item) => (
                <div key={item.id} className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-2">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-[#FFCB24] uppercase flex items-center gap-1.5">
                      {item.reading_type === "five" && <Crown className="w-3.5 h-3.5" />}
                      {item.reading_type === "five"
                        ? `Trải bài chuyên sâu 5 lá · VIP${item.topic_label_vi ? ` (${item.topic_label_vi})` : ""}`
                        : item.reading_type === "three"
                          ? "Trải bài 3 lá"
                          : item.reading_type === "daily"
                            ? "Lá bài ngày"
                            : "Trải bài 1 lá"}
                    </span>
                    <span className="text-[10px] text-[#716A8E]">{formatDateVi(item.created_at)}</span>
                  </div>

                  {item.question && (
                    <p className="text-xs text-[#A6A0BF] italic">"Câu hỏi: {item.question}"</p>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {(item.cards || []).map((c: any, i: number) => (
                      <span
                        key={i}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-[#211B38] text-[#F7F5FF] border border-[#302848]"
                      >
                        {c.name_vi || c.nameVi} ({c.position})
                      </span>
                    ))}
                  </div>

                  {item.synthesis && (
                    <p className="text-[11px] text-[#A6A0BF] leading-relaxed pt-1 border-t border-[#302848]">
                      {item.synthesis}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
