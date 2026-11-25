"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  PauseCircle,
  BookOpen,
  HeartHandshake,
  PhoneCall,
  History,
  RefreshCw,
  Info,
  ShieldCheck,
  HelpCircle,
} from "lucide-react";
import { CRISIS_HOTLINE_VI, formatDateVi } from "@/lib/utils";
import { useUserTheme } from "@/features/theme/ThemeContext";

export interface DassQuestionItem {
  id: string;
  original_item_id: string;
  order: number;
  subscale?: string;
  verification_mark: "✔" | "✎";
  text: string;
  subtext?: string | null;
}

export interface DassOption {
  value: number;
  label: string;
}

export interface DassSubmittedResult {
  id: string;
  questionnaire_code: string;
  questionnaire_title: string;
  score: number | null;
  max_score: number;
  raw_score?: number;
  converted_score?: number;
  severity_level: string | null;
  severity_label_vi: string;
  interpretation_vi: string;
  recommendations_vi: string[];
  questionnaire_version?: string;
  scoring_version?: string;
  recall_period?: string;
  research_sample_saved?: boolean;
  participant_code?: string | null;
  created_at: string;
  disclaimer: string;
}

interface SubscaleSummary {
  key: "depression" | "anxiety" | "stress";
  title: string;
  rawScore: number;
  convertedScore: number;
  levelLabel: string;
  interpretation: string;
  suggestions: string[];
}

const DEPRESSION_IDS = ["DASS_03", "DASS_05", "DASS_10", "DASS_13", "DASS_16", "DASS_17", "DASS_21"];
const ANXIETY_IDS = ["DASS_02", "DASS_04", "DASS_07", "DASS_09", "DASS_15", "DASS_19", "DASS_20"];
const STRESS_IDS = ["DASS_01", "DASS_06", "DASS_08", "DASS_11", "DASS_12", "DASS_14", "DASS_18"];

// Concise button labels preserving exact 0-3 DASS-21 scale meaning; full verbatim wording shown in guidance.
const CONCISE_DASS_LABELS: Record<number, string> = {
  0: "Không đúng với tôi",
  1: "Đúng một phần / thỉnh thoảng",
  2: "Đúng phần nhiều / thường xuyên",
  3: "Hoàn toàn đúng / hầu hết thời gian",
};

