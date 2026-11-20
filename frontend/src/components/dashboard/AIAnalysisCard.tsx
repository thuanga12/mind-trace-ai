"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Sparkles, Send, AlertCircle, RefreshCw, CheckCircle2, ArrowRight } from "lucide-react";
import { AIEmotionAnalysis } from "@/types";
import { fetchWithAuth } from "@/lib/api";

export function AIAnalysisCard() {
  const [text, setText] = useState(
    "Dạo gần đây tôi cảm thấy rất mệt mỏi, áp lực công việc nhiều và không còn muốn gặp gỡ bạn bè."
  );
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AIEmotionAnalysis | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAnalyze = async () => {
    if (!text.trim()) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetchWithAuth("/api/v1/ai/analyze-emotion", {
        method: "POST",
        body: JSON.stringify({ text }),
      });

      if (res.ok) {
        const data = await res.json();
        setResult(data);
      } else {
        const err = await res.json().catch(() => null);
        setErrorMsg(err?.detail || "Không thể phân tích cảm xúc lúc này. Vui lòng thử lại.");
        setResult(null);
      }
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi gọi phân tích AI.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="astra-card p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-[#302848] mb-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-[#6457E8]/20 text-[#FFCB24]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F7F5FF]">Phân tích Cảm xúc AI</h3>
              <p className="text-[11px] text-[#A6A0BF]">Nhận diện sắc thái cảm xúc và tín hiệu áp lực qua văn bản</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/ai-analysis"
              className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#6457E8]/20 text-[#6457E8] border border-[#6457E8]/40 hover:bg-[#6457E8] hover:text-white transition-colors"
            >
              Mở trang đầy đủ
            </Link>
          </div>
        </div>

        {/* Error message */}
        {errorMsg && (
          <div className="mb-3 p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={handleAnalyze}
              className="underline text-[11px] font-semibold hover:text-white whitespace-nowrap ml-2"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Input box */}
        <div className="space-y-2 mb-4">
          <label className="text-xs text-[#A6A0BF] font-medium block">
            Nhập suy nghĩ hoặc tâm sự của bạn (Tiếng Việt):
          </label>
          <div className="relative">
            <textarea
              rows={3}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Ví dụ: Hôm nay tôi cảm thấy..."
              className="w-full bg-[#090813] border border-[#302848] rounded-xl p-3 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8] resize-none"
            />
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={loading || !text.trim()}
              className="absolute right-3 bottom-3 px-3 py-1.5 rounded-lg gradient-btn-primary text-xs flex items-center gap-1.5 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Đang phân tích...</span>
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

        {/* Output Visualization */}
        {result && (
          <div className="bg-[#090813] border border-[#302848] rounded-xl p-4 space-y-3 animate-in fade-in duration-300">
            {/* Top row: Sentiment & Mock indicator */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#716A8E]">Sắc thái:</span>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#FF4D8D]/20 text-[#FF4D8D] border border-[#FF4D8D]/40 uppercase">
                  {result.sentiment === "negative"
                    ? "Trầm / Căng thẳng"
                    : result.sentiment === "positive"
                    ? "Tích cực / Hân hoan"
                    : "Bình ổn"}
                </span>
              </div>
              {result.is_mock ? (
                <span className="text-[10px] text-[#FFCB24] bg-[#FFCB24]/10 border border-[#FFCB24]/30 px-2 py-0.5 rounded">
                  Chế độ mô phỏng NLP
                </span>
              ) : (
                <span className="text-[10px] text-[#10B981] bg-[#10B981]/15 border border-[#10B981]/30 px-2 py-0.5 rounded font-medium">
                  Gemini AI • Đã lưu vào Atlas
                </span>
              )}
            </div>

            {/* Emotions breakdown with confidence bars */}
            <div>
              <p className="text-[11px] text-[#A6A0BF] font-semibold mb-1.5">Phổ cảm xúc biểu đạt:</p>
              <div className="space-y-1.5">
                {result.emotions.map((emo, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-[#F7F5FF]">{emo.name}</span>
                      <span className="text-[#49C8DC] font-medium">{Math.round(emo.confidence * 100)}%</span>
                    </div>
                    <div className="w-full bg-[#171329] h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-[#6457E8] to-[#49C8DC] h-full rounded-full transition-all duration-500"
                        style={{ width: `${emo.confidence * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Topics & Stress signals */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {result.topics.map((t, idx) => (
                <span key={idx} className="text-[10px] px-2 py-0.5 rounded-md bg-[#211B38] text-[#A6A0BF] border border-[#302848]">
                  #{t}
                </span>
              ))}
              {result.stress_signals.map((s, idx) => (
                <span key={idx} className="text-[10px] px-2 py-0.5 rounded-md bg-[#FF4D8D]/15 text-[#FF4D8D] border border-[#FF4D8D]/30">
                  ⚠️ {s}
                </span>
              ))}
            </div>

            {/* Supportive feedback */}
            <div className="p-2.5 rounded-lg bg-[#211B38]/60 border border-[#6457E8]/30">
              <p className="text-[11px] text-[#F7F5FF] leading-relaxed">
                💡 <span className="text-[#A6A0BF]">{result.supportive_response}</span>
              </p>
            </div>

            {/* Required Disclaimer */}
            <p className="text-[9px] text-[#716A8E] italic flex items-center gap-1 border-t border-[#302848] pt-2">
              <AlertCircle className="w-3 h-3 text-[#FFCB24] flex-shrink-0" />
              <span>{result.disclaimer}</span>
            </p>
          </div>
        )}
      </div>

      {!result && !errorMsg && (
        <div className="p-3 rounded-xl bg-[#211B38]/40 border border-[#302848] flex items-center gap-2.5 text-xs text-[#A6A0BF]">
          <CheckCircle2 className="w-4 h-4 text-[#49C8DC] flex-shrink-0" />
          <span>Nhấn nút "Phân tích" để trải nghiệm trích xuất cảm xúc có cấu trúc với AI.</span>
        </div>
      )}
    </div>
  );
}
