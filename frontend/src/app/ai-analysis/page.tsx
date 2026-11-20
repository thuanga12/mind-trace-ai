"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Send,
  RefreshCw,
  AlertCircle,
  Tag,
  Activity,
  ThumbsUp,
  FileText,
  AlertTriangle,
  History,
  CheckCircle2,
  Server
} from "lucide-react";
import { AIEmotionAnalysis } from "@/types";
import { fetchWithAuth } from "@/lib/api";

export default function AIAnalysisPage() {
  const [inputText, setInputText] = useState(
    "Dạo gần đây tôi cảm thấy rất mệt mỏi, áp lực công việc nhiều và không còn muốn gặp gỡ bạn bè."
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AIEmotionAnalysis | null>(null);
  const [isUsingApi, setIsUsingApi] = useState(false);

  const sampleTexts = [
    "Dạo gần đây tôi cảm thấy rất mệt mỏi, áp lực công việc nhiều và không còn muốn gặp gỡ bạn bè.",
    "Hôm nay mình hoàn thành tốt bài thuyết trình và nhận được lời khen từ đồng nghiệp. Thấy nhẹ nhõm và tự tin hơn rất nhiều!",
    "Tôi hay bị hồi hộp, tim đập nhanh mỗi khi mở hòm thư email vào buổi sáng, sợ có việc gì phát sinh ngoài ý muốn.",
  ];

  const handleAnalyze = async () => {
    if (!inputText.trim()) {
      setErrorMsg("Vui lòng nhập suy nghĩ hoặc tâm sự của bạn trước khi phân tích.");
      return;
    }
    if (inputText.trim().length < 5) {
      setErrorMsg("Nội dung quá ngắn. Vui lòng nhập ít nhất 5 ký tự để AI có đủ dữ liệu phân tích.");
      return;
    }

    setErrorMsg(null);
    setIsLoading(true);

    try {
      const res = await fetchWithAuth("/api/v1/ai/analyze-emotion", {
        method: "POST",
        body: JSON.stringify({ text: inputText }),
      });

      if (res.ok) {
        const data = await res.json();
        setAnalysisResult(data);
        setIsUsingApi(true);
      } else {
        const errorData = await res.json().catch(() => null);
        const detail = errorData?.detail || `Mã lỗi máy chủ: ${res.status}`;
        setErrorMsg(`Phân tích AI thất bại: ${detail}`);
        setIsUsingApi(false);
      }
    } catch (err: any) {
      setErrorMsg(`Không thể kết nối đến máy chủ backend: ${err.message || "Lỗi mạng"}. Vui lòng kiểm tra dịch vụ và thử lại.`);
      setIsUsingApi(false);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div className="border-b border-[#302848] pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[#6457E8] text-xs font-semibold mb-1">
            <Sparkles className="w-4 h-4 text-[#FFCB24]" />
            <span>PHÂN TÍCH CẢM XÚC & SẮC THÁI NGÔN NGỮ AI</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF]">Phân tích Cảm xúc Văn bản</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Nhập văn bản chia sẻ tự do tiếng Việt để nhận diện phổ cảm xúc, chủ đề tiềm ẩn, tín hiệu áp lực và tóm tắt nội dung.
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
            <span>{isUsingApi ? "Backend AI API: Hoạt động" : "Chưa gửi yêu cầu"}</span>
          </span>
        </div>
      </div>

      {/* Input Form */}
      <div className="astra-card p-6 space-y-4">
        <div>
          <label className="text-xs text-[#A6A0BF] font-semibold block mb-2">
            Nhập văn bản hoặc suy nghĩ của bạn (Tiếng Việt tự do):
          </label>
          <textarea
            rows={4}
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="Chia sẻ những gì bạn đang trải qua hoặc cảm thấy hôm nay..."
            className="w-full bg-[#090813] border border-[#302848] rounded-xl p-4 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8] resize-none"
          />
        </div>

        {/* Error reporting alert with retry */}
        {errorMsg && (
          <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#FF4D8D] animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={handleAnalyze}
              className="px-3 py-1.5 rounded-lg bg-[#FF4D8D] text-white font-semibold text-xs whitespace-nowrap hover:opacity-90 transition-opacity flex items-center gap-1 self-start sm:self-auto"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        )}

        {/* Sample text chips */}
        <div className="space-y-1.5">
          <span className="text-[10px] text-[#716A8E]">Hoặc chọn nhanh câu mẫu để thử nghiệm:</span>
          <div className="flex flex-wrap gap-2">
            {sampleTexts.map((sample, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setInputText(sample);
                  setErrorMsg(null);
                }}
                className="text-[10px] px-2.5 py-1 rounded-lg bg-[#211B38] text-[#A6A0BF] border border-[#302848] hover:border-[#6457E8] hover:text-[#F7F5FF] transition-colors truncate max-w-md text-left"
              >
                "{sample}"
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#302848]">
          <span className="text-[11px] text-[#716A8E]">Độ dài: {inputText.length} ký tự</span>
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={isLoading || !inputText.trim()}
            className="px-6 py-2.5 rounded-xl gradient-btn-primary text-xs font-semibold flex items-center gap-2 disabled:opacity-40"
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Đang phân tích cảm xúc...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Phân tích ngay</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Result Section */}
      {analysisResult && (
        <div className="astra-card p-6 md:p-8 space-y-6 animate-in fade-in duration-300">
          <div className="flex items-center justify-between pb-4 border-b border-[#302848]">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#716A8E]">Sắc thái chủ đạo:</span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold uppercase border ${
                  analysisResult.sentiment === "positive"
                    ? "bg-[#10B981]/20 text-[#10B981] border-[#10B981]/40"
                    : analysisResult.sentiment === "negative"
                    ? "bg-[#FF4D8D]/20 text-[#FF4D8D] border-[#FF4D8D]/40"
                    : "bg-[#FFCB24]/20 text-[#FFCB24] border-[#FFCB24]/40"
                }`}
              >
                {analysisResult.sentiment === "positive"
                  ? "Tích cực / Hân hoan"
                  : analysisResult.sentiment === "negative"
                  ? "Trầm lắng / Căng thẳng"
                  : "Bình ổn / Trung tính"}
              </span>
            </div>

            {analysisResult.is_mock ? (
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#FFCB24]/10 text-[#FFCB24] border border-[#FFCB24]/30">
                Chế độ mô phỏng NLP (Mock Mode)
              </span>
            ) : (
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                Gemini AI thật • Đã lưu MongoDB Atlas
              </span>
            )}
          </div>

          {/* Emotions Spectrum */}
          <div>
            <h4 className="text-xs font-bold text-[#F7F5FF] mb-3 flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#49C8DC]" />
              <span>Phổ cảm xúc phát hiện trong văn bản (Mức độ biểu đạt ngôn ngữ):</span>
            </h4>
            <div className="space-y-3">
              {analysisResult.emotions.map((emo, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#F7F5FF]">{emo.name}</span>
                    <span className="text-[#49C8DC] font-semibold">{Math.round(emo.confidence * 100)}%</span>
                  </div>
                  <div className="w-full bg-[#090813] h-2 rounded-full overflow-hidden border border-[#302848]">
                    <div
                      className="bg-gradient-to-r from-[#6457E8] to-[#49C8DC] h-full rounded-full transition-all duration-500"
                      style={{ width: `${emo.confidence * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-[#716A8E] italic mt-2">
              * Tỷ lệ trên thể hiện mức độ tự tin trích xuất sắc thái ngôn từ, không phải phần trăm xác suất bệnh lý.
            </p>
          </div>

          {/* Summary Box */}
          <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-2">
            <h4 className="text-xs font-bold text-[#49C8DC] flex items-center gap-2 uppercase tracking-wider">
              <FileText className="w-4 h-4 text-[#49C8DC]" />
              <span>Tóm tắt nội dung phân tích:</span>
            </h4>
            <p className="text-xs text-[#F7F5FF] leading-relaxed">
              {analysisResult.summary}
            </p>
          </div>

          {/* Topics and Stress Signals */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-[#090813] border border-[#302848]">
              <span className="text-xs font-semibold text-[#A6A0BF] flex items-center gap-1.5 mb-2">
                <Tag className="w-3.5 h-3.5 text-[#6457E8]" />
                Chủ đề liên quan:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {analysisResult.topics.map((t, idx) => (
                  <span key={idx} className="text-xs px-2.5 py-1 rounded-lg bg-[#211B38] text-[#F7F5FF] border border-[#302848]">
                    #{t}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#090813] border border-[#302848]">
              <span className="text-xs font-semibold text-[#A6A0BF] flex items-center gap-1.5 mb-2">
                <AlertCircle className="w-3.5 h-3.5 text-[#FF4D8D]" />
                Tín hiệu căng thẳng nhận diện qua lời viết:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {analysisResult.stress_signals.length > 0 ? (
                  analysisResult.stress_signals.map((s, idx) => (
                    <span key={idx} className="text-xs px-2.5 py-1 rounded-lg bg-[#FF4D8D]/15 text-[#FF4D8D] border border-[#FF4D8D]/30">
                      ⚠️ {s}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[#10B981] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Không nhận diện tín hiệu căng thẳng nghiêm trọng.
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Supportive response */}
          <div className="p-4 rounded-xl bg-[#211B38] border border-[#6457E8]/40 space-y-2">
            <h4 className="text-xs font-bold text-[#F7F5FF] flex items-center gap-2">
              <ThumbsUp className="w-4 h-4 text-[#FFCB24]" />
              Phản hồi gợi ý thấu cảm từ AI:
            </h4>
            <p className="text-xs text-[#A6A0BF] leading-relaxed">
              {analysisResult.supportive_response}
            </p>
          </div>

          {/* Actions & History link */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Link
              href="/history"
              className="text-xs text-[#6457E8] hover:text-[#49C8DC] flex items-center gap-1.5 transition-colors"
            >
              <History className="w-3.5 h-3.5" />
              <span>Xem lịch sử phân tích trong tài khoản</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                setInputText("");
                setAnalysisResult(null);
              }}
              className="px-4 py-2 rounded-xl text-xs font-medium border border-[#302848] text-[#F7F5FF] hover:bg-[#211B38] flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Phân tích đoạn văn khác</span>
            </button>
          </div>

          {/* Mandatory Safety Disclaimer */}
          <div className="p-3 rounded-xl bg-[#090813] border border-[#302848] text-[10px] text-[#716A8E] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#FFCB24] flex-shrink-0" />
            <span>{analysisResult.disclaimer}</span>
          </div>
        </div>
      )}
    </div>
  );
}