function evaluateSubscale(
  key: "depression" | "anxiety" | "stress",
  answers: Record<string, number>
): SubscaleSummary {
  const ids = key === "depression" ? DEPRESSION_IDS : key === "anxiety" ? ANXIETY_IDS : STRESS_IDS;
  const rawScore = ids.reduce((sum, id) => sum + (typeof answers[id] === "number" ? answers[id] : 0), 0);
  const convertedScore = rawScore * 2;

  if (key === "depression") {
    let levelLabel = "Bình thường";
    let interpretation =
      "Trong 1 tuần qua, các biểu hiện liên quan đến giảm hứng thú hoặc khí sắc trầm lắng nằm trong ngưỡng bình thường.";
    let suggestions = [
      "Duy trì các hoạt động tạo niềm vui nhỏ mỗi ngày và tiếp xúc ánh sáng tự nhiên.",
      "Giữ kết nối đều đặn với người thân, bạn bè mà bạn cảm thấy thoải mái.",
    ];
    if (convertedScore >= 28) {
      levelLabel = "Rất cao (cần quan tâm sớm)";
      interpretation =
        "Các biểu hiện mệt mỏi tinh thần, mất hứng thú hoặc cảm giác chán nản đang ở mức rất đáng chú ý trong 1 tuần qua.";
      suggestions = [
        "Nên trao đổi sớm với chuyên gia tâm lý hoặc bác sĩ để được lắng nghe và đồng hành chuyên sâu.",
        "Chia nhỏ các việc cần làm trong ngày, ưu tiên nghỉ ngơi và chia sẻ với một người tin cậy.",
      ];
    } else if (convertedScore >= 21) {
      levelLabel = "Cao";
      interpretation =
        "Bạn đang trải qua mức độ chán nản hoặc suy giảm động lực khá rõ rệt trong tuần vừa qua.";
      suggestions = [
        "Cân nhắc đặt lịch trò chuyện cùng chuyên gia tham vấn tâm lý.",
        "Tránh tự tạo áp lực quá mức; duy trì giờ ngủ đều và vận động nhẹ 15–20 phút.",
      ];
    } else if (convertedScore >= 14) {
      levelLabel = "Trung bình";
      interpretation =
        "Có một số dấu hiệu giảm năng lượng và hứng thú đáng lưu ý trong 1 tuần gần đây.";
      suggestions = [
        "Ghi lại những điều nhỏ khiến bạn cảm thấy dễ chịu trong nhật ký cảm xúc.",
        "Chia sẻ cảm nhận hiện tại với người thân hoặc cân nhắc trò chuyện cùng chuyên gia nếu kéo dài.",
      ];
    } else if (convertedScore >= 10) {
      levelLabel = "Nhẹ";
      interpretation =
        "Xuất hiện một vài dấu hiệu trầm lắng nhẹ trong tuần qua, có thể liên quan đến mệt mỏi hoặc thay đổi nhịp sống.";
      suggestions = [
        "Cho phép bản thân nghỉ ngơi xen kẽ và sắp xếp lại lịch sinh hoạt nhẹ nhàng hơn.",
        "Theo dõi lại cảm xúc của mình sau 1–2 tuần.",
      ];
    }
    return { key, title: "Trầm cảm", rawScore, convertedScore, levelLabel, interpretation, suggestions };
  }

  if (key === "anxiety") {
    let levelLabel = "Bình thường";
    let interpretation =
      "Các biểu hiện lo lắng hay phản ứng căng thẳng cơ thể (tim đập nhanh, bồn chồn) ở mức bình thường trong 1 tuần qua.";
    let suggestions = [
      "Duy trì nhịp thở chậm, ngủ đủ giấc và hạn chế nạp quá nhiều caffeine vào buổi tối.",
      "Giữ thói quen vận động nhẹ giúp cơ thể thư giãn ổn định.",
    ];
    if (convertedScore >= 20) {
      levelLabel = "Rất cao (cần quan tâm sớm)";
      interpretation =
        "Mức độ lo âu và các phản ứng cơ thể khi căng thẳng đang ở ngưỡng rất đáng chú ý trong tuần qua.";
      suggestions = [
        "Khuyến khích trao đổi trực tiếp với chuyên gia tâm lý hoặc bác sĩ để được hỗ trợ phù hợp.",
        "Thực hành bài tập thở chậm 4–6 nhịp và giảm bớt các tác nhân gây quá tải thông tin.",
      ];
    } else if (convertedScore >= 15) {
      levelLabel = "Cao";
      interpretation =
        "Bạn có nhiều biểu hiện hồi hộp, lo lắng hoặc cảm giác bồn chồn khó kiểm soát trong 1 tuần qua.";
      suggestions = [
        "Cân nhắc tham vấn chuyên gia để học các kỹ thuật điều hòa lo âu bài bản.",
        "Thử kỹ thuật định tâm 5-4-3-2-1 khi thấy nhịp tim tăng nhanh hoặc suy nghĩ dồn dập.",
      ];
    } else if (convertedScore >= 10) {
      levelLabel = "Trung bình";
      interpretation =
        "Các dấu hiệu lo âu ở mức trung bình, có thể ảnh hưởng phần nào tới sự tập trung và giấc ngủ.";
      suggestions = [
        "Dành 5–10 phút mỗi tối để hít thở sâu, giãn cơ hoặc nghe âm thanh dịu nhẹ.",
        "Viết ra các mối lo chính và tách riêng điều bạn có thể kiểm soát hôm nay.",
      ];
    } else if (convertedScore >= 8) {
      levelLabel = "Nhẹ";
      interpretation =
        "Có một chút lo lắng nhẹ hoặc cảm giác bồn chồn thoáng qua trong tuần gần đây.";
      suggestions = [
        "Duy trì khoảng nghỉ ngắn giữa giờ làm việc/học tập và uống đủ nước.",
        "Theo dõi thêm trong 1–2 tuần tới để quan sát xu hướng.",
      ];
    }
    return { key, title: "Lo âu", rawScore, convertedScore, levelLabel, interpretation, suggestions };
  }

  // Stress
  let levelLabel = "Bình thường";
  let interpretation =
    "Mức độ căng thẳng và áp lực thần kinh trong 1 tuần qua đang nằm trong ngưỡng cân bằng.";
  let suggestions = [
    "Tiếp tục duy trì nhịp làm việc – nghỉ ngơi điều độ và những thói quen chăm sóc bản thân hiệu quả.",
  ];
  if (convertedScore >= 34) {
    levelLabel = "Rất cao (cần quan tâm sớm)";
    interpretation =
      "Bạn đang chịu áp lực căng thẳng rất lớn, dễ quá tải và khó thả lỏng trong 1 tuần qua.";
    suggestions = [
      "Nên trao đổi sớm với chuyên gia tâm lý hoặc bác sĩ để được hỗ trợ giảm tải an toàn.",
      "Tạm gác các đầu việc chưa khẩn cấp và chia sẻ gánh nặng với người đáng tin cậy.",
    ];
  } else if (convertedScore >= 26) {
    levelLabel = "Cao";
    interpretation =
      "Mức độ căng thẳng đang khá cao, cơ thể và tinh thần có dấu hiệu khó thư giãn trong tuần qua.";
    suggestions = [
      "Cân nhắc đặt lịch tham vấn cùng chuyên gia để xây dựng kế hoạch quản trị áp lực.",
      "Rà soát lại khối lượng công việc và dành thời gian nghỉ ngơi trọn vẹn không màn hình.",
    ];
  } else if (convertedScore >= 19) {
    levelLabel = "Trung bình";
    interpretation =
      "Căng thẳng ở mức trung bình, cho thấy bạn đang chịu một số áp lực đáng chú ý trong tuần gần đây.";
    suggestions = [
      "Thực hành thư giãn ngắn (đi bộ chậm, hít thở sâu 5 phút) vào giữa ngày.",
      "Sắp xếp lại thứ tự ưu tiên và đặt ranh giới nghỉ ngơi rõ ràng vào buổi tối.",
    ];
  } else if (convertedScore >= 15) {
    levelLabel = "Nhẹ";
    interpretation =
      "Có dấu hiệu căng thẳng nhẹ trong 1 tuần qua, thường gặp khi lịch trình bận rộn hơn bình thường.";
    suggestions = [
      "Ngủ đủ giấc, giãn cơ nhẹ và cho mình khoảng thời gian thả lỏng mỗi ngày.",
      "Đánh giá lại sau 1–2 tuần để theo dõi sự cải thiện.",
    ];
  }
  return { key, title: "Stress (Căng thẳng)", rawScore, convertedScore, levelLabel, interpretation, suggestions };
}

