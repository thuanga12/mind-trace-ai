"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Be_Vietnam_Pro } from "next/font/google";
import {
  ClipboardList,
  AlertCircle,
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  CheckCircle,
  RefreshCw,
  PhoneCall,
  History,
  Server,
  FileWarning,
  Info,
  HeartHandshake,
  Activity,
  FlaskConical,
  PauseCircle,
  Hospital,
  Lock,
} from "lucide-react";
import { CRISIS_HOTLINE_VI, formatDateVi } from "@/lib/utils";
import { useAuth } from "@/features/auth/AuthContext";
import { useUserTheme } from "@/features/theme/ThemeContext";
import { fetchWithAuth } from "@/lib/api";
import { Dass21CalmExperience } from "@/components/screening/Dass21CalmExperience";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const MANDATORY_DISCLAIMER_VI =
  "Kết quả chỉ có giá trị tham khảo và sàng lọc, không phải chẩn đoán y khoa và không thay thế thăm khám của bác sĩ hoặc chuyên gia tâm lý.";

// Temporarily hide legacy 2-tier PHQ-4/PHQ-9/GAD-7 hub cards without deleting any code or data.
const SHOW_LEGACY_TWO_TIER_SCREENING = false;

interface QuestionItemDef {
  id: string;
  original_item_id: string;
  order: number;
  subscale?: string;
  verification_mark: "✔" | "✎";
  text: string;
  subtext?: string | null;
  is_safety_item?: boolean;
  included_in_total_score?: boolean;
}

interface QuestionnaireDef {
  id: string;
  code: "PHQ-4" | "PHQ-9" | "GAD-7" | "DASS21-STRESS";
  tier: number;
  is_independent_module?: boolean;
  version: string;
  scoring_version: string;
  language: string;
  translation_source: string;
  research_source: string;
  recall_period: string;
  recall_period_code: string;
  verification_status: string;
  verification_label_vi: string;
  is_draft: boolean;
  title: string;
  description: string;
  disclaimer: string;
  estimated_minutes: number;
  questions_count: number;
  full_instrument_questions_count?: number;
  options: { value: number; label: string }[];
  questions: QuestionItemDef[];
  safety_question?: QuestionItemDef;
  full_dass21_questions?: QuestionItemDef[];
}

interface Tier1Result {
  id?: string | null;
  phq2_score: number;
  gad2_score: number;
  phq4_score: number;
  safety_answer: number;
  severity_level: string;
  severity_label_vi: string;
  interpretation_vi: string;
  recommendations_vi: string[];
  recommend_phq9: boolean;
  recommend_gad7: boolean;
  offer_stress_module: boolean;
  is_crisis_signal: boolean;
  show_safety_support: boolean;
  questionnaire_version: string;
  scoring_version: string;
  completion_status: string;
  is_draft_instrument: boolean;
  reusable_answers: Record<string, Record<string, number>>;
  created_at?: string;
  disclaimer: string;
}

interface Tier2Result {
  id: string;
  questionnaire_code: string;
  questionnaire_title: string;
  score: number | null;
  max_score: number;
  severity_level: string | null;
  severity_label_vi: string;
  interpretation_vi: string;
  recommendations_vi: string[];
  is_crisis_signal: boolean;
  questionnaire_version?: string;
  scoring_version?: string;
  completion_status: string;
  recall_period?: string;
  is_draft_instrument?: boolean;
  raw_score?: number;
  converted_score?: number;
  research_sample_saved?: boolean;
  participant_code?: string | null;
  created_at: string;
  disclaimer: string;
}

type ViewMode =
  | "hub"
  | "quiz_phq4"
  | "quiz_tier2"
  | "quiz_dass"
  | "result_phq4"
  | "result_tier2"
  | "safety_pause";

