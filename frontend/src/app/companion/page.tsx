"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  BotMessageSquare,
  Send,
  Sparkles,
  ShieldAlert,
  PhoneCall,
  User,
  RefreshCw,
  AlertCircle,
  Plus,
  Trash2,
  MessageSquare,
  Loader2,
  EyeOff,
  Save,
  Info,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { fetchWithAuth } from "@/lib/api";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isCrisisSignal?: boolean;
  timestamp: string;
}

interface AIConversationSummary {
  id: string;
  title: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

interface CompanionChatResponse {
  reply: string;
  conversation_id: string | null;
  conversation_title: string | null;
  model: string;
  saved: boolean;
  is_crisis_signal: boolean;
  emergency_contacts?: {
    phone?: string;
    emergency_phone?: string;
  } | null;
  created_at: string;
}

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome_msg",
  role: "assistant",
  content:
    "Xin chào bạn, mình là Trợ lý AI Tâm sự của Mind Trace AI. Mình ở đây để lắng nghe bạn chia sẻ về cảm xúc, suy nghĩ hay những áp lực bạn đang trải qua hôm nay một cách nhẹ nhàng và không phán xét.\n\nBạn muốn kể cho mình nghe điều gì đang ở trong tâm trí bạn lúc này?",
  timestamp: "",
};