interface Dass21CalmExperienceProps {
  mode: "quiz" | "result";
  questions: DassQuestionItem[];
  options: DassOption[];
  currentIdx: number;
  answers: Record<string, number>;
  useFullDass21: boolean;
  recallPeriod: string;
  questionnaireVersion?: string;
  researchSource?: string;
  translationSource?: string;
  isSubmitting: boolean;
  errorMsg: string | null;
  consentForResearch: boolean;
  onConsentChange: (val: boolean) => void;
  reflectionText: string;
  onReflectionChange: (val: string) => void;
  standaloneSampleSaved: string | null;
  onSaveStandaloneResearchSample: () => void;
  onSelectAnswer: (q: DassQuestionItem, value: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onSubmit: () => void;
  onExitIncomplete: () => void;
  result?: DassSubmittedResult | null;
  onBackToHub: () => void;
  onRetake: () => void;
}

export function Dass21CalmExperience({
  mode,
  questions,
  options,
  currentIdx,
  answers,
  useFullDass21,
  recallPeriod,
  questionnaireVersion,
  researchSource,
  translationSource,
  isSubmitting,
  errorMsg,
  consentForResearch,
  onConsentChange,
  reflectionText,
  onReflectionChange,
  standaloneSampleSaved,
  onSaveStandaloneResearchSample,
  onSelectAnswer,
  onPrev,
  onNext,
  onSubmit,
  onExitIncomplete,
  result,
  onBackToHub,
  onRetake,
}: Dass21CalmExperienceProps) {
  const { isLight } = useUserTheme();
  const [showScienceDetails, setShowScienceDetails] = useState(false);
  const [showScaleGuide, setShowScaleGuide] = useState(false);

  const currentQuestion = questions[currentIdx];
  const isLastQ = currentIdx === questions.length - 1;
  const currentSelectedVal = currentQuestion ? answers[currentQuestion.id] : undefined;
  const progressPct = questions.length > 0 ? Math.round(((currentIdx + 1) / questions.length) * 100) : 0;

  const subscaleSummaries = useMemo<SubscaleSummary[]>(() => {
    if (mode !== "result") return [];
    const hasAll21 =
      useFullDass21 ||
      (DEPRESSION_IDS.every((id) => typeof answers[id] === "number") &&
        ANXIETY_IDS.every((id) => typeof answers[id] === "number") &&
        STRESS_IDS.every((id) => typeof answers[id] === "number"));

    if (hasAll21) {
      return [
        evaluateSubscale("depression", answers),
        evaluateSubscale("anxiety", answers),
        evaluateSubscale("stress", answers),
      ];
    }
    return [evaluateSubscale("stress", answers)];
  }, [mode, useFullDass21, answers]);

  // Synchronized Calm Wellness tokens (WCAG AA Verified Light + Dark Mode)
  const t = isLight
    ? {
        cardBg: "bg-[#FFFFFF]",
        cardBorder: "border-[#DCE7E1]",
        cardShadow: "shadow-[0_10px_32px_-12px_rgba(47,53,50,0.08)]",
        textPrimary: "text-[#2F3532]",
        textSecondary: "text-[#52645D]",
        surfaceSoft: "bg-[#F7F4EC]/75",
        surfaceMuted: "bg-[#F3F8F5]",
        progressTrack: "bg-[#E2ECE7]",
        progressFill: "bg-[#326F65]",
        accentBadge: "bg-[#D5E7F2] text-[#244F68] border-[#AFCFE6]",
        optionBase: "bg-[#FFFFFF] border-[#DCE7E1] text-[#2F3532] hover:bg-[#F3F9F6] hover:border-[#326F65]/60",
        optionSelected: "bg-[#DCEDE6] border-[#326F65] text-[#1F2925] shadow-[0_2px_10px_rgba(50,111,101,0.14)]",
        optionRadioIdle: "border-[#B6C9BF] bg-white",
        optionRadioSelected: "border-[#326F65] bg-[#326F65] text-white",
        btnPrimary: "bg-[#326F65] hover:bg-[#285A52] active:bg-[#1F4841] text-white shadow-sm",
        btnSecondary: "bg-[#FFFFFF] hover:bg-[#F3F8F5] border-[#DCE7E1] text-[#2F3532]",
        inputBg: "bg-[#FFFFFF] border-[#DCE7E1] text-[#2F3532] placeholder-[#586B64]",
        divider: "border-[#DCE7E1]",
        pillBadge: "bg-[#DCEDE6] text-[#28594F] border-[#A9C4AE]",
      }
    : {
        cardBg: "bg-[#1A2933]",
        cardBorder: "border-[#36515A]",
        cardShadow: "shadow-[0_14px_38px_-14px_rgba(0,0,0,0.45)]",
        textPrimary: "text-[#EDF5F2]",
        textSecondary: "text-[#B5C8C5]",
        surfaceSoft: "bg-[#142129]",
        surfaceMuted: "bg-[#233741]",
        progressTrack: "bg-[#263C46]",
        progressFill: "bg-[#75B8AC]",
        accentBadge: "bg-[#1C3140] text-[#CBE4F5] border-[#36515A]",
        optionBase: "bg-[#233741] border-[#36515A] text-[#EDF5F2] hover:bg-[#29414C] hover:border-[#75B8AC]",
        optionSelected: "bg-[#1E3634] border-[#75B8AC] text-[#F5FAF7] shadow-[0_2px_12px_rgba(117,184,172,0.18)]",
        optionRadioIdle: "border-[#4D6A74] bg-[#1A2933]",
        optionRadioSelected: "border-[#75B8AC] bg-[#75B8AC] text-[#111B27]",
        btnPrimary: "bg-[#75B8AC] hover:bg-[#5FA699] active:bg-[#4F9488] text-[#111B27] font-semibold shadow-sm",
        btnSecondary: "bg-[#233741] hover:bg-[#2B434F] border-[#36515A] text-[#EDF5F2]",
        inputBg: "bg-[#142129] border-[#36515A] text-[#EDF5F2] placeholder-[#9DB4B0]",
        divider: "border-[#36515A]",
        pillBadge: "bg-[#1E3634] text-[#CBEAE2] border-[#75B8AC]/50",
      };

  return (
    <div className="w-full max-w-[800px] mx-auto space-y-5">
      {/* Subtle Calm Header above the single white card (No nested cream box!) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <p className={`text-[14px] font-medium tracking-wide ${isLight ? "text-[#548E84]" : "text-[#8DBDDC]"}`}>
            Lắng nghe cảm xúc của bạn
          </p>
        </div>

        {mode === "quiz" && (
          <button
            type="button"
            onClick={onExitIncomplete}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-[13px] font-medium transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8DBDDC] ${t.btnSecondary}`}
          >
            <PauseCircle className="w-3.5 h-3.5 text-[#548E84]" aria-hidden="true" />
            <span>Tạm dừng</span>
          </button>
        )}
      </div>

      {/* ==================== SINGLE CENTERED QUIZ CARD ==================== */}
      {mode === "quiz" && currentQuestion && (
        <div
          className={`${t.cardBg} border ${t.cardBorder} ${t.cardShadow} rounded-[24px] p-6 sm:p-8 md:p-10 space-y-7`}
        >
          {/* Progress header with clear mint-teal bar */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3 text-[14px] sm:text-[15px] font-medium">
              <span className={t.textPrimary}>
                Câu {currentIdx + 1} / {questions.length}
              </span>
              <span className={t.textSecondary}>{progressPct}%</span>
            </div>
            <div
              className={`w-full h-2.5 rounded-full overflow-hidden ${t.progressTrack}`}
              role="progressbar"
              aria-valuenow={currentIdx + 1}
              aria-valuemin={1}
              aria-valuemax={questions.length}
              aria-label={`Tiến độ bài đánh giá: Câu ${currentIdx + 1} trên ${questions.length}`}
            >
              <div
                className={`h-full rounded-full ${t.progressFill} transition-all duration-300 motion-reduce:transition-none`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Question content (No D/A/S tags or subscale labels) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={`text-[15px] font-normal leading-[1.6] ${t.textSecondary}`}>
                Mức độ phù hợp với bạn trong <strong>{recallPeriod}</strong>:
              </p>
              <button
                type="button"
                onClick={() => setShowScaleGuide((prev) => !prev)}
                className={`inline-flex items-center gap-1 text-[13px] font-medium transition-colors ${
                  isLight ? "text-[#548E84] hover:text-[#3F7068]" : "text-[#8DBDDC] hover:text-[#AFCFE6]"
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showScaleGuide ? "Ẩn giải thích thang điểm" : "Giải thích thang 0–3"}</span>
              </button>
            </div>

            {showScaleGuide && (
              <div className={`p-3.5 rounded-[16px] border ${t.cardBorder} ${t.surfaceMuted} text-[13px] leading-[1.55] space-y-1 ${t.textSecondary}`}>
                {options.map((opt) => (
                  <p key={opt.value}>
                    <strong className={t.textPrimary}>{opt.value}:</strong> {opt.label}
                  </p>
                ))}
              </div>
            )}

            <h2
              className={`text-[22px] sm:text-[24px] md:text-[27px] font-semibold leading-[1.45] tracking-[-0.01em] pt-1 ${t.textPrimary}`}
            >
              {currentQuestion.text}
            </h2>
          </div>

          {/* 4 Pill-shaped radio options: 2x2 on desktop, 1 col on mobile */}
          <fieldset className="space-y-3">
            <legend className="sr-only">{currentQuestion.text}</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {options.map((opt) => {
                const isSelected = currentSelectedVal === opt.value;
                const radioId = `dass-q-${currentQuestion.id}-opt-${opt.value}`;
                const displayLabel = CONCISE_DASS_LABELS[opt.value] || opt.label;
                return (
                  <label
                    key={opt.value}
                    htmlFor={radioId}
                    title={opt.label}
                    className={`group relative flex items-center justify-between gap-3 min-h-[68px] px-5 py-4 rounded-[20px] border-2 cursor-pointer select-none transition-all duration-150 motion-reduce:transition-none focus-within:ring-2 focus-within:ring-[#8DBDDC] focus-within:ring-offset-2 ${
                      isLight ? "focus-within:ring-offset-white" : "focus-within:ring-offset-[#1C2321]"
                    } ${isSelected ? t.optionSelected : t.optionBase}`}
                  >
                    <input
                      id={radioId}
                      type="radio"
                      name={`dass_question_${currentQuestion.id}`}
                      value={opt.value}
                      checked={isSelected}
                      onChange={() => onSelectAnswer(currentQuestion, opt.value)}
                      className="sr-only"
                    />
                    <span className="text-[16px] font-medium leading-[1.45]">
                      {displayLabel}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors motion-reduce:transition-none ${
                        isSelected ? t.optionRadioSelected : t.optionRadioIdle
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.75]" />}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Optional voluntary research consent on final question */}
          {isLastQ && (
            <div className={`p-4 rounded-[18px] border ${t.cardBorder} ${t.surfaceSoft} space-y-3`}>
              <label
                htmlFor="calm-consent-research"
                className={`flex items-start gap-3 text-[14px] leading-[1.6] cursor-pointer ${t.textSecondary}`}
              >
                <input
                  id="calm-consent-research"
                  type="checkbox"
                  checked={consentForResearch}
                  onChange={(e) => onConsentChange(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#548E84] rounded shrink-0"
                />
                <span>
                  <strong className={t.textPrimary}>Tùy chọn đóng góp nghiên cứu (Tự nguyện):</strong> Tôi đồng ý lưu
                  ẩn danh đoạn chia sẻ ngắn bên dưới cùng kết quả tự đánh giá của <strong>{recallPeriod}</strong> (không
                  kèm tên, email hay thông tin cá nhân).
                </span>
              </label>
              {consentForResearch && (
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={reflectionText}
                  onChange={(e) => onReflectionChange(e.target.value)}
                  placeholder="Chia sẻ ngắn gọn về cảm nhận của bạn trong 1 tuần qua (tối thiểu 10 ký tự)..."
                  className={`w-full rounded-[14px] border p-3.5 text-[15px] leading-[1.5] focus:outline-none focus:ring-2 focus:ring-[#8DBDDC] resize-none ${t.inputBg}`}
                />
              )}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-4 rounded-[16px] border border-[#D98B8B]/50 bg-[#FDF2F2] text-[#7F2E2E] text-[14px] font-medium"
            >
              {errorMsg}
            </div>
          )}

          {/* Navigation Buttons */}
          <div className={`flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-5 border-t ${t.divider}`}>
            <button
              type="button"
              onClick={onPrev}
              disabled={currentIdx === 0}
              className={`min-h-[48px] px-6 py-2.5 rounded-full border text-[15px] font-medium inline-flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8DBDDC] ${t.btnSecondary}`}
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Quay lại</span>
            </button>

            <button
              type="button"
              disabled={currentSelectedVal === undefined || isSubmitting}
              onClick={() => {
                if (!isLastQ) {
                  onNext();
                } else {
                  onSubmit();
                }
              }}
              className={`min-h-[48px] px-8 py-2.5 rounded-full text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8DBDDC] ${t.btnPrimary}`}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Đang lưu kết quả...</span>
                </>
              ) : (
                <>
                  <span>{isLastQ ? "Xem kết quả" : "Tiếp tục"}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ==================== SINGLE CENTERED RESULT CARD ==================== */}
      {mode === "result" && result && (
        <div
          className={`${t.cardBg} border ${t.cardBorder} ${t.cardShadow} rounded-[24px] p-6 sm:p-8 md:p-10 space-y-7`}
        >
          {/* Result Header */}
          <div className={`pb-5 border-b ${t.divider} space-y-1.5`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[13px] font-medium ${t.pillBadge}`}>
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Đã lưu vào lịch sử</span>
              </span>
              <span className={`text-[13px] ${t.textSecondary}`}>
                {formatDateVi(result.created_at)}
              </span>
            </div>
            <h2 className={`text-[24px] sm:text-[27px] font-semibold leading-[1.35] ${t.textPrimary}`}>
              Kết quả tự đánh giá DASS-21
            </h2>
            <p className={`text-[15px] leading-[1.6] ${t.textSecondary}`}>
              Tổng hợp cảm nhận của bạn trong <strong>{result.recall_period || recallPeriod}</strong> theo từng nhóm trạng thái.
            </p>
          </div>

          {/* 3 Subscale Result Cards (Trầm cảm, Lo âu, Stress) */}
          <div className="space-y-4">
            {subscaleSummaries.map((sub) => (
              <div
                key={sub.key}
                className={`p-5 rounded-[20px] border ${t.cardBorder} ${t.surfaceSoft} space-y-3`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className={`text-[18px] sm:text-[19px] font-semibold ${t.textPrimary}`}>
                    {sub.title}
                  </h3>
                  <span
                    className={`inline-flex items-center px-3.5 py-1 rounded-full border text-[13px] font-medium ${t.accentBadge}`}
                  >
                    Mức tham chiếu: {sub.levelLabel}
                  </span>
                </div>

                <p className={`text-[15px] leading-[1.6] ${t.textPrimary}`}>
                  {sub.interpretation}
                </p>

                <div className="space-y-1.5 pt-1">
                  <p className={`text-[14px] font-semibold ${t.textSecondary}`}>
                    Gợi ý hoạt động hỗ trợ phù hợp:
                  </p>
                  <ul className="space-y-1.5">
                    {sub.suggestions.map((tip, idx) => (
                      <li
                        key={idx}
                        className={`flex items-start gap-2.5 text-[14px] sm:text-[15px] leading-[1.55] ${t.textSecondary}`}
                      >
                        <span
                          aria-hidden="true"
                          className="mt-2 w-2 h-2 rounded-full bg-[#548E84] shrink-0"
                        />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>

          {/* Collapsible "Xem chi tiết khoa học" */}
          <div className={`rounded-[18px] border ${t.cardBorder} overflow-hidden`}>
            <button
              type="button"
              onClick={() => setShowScienceDetails((prev) => !prev)}
              aria-expanded={showScienceDetails}
              className={`w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left text-[15px] font-semibold transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8DBDDC] ${t.surfaceMuted} ${t.textPrimary}`}
            >
              <span className="inline-flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#548E84]" aria-hidden="true" />
                <span>Xem chi tiết khoa học &amp; điểm số quy đổi</span>
              </span>
              {showScienceDetails ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            {showScienceDetails && (
              <div className={`p-5 space-y-4 border-t ${t.divider} text-[14px] leading-[1.6] ${t.textSecondary}`}>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {subscaleSummaries.map((sub) => (
                    <div
                      key={sub.key}
                      className={`p-3.5 rounded-[14px] border ${t.cardBorder} ${t.cardBg} space-y-1`}
                    >
                      <p className={`text-[13px] font-medium ${t.textSecondary}`}>{sub.title}</p>
                      <p className={`text-[20px] font-semibold ${t.textPrimary}`}>
                        {sub.convertedScore} <span className={`text-[13px] font-normal ${t.textSecondary}`}>/ 42</span>
                      </p>
                      <p className={`text-[12px] ${t.textSecondary}`}>Điểm thô (7 câu): {sub.rawScore} / 21 (×2)</p>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <p className={`font-semibold ${t.textPrimary}`}>Ngưỡng tham chiếu DASS-21 (Lovibond &amp; Lovibond, 1995):</p>
                  <p>• <strong>Trầm cảm:</strong> Bình thường (0–9), Nhẹ (10–13), Trung bình (14–20), Nặng (21–27), Rất nặng (≥ 28).</p>
                  <p>• <strong>Lo âu:</strong> Bình thường (0–7), Nhẹ (8–9), Trung bình (10–14), Nặng (15–19), Rất nặng (≥ 20).</p>
                  <p>• <strong>Stress:</strong> Bình thường (0–14), Nhẹ (15–18), Trung bình (19–25), Nặng (26–33), Rất nặng (≥ 34).</p>
                </div>

                <div className={`pt-3 border-t ${t.divider} space-y-1 text-[13px]`}>
                  {questionnaireVersion && (
                    <p>
                      <strong>Phiên bản bảng hỏi:</strong> {questionnaireVersion} (Công thức:{" "}
                      {result.scoring_version || "DASS21-X2"})
                    </p>
                  )}
                  <p>
                    <strong>Nguồn tham khảo:</strong>{" "}
                    {researchSource ||
                      "Lovibond & Lovibond (1995); Tran, Tran & Fisher (2013); phiên bản DASS-21 tiếng Việt tham chiếu Trắc nghiệm tâm lý Bệnh viện Bạch Mai."}
                  </p>
                  {translationSource && (
                    <p>
                      <strong>Ghi chú bản dịch:</strong> {translationSource}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Optional post-submit research reflection */}
          {result.research_sample_saved ? (
            <div className={`p-4 rounded-[16px] border ${t.cardBorder} ${t.surfaceMuted} text-[14px] ${t.textPrimary}`}>
              Đã ghi nhận mẫu nghiên cứu ẩn danh với mã <strong>{result.participant_code}</strong>.
            </div>
          ) : !standaloneSampleSaved ? (
            <div className={`p-4 rounded-[18px] border ${t.cardBorder} ${t.surfaceSoft} space-y-3`}>
              <label
                htmlFor="calm-post-research"
                className={`flex items-start gap-3 text-[14px] leading-[1.6] cursor-pointer ${t.textSecondary}`}
              >
                <input
                  id="calm-post-research"
                  type="checkbox"
                  checked={consentForResearch}
                  onChange={(e) => onConsentChange(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#548E84] rounded shrink-0"
                />
                <span>
                  <strong className={t.textPrimary}>Tùy chọn nghiên cứu tự nguyện:</strong> Đồng ý lưu ẩn danh một đoạn
                  chia sẻ ngắn về <strong>1 tuần qua</strong> để hỗ trợ cải thiện hệ thống.
                </span>
              </label>
              {consentForResearch && (
                <div className="space-y-2.5">
                  <textarea
                    rows={3}
                    value={reflectionText}
                    onChange={(e) => onReflectionChange(e.target.value)}
                    placeholder="Chia sẻ ngắn gọn về cảm nhận của bạn trong 1 tuần qua (tối thiểu 10 ký tự)..."
                    className={`w-full rounded-[14px] border p-3.5 text-[15px] leading-[1.5] focus:outline-none focus:ring-2 focus:ring-[#8DBDDC] ${t.inputBg}`}
                  />
                  <button
                    type="button"
                    onClick={onSaveStandaloneResearchSample}
                    disabled={reflectionText.trim().length < 10}
                    className={`px-5 py-2.5 rounded-full text-[14px] font-semibold disabled:opacity-45 ${t.btnPrimary}`}
                  >
                    Lưu chia sẻ ẩn danh
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className={`p-4 rounded-[16px] border ${t.cardBorder} ${t.surfaceMuted} text-[14px] ${t.textPrimary}`}>
              {standaloneSampleSaved}
            </div>
          )}

          {/* Mandatory Non-Diagnostic Disclaimer */}
          <div className={`p-4 rounded-[16px] border ${t.cardBorder} ${t.surfaceSoft} flex items-start gap-3 text-[14px] leading-[1.6] ${t.textSecondary}`}>
            <Info className="w-5 h-5 text-[#8DBDDC] shrink-0 mt-0.5" aria-hidden="true" />
            <p>{result.disclaimer}</p>
          </div>

          {/* Independent Safety Support Block */}
          <div className={`p-5 rounded-[18px] border ${t.cardBorder} ${t.surfaceMuted} space-y-3`}>
            <div className="flex items-center gap-2 text-[15px] font-semibold">
              <HeartHandshake className="w-5 h-5 text-[#548E84]" aria-hidden="true" />
              <span className={t.textPrimary}>Cần người lắng nghe hoặc hỗ trợ an toàn?</span>
            </div>
            <p className={`text-[14px] leading-[1.6] ${t.textSecondary}`}>
              Nếu bạn đang cảm thấy quá tải, bế tắc hoặc có suy nghĩ tự làm tổn thương bản thân, xin đừng đối mặt một
              mình. Hãy liên hệ ngay người thân tin cậy, chuyên gia tâm lý hoặc đường dây hỗ trợ:
            </p>
            <div className="flex flex-wrap gap-2.5">
              <a
                href={`tel:${CRISIS_HOTLINE_VI.phone}`}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full border text-[14px] font-semibold transition-colors ${t.btnSecondary}`}
              >
                <PhoneCall className="w-4 h-4 text-[#548E84]" aria-hidden="true" />
                <span>{CRISIS_HOTLINE_VI.name}: {CRISIS_HOTLINE_VI.phone}</span>
              </a>
              <a
                href={`tel:${CRISIS_HOTLINE_VI.emergencyPhone}`}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full border text-[14px] font-semibold transition-colors ${t.btnSecondary}`}
              >
                <PhoneCall className="w-4 h-4 text-[#548E84]" aria-hidden="true" />
                <span>Cấp cứu y tế: {CRISIS_HOTLINE_VI.emergencyPhone}</span>
              </a>
              <Link
                href="/experts"
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-[14px] font-semibold transition-colors ${t.btnPrimary}`}
              >
                <span>Kết nối chuyên gia</span>
              </Link>
            </div>
          </div>

          {/* Footer actions */}
          <div className={`flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t ${t.divider}`}>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onBackToHub}
                className={`min-h-[48px] px-5 py-2.5 rounded-full border text-[15px] font-medium inline-flex items-center justify-center gap-2 ${t.btnSecondary}`}
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Về danh sách bài sàng lọc</span>
              </button>
              <button
                type="button"
                onClick={onRetake}
                className={`min-h-[48px] px-5 py-2.5 rounded-full border text-[15px] font-medium inline-flex items-center justify-center gap-2 ${t.btnSecondary}`}
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Làm lại</span>
              </button>
            </div>

            <Link
              href="/history"
              className={`min-h-[48px] px-6 py-2.5 rounded-full text-[15px] font-semibold inline-flex items-center justify-center gap-2 ${t.btnPrimary}`}
            >
              <History className="w-4 h-4" aria-hidden="true" />
              <span>Xem lịch sử đánh giá</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
