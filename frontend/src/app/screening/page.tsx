"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ClipboardList,
  AlertCircle,
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  CheckCircle,
  RefreshCw,
  PhoneCall,
  Sparkles,
  History,
  Server
} from "lucide-react";
import { PHQ9_QUESTIONNAIRE, GAD7_QUESTIONNAIRE } from "@/lib/mockData";
import { Questionnaire, ScreeningResult } from "@/types";
import { CRISIS_HOTLINE_VI } from "@/lib/utils";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";

export default function ScreeningPage() {
  const { isAuthenticated, isDemoMode } = useAuth();
  const [questionnaires, setQuestionnaires] = useState<Questionnaire[]>([
    PHQ9_QUESTIONNAIRE,
    GAD7_QUESTIONNAIRE,
  ]);
  const [selectedQuestionnaire, setSelectedQuestionnaire] = useState<Questionnaire>(PHQ9_QUESTIONNAIRE);
  const [inProgress, setInProgress] = useState(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<ScreeningResult | null>(null);
  const [isUsingApi, setIsUsingApi] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Check backend questionnaires endpoint on mount
  useEffect(() => {
    let isMounted = true;
    async function loadQuestionnaires() {
      try {
        const res = await fetch("/api/v1/questionnaires");
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0 && isMounted) {
            setIsUsingApi(true);
          }
        }
      } catch {
        if (isMounted) setIsUsingApi(false);
      }
    }
    loadQuestionnaires();
    return () => {
      isMounted = false;
    };
  }, []);

  const startTest = (q: Questionnaire) => {
    setSelectedQuestionnaire(q);
    setAnswers({});
    setCurrentQuestionIndex(0);
    setResult(null);
    setErrorMsg(null);
    setInProgress(true);
  };

  const handleSelectOption = (questionId: string, value: number) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: value,
    }));
  };

  const currentQ = selectedQuestionnaire.questions[currentQuestionIndex];
  const isLastQuestion = currentQuestionIndex === selectedQuestionnaire.questions.length - 1;
  const currentAnswer = currentQ ? answers[currentQ.id] : undefined;

  const nextQuestion = () => {
    if (currentAnswer === undefined) return;
    if (isLastQuestion) {
      handleSubmitTest();
    } else {
      setCurrentQuestionIndex((prev) => prev + 1);
    }
  };

  const prevQuestion = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex((prev) => prev - 1);
    }
  };

  const handleSubmitTest = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);

    // Calculate sum of score
    let totalScore = 0;
    Object.values(answers).forEach((val) => {
      totalScore += val;
    });

    const isCrisis =
      selectedQuestionnaire.code === "PHQ-9" &&
      (answers["phq9_9"] ?? 0) > 0;

    // If authenticated: submit to backend API which stores in MongoDB Atlas
    if (isAuthenticated && !isDemoMode) {
      try {
        const res = await fetchWithAuth(`/api/v1/questionnaires/${selectedQuestionnaire.code}/submit`, {
          method: "POST",
          body: JSON.stringify({ answers }),
        });

        if (res.ok) {
          const apiData = await res.json();
          setResult({
            id: String(apiData.id),
            questionnaireCode: apiData.questionnaire_code,
            questionnaireTitle: selectedQuestionnaire.title,
            score: apiData.score,
            maxScore: apiData.max_score,
            severityLevel: apiData.severity_level,
            severityLabelVi: apiData.severity_label_vi,
            interpretationVi: apiData.interpretation_vi,
            recommendationsVi: apiData.recommendations_vi,
            isCrisisSignal: apiData.is_crisis_signal,
            createdAt: apiData.created_at,
            isMock: false,
            is_mock: false,
          } as ScreeningResult);
          setIsUsingApi(true);
          setInProgress(false);
          setIsSubmitting(false);
          return;
        } else {
          const err = await res.json().catch(() => null);
          setErrorMsg(err?.detail || "Lỗi nộp bài sàng lọc lên máy chủ.");
        }
      } catch {
        setErrorMsg("Không thể kết nối đến máy chủ MongoDB Atlas. Đang sử dụng tính toán chuẩn hóa cục bộ.");
      }
    }

    // Local clinical rule-based calculation fallback
    let severityLevel: ScreeningResult["severityLevel"] = "minimal";
    let severityLabelVi = "Tối thiểu (Không có biểu hiện đáng kể)";
    let interpretationVi =
      "Điểm số của bạn nằm trong phạm vi bình thường. Hãy tiếp tục duy trì thói quen sinh hoạt lành mạnh và lắng nghe cảm xúc bản thân.";
    let recommendationsVi = [
      "Tiếp tục các thói quen vận động thể thao và ngủ đủ giấc.",
      "Thực hiện điểm danh cảm xúc định kỳ để duy trì sự cân bằng.",
    ];

    if (selectedQuestionnaire.code === "PHQ-9") {
      if (totalScore >= 20) {
        severityLevel = "severe";
        severityLabelVi = "Mức độ nặng (Severe)";
        interpretationVi =
          "Điểm số cho thấy bạn đang trải qua các triệu chứng trầm cảm nghiêm trọng, ảnh hưởng đáng kể đến cuộc sống hàng ngày.";
        recommendationsVi = [
          "Khuyến nghị khẩn cấp: Gặp trực tiếp bác sĩ chuyên khoa tâm thần hoặc chuyên gia tâm lý lâm sàng.",
          "Chia sẻ trung thực với một người thân đáng tin cậy về tình trạng hiện tại của mình.",
          "Nếu có bất kỳ suy nghĩ làm hại bản thân, vui lòng gọi ngay đường dây khẩn cấp 1900 599 930.",
        ];
      } else if (totalScore >= 15) {
        severityLevel = "moderately_severe";
        severityLabelVi = "Mức độ trung bình nặng (Moderately Severe)";
        interpretationVi =
          "Triệu chứng trầm cảm xuất hiện ở mức tương đối rõ rệt, có thể làm giảm khả năng tập trung và năng lượng làm việc.";
        recommendationsVi = [
          "Nên đặt lịch tham vấn với chuyên gia tâm lý để có phác đồ hỗ trợ bài bản.",
          "Giảm bớt khối lượng công việc và tránh đưa ra các quyết định lớn vào thời điểm này.",
          "Duy trì thói quen ngủ và chế độ dinh dưỡng điều độ.",
        ];
      } else if (totalScore >= 10) {
        severityLevel = "moderate";
        severityLabelVi = "Mức độ trung bình (Moderate)";
        interpretationVi =
          "Bạn đang đối diện với một số áp lực tâm lý đáng chú ý trong 2 tuần qua.";
        recommendationsVi = [
          "Cân nhắc một phiên tham vấn cùng chuyên gia tâm lý hoặc chuyên gia khai vấn (Coach).",
          "Thực hành viết nhật ký cảm xúc mỗi ngày để giải tỏa tâm tư dồn nén.",
          "Tăng cường hoạt động thể chất nhẹ nhàng như đi bộ 20 phút mỗi ngày.",
        ];
      } else if (totalScore >= 5) {
        severityLevel = "mild";
        severityLabelVi = "Mức độ nhẹ (Mild)";
        interpretationVi =
          "Có biểu hiện mệt mỏi hoặc căng thẳng nhẹ, thường xuất hiện sau những giai đoạn công việc dồn dập.";
        recommendationsVi = [
          "Ưu tiên nghỉ ngơi và tái tạo năng lượng vào cuối tuần.",
          "Thực hành kỹ thuật hít thở sâu hoặc thiền 10 phút mỗi ngày.",
          "Tiếp tục theo dõi cảm xúc và làm lại trắc nghiệm sau 2 tuần.",
        ];
      }
    } else if (selectedQuestionnaire.code === "GAD-7") {
      if (totalScore >= 15) {
        severityLevel = "severe";
        severityLabelVi = "Lo âu mức độ nặng";
        interpretationVi = "Mức độ căng thẳng thần kinh và lo âu lan tỏa rất cao. Bạn thường xuyên ở trạng thái cảnh giác quá mức.";
        recommendationsVi = [
          "Khuyến nghị thăm khám chuyên gia tâm lý hoặc bác sĩ chuyên khoa sức khỏe tâm thần.",
          "Hạn chế các chất kích thích như caffeine và nước tăng lực.",
        ];
      } else if (totalScore >= 10) {
        severityLevel = "moderate";
        severityLabelVi = "Lo âu mức độ trung bình";
        interpretationVi = "Bạn thường xuyên gặp khó khăn trong việc kiểm soát các suy nghĩ lo lắng về nhiều sự việc trong cuộc sống.";
        recommendationsVi = [
          "Áp dụng các kỹ thuật thư giãn cơ bắp hoặc thở cơ hoành (4-7-8).",
          "Tham vấn chuyên gia tâm lý để nhận diện các suy nghĩ lo âu méo mó.",
        ];
      } else if (totalScore >= 5) {
        severityLevel = "mild";
        severityLabelVi = "Lo âu mức độ nhẹ";
        interpretationVi = "Các biểu hiện hồi hộp hoặc căng cơ ở mức độ nhẹ và có thể kiểm soát được.";
        recommendationsVi = [
          "Sắp xếp công việc khoa học để giảm tải các áp lực tức thời.",
          "Dành 15 phút tĩnh lặng trước khi đi ngủ.",
        ];
      }
    }

    const calculated: ScreeningResult = {
      id: "scr_" + Date.now(),
      questionnaireCode: selectedQuestionnaire.code,
      questionnaireTitle: selectedQuestionnaire.title,
      score: totalScore,
      maxScore: selectedQuestionnaire.questions.length * 3,
      severityLevel,
      severityLabelVi,
      interpretationVi,
      recommendationsVi,
      isCrisisSignal: isCrisis,
      createdAt: new Date().toISOString(),
      isMock: true,
      is_mock: true,
    };

    setResult(calculated);
    setInProgress(false);
    setIsSubmitting(false);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Page Header */}
      <div className="border-b border-[#302848] pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[#49C8DC] text-xs font-semibold mb-1">
            <ClipboardList className="w-4 h-4" />
            <span>BỘ CÔNG CỤ SÀNG LỌC TÂM LÝ CHUẨN HÓA</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF]">Đánh giá & Sàng lọc Tâm lý</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Hệ thống trắc nghiệm tâm lý khoa học giúp bạn tự nhận diện sớm các dấu hiệu trầm cảm (PHQ-9) và lo âu (GAD-7).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] px-2.5 py-1 rounded-full border flex items-center gap-1.5 ${
              isUsingApi
                ? "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30"
                : "bg-[#FFCB24]/10 text-[#FFCB24] border-[#FFCB24]/30"
            }`}
          >
            <Server className="w-3 h-3" />
            <span>{isUsingApi ? "MongoDB Atlas: Kết nối" : "Chế độ minh họa"}</span>
          </span>
        </div>
      </div>

      {/* Error alert */}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Clinical Disclaimer Banner */}
      <div className="p-4 rounded-2xl bg-[#211B38]/80 border border-[#FFCB24]/40 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#FFCB24] flex-shrink-0 mt-0.5" />
        <div className="text-xs text-[#A6A0BF] leading-relaxed">
          <p className="font-semibold text-[#F7F5FF] mb-0.5">NGUYÊN TẮC BẢO MẬT & GIỚI HẠN Y KHOA:</p>
          Các thang đo PHQ-9 và GAD-7 phục vụ mục đích sàng lọc hỗ trợ theo dõi cảm xúc cá nhân, <strong>tuyệt đối không thay thế cho chẩn đoán y khoa chính thức</strong> bởi bác sĩ chuyên khoa tâm thần. AI trên nền tảng không bao giờ can thiệp làm thay đổi thang điểm chuẩn tắc.
        </div>
      </div>

      {/* State 1: Choose Questionnaire */}
      {!inProgress && !result && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#F7F5FF]">Danh sách bài trắc nghiệm sàng lọc sẵn có:</h2>
            <Link
              href="/history"
              className="text-xs text-[#6457E8] hover:text-[#49C8DC] flex items-center gap-1 transition-colors"
            >
              <History className="w-3.5 h-3.5" />
              <span>Xem lịch sử bài test đã làm</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* PHQ-9 Card */}
            <div className="astra-card p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#6457E8]/20 text-[#6457E8] border border-[#6457E8]/40">
                    Thang PHQ-9
                  </span>
                  <span className="text-xs text-[#716A8E]">9 câu hỏi • ~3 phút</span>
                </div>
                <h3 className="text-base font-bold text-[#F7F5FF] mb-2">{PHQ9_QUESTIONNAIRE.title}</h3>
                <p className="text-xs text-[#A6A0BF] leading-relaxed mb-4">
                  {PHQ9_QUESTIONNAIRE.description}
                </p>
                <div className="text-[11px] text-[#49C8DC] bg-[#49C8DC]/10 p-2.5 rounded-lg border border-[#49C8DC]/20 mb-4">
                  Khuyến nghị chu kỳ: Làm định kỳ 2 tuần một lần để theo dõi biến động cảm xúc.
                </div>
              </div>
              <button
                onClick={() => startTest(PHQ9_QUESTIONNAIRE)}
                className="w-full py-2.5 rounded-xl gradient-btn-primary text-xs font-semibold flex items-center justify-center gap-2"
              >
                <span>Bắt đầu bài kiểm tra PHQ-9</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* GAD-7 Card */}
            <div className="astra-card p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#49C8DC]/20 text-[#49C8DC] border border-[#49C8DC]/40">
                    Thang GAD-7
                  </span>
                  <span className="text-xs text-[#716A8E]">7 câu hỏi • ~2 phút</span>
                </div>
                <h3 className="text-base font-bold text-[#F7F5FF] mb-2">{GAD7_QUESTIONNAIRE.title}</h3>
                <p className="text-xs text-[#A6A0BF] leading-relaxed mb-4">
                  {GAD7_QUESTIONNAIRE.description}
                </p>
                <div className="text-[11px] text-[#10B981] bg-[#10B981]/10 p-2.5 rounded-lg border border-[#10B981]/20 mb-4">
                  Khuyến nghị: Phù hợp người thường xuyên căng thẳng, khó ngủ, bồn chồn lo âu.
                </div>
              </div>
              <button
                onClick={() => startTest(GAD7_QUESTIONNAIRE)}
                className="w-full py-2.5 rounded-xl gradient-btn-primary text-xs font-semibold flex items-center justify-center gap-2"
              >
                <span>Bắt đầu bài kiểm tra GAD-7</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* State 2: One-Question-At-A-Time Quiz */}
      {inProgress && currentQ && (
        <div className="astra-card p-6 md:p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#6457E8]">{selectedQuestionnaire.code}</span>
              <span className="text-[#A6A0BF]">
                Câu hỏi {currentQuestionIndex + 1} / {selectedQuestionnaire.questions.length}
              </span>
            </div>
            <div className="w-full bg-[#090813] h-2 rounded-full overflow-hidden border border-[#302848]">
              <div
                className="bg-gradient-to-r from-[#6457E8] to-[#49C8DC] h-full transition-all duration-300"
                style={{
                  width: `${((currentQuestionIndex + 1) / selectedQuestionnaire.questions.length) * 100}%`,
                }}
              />
            </div>
          </div>

          <div className="py-4 border-y border-[#302848]/60 space-y-2">
            <p className="text-xs text-[#716A8E]">Trong 2 tuần qua, bạn có thường bị quấy rầy bởi:</p>
            <h2 className="text-base md:text-lg font-bold text-[#F7F5FF] leading-snug">
              {currentQ.text}
            </h2>
            {currentQ.subText && (
              <p className="text-xs text-[#A6A0BF] italic">{currentQ.subText}</p>
            )}
          </div>

          <div className="space-y-2.5">
            {selectedQuestionnaire.options.map((opt) => {
              const isSelected = currentAnswer === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelectOption(currentQ.id, opt.value)}
                  className={`w-full p-4 rounded-xl text-left text-xs font-medium border transition-all flex items-center justify-between ${
                    isSelected
                      ? "bg-[#211B38] border-[#6457E8] text-[#F7F5FF] shadow-[0_0_15px_rgba(100,87,232,0.25)]"
                      : "bg-[#090813] border-[#302848] text-[#A6A0BF] hover:bg-[#171329] hover:text-[#F7F5FF]"
                  }`}
                >
                  <span>{opt.label}</span>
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

          <div className="flex items-center justify-between pt-4 border-t border-[#302848]">
            <button
              type="button"
              onClick={prevQuestion}
              disabled={currentQuestionIndex === 0}
              className="px-4 py-2 rounded-xl text-xs font-medium border border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF] disabled:opacity-30 flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Câu trước</span>
            </button>

            <button
              type="button"
              onClick={nextQuestion}
              disabled={currentAnswer === undefined || isSubmitting}
              className="px-6 py-2.5 rounded-xl gradient-btn-primary text-xs font-semibold flex items-center gap-2 disabled:opacity-40"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Đang tính toán kết quả...</span>
                </>
              ) : (
                <>
                  <span>{isLastQuestion ? "Hoàn tất & Lưu kết quả" : "Câu tiếp theo"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* State 3: Screening Results View */}
      {result && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Crisis signal warning with verified emergency contact */}
          {result.isCrisisSignal && (
            <div className="p-5 rounded-2xl bg-[#FF4D8D]/15 border-2 border-[#FF4D8D] space-y-3 shadow-lg">
              <div className="flex items-center gap-2 text-[#FF4D8D] font-bold text-sm">
                <ShieldAlert className="w-6 h-6 animate-pulse" />
                <span>CẢNH BÁO TÍN HIỆU KHỦNG HOẢNG CẦN HỖ TRỢ NGAY</span>
              </div>
              <p className="text-xs text-[#F7F5FF] leading-relaxed">
                Bạn đã ghi nhận có những suy nghĩ tổn thương bản thân. Xin hãy nhớ rằng bạn không phải đối mặt với nỗi đau này một mình. Hãy kết nối ngay với thông tin hỗ trợ khẩn cấp đã được xác minh:
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={`tel:${CRISIS_HOTLINE_VI.phone}`}
                  className="px-4 py-2 rounded-xl bg-[#FF4D8D] text-white font-bold text-xs flex items-center gap-2 shadow-md hover:opacity-90"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>Đường dây nóng hỗ trợ tâm lý: {CRISIS_HOTLINE_VI.phone} (24/7)</span>
                </a>
                <a
                  href={`tel:${CRISIS_HOTLINE_VI.emergencyPhone}`}
                  className="px-4 py-2 rounded-xl bg-[#211B38] text-[#F7F5FF] border border-[#FF4D8D]/50 font-bold text-xs flex items-center gap-2 hover:bg-[#302848]"
                >
                  <PhoneCall className="w-4 h-4 text-[#FF4D8D]" />
                  <span>Cấp cứu y tế: {CRISIS_HOTLINE_VI.emergencyPhone}</span>
                </a>
              </div>
            </div>
          )}

          {/* Main Result Card */}
          <div className="astra-card p-6 md:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#302848] gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-[#49C8DC] uppercase tracking-wider">
                    Kết quả sàng lọc • {result.questionnaireCode}
                  </span>
                  {result.isMock ? (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[#FFCB24]/10 text-[#FFCB24] border border-[#FFCB24]/30">
                      Dữ liệu minh họa
                    </span>
                  ) : (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                      Đã lưu vào MongoDB Atlas
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-bold text-[#F7F5FF] mt-1">{result.questionnaireTitle}</h2>
              </div>
              <div className="text-right">
                <span className="text-xs text-[#716A8E]">Tổng điểm:</span>
                <p className="text-3xl font-extrabold text-[#FFCB24]">
                  {result.score} <span className="text-sm font-normal text-[#716A8E]">/ {result.maxScore}</span>
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] flex items-center justify-between">
              <div>
                <span className="text-xs text-[#716A8E]">Phân loại mức độ:</span>
                <p className="text-sm font-bold text-[#F7F5FF] mt-0.5">{result.severityLabelVi}</p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#6457E8]/20 text-[#6457E8] border border-[#6457E8]/40">
                Rule-Based Clinical Standard
              </span>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#A6A0BF] uppercase tracking-wider">Giải thích chi tiết:</h4>
              <p className="text-xs text-[#F7F5FF] leading-relaxed bg-[#211B38]/60 p-4 rounded-xl border border-[#302848]">
                {result.interpretationVi}
              </p>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#A6A0BF] uppercase tracking-wider">Gợi ý hành động tiếp theo:</h4>
              <div className="space-y-2">
                {result.recommendationsVi.map((rec, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 text-xs text-[#F7F5FF]">
                    <CheckCircle className="w-4 h-4 text-[#10B981] flex-shrink-0 mt-0.5" />
                    <span>{rec}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-gradient-to-r from-[#211B38] to-[#120E22] border border-[#6457E8]/40 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#49C8DC]">
                <Sparkles className="w-4 h-4 text-[#FFCB24]" />
                <span>Góc nhìn Trợ lý AI Mind Trace:</span>
              </div>
              <p className="text-xs text-[#A6A0BF] leading-relaxed">
                "Cảm ơn bạn đã dũng cảm đối diện và hoàn thành bài tự đánh giá này. Hãy nhớ rằng sức khỏe tâm trí luôn có những thăng trầm như thời tiết. Bạn xứng đáng được lắng nghe, chăm sóc và nghỉ ngơi trọn vẹn."
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#302848]">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setInProgress(false);
                }}
                className="px-4 py-2 rounded-xl text-xs font-medium border border-[#302848] text-[#F7F5FF] hover:bg-[#211B38] flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Thực hiện bài kiểm tra khác</span>
              </button>

              <Link
                href="/history"
                className="px-4 py-2 rounded-xl text-xs font-semibold gradient-btn-primary flex items-center gap-1.5"
              >
                <History className="w-3.5 h-3.5" />
                <span>Xem lịch sử trắc nghiệm</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