export default function ScreeningPage() {
  const { isAuthenticated, isDemoMode } = useAuth();
  const { isLight } = useUserTheme();

  // Session ID for strictly same-session answer reuse
  const [sessionId] = useState<string>(() => `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  // Loaded questionnaire catalog & definitions from FastAPI
  const [catalog, setCatalog] = useState<QuestionnaireDef[]>([]);
  const [activeDef, setActiveDef] = useState<QuestionnaireDef | null>(null);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [isUsingApi, setIsUsingApi] = useState(false);

  // Active view & quiz state
  const [viewMode, setViewMode] = useState<ViewMode>("hub");
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [safetyAnswer, setSafetyAnswer] = useState<number | undefined>(undefined);
  const [useFullDass21, setUseFullDass21] = useState(false);

  // Same-session reusable answers from Tier 1 -> Tier 2
  const [reusableMap, setReusableMap] = useState<Record<string, Record<string, number>>>({
    "PHQ-9": {},
    "GAD-7": {},
  });
  const [reusedItemIds, setReusedItemIds] = useState<string[]>([]);

  // Voluntary research consent (DASS-21 Stress pilot)
  const [consentForResearch, setConsentForResearch] = useState(false);
  const [reflectionText, setReflectionText] = useState("");
  const [standaloneSampleSaved, setStandaloneSampleSaved] = useState<string | null>(null);

  // Results & status
  const [tier1Result, setTier1Result] = useState<Tier1Result | null>(null);
  const [tier2Result, setTier2Result] = useState<Tier2Result | null>(null);
  const [safetyPauseNotice, setSafetyPauseNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showMetadataDetails, setShowMetadataDetails] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadCatalog() {
      setIsLoadingCatalog(true);
      try {
        const res = await fetch("/api/v1/questionnaires");
        if (res.ok && active) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            setCatalog(data);
            setIsUsingApi(true);
          }
        }
      } catch {
        if (active) setIsUsingApi(false);
      } finally {
        if (active) setIsLoadingCatalog(false);
      }
    }
    loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const fetchQuestionnaireDef = useCallback(async (code: string): Promise<QuestionnaireDef | null> => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/questionnaires/${code}`);
      if (res.ok) {
        const def: QuestionnaireDef = await res.json();
        setIsUsingApi(true);
        return def;
      }
      setErrorMsg("Không thể tải chi tiết bảng hỏi từ máy chủ.");
      return null;
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi tải bảng hỏi.");
      return null;
    }
  }, []);

  // Trigger immediate Safety Support Screen (even if backend API fails!)
  const triggerSafetyPause = useCallback(
    async (
      questionnaireCode: string,
      questionnaireVersion: string | undefined,
      partialAnswers: Record<string, number>,
      safetyScore: number
    ) => {
      // Immediately pause UI and show verified support FIRST — never wait on API!
      setViewMode("safety_pause");
      setSafetyPauseNotice(null);

      if (isAuthenticated && !isDemoMode) {
        try {
          const res = await fetchWithAuth("/api/v1/questionnaires/incomplete", {
            method: "POST",
            body: JSON.stringify({
              questionnaire_code: questionnaireCode,
              questionnaire_version: questionnaireVersion,
              answers: partialAnswers,
              safety_answer: safetyScore,
              reason: "safety_paused",
              session_id: sessionId,
            }),
          });
          if (!res.ok) {
            setSafetyPauseNotice(
              "Không lưu được trạng thái tạm dừng lên máy chủ, nhưng bạn vẫn có thể sử dụng ngay các kênh hỗ trợ bên dưới."
            );
          }
        } catch {
          setSafetyPauseNotice(
            "Mất kết nối máy chủ lưu trữ — màn hình hỗ trợ an toàn vẫn được ưu tiên hiển thị đầy đủ."
          );
        }
      }
    },
    [isAuthenticated, isDemoMode, sessionId]
  );

  // Start Tier 1 PHQ-4 + Safety
  const startTier1 = async () => {
    const def = await fetchQuestionnaireDef("PHQ-4");
    if (!def) return;
    setActiveDef(def);
    setAnswers({});
    setSafetyAnswer(undefined);
    setCurrentIdx(0);
    setTier1Result(null);
    setTier2Result(null);
    setReusedItemIds([]);
    setViewMode("quiz_phq4");
  };

  // Start Tier 2 PHQ-9 or GAD-7 (with optional same-session reuse from Tier 1)
  const startTier2 = async (code: "PHQ-9" | "GAD-7", allowReuse: boolean) => {
    const def = await fetchQuestionnaireDef(code);
    if (!def) return;
    setActiveDef(def);

    const eligiblePrefill = allowReuse ? reusableMap[code] || {} : {};
    const prefilledKeys = Object.keys(eligiblePrefill);

    setAnswers({ ...eligiblePrefill });
    setReusedItemIds(prefilledKeys);
    setCurrentIdx(0);
    setTier2Result(null);
    setViewMode("quiz_tier2");
  };

  // Start Independent DASS-21 Stress Pilot
  const startDassStress = async (full21: boolean) => {
    const def = await fetchQuestionnaireDef("DASS21-STRESS");
    if (!def) return;
    setActiveDef(def);
    setUseFullDass21(full21);
    setAnswers({});
    setConsentForResearch(false);
    setReflectionText("");
    setStandaloneSampleSaved(null);
    setCurrentIdx(0);
    setTier2Result(null);
    setViewMode("quiz_dass");
  };

  // Pause & Save incomplete (no reference label)
  const handleExitIncomplete = async () => {
    if (activeDef && isAuthenticated && !isDemoMode && Object.keys(answers).length > 0) {
      try {
        await fetchWithAuth("/api/v1/questionnaires/incomplete", {
          method: "POST",
          body: JSON.stringify({
            questionnaire_code: activeDef.code,
            questionnaire_version: activeDef.version,
            answers,
            safety_answer: safetyAnswer,
            reason: "incomplete",
            session_id: sessionId,
          }),
        });
      } catch {
        // Best-effort save
      }
    }
    setViewMode("hub");
    setActiveDef(null);
  };

  // Submit Tier 1 PHQ-4 + Safety
  const handleSubmitPhq4 = async (overrideSafety?: number) => {
    if (!activeDef) return;
    const finalSafety = overrideSafety !== undefined ? overrideSafety : safetyAnswer ?? 0;

    // Immediate safety pause if safety_answer >= 1
    if (finalSafety >= 1) {
      await triggerSafetyPause("PHQ-4", activeDef.version, answers, finalSafety);
      return;
    }

    if (!isAuthenticated || isDemoMode) {
      // Local fallback for guest preview
      const phq2 = (answers["PHQ2_1"] ?? 0) + (answers["PHQ2_2"] ?? 0);
      const gad2 = (answers["GAD2_1"] ?? 0) + (answers["GAD2_2"] ?? 0);
      const phq4 = phq2 + gad2;
      const localReusable: Record<string, Record<string, number>> = {
        "PHQ-9": { phq9_1: answers["PHQ2_1"] ?? 0, phq9_2: answers["PHQ2_2"] ?? 0, phq9_9: 0 },
        "GAD-7": { gad7_1: answers["GAD2_1"] ?? 0, gad7_2: answers["GAD2_2"] ?? 0 },
      };
      setReusableMap(localReusable);
      setTier1Result({
        phq2_score: phq2,
        gad2_score: gad2,
        phq4_score: phq4,
        safety_answer: 0,
        severity_level: phq4 >= 9 ? "severe" : phq4 >= 6 ? "moderate" : phq4 >= 3 ? "mild" : "normal",
        severity_label_vi:
          phq4 >= 9
            ? "Mức độ nặng (PHQ-4: 9–12)"
            : phq4 >= 6
              ? "Mức độ trung bình (PHQ-4: 6–8)"
              : phq4 >= 3
                ? "Mức độ nhẹ (PHQ-4: 3–5)"
                : "Bình thường / Tối thiểu (PHQ-4: 0–2)",
        interpretation_vi: "Kết quả tính cục bộ (đăng nhập để lưu lên MongoDB Atlas).",
        recommendations_vi: [],
        recommend_phq9: phq2 >= 3,
        recommend_gad7: gad2 >= 3,
        offer_stress_module: true,
        is_crisis_signal: false,
        show_safety_support: false,
        questionnaire_version: activeDef.version,
        scoring_version: activeDef.scoring_version,
        completion_status: "completed",
        is_draft_instrument: true,
        reusable_answers: localReusable,
        disclaimer: MANDATORY_DISCLAIMER_VI,
      });
      setViewMode("result_phq4");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetchWithAuth("/api/v1/questionnaires/quick/submit", {
        method: "POST",
        body: JSON.stringify({
          answers,
          safety_answer: finalSafety,
          questionnaire_version: activeDef.version,
          session_id: sessionId,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.detail || "Không thể nộp bài sàng lọc nhanh PHQ-4.");
        return;
      }

      if (data.reusable_answers) {
        setReusableMap(data.reusable_answers);
      }
      setTier1Result(data);
      setViewMode("result_phq4");
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi lưu kết quả PHQ-4.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Tier 2 PHQ-9 / GAD-7
  const handleSubmitTier2 = async () => {
    if (!activeDef) return;
    if (activeDef.code === "PHQ-9" && (answers["phq9_9"] ?? 0) >= 1) {
      await triggerSafetyPause("PHQ-9", activeDef.version, answers, answers["phq9_9"]);
      return;
    }

    if (!isAuthenticated || isDemoMode) {
      setErrorMsg("Vui lòng đăng nhập tài khoản thật để chấm điểm và lưu kết quả lên MongoDB Atlas.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetchWithAuth(`/api/v1/questionnaires/${activeDef.code}/submit`, {
        method: "POST",
        body: JSON.stringify({ answers }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.detail || "Không thể nộp bài sàng lọc Tầng 2.");
        return;
      }
      setTier2Result({
        ...data,
        questionnaire_title: activeDef.title,
        disclaimer: MANDATORY_DISCLAIMER_VI,
      });
      setViewMode("result_tier2");
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi lưu bài sàng lọc.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit DASS-21 Stress Pilot
  const handleSubmitDassStress = async () => {
    if (!activeDef) return;
    if (!isAuthenticated || isDemoMode) {
      setErrorMsg("Vui lòng đăng nhập tài khoản thật để chấm điểm và lưu kết quả DASS-21 Stress lên MongoDB Atlas.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetchWithAuth("/api/v1/questionnaires/dass-stress/submit", {
        method: "POST",
        body: JSON.stringify({
          answers,
          questionnaire_version: activeDef.version,
          session_id: sessionId,
          consent_for_research: consentForResearch,
          reflection_text: consentForResearch && reflectionText.trim() ? reflectionText.trim() : undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.detail || "Không thể nộp bài DASS-21 Stress.");
        return;
      }
      setTier2Result({
        id: data.id || "",
        questionnaire_code: "DASS21-STRESS",
        questionnaire_title: activeDef.title,
        score: data.converted_score,
        max_score: 42,
        raw_score: data.raw_score,
        converted_score: data.converted_score,
        severity_level: data.severity_level,
        severity_label_vi: data.severity_label_vi || "",
        interpretation_vi: data.interpretation_vi || "",
        recommendations_vi: data.recommendations_vi || [],
        is_crisis_signal: false,
        questionnaire_version: data.questionnaire_version,
        scoring_version: data.scoring_version,
        completion_status: data.completion_status || "completed",
        recall_period: data.recall_period || "1 tuần qua",
        is_draft_instrument: data.is_draft_instrument ?? true,
        research_sample_saved: Boolean(data.research_sample_saved),
        participant_code: data.participant_code,
        created_at: data.created_at || new Date().toISOString(),
        disclaimer: MANDATORY_DISCLAIMER_VI,
      });
      setViewMode("result_tier2");
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi nộp bài DASS-21 Stress.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Optional standalone research text submission right from Result screen
  const handleSaveStandaloneResearchSample = async () => {
    if (!tier2Result?.id || !consentForResearch || reflectionText.trim().length < 10) return;
    setErrorMsg(null);
    try {
      const res = await fetchWithAuth("/api/v1/questionnaires/research/sample", {
        method: "POST",
        body: JSON.stringify({
          screening_result_id: tier2Result.id,
          text: reflectionText.trim(),
          consent_for_research: true,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.detail || "Không thể lưu mẫu dữ liệu nghiên cứu.");
        return;
      }
      setStandaloneSampleSaved(
        `Đã lưu mẫu nghiên cứu ẩn danh với mã người tham gia ${data.participant_code} (không lưu tên/email/địa chỉ/ngày sinh).`
      );
    } catch {
      setErrorMsg("Lỗi kết nối khi lưu mẫu nghiên cứu.");
    }
  };

  // Build active question list for quiz views
  const activeQuestions: QuestionItemDef[] = (() => {
    if (!activeDef) return [];
    if (viewMode === "quiz_phq4") {
      return activeDef.safety_question
        ? [...activeDef.questions, activeDef.safety_question]
        : activeDef.questions;
    }
    if (viewMode === "quiz_dass") {
      return useFullDass21 && activeDef.full_dass21_questions
        ? activeDef.full_dass21_questions
        : activeDef.questions;
    }
    return activeDef.questions;
  })();

  const currentQuestion = activeQuestions[currentIdx];
  const isLastQ = currentIdx === activeQuestions.length - 1;
  const isCurrentSafety = Boolean(currentQuestion?.is_safety_item);
  const currentSelectedVal = currentQuestion
    ? currentQuestion.id === "SAFETY_1"
      ? safetyAnswer
      : answers[currentQuestion.id]
    : undefined;

  const handleSelectAnswer = async (qItem: QuestionItemDef, value: number) => {
    if (qItem.id === "SAFETY_1") {
      setSafetyAnswer(value);
      if (value >= 1 && activeDef) {
        await triggerSafetyPause("PHQ-4", activeDef.version, answers, value);
      }
      return;
    }

    const nextAnswers = { ...answers, [qItem.id]: value };
    setAnswers(nextAnswers);

    // Immediate safety pause if PHQ-9 Item 9 >= 1
    if (qItem.id === "phq9_9" && value >= 1 && activeDef) {
      await triggerSafetyPause("PHQ-9", activeDef.version, nextAnswers, value);
    }
  };

  const phq4Meta = catalog.find((c) => c.code === "PHQ-4");
  const phq9Meta = catalog.find((c) => c.code === "PHQ-9");
  const gad7Meta = catalog.find((c) => c.code === "GAD-7");
  const dassMeta = catalog.find((c) => c.code === "DASS21-STRESS");
  const isCalmDassView =
    viewMode === "quiz_dass" ||
    (viewMode === "result_tier2" && tier2Result?.questionnaire_code === "DASS21-STRESS");

  return (
    <div className={`${beVietnamPro.className} space-y-6 mx-auto pb-12 ${isCalmDassView ? "max-w-[800px]" : "max-w-4xl"}`}>
      {!isCalmDassView && (
        <>
          {/* Header */}
          <div
            className={`border-b pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
              isLight ? "border-[#DCE7E1]" : "border-[#302848]"
            }`}
          >
            <div>
              <div
                className={`flex items-center gap-2 text-xs font-semibold mb-1 ${
                  isLight ? "text-[#548E84]" : "text-[#49C8DC]"
                }`}
              >
                <ClipboardList className="w-4 h-4" />
                <span>LẮNG NGHE CẢM XÚC CỦA BẠN • SÀNG LỌC TÂM LÝ</span>
              </div>
              <h1 className={`text-2xl font-bold ${isLight ? "text-[#2F3532]" : "text-[#F7F5FF]"}`}>
                Đánh giá &amp; Sàng lọc Tâm lý
              </h1>
              <p className={`text-xs mt-1 ${isLight ? "text-[#6D756F]" : "text-[#A6A0BF]"}`}>
                Bài đánh giá DASS-21 đầy đủ (21 câu) theo phong cách Calm Wellness cùng hệ thống sàng lọc nhanh PHQ-4, PHQ-9 và GAD-7.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/history"
                className={`px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  isLight
                    ? "bg-[#FFFFFF] border-[#DCE7E1] text-[#2F3532] hover:border-[#548E84]"
                    : "border-[#302848] text-[#F7F5FF] hover:border-[#6457E8]"
                }`}
              >
                <History className={`w-3.5 h-3.5 ${isLight ? "text-[#548E84]" : "text-[#49C8DC]"}`} />
                <span>Lịch sử</span>
              </Link>
              <span
                className={`text-[10px] px-2.5 py-1 rounded-full border flex items-center gap-1.5 ${
                  isLight
                    ? "bg-[#E6F4EE] text-[#2F5952] border-[#A9C4AE]"
                    : isUsingApi
                      ? "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30"
                      : "bg-[#FFCB24]/10 text-[#FFCB24] border-[#FFCB24]/30"
                }`}
              >
                <Server className="w-3 h-3" />
                <span>{isUsingApi ? "FastAPI + Atlas" : "Đang kết nối"}</span>
              </span>
            </div>
          </div>

          {/* Mandatory Disclaimer Banner */}
          <div
            className={`p-4 rounded-2xl border flex items-start gap-3 ${
              isLight
                ? "bg-[#FFFFFF] border-[#DCE7E1]"
                : "bg-[#211B38]/80 border-[#FFCB24]/40"
            }`}
          >
            <AlertCircle
              className={`w-5 h-5 flex-shrink-0 mt-0.5 ${isLight ? "text-[#548E84]" : "text-[#FFCB24]"}`}
            />
            <div className={`text-xs leading-relaxed ${isLight ? "text-[#6D756F]" : "text-[#A6A0BF]"}`}>
              <p className={`font-semibold mb-0.5 ${isLight ? "text-[#2F3532]" : "text-[#F7F5FF]"}`}>
                LƯU Ý PHẠM VI SÀNG LỌC:
              </p>
              <p>{MANDATORY_DISCLAIMER_VI}</p>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#E5B4B4] text-xs text-[#8C2D2D] flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </>
      )}

      {/* ==================== VIEW: SAFETY PAUSE ==================== */}
      {viewMode === "safety_pause" && (
        <div className="space-y-5 animate-in fade-in duration-200">
          <div className="p-6 md:p-8 rounded-2xl bg-[#FF4D8D]/15 border-2 border-[#FF4D8D] space-y-5 shadow-xl">
            <div className="flex items-start gap-3 text-[#FF4D8D]">
              <ShieldAlert className="w-8 h-8 flex-shrink-0 animate-pulse" />
              <div>
                <h2 className="text-lg font-extrabold text-[#F7F5FF]">
                  Bài sàng lọc đã được tạm dừng để ưu tiên hỗ trợ an toàn cho bạn
                </h2>
                <p className="text-xs text-[#FF4D8D] font-semibold mt-0.5">
                  Bạn không phải đối mặt với cảm giác này một mình.
                </p>
              </div>
            </div>

            {safetyPauseNotice && (
              <div className="p-3 rounded-xl bg-[#090813]/70 border border-[#FFCB24]/40 text-[11px] text-[#FFCB24]">
                {safetyPauseNotice}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#090813]/90 border border-[#302848] space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#49C8DC]">
                  <HeartHandshake className="w-4 h-4" />
                  <span>1. Kết nối người tin cậy hoặc chuyên gia</span>
                </div>
                <p className="text-xs text-[#A6A0BF] leading-relaxed">
                  Hãy nhắn tin hoặc gọi ngay cho một <strong>người thân, bạn bè đáng tin cậy</strong>, hoặc trao đổi
                  trực tiếp với <strong>bác sĩ / chuyên gia tâm lý</strong> để có người đồng hành lúc này.
                </p>
                <a
                  href={`tel:${CRISIS_HOTLINE_VI.phone}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF4D8D] text-white font-bold text-xs shadow-md hover:opacity-90 mt-1"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>Gọi {CRISIS_HOTLINE_VI.name}: {CRISIS_HOTLINE_VI.phone}</span>
                </a>
              </div>

              <div className="p-4 rounded-xl bg-[#090813]/90 border border-[#FF4D8D]/50 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#FF4D8D]">
                  <Hospital className="w-4 h-4" />
                  <span>2. Nếu bạn đang gặp nguy hiểm ngay lúc này</span>
                </div>
                <p className="text-xs text-[#F7F5FF] leading-relaxed">
                  Vui lòng <strong>gọi ngay cấp cứu y tế {CRISIS_HOTLINE_VI.emergencyPhone}</strong> hoặc{" "}
                  <strong>đến ngay cơ sở cấp cứu y tế gần nhất</strong> để được bảo vệ và hỗ trợ trực tiếp.
                </p>
                <a
                  href={`tel:${CRISIS_HOTLINE_VI.emergencyPhone}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFCB24] text-black font-extrabold text-xs shadow-md hover:opacity-90 mt-1"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>Gọi Cấp cứu Y tế Quốc gia: {CRISIS_HOTLINE_VI.emergencyPhone}</span>
                </a>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#090813]/80 border border-[#302848] text-[11px] text-[#A6A0BF]">
              {MANDATORY_DISCLAIMER_VI}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Link
                href="/experts"
                className="px-4 py-2 rounded-xl bg-[#211B38] border border-[#6457E8]/50 text-xs font-semibold text-[#F7F5FF] hover:border-[#6457E8]"
              >
                Xem danh mục tham vấn chuyên gia
              </Link>
              <button
                type="button"
                onClick={() => {
                  setViewMode("hub");
                  setActiveDef(null);
                }}
                className="px-4 py-2 rounded-xl border border-[#302848] text-xs text-[#A6A0BF] hover:text-[#F7F5FF]"
              >
                Quay lại màn hình sàng lọc
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== VIEW: HUB ==================== */}
      {viewMode === "hub" && (
        <div className="space-y-6">
          {!isAuthenticated && (
            <div className="p-4 rounded-xl bg-[#211B38]/90 border border-[#6457E8]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-[#A6A0BF]">
                <Lock className="w-4 h-4 text-[#FFCB24] flex-shrink-0" />
                <span>Đăng nhập để chấm điểm qua FastAPI và lưu lịch sử sàng lọc vào tài khoản trên MongoDB Atlas.</span>
              </div>
              <Link href="/login" className="px-4 py-2 rounded-lg gradient-btn-primary text-xs font-semibold flex-shrink-0">
                Đăng nhập
              </Link>
            </div>
          )}

          {SHOW_LEGACY_TWO_TIER_SCREENING && (
          <>
          {/* Tier 1 Featured Card: PHQ-4 + Safety */}
          <div className="astra-card p-6 md:p-7 border-[#6457E8]/50 bg-gradient-to-br from-[#211B38]/70 to-[#090813] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-lg bg-[#6457E8] text-white">
                  TẦNG 1 • SÀNG LỌC NHANH
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30 font-semibold">
                  {phq4Meta?.verification_label_vi || "✎ Bản nháp"}
                </span>
              </div>
              <span className="text-xs text-[#A6A0BF]">4 mục PHQ-4 + 1 câu an toàn riêng • ~1 phút • Hồi tưởng: 2 tuần qua</span>
            </div>

            <div>
              <h2 className="text-lg font-extrabold text-[#F7F5FF]">
                {phq4Meta?.title || "Sàng lọc nhanh Tầng 1 — PHQ-4 & Kiểm tra An toàn"}
              </h2>
              <p className="text-xs text-[#A6A0BF] mt-1 leading-relaxed">
                Gồm 2 câu PHQ-2 (khí sắc), 2 câu GAD-2 (lo âu) và 1 câu hỏi an toàn tách riêng (không cộng vào tổng điểm PHQ-4).
                Nếu PHQ-2 ≥ 3 sẽ đề xuất PHQ-9; nếu GAD-2 ≥ 3 sẽ đề xuất GAD-7; nếu cả hai đạt ngưỡng sẽ đề xuất cả hai.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-[11px] text-[#716A8E]">
                Phiên bản: <code className="text-[#49C8DC]">{phq4Meta?.version || "PHQ4-VI-DRAFT-1"}</code> • Nguồn: Kroenke et al. (2009)
              </div>
              <button
                type="button"
                onClick={startTier1}
                disabled={isLoadingCatalog}
                className="px-6 py-2.5 rounded-xl gradient-btn-primary text-xs font-bold flex items-center gap-2"
              >
                <span>Bắt đầu Sàng lọc nhanh Tầng 1</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Tier 2 Cards: PHQ-9 & GAD-7 */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-[#F7F5FF]">Tầng 2 — Thang sàng lọc chuyên sâu (2 tuần qua):</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* PHQ-9 */}
              <div className="astra-card p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#6457E8]/20 text-[#6457E8] border border-[#6457E8]/40">
                      PHQ-9 • Tầng 2
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
                      ✎ Bản nháp
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#F7F5FF]">{phq9Meta?.title || "Sàng lọc Trầm cảm PHQ-9"}</h3>
                  <p className="text-xs text-[#A6A0BF] leading-relaxed">
                    9 câu hỏi đánh giá dấu hiệu trầm cảm trong <strong>2 tuần qua</strong>. Đề xuất khi PHQ-2 ≥ 3.
                  </p>
                  <p className="text-[10px] text-[#716A8E]">
                    Phiên bản: {phq9Meta?.version || "PHQ9-VI-DRAFT-1"} • Kroenke, Spitzer & Williams (2001)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startTier2("PHQ-9", false)}
                  className="w-full py-2.5 rounded-xl bg-[#211B38] border border-[#6457E8]/50 text-xs font-semibold text-[#F7F5FF] hover:border-[#6457E8] flex items-center justify-center gap-2"
                >
                  <span>Làm bài PHQ-9 (9 câu)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* GAD-7 */}
              <div className="astra-card p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#49C8DC]/20 text-[#49C8DC] border border-[#49C8DC]/40">
                      GAD-7 • Tầng 2
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
                      ✎ Bản nháp
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#F7F5FF]">{gad7Meta?.title || "Sàng lọc Lo âu GAD-7"}</h3>
                  <p className="text-xs text-[#A6A0BF] leading-relaxed">
                    7 câu hỏi sàng lọc lo âu lan tỏa trong <strong>2 tuần qua</strong>. Đề xuất khi GAD-2 ≥ 3.
                  </p>
                  <p className="text-[10px] text-[#716A8E]">
                    Phiên bản: {gad7Meta?.version || "GAD7-VI-DRAFT-1"} • Spitzer, Kroenke, Williams & Löwe (2006)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startTier2("GAD-7", false)}
                  className="w-full py-2.5 rounded-xl bg-[#211B38] border border-[#49C8DC]/50 text-xs font-semibold text-[#F7F5FF] hover:border-[#49C8DC] flex items-center justify-center gap-2"
                >
                  <span>Làm bài GAD-7 (7 câu)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
          </>
          )}

          {/* Independent Module: DASS-21 Stress Pilot */}
          <div
            className={`p-6 space-y-4 ${
              isLight
                ? "bg-[#FFFFFF] border border-[#DCE7E1] rounded-[24px] shadow-[0_10px_32px_-12px_rgba(47,53,50,0.08)]"
                : "astra-card border-[#49C8DC]/40"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-full border flex items-center gap-1 ${
                    isLight
                      ? "bg-[#E6F4EE] text-[#2F5952] border-[#A9C4AE]"
                      : "bg-[#49C8DC]/20 text-[#49C8DC] border-[#49C8DC]/40"
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" /> DASS-21 • CALM WELLNESS
                </span>
              </div>
              <span className={`text-xs ${isLight ? "text-[#6D756F]" : "text-[#A6A0BF]"}`}>
                Hồi tưởng: 1 tuần qua • 21 câu hỏi chuẩn hóa
              </span>
            </div>

            <div>
              <h3 className={`text-lg font-semibold ${isLight ? "text-[#2F3532]" : "text-[#F7F5FF]"}`}>
                Bài đánh giá Trầm cảm – Lo âu – Stress (DASS-21)
              </h3>
              <p className={`text-sm mt-1 leading-relaxed ${isLight ? "text-[#6D756F]" : "text-[#A6A0BF]"}`}>
                Trả lời nhẹ nhàng từng câu một về cảm nhận của bạn trong <strong>1 tuần qua</strong>. Kết quả phân tách
                rõ 3 nhóm Trầm cảm, Lo âu, Stress kèm gợi ý chăm sóc phù hợp và lưu vào lịch sử trên MongoDB Atlas.
              </p>
              <p className={`text-[11px] mt-1.5 ${isLight ? "text-[#7A847D]" : "text-[#716A8E]"}`}>
                Phiên bản: {dassMeta?.version || "DASS21-VI-DRAFT-1"} • Công thức: DASS21-X2 • Lovibond &amp; Lovibond (1995); Tran et al. (2013)
              </p>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => startDassStress(true)}
                className="px-5 py-2.5 rounded-full bg-[#326F65] hover:bg-[#285A52] text-white text-xs font-semibold flex items-center gap-2 transition-colors shadow-sm"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Làm bài DASS-21 đầy đủ (21 câu)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => startDassStress(false)}
                className={`px-5 py-2.5 rounded-full border text-xs font-semibold flex items-center gap-2 transition-colors ${
                  isLight
                    ? "bg-[#FFFFFF] border-[#DCE7E1] text-[#2F3532] hover:border-[#548E84]"
                    : "bg-[#211B38] border-[#302848] text-[#F7F5FF] hover:border-[#49C8DC]"
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Làm nhanh 7 mục Stress (Pilot)</span>
              </button>
            </div>
          </div>

          {/* Toggle Source & Verification Metadata Table */}
          <div className="astra-card p-4 space-y-3">
            <button
              type="button"
              onClick={() => setShowMetadataDetails(!showMetadataDetails)}
              className="w-full flex items-center justify-between text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF]"
            >
              <span className="flex items-center gap-2">
                <Info className="w-4 h-4 text-[#49C8DC]" />
                <span>Nguồn nghiên cứu, nguồn bản dịch & trạng thái xác minh từng bảng hỏi (✔ / ✎)</span>
              </span>
              <span>{showMetadataDetails ? "Ẩn" : "Xem chi tiết"}</span>
            </button>

            {showMetadataDetails && (
              <div className="space-y-2.5 pt-2 border-t border-[#302848] text-[11px]">
                {catalog.map((q) => (
                  <div key={q.code} className="p-3 rounded-xl bg-[#090813] border border-[#302848] space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#F7F5FF]">
                        {q.code} ({q.version}) — Ngôn ngữ: {q.language.toUpperCase()} • Hồi tưởng: {q.recall_period}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
                        {q.verification_label_vi}
                      </span>
                    </div>
                    <p className="text-[#A6A0BF]"><strong>Nguồn nghiên cứu:</strong> {q.research_source}</p>
                    <p className="text-[#716A8E]"><strong>Nguồn bản dịch:</strong> {q.translation_source}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== VIEW: ACTIVE DASS-21 CALM WELLNESS QUIZ ==================== */}
      {viewMode === "quiz_dass" && activeDef && activeQuestions.length > 0 && (
        <Dass21CalmExperience
          mode="quiz"
          questions={activeQuestions}
          options={activeDef.options}
          currentIdx={currentIdx}
          answers={answers}
          useFullDass21={useFullDass21}
          recallPeriod={activeDef.recall_period || "1 tuần qua"}
          questionnaireVersion={activeDef.version}
          researchSource={activeDef.research_source}
          translationSource={activeDef.translation_source}
          isSubmitting={isSubmitting}
          errorMsg={errorMsg}
          consentForResearch={consentForResearch}
          onConsentChange={setConsentForResearch}
          reflectionText={reflectionText}
          onReflectionChange={setReflectionText}
          standaloneSampleSaved={standaloneSampleSaved}
          onSaveStandaloneResearchSample={handleSaveStandaloneResearchSample}
          onSelectAnswer={handleSelectAnswer}
          onPrev={() => setCurrentIdx((p) => Math.max(0, p - 1))}
          onNext={() => setCurrentIdx((p) => Math.min(activeQuestions.length - 1, p + 1))}
          onSubmit={handleSubmitDassStress}
          onExitIncomplete={handleExitIncomplete}
          onBackToHub={() => setViewMode("hub")}
          onRetake={() => startDassStress(useFullDass21)}
        />
      )}

      {/* ==================== VIEW: ACTIVE QUIZ (PHQ-4 / TIER 2) ==================== */}
      {(viewMode === "quiz_phq4" || viewMode === "quiz_tier2") &&
        activeDef &&
        currentQuestion && (
          <div className="astra-card p-6 md:p-8 space-y-6">
            {/* Top metadata & progress */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#6457E8]">{activeDef.code}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
                    {currentQuestion.verification_mark} {activeDef.is_draft ? "Bản nháp" : "Đã đối chiếu"}
                  </span>
                  <span className="text-[10px] text-[#716A8E] font-mono">
                    ID: {currentQuestion.id} ({currentQuestion.original_item_id})
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[#A6A0BF]">
                    Câu {currentIdx + 1} / {activeQuestions.length}
                  </span>
                  <button
                    type="button"
                    onClick={handleExitIncomplete}
                    className="text-[11px] text-[#716A8E] hover:text-[#FF4D8D] flex items-center gap-1"
                  >
                    <PauseCircle className="w-3.5 h-3.5" />
                    <span>Tạm dừng</span>
                  </button>
                </div>
              </div>

              <div className="w-full bg-[#090813] h-2 rounded-full overflow-hidden border border-[#302848]">
                <div
                  className="bg-gradient-to-r from-[#6457E8] to-[#49C8DC] h-full transition-all duration-300"
                  style={{ width: `${((currentIdx + 1) / activeQuestions.length) * 100}%` }}
                />
              </div>

              {reusedItemIds.includes(currentQuestion.id) && (
                <div className="p-2.5 rounded-lg bg-[#49C8DC]/10 border border-[#49C8DC]/30 text-[11px] text-[#49C8DC]">
                  Câu trả lời này được tự động điền lại từ Tầng 1 trong cùng phiên làm bài (trùng mục hỏi, bản dịch, thang đáp án và khoảng thời gian 2 tuần qua). Bạn có thể giữ nguyên hoặc chỉnh sửa.
                </div>
              )}
            </div>

            {/* Question prompt */}
            <div
              className={`py-4 border-y space-y-2 ${
                isCurrentSafety ? "border-[#FF4D8D]/50 bg-[#FF4D8D]/5 px-4 rounded-xl" : "border-[#302848]/60"
              }`}
            >
              <p className="text-xs text-[#716A8E]">
                {isCurrentSafety
                  ? "CÂU HỎI AN TOÀN RIÊNG (KHÔNG cộng vào tổng điểm PHQ-4) • Khoảng thời gian: "
                  : "Khoảng thời gian hồi tưởng: "}
                <strong className="text-[#49C8DC]">{activeDef.recall_period}</strong>
              </p>
              <h2 className="text-base md:text-lg font-bold text-[#F7F5FF] leading-snug">
                {currentQuestion.text}
              </h2>
              {currentQuestion.subtext && (
                <p className="text-xs text-[#A6A0BF] italic">{currentQuestion.subtext}</p>
              )}
            </div>

            {/* Options */}
            <div className="space-y-2.5">
              {activeDef.options.map((opt) => {
                const isSelected = currentSelectedVal === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectAnswer(currentQuestion, opt.value)}
                    className={`w-full p-4 rounded-xl text-left text-xs font-medium border transition-all flex items-center justify-between ${
                      isSelected
                        ? "bg-[#211B38] border-[#6457E8] text-[#F7F5FF] shadow-[0_0_15px_rgba(100,87,232,0.25)]"
                        : "bg-[#090813] border-[#302848] text-[#A6A0BF] hover:bg-[#171329] hover:text-[#F7F5FF]"
                    }`}
                  >
                    <span>
                      <strong className="text-[#FFCB24] mr-2">[{opt.value}]</strong>
                      {opt.label}
                    </span>
                    <div
                      className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                        isSelected ? "border-[#6457E8] bg-[#6457E8]" : "border-[#302848]"
                      }`}
                    >
                      {isSelected && <span className="w-2 h-2 rounded-full bg-white" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Navigation */}
            <div className="flex items-center justify-between pt-4 border-t border-[#302848]">
              <button
                type="button"
                onClick={() => setCurrentIdx((p) => Math.max(0, p - 1))}
                disabled={currentIdx === 0}
                className="px-4 py-2 rounded-xl text-xs font-medium border border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF] disabled:opacity-30 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Câu trước</span>
              </button>

              <button
                type="button"
                disabled={currentSelectedVal === undefined || isSubmitting}
                onClick={() => {
                  if (!isLastQ) {
                    setCurrentIdx((p) => p + 1);
                  } else if (viewMode === "quiz_phq4") {
                    handleSubmitPhq4();
                  } else {
                    handleSubmitTier2();
                  }
                }}
                className="px-6 py-2.5 rounded-xl gradient-btn-primary text-xs font-semibold flex items-center gap-2 disabled:opacity-40"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang chấm điểm theo ID...</span>
                  </>
                ) : (
                  <>
                    <span>{isLastQ ? "Hoàn tất & Xem kết quả" : "Câu tiếp theo"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

      {/* ==================== VIEW: RESULT TIER 1 (PHQ-4) ==================== */}
      {viewMode === "result_phq4" && tier1Result && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="astra-card p-6 md:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#302848] gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-[#49C8DC] uppercase">
                    Kết quả Tầng 1 • PHQ-4 ({tier1Result.questionnaire_version})
                  </span>
                  {tier1Result.is_draft_instrument && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
                      ✎ Bản nháp
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-bold text-[#F7F5FF] mt-1">{tier1Result.severity_label_vi}</h2>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-center px-3 py-2 rounded-xl bg-[#090813] border border-[#302848]">
                  <p className="text-[10px] text-[#716A8E]">PHQ-2</p>
                  <p className={`text-lg font-extrabold ${tier1Result.recommend_phq9 ? "text-[#FFCB24]" : "text-[#10B981]"}`}>
                    {tier1Result.phq2_score}/6
                  </p>
                </div>
                <div className="text-center px-3 py-2 rounded-xl bg-[#090813] border border-[#302848]">
                  <p className="text-[10px] text-[#716A8E]">GAD-2</p>
                  <p className={`text-lg font-extrabold ${tier1Result.recommend_gad7 ? "text-[#FFCB24]" : "text-[#10B981]"}`}>
                    {tier1Result.gad2_score}/6
                  </p>
                </div>
                <div className="text-center px-3 py-2 rounded-xl bg-[#211B38] border border-[#6457E8]/40">
                  <p className="text-[10px] text-[#A6A0BF]">PHQ-4</p>
                  <p className="text-lg font-extrabold text-[#F7F5FF]">{tier1Result.phq4_score}/12</p>
                </div>
              </div>
            </div>

            <p className="text-xs text-[#F7F5FF] leading-relaxed bg-[#211B38]/60 p-4 rounded-xl border border-[#302848]">
              {tier1Result.interpretation_vi}
            </p>

            {/* Tier 2 Recommendations */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-[#FFCB24] uppercase tracking-wider">
                Đề xuất bước tiếp theo ở Tầng 2:
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tier1Result.recommend_phq9 && (
                  <div className="p-4 rounded-xl bg-[#6457E8]/15 border border-[#6457E8]/50 space-y-2.5">
                    <p className="text-xs font-bold text-[#F7F5FF]">Đề xuất PHQ-9 (PHQ-2 = {tier1Result.phq2_score} ≥ 3)</p>
                    <p className="text-[11px] text-[#A6A0BF]">
                      Tự động dùng lại câu trả lời PHQ-2 và câu an toàn (0) trong cùng phiên làm bài này.
                    </p>
                    <button
                      type="button"
                      onClick={() => startTier2("PHQ-9", true)}
                      className="w-full py-2 rounded-xl gradient-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <span>Tiếp tục sang PHQ-9</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {tier1Result.recommend_gad7 && (
                  <div className="p-4 rounded-xl bg-[#49C8DC]/15 border border-[#49C8DC]/50 space-y-2.5">
                    <p className="text-xs font-bold text-[#F7F5FF]">Đề xuất GAD-7 (GAD-2 = {tier1Result.gad2_score} ≥ 3)</p>
                    <p className="text-[11px] text-[#A6A0BF]">
                      Tự động dùng lại 2 câu trả lời GAD-2 trong cùng phiên làm bài này.
                    </p>
                    <button
                      type="button"
                      onClick={() => startTier2("GAD-7", true)}
                      className="w-full py-2 rounded-xl gradient-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <span>Tiếp tục sang GAD-7</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {!tier1Result.recommend_phq9 && !tier1Result.recommend_gad7 && (
                <p className="text-xs text-[#10B981] bg-[#10B981]/10 border border-[#10B981]/30 p-3.5 rounded-xl">
                  Cả PHQ-2 ({tier1Result.phq2_score}/6) và GAD-2 ({tier1Result.gad2_score}/6) đều dưới ngưỡng 3 — hiện không bắt buộc mở rộng PHQ-9 hay GAD-7.
                </p>
              )}
            </div>

            {/* Independent Stress Pilot Invitation (Invited for BOTH low and high PHQ-4 scores!) */}
            <div className="p-4 rounded-xl bg-[#090813] border border-[#49C8DC]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#49C8DC]">
                  Mời tham gia tự nguyện: Module Stress Độc lập (DASS-21 · Bản nháp Pilot)
                </p>
                <p className="text-[11px] text-[#A6A0BF]">
                  Dù điểm sàng lọc nhanh thấp hay cao, bạn đều có thể tự nguyện làm thêm 7 mục Stress (1 tuần qua) để theo dõi căng thẳng và hỗ trợ đánh giá AI toàn dải.
                </p>
              </div>
              <button
                type="button"
                onClick={() => startDassStress(false)}
                className="px-4 py-2 rounded-xl bg-[#211B38] border border-[#49C8DC]/50 text-xs font-semibold text-[#49C8DC] hover:bg-[#49C8DC]/10 flex-shrink-0"
              >
                Mở Module Stress
              </button>
            </div>

            {/* Mandatory Verbatim Disclaimer */}
            <div className="p-3.5 rounded-xl bg-[#090813] border border-[#FFCB24]/30 text-[11px] text-[#A6A0BF]">
              {MANDATORY_DISCLAIMER_VI}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#302848]">
              <button
                type="button"
                onClick={() => setViewMode("hub")}
                className="px-4 py-2 rounded-xl text-xs border border-[#302848] text-[#F7F5FF] hover:bg-[#211B38]"
              >
                Quay lại danh sách thang đo
              </button>
              <Link href="/history" className="px-4 py-2 rounded-xl gradient-btn-primary text-xs font-semibold">
                Xem lịch sử trên MongoDB Atlas
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ==================== VIEW: RESULT DASS-21 CALM WELLNESS ==================== */}
      {viewMode === "result_tier2" &&
        tier2Result &&
        tier2Result.questionnaire_code === "DASS21-STRESS" && (
          <Dass21CalmExperience
            mode="result"
            questions={activeQuestions}
            options={activeDef?.options || []}
            currentIdx={currentIdx}
            answers={answers}
            useFullDass21={useFullDass21}
            recallPeriod={tier2Result.recall_period || activeDef?.recall_period || "1 tuần qua"}
            questionnaireVersion={tier2Result.questionnaire_version || activeDef?.version}
            researchSource={activeDef?.research_source}
            translationSource={activeDef?.translation_source}
            isSubmitting={isSubmitting}
            errorMsg={errorMsg}
            consentForResearch={consentForResearch}
            onConsentChange={setConsentForResearch}
            reflectionText={reflectionText}
            onReflectionChange={setReflectionText}
            standaloneSampleSaved={standaloneSampleSaved}
            onSaveStandaloneResearchSample={handleSaveStandaloneResearchSample}
            onSelectAnswer={handleSelectAnswer}
            onPrev={() => setCurrentIdx((p) => Math.max(0, p - 1))}
            onNext={() => setCurrentIdx((p) => Math.min(activeQuestions.length - 1, p + 1))}
            onSubmit={handleSubmitDassStress}
            onExitIncomplete={handleExitIncomplete}
            result={tier2Result}
            onBackToHub={() => {
              setTier2Result(null);
              setViewMode("hub");
            }}
            onRetake={() => startDassStress(useFullDass21)}
          />
        )}

      {/* ==================== VIEW: RESULT TIER 2 (PHQ-9 / GAD-7) ==================== */}
      {viewMode === "result_tier2" &&
        tier2Result &&
        tier2Result.questionnaire_code !== "DASS21-STRESS" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="astra-card p-6 md:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#302848] gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-[#49C8DC] uppercase">
                    Kết quả sàng lọc • {tier2Result.questionnaire_code}
                  </span>
                  {tier2Result.questionnaire_version && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[#211B38] text-[#A6A0BF] border border-[#302848] font-mono">
                      {tier2Result.questionnaire_version}
                    </span>
                  )}
                  {tier2Result.is_draft_instrument && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
                      ✎ Bản nháp
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-bold text-[#F7F5FF] mt-1">{tier2Result.questionnaire_title}</h2>
                <p className="text-[11px] text-[#716A8E] mt-0.5">
                  Hoàn thành lúc: {formatDateVi(tier2Result.created_at)}
                  {tier2Result.recall_period ? ` • Hồi tưởng: ${tier2Result.recall_period}` : ""}
                </p>
              </div>

              {tier2Result.questionnaire_code === "DASS21-STRESS" ? (
                <div className="flex items-center gap-3">
                  <div className="text-center px-3.5 py-2 rounded-xl bg-[#090813] border border-[#302848]">
                    <p className="text-[10px] text-[#716A8E]">Điểm thô (7 mục)</p>
                    <p className="text-xl font-extrabold text-[#49C8DC]">{tier2Result.raw_score} / 21</p>
                  </div>
                  <div className="text-center px-3.5 py-2 rounded-xl bg-[#211B38] border border-[#FFCB24]/40">
                    <p className="text-[10px] text-[#A6A0BF]">Quy đổi (×2)</p>
                    <p className="text-xl font-extrabold text-[#FFCB24]">{tier2Result.converted_score} / 42</p>
                  </div>
                </div>
              ) : (
                <div className="text-right">
                  <span className="text-xs text-[#716A8E]">Tổng điểm:</span>
                  <p className="text-3xl font-extrabold text-[#FFCB24]">
                    {tier2Result.score} <span className="text-sm font-normal text-[#716A8E]">/ {tier2Result.max_score}</span>
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] flex items-center justify-between gap-3">
              <div>
                <span className="text-xs text-[#716A8E]">Phân loại tham chiếu (tự báo cáo):</span>
                <p className="text-sm font-bold text-[#F7F5FF] mt-0.5">{tier2Result.severity_label_vi}</p>
              </div>
              <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                Đã lưu lên MongoDB Atlas
              </span>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#A6A0BF] uppercase tracking-wider">Giải thích:</h4>
              <p className="text-xs text-[#F7F5FF] leading-relaxed bg-[#211B38]/60 p-4 rounded-xl border border-[#302848]">
                {tier2Result.interpretation_vi}
              </p>
            </div>

            {tier2Result.recommendations_vi.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#A6A0BF] uppercase tracking-wider">Gợi ý bước tiếp theo:</h4>
                <div className="space-y-2">
                  {tier2Result.recommendations_vi.map((rec, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 text-xs text-[#F7F5FF]">
                      <CheckCircle className="w-4 h-4 text-[#10B981] flex-shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Research sample confirmation OR optional post-submit consent */}
            {tier2Result.research_sample_saved ? (
              <div className="p-3.5 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-xs text-[#10B981]">
                Đã ghi nhận mẫu nghiên cứu ẩn danh với mã người tham gia <strong>{tier2Result.participant_code}</strong> (không kèm tên, email, địa chỉ hoặc ngày sinh).
              </div>
            ) : tier2Result.questionnaire_code === "DASS21-STRESS" && !standaloneSampleSaved ? (
              <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-3">
                <div className="flex items-start gap-2">
                  <input
                    id="post-consent-research"
                    type="checkbox"
                    checked={consentForResearch}
                    onChange={(e) => setConsentForResearch(e.target.checked)}
                    className="mt-1 accent-[#49C8DC]"
                  />
                  <label htmlFor="post-consent-research" className="text-xs text-[#A6A0BF] cursor-pointer">
                    <strong className="text-[#F7F5FF]">Tùy chọn nghiên cứu tự nguyện:</strong> Đồng ý ghép điểm Stress này
                    với một đoạn văn ngắn bạn tự viết về <strong>1 tuần qua</strong> (lưu ẩn danh theo mã người tham gia).
                  </label>
                </div>
                {consentForResearch && (
                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      value={reflectionText}
                      onChange={(e) => setReflectionText(e.target.value)}
                      placeholder="Chia sẻ ngắn gọn về cảm nhận căng thẳng trong 1 tuần qua (tối thiểu 10 ký tự)..."
                      className="w-full bg-[#171329] border border-[#302848] rounded-xl p-3 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#49C8DC]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveStandaloneResearchSample}
                      disabled={reflectionText.trim().length < 10}
                      className="px-4 py-2 rounded-xl gradient-btn-primary text-xs font-semibold disabled:opacity-40"
                    >
                      Lưu đoạn văn nghiên cứu ẩn danh
                    </button>
                  </div>
                )}
              </div>
            ) : standaloneSampleSaved ? (
              <div className="p-3.5 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-xs text-[#10B981]">
                {standaloneSampleSaved}
              </div>
            ) : null}

            {/* Mandatory Verbatim Disclaimer */}
            <div className="p-3.5 rounded-xl bg-[#090813] border border-[#FFCB24]/40 text-xs text-[#F7F5FF] flex items-start gap-2">
              <FileWarning className="w-4 h-4 text-[#FFCB24] flex-shrink-0 mt-0.5" />
              <span>{MANDATORY_DISCLAIMER_VI}</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#302848]">
              <button
                type="button"
                onClick={() => {
                  setTier2Result(null);
                  setViewMode("hub");
                }}
                className="px-4 py-2 rounded-xl text-xs font-medium border border-[#302848] text-[#F7F5FF] hover:bg-[#211B38] flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Thực hiện bài sàng lọc khác</span>
              </button>

              <Link
                href="/history"
                className="px-4 py-2 rounded-xl text-xs font-semibold gradient-btn-primary flex items-center gap-1.5"
              >
                <History className="w-3.5 h-3.5" />
                <span>Xem lịch sử trên /history</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
