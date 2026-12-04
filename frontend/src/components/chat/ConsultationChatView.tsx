"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  MessageCircle,
  CalendarDays,
  ShieldCheck,
  Smile,
  Paperclip,
  Send,
  CheckCheck,
  Check,
  MoreVertical,
  Loader2,
  RefreshCw,
  AlertCircle,
  Lock,
  UserCheck,
  ArrowRight,
  ArrowLeft,
  X,
} from "lucide-react";
import { fetchWithAuth } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthContext";

interface LinkedAppointmentSummary {
  id: string;
  scheduled_time: string;
  status: string;
  format?: string | null;
}

interface ChatRoom {
  conversation_id: string;
  appointment_id: string;
  appointment_ids: string[];
  appointments_count: number;
  appointments: LinkedAppointmentSummary[];
  peer_id: string;
  peer_name: string;
  peer_role: string;
  peer_title?: string | null;
  peer_avatar?: string | null;
  peer_is_verified: boolean;
  scheduled_time: string;
  appointment_status: string;
  can_send: boolean;
  last_message?: string | null;
  last_message_at?: string | null;
  unread_count: number;
}

interface ChatMessage {
  id: string;
  conversation_id: string;
  appointment_id?: string | null;
  sender_id: string;
  sender_role: string;
  sender_name: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

interface ConsultationChatViewProps {
  portal: "USER" | "PROFESSIONAL";
}

const QUICK_EMOJIS = ["😊", "🙏", "💛", "🌿", "✨", "😌", "👍", "🤝", "🌙", "💬", "❤️", "🌈"];

export function ConsultationChatView({ portal }: ConsultationChatViewProps) {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialConversationParam = searchParams.get("conversation") || searchParams.get("appointment");

  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(initialConversationParam);
  const [mobileShowThread, setMobileShowThread] = useState<boolean>(Boolean(initialConversationParam));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");

  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [infoToast, setInfoToast] = useState<string | null>(null);

  // Interactive UI panels
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAppointmentsPanel, setShowAppointmentsPanel] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchRooms = useCallback(
    async (silent = false) => {
      if (!silent) setIsLoadingRooms(true);
      try {
        const res = await fetchWithAuth("/api/v1/consultation-chat/rooms");
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || "Không thể tải danh sách phòng trò chuyện.");
        }
        const data = (await res.json()) as ChatRoom[];
        setRooms(data);
        setErrorMsg(null);
        setSelectedConvId((prev) => {
          if (prev && data.some((r) => r.conversation_id === prev)) return prev;
          if (initialConversationParam) {
            const matched = data.find(
              (r) =>
                r.conversation_id === initialConversationParam ||
                r.appointment_ids.includes(initialConversationParam)
            );
            if (matched) return matched.conversation_id;
          }
          return data.length > 0 ? data[0].conversation_id : null;
        });
      } catch (err: unknown) {
        if (!silent) {
          setErrorMsg(err instanceof Error ? err.message : "Lỗi tải danh sách tin nhắn.");
        }
      } finally {
        if (!silent) setIsLoadingRooms(false);
      }
    },
    [initialConversationParam]
  );

  const fetchMessages = useCallback(async (conversationId: string, silent = false) => {
    if (!silent) setIsLoadingMessages(true);
    try {
      const res = await fetchWithAuth(`/api/v1/consultation-chat/rooms/${conversationId}/messages`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Không thể tải lịch sử tin nhắn.");
      }
      const data = (await res.json()) as ChatMessage[];
      setMessages(data);
      setRooms((prev) =>
        prev.map((r) => (r.conversation_id === conversationId ? { ...r, unread_count: 0 } : r))
      );
    } catch (err: unknown) {
      if (!silent) {
        setSendError(err instanceof Error ? err.message : "Không thể tải tin nhắn.");
      }
    } finally {
      if (!silent) setIsLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    void fetchRooms(false);
  }, [fetchRooms]);

  useEffect(() => {
    if (!selectedConvId) {
      setMessages([]);
      return;
    }
    void fetchMessages(selectedConvId, false);

    let inFlight = false;
    const timer = setInterval(async () => {
      if (inFlight || (typeof document !== "undefined" && document.visibilityState !== "visible")) {
        return;
      }
      inFlight = true;
      try {
        await Promise.all([
          fetchMessages(selectedConvId, true),
          fetchRooms(true),
        ]);
      } finally {
        inFlight = false;
      }
    }, 6000);

    return () => clearInterval(timer);
  }, [selectedConvId, fetchMessages, fetchRooms]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedConvId]);

  const selectedRoom = rooms.find((r) => r.conversation_id === selectedConvId) || null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || !inputText.trim() || isSending) return;
    if (selectedRoom && !selectedRoom.can_send) return;

    setIsSending(true);
    setSendError(null);
    setShowEmojiPicker(false);
    const contentToSend = inputText.trim();

    try {
      const res = await fetchWithAuth(`/api/v1/consultation-chat/rooms/${selectedConvId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: contentToSend }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Không thể gửi tin nhắn.");
      }
      const sent = (await res.json()) as ChatMessage;
      setMessages((prev) => [...prev, sent]);
      setRooms((prev) => {
        const updated = prev.map((r) =>
          r.conversation_id === selectedConvId
            ? { ...r, last_message: sent.content, last_message_at: sent.created_at }
            : r
        );
        return [...updated].sort((a, b) =>
          String(b.last_message_at || "").localeCompare(String(a.last_message_at || ""))
        );
      });
      setInputText("");
    } catch (err: unknown) {
      setSendError(err instanceof Error ? err.message : "Lỗi kết nối khi gửi tin nhắn.");
    } finally {
      setIsSending(false);
    }
  };

  const handleAttachmentNotice = () => {
    setInfoToast("Tính năng đính kèm tệp bảo mật trong khung chat tư vấn đang được hoàn thiện.");
    setTimeout(() => setInfoToast(null), 3500);
  };

  const formatTime = (iso?: string | null) => {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  };

  const renderPeerAvatar = (room: ChatRoom, sizeClass = "w-9 h-9") => {
    if (room.peer_avatar) {
      return (
        <img
          src={room.peer_avatar}
          alt={room.peer_name}
          className={`${sizeClass} rounded-full object-cover border border-[#49C8DC]/50 shrink-0`}
        />
      );
    }
    return (
      <div
        className={`${sizeClass} rounded-full bg-gradient-to-tr from-[#6457E8] to-[#49C8DC] flex items-center justify-center text-white text-xs font-bold shrink-0`}
      >
        {room.peer_name ? room.peer_name[0].toUpperCase() : "C"}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF] flex items-center gap-2">
            <MessageCircle className="w-6 h-6 text-[#49C8DC]" />
            <span>
              {portal === "PROFESSIONAL" ? "Tin nhắn Khách hàng 1-1" : "Trò chuyện cùng Chuyên gia"}
            </span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Mỗi chuyên gia có một cuộc hội thoại duy nhất, lưu xuyên suốt các lịch hẹn tham vấn của bạn.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchRooms(false)}
          disabled={isLoadingRooms}
          className="self-start sm:self-auto flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingRooms ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Privacy Notice */}
      <div className="p-3 rounded-xl bg-[#171329] border border-[#302848] flex items-center gap-2.5 text-xs text-[#A6A0BF]">
        <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
        <span>
          <strong>Hội thoại riêng tư 1-1:</strong> Chỉ đúng khách hàng và chuyên gia phụ trách mới có quyền đọc và gửi tin nhắn.
        </span>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-2.5 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {infoToast && (
        <div className="p-3 rounded-xl bg-[#6457E8]/15 border border-[#6457E8]/40 text-xs text-[#C4B5FD]">
          {infoToast}
        </div>
      )}

      {/* Main Split Chat Container */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[560px]">
        {/* Left: Rooms List (hidden on mobile when thread is open) */}
        <div
          className={`lg:col-span-4 astra-card p-3 flex flex-col space-y-2 max-h-[620px] overflow-y-auto ${
            mobileShowThread ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="px-2 py-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#716A8E] border-b border-[#302848]">
            <span className="flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5 text-[#49C8DC]" />
              Cuộc hội thoại ({rooms.length})
            </span>
          </div>

          {isLoadingRooms ? (
            <div className="py-12 text-center text-xs text-[#716A8E]">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
              Đang tải phòng trò chuyện...
            </div>
          ) : rooms.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3">
              <UserCheck className="w-9 h-9 text-[#716A8E] mx-auto opacity-40" />
              <p className="text-xs font-semibold text-[#F7F5FF]">Chưa có cuộc hội thoại nào</p>
              <p className="text-[11px] text-[#716A8E] leading-relaxed">
                {portal === "USER"
                  ? "Hãy đặt lịch hẹn với một chuyên gia tâm lý để mở phòng trò chuyện riêng tư 1-1."
                  : "Khi có khách hàng đặt lịch hẹn với bạn, phòng trò chuyện 1-1 sẽ xuất hiện tại đây."}
              </p>
              {portal === "USER" && (
                <Link
                  href="/experts"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6457E8] hover:bg-[#786DF0] text-white text-xs font-semibold"
                >
                  <span>Tìm chuyên gia ngay</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          ) : (
            rooms.map((room) => {
              const isSelected = room.conversation_id === selectedConvId;
              return (
                <button
                  key={room.conversation_id}
                  type="button"
                  onClick={() => {
                    setSelectedConvId(room.conversation_id);
                    setMobileShowThread(true);
                    setShowAppointmentsPanel(false);
                    setShowMoreMenu(false);
                    setSendError(null);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-all space-y-1.5 ${
                    isSelected
                      ? "bg-[var(--soft-green)] border-[var(--primary)]/60 shadow-sm"
                      : "bg-[var(--surface-secondary)] border-[var(--border)] hover:bg-[var(--soft-green)]/45"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {renderPeerAvatar(room, "w-9 h-9")}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="text-xs font-bold text-[#F7F5FF] truncate">{room.peer_name}</p>
                          {room.peer_is_verified && (
                            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                          )}
                        </div>
                        <p className="text-[10px] text-[#49C8DC] truncate">
                          {room.appointments_count} lịch hẹn liên kết
                        </p>
                      </div>
                    </div>
                    {room.unread_count > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#FF4D8D] text-white text-[10px] font-bold shrink-0">
                        {room.unread_count}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#716A8E]">
                    <span className="truncate">
                      {room.last_message || "Bấm để bắt đầu trò chuyện..."}
                    </span>
                    <span className="text-[10px] shrink-0">{formatTime(room.last_message_at)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right: Active Chat Thread */}
        <div
          className={`lg:col-span-8 astra-card flex flex-col h-[620px] overflow-hidden relative ${
            !mobileShowThread ? "hidden lg:flex" : "flex"
          }`}
        >
          {!selectedRoom ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
              <MessageCircle className="w-10 h-10 text-[#716A8E] opacity-40" />
              <p className="text-sm font-semibold text-[#F7F5FF]">Chọn một cuộc hội thoại</p>
              <p className="text-xs text-[#716A8E]">
                Chọn cuộc hội thoại bên trái để xem lịch sử và nhắn tin trực tiếp 1-1.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Room Header */}
              <div className="p-3.5 sm:p-4 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    aria-label="Quay lại danh sách phòng"
                    className="lg:hidden p-1.5 rounded-lg text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#171329]"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  {renderPeerAvatar(selectedRoom, "w-10 h-10")}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-sm font-bold text-[#F7F5FF] truncate">
                        {selectedRoom.peer_name}
                      </h2>
                      {selectedRoom.peer_is_verified && (
                        <span
                          title="Chuyên gia đã xác minh"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] text-[9px] font-bold shrink-0"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span className="hidden sm:inline">Đã xác minh</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#A6A0BF] truncate">
                      {selectedRoom.peer_title || selectedRoom.scheduled_time}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 relative">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAppointmentsPanel((prev) => !prev);
                      setShowMoreMenu(false);
                    }}
                    title="Xem lịch hẹn liên quan"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                      showAppointmentsPanel
                        ? "bg-[#6457E8]/25 border-[#6457E8] text-[#F7F5FF]"
                        : "bg-[#171329] border-[#302848] text-[#49C8DC] hover:border-[#49C8DC]/50"
                    }`}
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      Lịch hẹn ({selectedRoom.appointments_count})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu((prev) => !prev);
                      setShowAppointmentsPanel(false);
                    }}
                    aria-label="Tùy chọn phòng chat"
                    className="p-2 rounded-xl bg-[#171329] border border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF] transition-colors"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>

                  {showMoreMenu && (
                    <div className="absolute right-0 top-full mt-2 w-52 rounded-xl bg-[#110E22] border border-[#302848] shadow-xl p-1.5 z-30 space-y-1 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setShowMoreMenu(false);
                          void fetchMessages(selectedRoom.conversation_id, false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-[#F7F5FF] hover:bg-[#171329] flex items-center gap-2"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-[#49C8DC]" />
                        <span>Tải lại tin nhắn</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowMoreMenu(false);
                          setShowAppointmentsPanel(true);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-[#F7F5FF] hover:bg-[#171329] flex items-center gap-2"
                      >
                        <CalendarDays className="w-3.5 h-3.5 text-[#FFCB24]" />
                        <span>Lịch hẹn liên kết ({selectedRoom.appointments_count})</span>
                      </button>
                      <Link
                        href={portal === "PROFESSIONAL" ? "/professional/appointments" : "/appointments"}
                        className="w-full text-left px-3 py-2 rounded-lg text-[#F7F5FF] hover:bg-[#171329] flex items-center gap-2"
                      >
                        <Lock className="w-3.5 h-3.5 text-[#10B981]" />
                        <span>Quản lý lịch hẹn</span>
                      </Link>
                    </div>
                  )}
                </div>
              </div>

              {/* Collapsible Linked Appointments Panel */}
              {showAppointmentsPanel && (
                <div className="p-3.5 border-b border-[#302848] bg-[#171329]/95 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#F7F5FF] flex items-center gap-1.5">
                      <CalendarDays className="w-3.5 h-3.5 text-[#FFCB24]" />
                      Các lịch hẹn liên kết trong cuộc hội thoại này ({selectedRoom.appointments.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAppointmentsPanel(false)}
                      className="p-1 text-[#A6A0BF] hover:text-[#F7F5FF]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {selectedRoom.appointments.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#0F0D1E] border border-[#302848]/80 text-[11px]"
                      >
                        <span className="text-[#F7F5FF] font-mono">{a.scheduled_time}</span>
                        <span className="uppercase font-bold text-[10px] px-2 py-0.5 rounded bg-[#6457E8]/20 text-[#C4B5FD]">
                          {a.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Messages Body */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[var(--bg)]/60">
                {isLoadingMessages ? (
                  <div className="py-12 text-center text-xs text-[var(--text-secondary)]">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[var(--primary)]" />
                    Đang tải lịch sử hội thoại...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-12 text-center space-y-1.5">
                    <MessageCircle className="w-8 h-8 text-[var(--primary)] mx-auto opacity-50" />
                    <p className="text-xs font-semibold text-[var(--text-primary)]">Bắt đầu cuộc trò chuyện</p>
                    <p className="text-[11px] text-[var(--text-secondary)] max-w-sm mx-auto">
                      Hãy gửi lời chào hoặc chia sẻ trước mong muốn của bạn cho phiên tư vấn sắp tới.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.sender_id === user?.id;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                            isMine
                              ? "bg-[#326F65] text-white rounded-br-sm shadow-sm"
                              : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-primary)] rounded-bl-sm shadow-sm"
                          }`}
                        >
                          {!isMine && (
                            <p className="text-[10px] font-bold text-[var(--primary)] mb-1">
                              {msg.sender_name}
                            </p>
                          )}
                          <p>{msg.content}</p>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)] mt-1 px-1">
                          <span>{formatTime(msg.created_at)}</span>
                          {isMine &&
                            (msg.is_read ? (
                              <CheckCheck className="w-3.5 h-3.5 text-[var(--primary)]" />
                            ) : (
                              <Check className="w-3 h-3 text-[var(--text-secondary)]" />
                            ))}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input Footer */}
              <div className="p-3.5 border-t border-[var(--border)] bg-[var(--surface)] space-y-2 relative">
                {sendError && (
                  <p className="text-xs text-[#8C2D2D] bg-[#FDF2F2] border border-[#E5B4B4] px-3 py-1.5 rounded-lg">
                    {sendError}
                  </p>
                )}

                {showEmojiPicker && (
                  <div className="absolute bottom-full left-3 mb-2 p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xl flex flex-wrap gap-1.5 max-w-[260px] z-20">
                    {QUICK_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          setInputText((prev) => prev + emoji);
                          setShowEmojiPicker(false);
                        }}
                        className="w-8 h-8 rounded-lg hover:bg-[var(--soft-green)] text-base flex items-center justify-center transition-colors"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                {selectedRoom.can_send ? (
                  <form onSubmit={handleSend} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker((prev) => !prev)}
                      title="Chọn biểu tượng cảm xúc"
                      aria-label="Chọn emoji"
                      className="p-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--primary)] transition-colors shrink-0"
                    >
                      <Smile className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleAttachmentNotice}
                      title="Đính kèm tệp"
                      aria-label="Đính kèm tệp"
                      className="p-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--primary)] transition-colors shrink-0"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                    <input
                      type="text"
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder="Nhập tin nhắn gửi tới đối phương..."
                      maxLength={2000}
                      className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[#8DBDDC]/30"
                    />
                    <button
                      type="submit"
                      disabled={isSending || !inputText.trim()}
                      className="h-10 px-4 rounded-xl bg-[#326F65] hover:bg-[#285A52] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-sm disabled:opacity-50 shrink-0 transition-colors"
                    >
                      {isSending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span className="hidden sm:inline">{isSending ? "Đang gửi..." : "Gửi"}</span>
                    </button>
                  </form>
                ) : (
                  <div className="text-center text-xs text-[var(--text-secondary)] py-1">
                    Không còn lịch hẹn đang hoạt động — bạn chỉ có thể xem lại lịch sử tin nhắn.
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
