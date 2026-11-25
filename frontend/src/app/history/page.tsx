"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  History,
  ClipboardCheck,
  Sparkles,
  Calendar,
  Filter,
  ArrowRight,
  Server,
  Lock,
  Smile,
  ShieldAlert,
  ChevronRight,
  RefreshCw,
  Clock
} from "lucide-react";
import { formatDateVi } from "@/lib/utils";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";

interface HistoryEntry {
  id: string;
  type: "screening" | "ai";
  title: string;
  score: string;
  result: string;
  color: string;
  date: string;
  desc: string;
  isMock: boolean;
  questionnaireCode?: string;
  questionnaireVersion?: string;
  completionStatus?: string;
  isDraftInstrument?: boolean;
  isCrisis?: boolean;
  tags?: string[];
}

export default function HistoryPage() {
  const { user, isAuthenticated, login, isDemoMode } = useAuth();
  const [filterType, setFilterType] = useState<"all" | "screening" | "ai">("all");
  const [filterTime, setFilterTime] = useState<"all" | "7d" | "30d">("all");
  const [historyList, setHistoryList] = useState<HistoryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUsingApi, setIsUsingApi] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Default demonstration history for guest mode
  const demoHistory: HistoryEntry[] = [
    {
      id: "demo_h_01",
      type: "screening",
      questionnaireCode: "PHQ-9",
      title: "Sàng lọc Trầm cảm PHQ-9",
      score: "6 / 27",
      result: "Mức độ nhẹ (Mild)",
      color: "text-[#FFCB24]",
      date: new Date(Date.now() - 3 * 86400000).toISOString(),
      desc: "Triệu chứng mệt mỏi nhẹ, chưa cần can thiệp y tế chuyên sâu. Khuyến nghị duy trì vận động và giấc ngủ.",
      isMock: true,
    },
    {
      id: "demo_h_02",
      type: "ai",
      title: "Phân tích cảm xúc văn bản AI",
      score: "Mệt mỏi 82%, Lo âu 71%",
      result: "Sắc thái: Tiêu cực / Trầm lắng",
      color: "text-[#FF4D8D]",
      date: new Date(Date.now() - 5 * 86400000).toISOString(),
      desc: "Nội dung ghi nhận áp lực công việc và sự kiệt sức tạm thời kèm xu hướng thu mình xã hội.",
      isMock: true,
      tags: ["Áp lực công việc", "Thu mình xã hội"],
    },
    {
      id: "demo_h_03",
      type: "screening",
      questionnaireCode: "GAD-7",
      title: "Sàng lọc Lo âu GAD-7",
      score: "4 / 21",
      result: "Tối thiểu (Minimal Anxiety)",
      color: "text-[#10B981]",
      date: new Date(Date.now() - 10 * 86400000).toISOString(),
      desc: "Trạng thái thư thái ổn định. Cảm giác bồn chồn chỉ xuất hiện thoáng qua trong công việc.",
      isMock: true,
    },
  ];

  const fetchHistory = useCallback(async () => {
    if (!isAuthenticated || isDemoMode) {
      setHistoryList(demoHistory);
      setIsUsingApi(false);
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    try {
      // Parallel fetch: screening results and AI analysis results from MongoDB Atlas
      const [resScreening, resAI] = await Promise.all([
        fetchWithAuth("/api/v1/questionnaires/user/results"),
        fetchWithAuth("/api/v1/ai/user/results"),
      ]);

      const items: HistoryEntry[] = [];

      if (resScreening.ok) {
        const screeningData = await resScreening.json();
        if (Array.isArray(screeningData)) {
          for (const s of screeningData) {
            const code = s.questionnaire_code || "PHQ-9";
            const completionStatus = s.completion_status || "completed";
            const isIncomplete = completionStatus === "incomplete";
            const scoreNum = typeof s.score === "number" ? s.score : 0;

            let scoreDisplay = isIncomplete ? "Chưa hoàn thành" : `${s.score ?? 0} / ${s.max_score ?? 27}`;
            const extraTags: string[] = [];

            if (!isIncomplete && code === "DASS21-STRESS" && typeof s.raw_score === "number") {
              scoreDisplay = `Thô ${s.raw_score}/21 • Quy đổi ${s.converted_score ?? s.score}/42`;
            } else if (!isIncomplete && code === "PHQ-4" && typeof s.phq2_score === "number") {
              scoreDisplay = `PHQ-4: ${s.phq4_score ?? s.score}/12 (PHQ-2: ${s.phq2_score}/6 • GAD-2: ${s.gad2_score}/6)`;
              if (s.recommend_phq9) extraTags.push("Đề xuất PHQ-9");
              if (s.recommend_gad7) extraTags.push("Đề xuất GAD-7");
            }
            if (s.questionnaire_version) extraTags.push(s.questionnaire_version);
            if (s.recall_period) extraTags.push(`Hồi tưởng: ${s.recall_period}`);

            const color = isIncomplete
              ? "text-[#A6A0BF]"
              : (code === "DASS21-STRESS" && scoreNum >= 26) || (code !== "DASS21-STRESS" && scoreNum >= 15)
                ? "text-[#FF4D8D]"
                : (code === "DASS21-STRESS" && scoreNum >= 15) || (code !== "DASS21-STRESS" && scoreNum >= 6)
                  ? "text-[#FFCB24]"
                  : "text-[#10B981]";

            items.push({
              id: String(s.id),
              type: "screening",
              questionnaireCode: code,
              questionnaireVersion: s.questionnaire_version || undefined,
              completionStatus,
              isDraftInstrument: Boolean(s.is_draft_instrument),
              title: `Sàng lọc ${code}`,
              score: scoreDisplay,
              result: isIncomplete
                ? "Chưa hoàn thành (Không gán nhãn)"
                : s.severity_label_vi || s.severity_level || "Đã đánh giá",
              color,
              date: s.created_at,
              desc: s.interpretation_vi || "Đã hoàn thành bài sàng lọc.",
              isMock: Boolean(s.is_mock),
              isCrisis: Boolean(s.is_crisis_signal),
              tags: extraTags,
            });
          }
        }
      }

      if (resAI.ok) {
        const aiData = await resAI.json();
        if (Array.isArray(aiData)) {
          for (const a of aiData) {
            const emotionsStr = Array.isArray(a.emotions)
              ? a.emotions.map((e: any) => e.name).slice(0, 2).join(", ")
              : "";
            const isNegative = a.sentiment === "negative";
            const color = isNegative ? "text-[#FF4D8D]" : a.sentiment === "positive" ? "text-[#10B981]" : "text-[#FFCB24]";
            const sentimentLabel =
              a.sentiment === "negative"
                ? "Sắc thái: Tiêu cực / Trầm lắng"
                : a.sentiment === "positive"
                ? "Sắc thái: Tích cực / Hân hoan"
                : "Sắc thái: Bình ổn";

            items.push({
              id: String(a.id),
              type: "ai",
              title: "Phân tích cảm xúc văn bản AI",
              score: emotionsStr || "Đã phân tích",
              result: sentimentLabel,
              color,
              date: a.created_at,
              desc: a.summary || "Đã hoàn thành phân tích ngữ nghĩa cảm xúc.",
              isMock: Boolean(a.is_mock),
              tags: a.topics || [],
            });
          }
        }
      }

      // Sort newest first
      items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      setHistoryList(items);
      setIsUsingApi(true);
    } catch {
      setErrorMsg("Không thể tải lịch sử từ máy chủ MongoDB Atlas.");
      setIsUsingApi(false);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, isDemoMode]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  // Apply filters: type and time window
  const filtered = historyList.filter((item) => {
    // 1. Type filter
    if (filterType !== "all" && item.type !== filterType) {
      return false;
    }

    // 2. Time filter
    if (filterTime !== "all") {
      const itemTime = new Date(item.date).getTime();
      const now = Date.now();
      const days = filterTime === "7d" ? 7 : 30;
      const cutoff = now - days * 86400000;
      if (itemTime < cutoff) {
        return false;
      }
    }

    return true;
  });

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#302848] gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#6457E8] text-xs font-semibold mb-1">
            <History className="w-4 h-4" />
            <span>NHẬT KÝ ĐÁNH GIÁ & TIẾN TRÌNH TÂM TRÍ</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF]">Lịch sử Sàng lọc & Phân tích</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Theo dõi sự chuyển biến cảm xúc, kết quả trắc nghiệm lâm sàng và lịch sử phân tích AI lưu trữ trên MongoDB Atlas.
          </p>
        </div>

        {/* Refresh button */}
        <button
          type="button"
          onClick={fetchHistory}
          disabled={isLoading}
          className="px-3.5 py-1.5 rounded-xl border border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF] text-xs font-medium flex items-center gap-1.5 self-start sm:self-auto transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Filter toolbar: Type & Time */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-[#171329] border border-[#302848]">
        {/* Type filter chips */}
        <div className="flex items-center gap-1">
          <span className="text-[11px] text-[#716A8E] mr-1 flex items-center gap-1">
            <Filter className="w-3 h-3" /> Loại:
          </span>
          <button
            type="button"
            onClick={() => setFilterType("all")}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
              filterType === "all" ? "bg-[#211B38] text-[#F7F5FF] border border-[#6457E8]/50" : "text-[#716A8E] hover:text-[#A6A0BF]"
            }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            onClick={() => setFilterType("screening")}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
              filterType === "screening" ? "bg-[#211B38] text-[#F7F5FF] border border-[#6457E8]/50" : "text-[#716A8E] hover:text-[#A6A0BF]"
            }`}
          >
            Sàng lọc
          </button>
          <button
            type="button"
            onClick={() => setFilterType("ai")}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
              filterType === "ai" ? "bg-[#211B38] text-[#F7F5FF] border border-[#6457E8]/50" : "text-[#716A8E] hover:text-[#A6A0BF]"
            }`}
          >
            Phân tích AI
          </button>
        </div>

        {/* Time filter chips */}
        <div className="flex items-center gap-1">
          <span className="text-[11px] text-[#716A8E] mr-1 flex items-center gap-1">
            <Clock className="w-3 h-3" /> Thời gian:
          </span>
          <button
            type="button"
            onClick={() => setFilterTime("all")}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
              filterTime === "all" ? "bg-[#211B38] text-[#49C8DC] border border-[#49C8DC]/40" : "text-[#716A8E] hover:text-[#A6A0BF]"
            }`}
          >
            Toàn thời gian
          </button>
          <button
            type="button"
            onClick={() => setFilterTime("7d")}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
              filterTime === "7d" ? "bg-[#211B38] text-[#49C8DC] border border-[#49C8DC]/40" : "text-[#716A8E] hover:text-[#A6A0BF]"
            }`}
          >
            7 ngày
          </button>
          <button
            type="button"
            onClick={() => setFilterTime("30d")}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
              filterTime === "30d" ? "bg-[#211B38] text-[#49C8DC] border border-[#49C8DC]/40" : "text-[#716A8E] hover:text-[#A6A0BF]"
            }`}
          >
            30 ngày
          </button>
        </div>
      </div>

      {/* Guest mode banner */}
      {!isAuthenticated && (
        <div className="p-4 rounded-xl bg-[#211B38]/90 border border-[#6457E8]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 text-[#FFCB24] flex-shrink-0" />
            <div className="text-xs text-[#A6A0BF]">
              <span className="font-bold text-[#F7F5FF]">Dữ liệu cá nhân được mã hóa: </span>
              Đăng nhập để xem toàn bộ lịch sử được đồng bộ an toàn từ máy chủ MongoDB Atlas.
            </div>
          </div>
          <button
            type="button"
            onClick={() => login("demo@mindtrace.ai")}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#6457E8] text-white hover:bg-[#5244d4] transition-colors whitespace-nowrap"
          >
            Đăng nhập tài khoản Demo
          </button>
        </div>
      )}

      {/* Status indicator bar */}
      <div className="flex items-center justify-between text-xs text-[#716A8E] px-1">
        <span>Hiển thị {filtered.length} kết quả (sắp xếp mới nhất trước)</span>
        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] px-2 py-0.5 rounded border flex items-center gap-1 ${
              isUsingApi
                ? "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30"
                : "bg-[#FFCB24]/10 text-[#FFCB24] border-[#FFCB24]/30"
            }`}
          >
            <Server className="w-3 h-3" />
            <span>{isUsingApi ? "MongoDB Atlas: Đã đồng bộ" : "Dữ liệu minh họa"}</span>
          </span>
        </div>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="astra-card p-12 text-center text-xs text-[#A6A0BF] flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-[#6457E8]" />
          <span>Đang tải lịch sử đánh giá từ MongoDB Atlas...</span>
        </div>
      )}

      {/* History Items List */}
      {!isLoading && filtered.length === 0 ? (
        <div className="astra-card p-12 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-[#6457E8]/15 border border-[#6457E8]/30 flex items-center justify-center mx-auto text-[#6457E8]">
            <History className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#F7F5FF]">Chưa có dữ liệu trong mục này</h3>
            <p className="text-xs text-[#A6A0BF] max-w-sm mx-auto">
              Bạn chưa có bản ghi nào phù hợp với bộ lọc đã chọn. Hãy thực hiện một bài test hoặc phân tích cảm xúc để bắt đầu theo dõi tiến trình.
            </p>
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              href="/screening"
              className="gradient-btn-primary px-4 py-2 rounded-xl text-xs font-semibold"
            >
              Làm bài test sàng lọc
            </Link>
            <Link
              href="/ai-analysis"
              className="px-4 py-2 rounded-xl text-xs font-medium border border-[#302848] text-[#F7F5FF] hover:bg-[#211B38]"
            >
              Phân tích cảm xúc AI
            </Link>
          </div>
        </div>
      ) : (
        !isLoading && (
          <div className="space-y-3">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="astra-card p-5 space-y-3 hover:border-[#6457E8]/50 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {item.type === "screening" ? (
                      <span className="p-2 rounded-xl bg-[#49C8DC]/20 text-[#49C8DC]">
                        <ClipboardCheck className="w-4 h-4" />
                      </span>
                    ) : (
                      <span className="p-2 rounded-xl bg-[#6457E8]/20 text-[#FFCB24]">
                        <Sparkles className="w-4 h-4" />
                      </span>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-[#F7F5FF]">{item.title}</h3>
                        {item.isMock ? (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#FFCB24]/10 text-[#FFCB24] border border-[#FFCB24]/30">
                            Minh họa
                          </span>
                        ) : (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                            Dữ liệu thật
                          </span>
                        )}
                        {item.isDraftInstrument && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
                            ✎ Bản nháp
                          </span>
                        )}
                        {item.completionStatus === "incomplete" && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#302848] text-[#A6A0BF] border border-[#716A8E]/40">
                            Chưa hoàn thành
                          </span>
                        )}
                        {item.isCrisis && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#FF4D8D]/20 text-[#FF4D8D] border border-[#FF4D8D]/40 font-bold flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3" /> Cần hỗ trợ
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#716A8E] flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3 h-3" />
                        {formatDateVi(item.date)}
                      </span>
                    </div>
                  </div>

                  <div className="text-left sm:text-right pl-10 sm:pl-0">
                    <span className={`text-xs font-bold ${item.color}`}>{item.score}</span>
                    <p className="text-[11px] font-medium text-[#A6A0BF]">{item.result}</p>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#090813] border border-[#302848] text-xs text-[#A6A0BF] leading-relaxed">
                  {item.desc}
                </div>

                {item.tags && item.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {item.tags.map((t, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] px-2 py-0.5 rounded bg-[#211B38] text-[#716A8E] border border-[#302848]"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {/* Mandatory verbatim disclaimer */}
      <div className="p-3.5 rounded-xl bg-[#090813] border border-[#FFCB24]/30 text-[11px] text-[#A6A0BF] text-center">
        Kết quả chỉ có giá trị tham khảo và sàng lọc, không phải chẩn đoán y khoa và không thay thế thăm khám của bác sĩ hoặc chuyên gia tâm lý.
      </div>

      {/* Quick Navigation Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-5 rounded-2xl bg-gradient-to-r from-[#171329] via-[#211B38] to-[#120E22] border border-[#302848]">
        <div className="space-y-1 text-center sm:text-left">
          <h4 className="text-sm font-bold text-[#F7F5FF]">Sẵn sàng cho bài đánh giá tiếp theo?</h4>
          <p className="text-xs text-[#A6A0BF]">
            Thường xuyên ghi nhận cảm xúc giúp bạn chủ động phát hiện sớm nguy cơ kiệt sức.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/screening"
            className="gradient-btn-primary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-md"
          >
            <span>Làm bài test</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/ai-analysis"
            className="px-4 py-2 rounded-xl text-xs font-medium bg-[#090813] text-[#F7F5FF] border border-[#302848] hover:border-[#6457E8] transition-colors"
          >
            Phân tích ngay
          </Link>
        </div>
      </div>
    </div>
  );
}