export default function CompanionPage() {
  const [conversations, setConversations] = useState<AIConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);

  const [inputText, setInputText] = useState("");
  const [saveHistory, setSaveHistory] = useState<boolean>(true);
  const [shareWellnessContext, setShareWellnessContext] = useState<boolean>(true);
  const [isLoadingConvs, setIsLoadingConvs] = useState<boolean>(true);
  const [isLoadingMsgs, setIsLoadingMsgs] = useState<boolean>(false);
  const [isSending, setIsSending] = useState<boolean>(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const [hasCrisisTrigger, setHasCrisisTrigger] = useState<boolean>(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState<boolean>(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const formatTime = (iso?: string) => {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  };

  const loadConversations = useCallback(async () => {
    setIsLoadingConvs(true);
    try {
      const res = await fetchWithAuth("/api/v1/ai/conversations");
      if (res.ok) {
        const data = (await res.json()) as AIConversationSummary[];
        setConversations(data);
      }
    } catch {
      // Non-blocking history load
    } finally {
      setIsLoadingConvs(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  const handleSelectConversation = async (convId: string) => {
    setActiveConversationId(convId);
    setMobileHistoryOpen(false);
    setErrorMessage(null);
    setFailedMessage(null);
    setIsLoadingMsgs(true);
    try {
      const res = await fetchWithAuth(`/api/v1/ai/conversations/${convId}/messages`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Không thể tải lịch sử hội thoại.");
      }
      const data = (await res.json()) as Array<{
        id: string;
        role: "user" | "assistant";
        content: string;
        is_crisis_signal?: boolean;
        created_at: string;
      }>;
      const mapped: ChatMessage[] = data.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        isCrisisSignal: Boolean(m.is_crisis_signal),
        timestamp: formatTime(m.created_at),
      }));
      setMessages(mapped.length > 0 ? mapped : [WELCOME_MESSAGE]);
      setHasCrisisTrigger(mapped.some((m) => m.isCrisisSignal));
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Lỗi tải tin nhắn.");
    } finally {
      setIsLoadingMsgs(false);
    }
  };

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setMessages([WELCOME_MESSAGE]);
    setErrorMessage(null);
    setFailedMessage(null);
    setHasCrisisTrigger(false);
    setMobileHistoryOpen(false);
    textareaRef.current?.focus();
  };

  const handleDeleteConversation = async (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    if (!confirm("Bạn có chắc muốn xóa vĩnh viễn cuộc trò chuyện AI này?")) return;
    try {
      const res = await fetchWithAuth(`/api/v1/ai/conversations/${convId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setConversations((prev) => prev.filter((c) => c.id !== convId));
        if (activeConversationId === convId) {
          handleNewConversation();
        }
      }
    } catch {
      setErrorMessage("Không thể xóa cuộc trò chuyện lúc này.");
    }
  };

  const sendToGemini = async (textToSend: string, isRetry = false) => {
    const clean = textToSend.trim();
    if (!clean || isSending) return;

    setErrorMessage(null);
    setFailedMessage(null);
    setIsSending(true);

    const nowLabel = new Date().toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    });

    if (!isRetry) {
      const optimisticUserMsg: ChatMessage = {
        id: `user_${Date.now()}`,
        role: "user",
        content: clean,
        timestamp: nowLabel,
      };
      setMessages((prev) => [...prev, optimisticUserMsg]);
      setInputText("");
    }

    // Build ephemeral history only when saveHistory is OFF
    const ephemeralHistory = !saveHistory
      ? messages
          .filter((m) => m.id !== "welcome_msg")
          .slice(-16)
          .map((m) => ({ role: m.role, content: m.content }))
      : undefined;

    try {
      const res = await fetchWithAuth("/api/v1/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          message: clean,
          conversation_id: saveHistory ? activeConversationId : null,
          save_history: saveHistory,
          include_wellness_context: shareWellnessContext,
          ephemeral_history: ephemeralHistory,
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        const detail =
          typeof errBody?.detail === "string"
            ? errBody.detail
            : "Dịch vụ AI tạm thời không khả dụng. Vui lòng thử gửi lại.";
        throw new Error(detail);
      }

      const data = (await res.json()) as CompanionChatResponse;

      if (data.is_crisis_signal) {
        setHasCrisisTrigger(true);
      }

      const aiReply: ChatMessage = {
        id: `ai_${Date.now()}`,
        role: "assistant",
        content: data.reply,
        isCrisisSignal: data.is_crisis_signal,
        timestamp: formatTime(data.created_at) || nowLabel,
      };
      setMessages((prev) => [...prev, aiReply]);

      if (data.saved && data.conversation_id) {
        if (!activeConversationId) {
          setActiveConversationId(data.conversation_id);
        }
        void loadConversations();
      }
    } catch (err: unknown) {
      // NEVER render a fake/mock AI reply when API fails — show explicit error + Retry button!
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Không thể kết nối tới dịch vụ Gemini AI. Vui lòng thử lại."
      );
      setFailedMessage(clean);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendToGemini(inputText, false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendToGemini(inputText, false);
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#302848]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileHistoryOpen((prev) => !prev)}
            className="lg:hidden p-2 rounded-xl bg-[#171329] border border-[#302848] text-[#A6A0BF] hover:text-white"
            aria-label="Mở lịch sử trò chuyện"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#6457E8] to-[#49C8DC] p-[1px] shadow-glow flex items-center justify-center shrink-0">
            <div className="w-full h-full bg-[#090813] rounded-xl flex items-center justify-center">
              <BotMessageSquare className="w-5 h-5 text-[#FFCB24]" />
            </div>
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-[#F7F5FF] flex items-center gap-2">
              <span>Trợ lý AI Tâm sự</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#49C8DC]/15 text-[#49C8DC] border border-[#49C8DC]/35">
                Gemini AI
              </span>
            </h1>
            <p className="text-xs text-[#A6A0BF]">
              Không gian lắng nghe đồng cảm, bảo mật và không phán xét
            </p>
          </div>
        </div>

        {/* Save History, Wellness Context Opt-in Toggle & New Chat */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShareWellnessContext((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
              shareWellnessContext
                ? "bg-[#171329] border-[#49C8DC]/50 text-[#49C8DC]"
                : "bg-[#171329] border-[#302848] text-[#A6A0BF]"
            }`}
            title={
              shareWellnessContext
                ? "Đang cho phép AI tham khảo tóm tắt DASS-21 & Lộ trình hôm nay (bấm để tắt)"
                : "Chưa chia sẻ DASS-21 & Lộ trình với AI (bấm để bật)"
            }
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{shareWellnessContext ? "Chia sẻ DASS-21 & Lộ trình: BẬT" : "Chia sẻ DASS-21 & Lộ trình: TẮT"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSaveHistory((prev) => !prev);
              if (saveHistory) {
                setActiveConversationId(null);
              }
            }}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
              saveHistory
                ? "bg-[#171329] border-[#10B981]/40 text-[#10B981]"
                : "bg-[#FFCB24]/15 border-[#FFCB24]/40 text-[#FFCB24]"
            }`}
            title={
              saveHistory
                ? "Đang lưu lịch sử trò chuyện riêng tư của bạn"
                : "Chế độ không lưu lịch sử: tin nhắn sẽ không được lưu vào cơ sở dữ liệu"
            }
          >
            {saveHistory ? <Save className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{saveHistory ? "Đang lưu lịch sử" : "Không lưu lịch sử"}</span>
          </button>

          <button
            type="button"
            onClick={handleNewConversation}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#6457E8] hover:bg-[#786DF0] text-white text-xs font-bold shadow-glow transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Hội thoại mới</span>
          </button>
        </div>
      </div>

      {/* External AI Disclosure & Mental Health Disclaimer */}
      <div className="p-3 rounded-xl bg-[#171329] border border-[#302848] flex items-start gap-2.5 text-[11px] text-[#A6A0BF]">
        <Info className="w-4 h-4 text-[#49C8DC] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[#F7F5FF]">Minh bạch dữ liệu & An toàn:</strong> Nội dung trò chuyện trong khung này được xử lý bởi dịch vụ AI bên ngoài (<strong>Google Gemini</strong>).{" "}
          {shareWellnessContext ? (
            <>Bạn đang <strong>bật chia sẻ tóm tắt DASS-21 & Lộ trình hôm nay</strong> (không kèm danh tính/nhật ký) để AI gợi ý sát hơn — có thể tắt bất cứ lúc nào.</>
          ) : (
            <>Hệ thống <strong>không gửi</strong> nhật ký cảm xúc, kết quả DASS-21 hay lộ trình sang AI.</>
          )}{" "}
          Trợ lý AI không phải bác sĩ và không thay thế chẩn đoán hay điều trị y khoa.
        </p>
      </div>

      {/* Crisis Escalation Banner */}
      {hasCrisisTrigger && (
        <div className="p-4 rounded-2xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#F7F5FF]">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-[#FF4D8D] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#FF4D8D]">Hỗ trợ khẩn cấp 24/7</p>
              <p className="text-[#D7D2EC] mt-0.5">
                Nếu bạn đang gặp nguy hiểm hoặc có ý định tự gây hại, hãy liên hệ ngay người thân, cơ sở y tế gần nhất hoặc gọi cấp cứu.
              </p>
            </div>
          </div>
          <a
            href="tel:115"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF4D8D] text-white font-bold text-xs shrink-0 self-start sm:self-auto"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Gọi Cấp cứu 115</span>
          </a>
        </div>
      )}

      {/* Main Split Layout: History Sidebar + Chat Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-19rem)] min-h-[500px]">
        {/* Left: Conversation History (Desktop + Mobile Drawer) */}
        <aside
          className={`lg:col-span-3 astra-card p-3.5 flex flex-col space-y-3 overflow-hidden ${
            mobileHistoryOpen
              ? "fixed inset-y-4 left-4 right-4 z-50 flex lg:static"
              : "hidden lg:flex"
          }`}
        >
          <div className="flex items-center justify-between px-1.5 pb-2 border-b border-[var(--border)]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-[var(--primary)]" />
              Lịch sử AI ({conversations.length})
            </span>
            <button
              type="button"
              onClick={() => setMobileHistoryOpen(false)}
              className="lg:hidden p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
            {isLoadingConvs ? (
              <div className="py-8 text-center text-xs text-[var(--text-secondary)]">
                <Loader2 className="w-4 h-4 animate-spin mx-auto mb-1.5 text-[var(--primary)]" />
                Đang tải lịch sử...
              </div>
            ) : conversations.length === 0 ? (
              <div className="py-6 px-3 text-center space-y-3 rounded-xl bg-[var(--surface-secondary)] border border-dashed border-[var(--border)]">
                <div className="w-9 h-9 rounded-full bg-[var(--soft-green)] text-[var(--primary)] flex items-center justify-center mx-auto">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">Chưa có lịch sử lưu</p>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    Các phiên trò chuyện khi bật lưu lịch sử sẽ xuất hiện gọn gàng tại đây.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleNewConversation}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--soft-green)] text-[var(--primary)] text-[11px] font-semibold hover:opacity-90 transition-opacity"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Bắt đầu ngay</span>
                </button>
              </div>
            ) : (
              conversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                return (
                  <div
                    key={conv.id}
                    onClick={() => void handleSelectConversation(conv.id)}
                    className={`group p-2.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                      isActive
                        ? "bg-[var(--soft-green)] border-[var(--primary)]/50 text-[var(--text-primary)]"
                        : "bg-[var(--surface-secondary)] border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--soft-green)]/45 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{conv.title}</p>
                      <p className="text-[10px] text-[var(--text-secondary)] mt-0.5">
                        {conv.message_count} tin nhắn
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => void handleDeleteConversation(e, conv.id)}
                      title="Xóa hội thoại"
                      className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[#B94A48] hover:bg-[var(--surface)] opacity-70 group-hover:opacity-100 transition-all shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Chat Window */}
        <section className="lg:col-span-9 astra-card flex flex-col overflow-hidden">
          {/* Messages List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[var(--bg)]/60">
            {isLoadingMsgs ? (
              <div className="py-12 text-center text-xs text-[var(--text-secondary)]">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[var(--primary)]" />
                Đang tải nội dung hội thoại...
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 ${isUser ? "flex-row-reverse" : "flex-row"}`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        isUser
                          ? "bg-[#326F65] text-white"
                          : msg.isCrisisSignal
                            ? "bg-[#FDEEEF] border border-[#E5B4B4] text-[#9E2644]"
                            : "bg-[var(--soft-blue)] border border-[var(--border)] text-[var(--soft-blue-text)]"
                      }`}
                    >
                      {isUser ? <User className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                    </div>

                    <div className={`max-w-[82%] space-y-1 ${isUser ? "items-end" : "items-start"} flex flex-col`}>
                      <div
                        className={`rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                          isUser
                            ? "bg-[#326F65] text-white rounded-tr-sm shadow-sm"
                            : msg.isCrisisSignal
                              ? "bg-[#FDEEEF] border border-[#E5B4B4] text-[#7F2E2E] rounded-tl-sm"
                              : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-primary)] rounded-tl-sm shadow-sm"
                        }`}
                      >
                        {msg.content}
                      </div>
                      {msg.timestamp && (
                        <span className="text-[10px] text-[var(--text-secondary)] px-1">{msg.timestamp}</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {isSending && (
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[var(--soft-blue)] border border-[var(--border)] text-[var(--primary)] flex items-center justify-center shrink-0">
                  <Loader2 className="w-4 h-4 animate-spin" />
                </div>
                <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-secondary)] flex items-center gap-2">
                  <span>Trợ lý AI Gemini đang lắng nghe và phản hồi...</span>
                </div>
              </div>
            )}

            {/* Explicit API Error Banner + Retry Button (NO fake fallback replies) */}
            {errorMessage && (
              <div className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#E5B4B4] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#8C2D2D]">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
                {failedMessage && (
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() => void sendToGemini(failedMessage, true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8C2D2D] hover:bg-[#732323] text-white font-semibold shrink-0 self-start sm:self-auto"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Thử gửi lại</span>
                  </button>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar (Light Calm Wellness Surface — Enter to send, Shift+Enter for newline) */}
          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-[var(--border)] bg-[var(--surface)] space-y-2"
          >
            <div className="flex items-end gap-2.5">
              <textarea
                ref={textareaRef}
                rows={2}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                maxLength={2000}
                placeholder="Chia sẻ điều bạn đang nghĩ... (Nhấn Enter để gửi, Shift+Enter để xuống dòng)"
                className="flex-1 resize-none px-4 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[#8DBDDC]/30 transition-colors"
              />
              <button
                type="submit"
                disabled={isSending || !inputText.trim()}
                className="h-11 px-5 rounded-xl bg-[#326F65] hover:bg-[#285A52] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-sm disabled:opacity-50 shrink-0 transition-colors"
              >
                {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span className="hidden sm:inline">Gửi</span>
              </button>
            </div>
            <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] px-1">
              <span>Enter: Gửi • Shift + Enter: Xuống dòng</span>
              <span>{inputText.length}/2000</span>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
