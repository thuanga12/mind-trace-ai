"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  MessageCircle,
  CalendarDays,
  ShieldCheck,
  Smile,
  Send,
  CheckCheck,
  Check,
  Loader2,
  RefreshCw,
  AlertCircle,
  Lock,
  UserCheck,
  ArrowRight,
  ArrowLeft,
  X,
  ImagePlus,
  Heart,
  Layers,
  Compass,
  Trash2,
  RotateCcw,
} from "lucide-react";
import { fetchWithAuth, resolveApiUrl } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthContext";
import { TarotCardSvg } from "@/components/chat/TarotCardSvg";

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

interface AttachmentItem {
  id: string;
  mime_type: string;
  file_size: number;
  width?: number | null;
  height?: number | null;
  thumbnail_url?: string | null;
  full_url?: string | null;
  localPreview?: string;
}

interface TarotSpreadCardItem {
  position_index: number;
  position_label: string;
  card_code: string;
  name: string;
  name_vi: string;
  arcana_type: string;
  suit?: string | null;
  rank_number?: number;
  rank_label: string;
  is_reversed: boolean;
  active_meaning: string;
  keywords: string[];
}

interface TarotSpreadData {
  id: string;
  title: string;
  question?: string | null;
  positions: string[];
  allow_user_draw: boolean;
  status: string;
  interpretation?: string | null;
  cards: TarotSpreadCardItem[];
}

interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_role: string;
  sender_name: string;
  content: string;
  message_type: "TEXT" | "IMAGE" | "TAROT_SPREAD" | "NUMEROLOGY_REPORT" | "SYSTEM_EVENT";
  metadata?: any;
  attachments?: AttachmentItem[];
  heart_count: number;
  user_reacted: boolean;
  is_read: boolean;
  status?: "SENDING" | "SENT" | "SEEN" | "FAILED";
  created_at: string;
  _retryPayload?: { content: string; attachment_ids: string[] };
}

interface ConsultationChatViewProps {
  portal: "USER" | "PROFESSIONAL";
}

const QUICK_EMOJIS = ["😊", "🙏", "💛", "🌿", "✨", "😌", "👍", "🤝", "🌙", "💬", "❤️", "🌈"];
const MAX_CHAT_IMAGES = 5;
const MAX_CHAT_IMAGE_BYTES = 5 * 1024 * 1024;

function getDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatMessengerDateSeparator(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const todayKey = getDateKey(now.toISOString());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getDateKey(yesterday.toISOString());
  const msgKey = getDateKey(iso);

  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const datePart = `${dd}/${mm}/${yyyy}`;

  if (msgKey === todayKey) return `Hôm nay • ${datePart}`;
  if (msgKey === yesterdayKey) return `Hôm qua • ${datePart}`;
  const weekdays = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  return `${weekdays[d.getDay()]}, ${datePart}`;
}

function formatFullDateTimeVi(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
}

export function ConsultationChatView({ portal }: ConsultationChatViewProps) {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialConversationParam = searchParams.get("conversation") || searchParams.get("appointment");

  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(initialConversationParam);
  const [mobileShowThread, setMobileShowThread] = useState<boolean>(Boolean(initialConversationParam));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pendingSpreads, setPendingSpreads] = useState<TarotSpreadData[]>([]);
  const [inputText, setInputText] = useState("");

  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  // Draft images (up to 5)
  const [draftAttachments, setDraftAttachments] = useState<AttachmentItem[]>([]);
  const [isUploadingImg, setIsUploadingImg] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Interactive UI panels
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAppointmentsPanel, setShowAppointmentsPanel] = useState(false);
  const [showTarotModal, setShowTarotModal] = useState(false);
  const [showNumerologyModal, setShowNumerologyModal] = useState(false);
  const [isDrawingSpreadId, setIsDrawingSpreadId] = useState<string | null>(null);
  const [editingInterpSpreadId, setEditingInterpSpreadId] = useState<string | null>(null);
  const [interpText, setInterpText] = useState("");

  // Tarot form state
  const [spreadType, setSpreadType] = useState<"ONE_CARD" | "THREE_CARD" | "FIVE_CARD" | "CUSTOM">("THREE_CARD");
  const [tarotQuestion, setTarotQuestion] = useState("");
  const [customPositionsText, setCustomPositionsText] = useState("Hiện tại, Thử thách, Gợi mở");
  const [allowUserDraw, setAllowUserDraw] = useState(true);

  // Numerology form state
  const [numFullName, setNumFullName] = useState("");
  const [numBirthDate, setNumBirthDate] = useState("");
  const [numConsent, setNumConsent] = useState(false);
  const [numInterp, setNumInterp] = useState("");
  const [isSubmittingTool, setIsSubmittingTool] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastAckedIdRef = useRef<string | null>(null);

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
      } catch (err: any) {
        if (!silent) setErrorMsg(err.message || "Lỗi kết nối máy chủ.");
      } finally {
        if (!silent) setIsLoadingRooms(false);
      }
    },
    [initialConversationParam]
  );

  const fetchTimeline = useCallback(async (convId: string, silent = false) => {
    if (!silent) setIsLoadingMessages(true);
    try {
      const res = await fetchWithAuth(`/api/v1/consultation-chat/rooms/${convId}/timeline?limit=60`);
      if (!res.ok) return;
      const data = await res.json();
      setMessages((prev) => {
        const failedOrSending = prev.filter((m) => m.status === "SENDING" || m.status === "FAILED");
        const serverMsgs: ChatMessage[] = data.messages || [];
        return [...serverMsgs, ...failedOrSending];
      });
      setPendingSpreads(data.pending_spreads || []);
    } finally {
      if (!silent) setIsLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    void fetchRooms(false);
  }, [fetchRooms]);

  useEffect(() => {
    if (!selectedConvId) return;
    lastAckedIdRef.current = null;
    void fetchTimeline(selectedConvId, false);
  }, [selectedConvId, fetchTimeline]);

  // Guarded 6s realtime sync polling (pauses when tab hidden, prevents overlapping calls)
  useEffect(() => {
    let inFlight = false;
    const interval = setInterval(async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (inFlight) return;
      inFlight = true;
      try {
        await fetchRooms(true);
        if (selectedConvId) {
          await fetchTimeline(selectedConvId, true);
        }
      } finally {
        inFlight = false;
      }
    }, 6000);
    return () => clearInterval(interval);
  }, [selectedConvId, fetchRooms, fetchTimeline]);

  // Explicit Read Receipt acknowledgement via IntersectionObserver ONLY when tab is active
  useEffect(() => {
    if (!selectedConvId || !user?.id || messages.length === 0) return;
    const el = messagesEndRef.current;
    if (!el) return;

    const latestPeerMsg = [...messages]
      .reverse()
      .find((m) => m.sender_id !== user.id && m.status !== "SENDING" && m.status !== "FAILED");
    if (!latestPeerMsg || latestPeerMsg.is_read || lastAckedIdRef.current === latestPeerMsg.id) return;

    const sendReadAck = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (lastAckedIdRef.current === latestPeerMsg.id) return;
      lastAckedIdRef.current = latestPeerMsg.id;
      await fetchWithAuth(`/api/v1/consultation-chat/rooms/${selectedConvId}/read`, {
        method: "POST",
        body: JSON.stringify({ last_read_message_id: latestPeerMsg.id }),
      }).catch(() => {});
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          void sendReadAck();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [selectedConvId, user?.id, messages]);

  const activeRoom = rooms.find((r) => r.conversation_id === selectedConvId) || null;

  const handleUploadImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedConvId || !e.target.files?.length) return;
    const files = Array.from(e.target.files);
    if (draftAttachments.length + files.length > MAX_CHAT_IMAGES) {
      setSendError(`Tối đa ${MAX_CHAT_IMAGES} ảnh trong một tin nhắn.`);
      return;
    }
    setIsUploadingImg(true);
    setSendError(null);
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("mindtrace_token") : null;
      const uploaded: AttachmentItem[] = [];
      for (const file of files) {
        if (file.size > MAX_CHAT_IMAGE_BYTES) {
          throw new Error(`Ảnh "${file.name}" vượt quá giới hạn 5 MB.`);
        }
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch(resolveApiUrl(`/api/v1/consultation-chat/rooms/${selectedConvId}/attachments`), {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: fd,
          credentials: "include",
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || "Tải ảnh thất bại.");
        }
        const att = (await res.json()) as AttachmentItem;
        uploaded.push({ ...att, localPreview: URL.createObjectURL(file) });
      }
      setDraftAttachments((prev) => [...prev, ...uploaded]);
    } catch (err: any) {
      setSendError(err.message || "Lỗi tải ảnh.");
    } finally {
      setIsUploadingImg(false);
      e.target.value = "";
    }
  };

  const handleRemoveDraftAttachment = async (attId: string) => {
    if (!selectedConvId) return;
    setDraftAttachments((prev) => prev.filter((a) => a.id !== attId));
    await fetchWithAuth(`/api/v1/consultation-chat/rooms/${selectedConvId}/attachments/${attId}`, {
      method: "DELETE",
    }).catch(() => {});
  };

  const sendMessagePayload = async (content: string, attIds: string[], tempId?: string) => {
    if (!selectedConvId || !user) return;
    const optimisticId = tempId || `temp_${Date.now()}`;
    const optimisticMsg: ChatMessage = {
      id: optimisticId,
      conversation_id: selectedConvId,
      sender_id: user.id,
      sender_role: portal,
      sender_name: user.fullName,
      content,
      message_type: attIds.length > 0 ? "IMAGE" : "TEXT",
      attachments: draftAttachments,
      heart_count: 0,
      user_reacted: false,
      is_read: false,
      status: "SENDING",
      created_at: new Date().toISOString(),
      _retryPayload: { content, attachment_ids: attIds },
    };

    setMessages((prev) => [
      ...prev.filter((m) => m.id !== optimisticId),
      optimisticMsg,
    ]);
    setIsSending(true);
    setSendError(null);

    try {
      const res = await fetchWithAuth(`/api/v1/consultation-chat/rooms/${selectedConvId}/messages-rich`, {
        method: "POST",
        body: JSON.stringify({ content, attachment_ids: attIds }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Gửi tin nhắn thất bại.");
      }
      const created = (await res.json()) as ChatMessage;
      setMessages((prev) => prev.map((m) => (m.id === optimisticId ? created : m)));
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err: any) {
      setSendError(err.message || "Gửi thất bại.");
      setMessages((prev) =>
        prev.map((m) => (m.id === optimisticId ? { ...m, status: "FAILED" } : m))
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputText.trim();
    const attIds = draftAttachments.map((a) => a.id);
    if (!clean && attIds.length === 0) return;
    setInputText("");
    setDraftAttachments([]);
    setShowEmojiPicker(false);
    await sendMessagePayload(clean, attIds);
  };

  const handleToggleHeart = async (msg: ChatMessage) => {
    if (msg.status === "SENDING" || msg.status === "FAILED") return;
    const nextReacted = !msg.user_reacted;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id
          ? {
              ...m,
              user_reacted: nextReacted,
              heart_count: Math.max(0, m.heart_count + (nextReacted ? 1 : -1)),
            }
          : m
      )
    );
    const res = await fetchWithAuth(`/api/v1/consultation-chat/messages/${msg.id}/reactions`, {
      method: nextReacted ? "POST" : "DELETE",
      body: nextReacted ? JSON.stringify({ reaction_type: "HEART" }) : undefined,
    });
    if (res.ok) {
      const data = await res.json();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? { ...m, heart_count: data.heart_count, user_reacted: data.user_reacted }
            : m
        )
      );
    }
  };

  const handleCreateTarotSpread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId) return;
    setIsSubmittingTool(true);
    try {
      const body: any = {
        spread_type: spreadType,
        question: tarotQuestion.trim() || undefined,
        allow_user_draw: allowUserDraw,
      };
      if (spreadType === "CUSTOM") {
        body.positions = customPositionsText.split(",").map((s) => s.trim()).filter(Boolean);
      }
      const res = await fetchWithAuth(`/api/v1/consultation-chat/rooms/${selectedConvId}/tarot/spreads`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Không thể tạo lượt trải bài.");
      }
      setShowTarotModal(false);
      setTarotQuestion("");
      await fetchTimeline(selectedConvId, true);
    } catch (err: any) {
      setSendError(err.message);
    } finally {
      setIsSubmittingTool(false);
    }
  };

  const handleDrawSpread = async (spreadId: string) => {
    if (!selectedConvId) return;
    setIsDrawingSpreadId(spreadId);
    try {
      const res = await fetchWithAuth(
        `/api/v1/consultation-chat/rooms/${selectedConvId}/tarot/spreads/${spreadId}/draw`,
        { method: "POST" }
      );
      if (res.ok) {
        await fetchTimeline(selectedConvId, true);
        setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
      }
    } finally {
      setIsDrawingSpreadId(null);
    }
  };

  const handleSaveInterpretation = async (spreadId: string) => {
    if (!selectedConvId || !interpText.trim()) return;
    const res = await fetchWithAuth(
      `/api/v1/consultation-chat/rooms/${selectedConvId}/tarot/spreads/${spreadId}/interpretation`,
      {
        method: "PATCH",
        body: JSON.stringify({ interpretation: interpText.trim() }),
      }
    );
    if (res.ok) {
      setEditingInterpSpreadId(null);
      setInterpText("");
      await fetchTimeline(selectedConvId, true);
    }
  };

  const handleCreateNumerology = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId) return;
    setIsSubmittingTool(true);
    setSendError(null);
    try {
      const res = await fetchWithAuth(`/api/v1/consultation-chat/rooms/${selectedConvId}/numerology/report`, {
        method: "POST",
        body: JSON.stringify({
          full_name: numFullName.trim(),
          birth_date: numBirthDate.trim(),
          consent_granted: numConsent,
          interpretation: numInterp.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Không thể tính báo cáo Thần số học.");
      }
      setShowNumerologyModal(false);
      setNumFullName("");
      setNumBirthDate("");
      setNumConsent(false);
      setNumInterp("");
      await fetchTimeline(selectedConvId, true);
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
    } catch (err: any) {
      setSendError(err.message);
    } finally {
      setIsSubmittingTool(false);
    }
  };

  const handleDeleteNumerologyReport = async (reportId: string) => {
    if (!selectedConvId || !confirm("Xóa dữ liệu cá nhân trong báo cáo Thần số học này?")) return;
    const res = await fetchWithAuth(
      `/api/v1/consultation-chat/rooms/${selectedConvId}/numerology/reports/${reportId}`,
      { method: "DELETE" }
    );
    if (res.ok) await fetchTimeline(selectedConvId, true);
  };

  const myMessages = messages.filter((m) => m.sender_id === user?.id);
  const latestMyMsgId = myMessages.length > 0 ? myMessages[myMessages.length - 1].id : null;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <MessageCircle className="w-6 h-6 text-[#2D6A5B] dark:text-[#49C8DC]" />
            <span>{portal === "PROFESSIONAL" ? "Tin nhắn Khách hàng 1-1" : "Trò chuyện cùng Reader 1-1"}</span>
          </h1>
          <p className="text-xs text-[#6D756F] dark:text-[#A6A0BF] mt-0.5">
            Hỗ trợ gửi ảnh riêng tư, thả tim, trạng thái đã xem, trải bài Tarot 78 lá &amp; Thần số học Pythagorean.
          </p>
        </div>
        <button
          onClick={() => {
            void fetchRooms(false);
            if (selectedConvId) void fetchTimeline(selectedConvId, false);
          }}
          className="px-3 py-1.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] text-xs font-medium inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Làm mới
        </button>
      </div>

      {/* Privacy notice */}
      <div className="px-4 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-[#FBF9F4] dark:bg-[#171329] text-xs text-[#5E6A65] dark:text-[#A6A0BF] flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-[#2D6A5B] dark:text-[#7EC4B2] shrink-0" />
        <span>Hội thoại riêng tư 1-1: Ảnh &amp; trải bài chỉ thành viên phòng chat được xác thực mới có quyền xem.</span>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
        </div>
      )}

      {/* Main Chat Container */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[560px] lg:h-[680px]">
        {/* Left Rooms Sidebar */}
        <div
          className={`lg:col-span-4 rounded-2xl border border-[#DCE7E1] dark:border-[#302848] bg-white dark:bg-[#171329] flex flex-col overflow-hidden ${
            mobileShowThread ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="px-4 py-3 border-b border-[#DCE7E1] dark:border-[#302848] text-xs font-bold uppercase tracking-wider text-[#6D756F]">
            Cuộc hội thoại ({rooms.length})
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {isLoadingRooms ? (
              <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#2D6A5B]" /></div>
            ) : rooms.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-3">
                <MessageCircle className="w-8 h-8 mx-auto text-[#7A847D]" />
                <p className="text-xs text-[#6D756F]">Chưa có phòng trò chuyện nào.</p>
                {portal === "USER" && (
                  <Link href="/experts" className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D6A5B] hover:underline">
                    Đặt lịch Reader Tarot &amp; Thần số <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            ) : (
              rooms.map((room) => {
                const active = room.conversation_id === selectedConvId;
                return (
                  <button
                    key={room.conversation_id}
                    onClick={() => {
                      setSelectedConvId(room.conversation_id);
                      setMobileShowThread(true);
                    }}
                    className={`w-full p-3 rounded-xl text-left flex items-center gap-3 transition-colors ${
                      active
                        ? "bg-[#E6F4EE] dark:bg-[#211B38] border border-[#A9C4AE] dark:border-[#6457E8]/50"
                        : "hover:bg-[#F7F4EC] dark:hover:bg-[#211B38]/40"
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-[#2D6A5B]/15 flex items-center justify-center shrink-0 font-bold text-sm text-[#2D6A5B]">
                      {room.peer_avatar ? (
                        <img src={room.peer_avatar} alt={room.peer_name} className="w-full h-full object-cover" />
                      ) : (
                        room.peer_name.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold truncate">{room.peer_name}</p>
                        {room.unread_count > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#2D6A5B] text-white">
                            {room.unread_count}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#6D756F] dark:text-[#A6A0BF] truncate">
                        {room.last_message || `${room.appointments_count} lịch hẹn liên kết`}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Thread Panel */}
        <div
          className={`lg:col-span-8 rounded-2xl border border-[#DCE7E1] dark:border-[#302848] bg-white dark:bg-[#171329] flex flex-col overflow-hidden ${
            mobileShowThread ? "flex" : "hidden lg:flex"
          }`}
        >
          {!activeRoom ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-[#6D756F]">
              Chọn một cuộc hội thoại ở bên trái để bắt đầu.
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-4 py-3 border-b border-[#DCE7E1] dark:border-[#302848] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    onClick={() => setMobileShowThread(false)}
                    className="lg:hidden p-1.5 rounded-lg hover:bg-[#F1F6F3] dark:hover:bg-[#211B38]"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="w-9 h-9 rounded-full overflow-hidden bg-[#2D6A5B]/15 flex items-center justify-center shrink-0 font-bold text-xs text-[#2D6A5B]">
                    {activeRoom.peer_avatar ? (
                      <img src={activeRoom.peer_avatar} alt={activeRoom.peer_name} className="w-full h-full object-cover" />
                    ) : (
                      activeRoom.peer_name.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate flex items-center gap-1.5">
                      <span>{activeRoom.peer_name}</span>
                      {activeRoom.peer_is_verified && <UserCheck className="w-3.5 h-3.5 text-[#2D6A5B]" />}
                    </p>
                    <p className="text-[11px] text-[#6D756F] dark:text-[#A6A0BF] truncate">
                      {activeRoom.peer_title || (portal === "USER" ? "Reader Tarot & Thần số học" : "Khách đặt lịch")}
                    </p>
                  </div>
                </div>

                {/* In-Chat Tools */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {portal === "PROFESSIONAL" && (
                    <button
                      onClick={() => setShowTarotModal(true)}
                      className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1"
                      title="Khởi tạo trải bài Tarot 78 lá"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Tarot 78</span>
                    </button>
                  )}
                  <button
                    onClick={() => setShowNumerologyModal(true)}
                    className="px-2.5 py-1.5 rounded-xl bg-indigo-500/15 border border-indigo-500/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1"
                    title="Tính Thần số học Pythagorean trong chat"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Thần số</span>
                  </button>
                  <button
                    onClick={() => setShowAppointmentsPanel((v) => !v)}
                    className="px-2.5 py-1.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] text-xs font-medium inline-flex items-center gap-1"
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Lịch hẹn ({activeRoom.appointments_count})</span>
                  </button>
                </div>
              </div>

              {/* Appointments Dropdown Drawer */}
              {showAppointmentsPanel && (
                <div className="px-4 py-2.5 bg-[#FBF9F4] dark:bg-[#120E22] border-b border-[#DCE7E1] dark:border-[#302848] text-xs space-y-1">
                  {activeRoom.appointments.map((apt) => (
                    <div key={apt.id} className="flex items-center justify-between">
                      <span>{apt.scheduled_time}</span>
                      <span className="font-semibold uppercase text-[10px]">{apt.status}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Pending Interactive Tarot Spreads Banner */}
              {pendingSpreads.length > 0 && (
                <div className="px-4 py-3 bg-amber-500/10 border-b border-amber-500/30 space-y-2">
                  {pendingSpreads.map((sp) => {
                    const canDraw = portal === "PROFESSIONAL" || sp.allow_user_draw;
                    return (
                      <div key={sp.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-bold text-amber-800 dark:text-amber-300">
                            🃏 {sp.title} ({sp.positions.length} lá — Đang xáo bộ bài 78 lá)
                          </p>
                          {sp.question && <p className="text-[11px] opacity-80">Câu hỏi: {sp.question}</p>}
                        </div>
                        {canDraw ? (
                          <button
                            disabled={isDrawingSpreadId === sp.id}
                            onClick={() => void handleDrawSpread(sp.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold inline-flex items-center gap-1.5"
                          >
                            {isDrawingSpreadId === sp.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Layers className="w-3.5 h-3.5" />
                            )}
                            <span>Rút &amp; Lật bài ngay</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-amber-700 dark:text-amber-300">Đang chờ Reader rút bài...</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {isLoadingMessages ? (
                  <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#2D6A5B]" /></div>
                ) : messages.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[#6D756F]">
                    Bắt đầu cuộc trò chuyện bằng tin nhắn, ảnh, trải bài Tarot 78 lá hoặc Thần số học.
                  </div>
                ) : (
                  messages.map((msg, msgIdx) => {
                    const isMe = msg.sender_id === user?.id;
                    const spread: TarotSpreadData | undefined = msg.metadata?.spread;
                    const numMeta = msg.metadata;
                    const currDateKey = getDateKey(msg.created_at);
                    const prevDateKey = msgIdx > 0 ? getDateKey(messages[msgIdx - 1].created_at) : "";
                    const showDateDivider = currDateKey && currDateKey !== prevDateKey;

                    return (
                      <React.Fragment key={msg.id}>
                        {showDateDivider && (
                          <div className="flex items-center justify-center my-3">
                            <span className="px-3 py-1 rounded-full text-[11px] font-medium bg-[#EEF3F0] dark:bg-[#211B38] text-[#5E6A65] dark:text-[#A6A0BF] border border-[#DCE7E1]/80 dark:border-[#302848] shadow-2xs">
                              {formatMessengerDateSeparator(msg.created_at)}
                            </span>
                          </div>
                        )}
                      <div className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                        <div className={`group relative max-w-[92%] sm:max-w-[78%] flex items-end gap-1.5 ${isMe ? "flex-row-reverse" : "flex-row"}`}>
                          {/* Message Bubble */}
                          <div
                            className={`rounded-2xl px-3.5 py-2.5 text-sm space-y-2 shadow-sm ${
                              isMe
                                ? "bg-[#2D6A5B] text-white rounded-br-sm"
                                : "bg-[#F4F7F5] dark:bg-[#211B38] text-[#2F3532] dark:text-[#F7F5FF] border border-[#DCE7E1] dark:border-[#302848] rounded-bl-sm"
                            }`}
                          >
                            {!isMe && (
                              <p className="text-[10px] font-bold opacity-75">{msg.sender_name}</p>
                            )}

                            {/* Image Attachments */}
                            {msg.attachments && msg.attachments.length > 0 && (
                              <div className={`grid gap-1.5 ${msg.attachments.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
                                {msg.attachments.map((att) => {
                                  const thumb = att.thumbnail_url || att.localPreview || "";
                                  const full = att.full_url || att.localPreview || thumb;
                                  return thumb ? (
                                    <button
                                      key={att.id}
                                      type="button"
                                      onClick={() => setLightboxUrl(full)}
                                      className="rounded-xl overflow-hidden border border-white/20 block"
                                    >
                                      <img
                                        src={thumb}
                                        alt="Ảnh đính kèm"
                                        loading="lazy"
                                        className="w-full max-h-56 object-cover hover:opacity-95 transition-opacity"
                                      />
                                    </button>
                                  ) : null;
                                })}
                              </div>
                            )}

                            {/* Tarot 78-Card Spread Card */}
                            {msg.message_type === "TAROT_SPREAD" && spread && (
                              <div className="space-y-3 pt-1">
                                <div>
                                  <p className="font-bold text-xs">{spread.title}</p>
                                  {spread.question && (
                                    <p className="text-[11px] opacity-85">Câu hỏi: {spread.question}</p>
                                  )}
                                </div>
                                <div className="flex flex-wrap gap-3">
                                  {spread.cards.map((card) => (
                                    <div key={card.card_code} className="space-y-1 max-w-[140px]">
                                      <p className="text-[10px] font-semibold opacity-85 truncate">
                                        {card.position_index + 1}. {card.position_label}
                                      </p>
                                      <TarotCardSvg
                                        cardCode={card.card_code}
                                        name={card.name}
                                        nameVi={card.name_vi}
                                        arcanaType={card.arcana_type}
                                        suit={card.suit}
                                        rankNumber={card.rank_number}
                                        rankLabel={card.rank_label}
                                        isReversed={card.is_reversed}
                                        compact
                                        onPreview={(url) => setLightboxUrl(url)}
                                      />
                                      <p className="text-[10px] opacity-85 leading-snug">{card.active_meaning}</p>
                                    </div>
                                  ))}
                                </div>
                                {spread.interpretation && (
                                  <div className="p-2.5 rounded-xl bg-black/15 text-xs leading-relaxed">
                                    <strong>Giải nghĩa của Reader:</strong> {spread.interpretation}
                                  </div>
                                )}
                                {portal === "PROFESSIONAL" && (
                                  editingInterpSpreadId === spread.id ? (
                                    <div className="space-y-1.5">
                                      <textarea
                                        rows={2}
                                        value={interpText}
                                        onChange={(e) => setInterpText(e.target.value)}
                                        placeholder="Nhập lời giải nghĩa cho trải bài..."
                                        className="w-full p-2 rounded-lg text-xs text-slate-900 bg-white"
                                      />
                                      <div className="flex gap-2">
                                        <button
                                          type="button"
                                          onClick={() => void handleSaveInterpretation(spread.id)}
                                          className="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-semibold"
                                        >
                                          Lưu giải nghĩa
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingInterpSpreadId(null)}
                                          className="text-[11px] opacity-80"
                                        >
                                          Hủy
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingInterpSpreadId(spread.id);
                                        setInterpText(spread.interpretation || "");
                                      }}
                                      className="text-[11px] underline opacity-90"
                                    >
                                      {spread.interpretation ? "Sửa lời giải nghĩa" : "+ Thêm lời giải nghĩa"}
                                    </button>
                                  )
                                )}
                              </div>
                            )}

                            {/* Numerology Report Card */}
                            {msg.message_type === "NUMEROLOGY_REPORT" && numMeta && !numMeta.deleted && numMeta.report && (
                              <div className="space-y-2.5 pt-1 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="font-bold">🔢 Báo cáo Thần số học Pythagorean</p>
                                  {numMeta.report_id && (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteNumerologyReport(numMeta.report_id)}
                                      className="p-1 rounded hover:bg-black/15"
                                      title="Xóa dữ liệu cá nhân báo cáo này"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                                <p className="text-[11px] opacity-85">
                                  {numMeta.report.input_full_name} • {numMeta.report.birth_date} (Năm {numMeta.report.target_year})
                                </p>
                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-center">
                                  {[
                                    { label: "Đường Đời", val: numMeta.report.life_path_number },
                                    { label: "Sứ Mệnh", val: numMeta.report.expression_number },
                                    { label: "Linh Hồn", val: numMeta.report.soul_urge_number },
                                    { label: "Nhân Cách", val: numMeta.report.personality_number },
                                    { label: "Năm Cá Nhân", val: numMeta.report.personal_year_number },
                                  ].map((item) => (
                                    <div key={item.label} className="p-1.5 rounded-lg bg-black/15">
                                      <p className="text-[9px] opacity-80">{item.label}</p>
                                      <p className="text-base font-extrabold">{item.val}</p>
                                    </div>
                                  ))}
                                </div>
                                {numMeta.interpretation && (
                                  <p className="p-2 rounded-lg bg-black/15 leading-relaxed">
                                    <strong>Ghi chú:</strong> {numMeta.interpretation}
                                  </p>
                                )}
                                <p className="text-[10px] opacity-75 italic">{numMeta.report.disclaimer}</p>
                              </div>
                            )}

                            {/* Text Content */}
                            {msg.content && msg.message_type !== "TAROT_SPREAD" && (
                              <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.content}</p>
                            )}

                            {/* Heart Count Badge */}
                            {msg.heart_count > 0 && (
                              <button
                                type="button"
                                onClick={() => void handleToggleHeart(msg)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 dark:text-rose-300 text-[11px] font-semibold"
                              >
                                <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                                <span>{msg.heart_count}</span>
                              </button>
                            )}
                          </div>

                          {/* Heart Reaction Button (Hover on desktop, always accessible tap on mobile) */}
                          <button
                            type="button"
                            onClick={() => void handleToggleHeart(msg)}
                            aria-label="Thả tim"
                            className={`p-1.5 rounded-full transition-all shrink-0 ${
                              msg.user_reacted
                                ? "text-rose-500 opacity-100 scale-105"
                                : "text-[#7A847D] opacity-60 sm:opacity-0 sm:group-hover:opacity-100 hover:text-rose-500"
                            }`}
                          >
                            <Heart className="w-4 h-4" fill={msg.user_reacted ? "currentColor" : "none"} />
                          </button>
                        </div>

                        {/* Status / Read Receipt & Retry */}
                        <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[#7A847D] px-1">
                          <span title={formatFullDateTimeVi(msg.created_at)}>
                            {new Date(msg.created_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          {isMe && msg.status === "SENDING" && (
                            <span className="inline-flex items-center gap-1">
                              <Loader2 className="w-3 h-3 animate-spin" /> Đang gửi...
                            </span>
                          )}
                          {isMe && msg.status === "FAILED" && msg._retryPayload && (
                            <button
                              type="button"
                              onClick={() =>
                                void sendMessagePayload(
                                  msg._retryPayload!.content,
                                  msg._retryPayload!.attachment_ids,
                                  msg.id
                                )
                              }
                              className="text-rose-500 font-semibold inline-flex items-center gap-1 hover:underline"
                            >
                              <RotateCcw className="w-3 h-3" /> Gửi thất bại • Thử lại
                            </button>
                          )}
                          {isMe && msg.id === latestMyMsgId && msg.status === "SENT" && (
                            <span className="inline-flex items-center gap-0.5">
                              <Check className="w-3 h-3" /> Đã gửi
                            </span>
                          )}
                          {isMe && msg.id === latestMyMsgId && msg.status === "SEEN" && (
                            <span className="inline-flex items-center gap-0.5 text-[#2D6A5B] dark:text-[#49C8DC] font-semibold">
                              <CheckCheck className="w-3.5 h-3.5" /> Đã xem
                            </span>
                          )}
                        </div>
                      </div>
                      </React.Fragment>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Draft Image Previews */}
              {draftAttachments.length > 0 && (
                <div className="px-4 py-2 border-t border-[#DCE7E1] dark:border-[#302848] flex flex-wrap gap-2 bg-[#FBF9F4] dark:bg-[#120E22]">
                  {draftAttachments.map((att) => (
                    <div key={att.id} className="relative w-16 h-16 rounded-xl overflow-hidden border border-[#DCE7E1] dark:border-[#302848]">
                      <img src={att.localPreview || att.thumbnail_url || ""} alt="preview" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => void handleRemoveDraftAttachment(att.id)}
                        className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/70 text-white"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {sendError && (
                <div className="px-4 py-1.5 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs">
                  {sendError}
                </div>
              )}

              {/* Composer */}
              {activeRoom.can_send ? (
                <form onSubmit={handleSend} className="p-3 border-t border-[#DCE7E1] dark:border-[#302848] relative">
                  {showEmojiPicker && (
                    <div className="absolute bottom-16 left-3 p-2 rounded-xl bg-white dark:bg-[#211B38] border border-[#DCE7E1] dark:border-[#302848] shadow-lg flex flex-wrap gap-1.5 z-20 max-w-xs">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setInputText((prev) => prev + em)}
                          className="text-lg hover:scale-125 transition-transform p-1"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker((v) => !v)}
                      className="p-2 rounded-xl text-[#6D756F] hover:bg-[#F1F6F3] dark:hover:bg-[#211B38]"
                      aria-label="Chọn biểu tượng cảm xúc"
                    >
                      <Smile className="w-5 h-5" />
                    </button>

                    <label
                      className="p-2 rounded-xl text-[#6D756F] hover:bg-[#F1F6F3] dark:hover:bg-[#211B38] cursor-pointer"
                      title="Gửi tối đa 5 ảnh (JPG/PNG/WebP ≤ 5MB)"
                    >
                      {isUploadingImg ? <Loader2 className="w-5 h-5 animate-spin text-[#2D6A5B]" /> : <ImagePlus className="w-5 h-5" />}
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleUploadImages}
                        className="hidden"
                      />
                    </label>

                    <input
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder="Nhập tin nhắn gửi tới đối phương..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-[#FBF9F4] dark:bg-[#090813] text-sm focus:outline-none focus:border-[#2D6A5B]"
                    />

                    <button
                      type="submit"
                      disabled={isSending || isUploadingImg || (!inputText.trim() && draftAttachments.length === 0)}
                      className="px-4 py-2.5 rounded-xl bg-[#2D6A5B] hover:bg-[#235347] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                    >
                      <Send className="w-4 h-4" />
                      <span className="hidden sm:inline">Gửi</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-3 border-t border-[#DCE7E1] dark:border-[#302848] text-center text-xs text-[#6D756F] flex items-center justify-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" /> Phiên trò chuyện hiện ở chế độ chỉ đọc.
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Fullscreen Image Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="w-6 h-6" />
          </button>
          <img src={lightboxUrl} alt="Xem toàn màn hình" className="max-w-full max-h-[90vh] rounded-xl object-contain" />
        </div>
      )}

      {/* Tarot 78-Card Spread Modal (Reader) */}
      {showTarotModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTarotSpread}
            className="w-full max-w-md rounded-2xl border border-[#DCE7E1] dark:border-[#302848] bg-white dark:bg-[#171329] p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-500" /> Khởi tạo trải bài Tarot 78 lá
              </h3>
              <button type="button" onClick={() => setShowTarotModal(false)}><X className="w-4 h-4" /></button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Kiểu trải bài</label>
                <select
                  value={spreadType}
                  onChange={(e) => setSpreadType(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent"
                >
                  <option value="ONE_CARD">1 lá — Thông điệp trọng tâm</option>
                  <option value="THREE_CARD">3 lá — Quá khứ • Hiện tại • Hướng mở</option>
                  <option value="FIVE_CARD">5 lá — Toàn cảnh vấn đề</option>
                  <option value="CUSTOM">Tùy chỉnh (Custom Spread)</option>
                </select>
              </div>

              {spreadType === "CUSTOM" && (
                <div>
                  <label className="font-semibold block mb-1">Tên các vị trí lá (cách nhau bằng dấu phẩy)</label>
                  <input
                    value={customPositionsText}
                    onChange={(e) => setCustomPositionsText(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent"
                  />
                </div>
              )}

              <div>
                <label className="font-semibold block mb-1">Câu hỏi chiêm nghiệm (tùy chọn)</label>
                <input
                  value={tarotQuestion}
                  onChange={(e) => setTarotQuestion(e.target.value)}
                  placeholder="Ví dụ: Năng lượng công việc tháng tới?"
                  className="w-full px-3 py-2 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowUserDraw}
                  onChange={(e) => setAllowUserDraw(e.target.checked)}
                />
                <span>Cho phép khách hàng tự bấm rút lá bài</span>
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowTarotModal(false)} className="px-3.5 py-2 rounded-xl text-xs border border-[#DCE7E1] dark:border-[#302848]">
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSubmittingTool}
                className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold"
              >
                {isSubmittingTool ? "Đang tạo..." : "Khởi tạo & Xáo 78 lá"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Numerology Modal (With Explicit Consent) */}
      {showNumerologyModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateNumerology}
            className="w-full max-w-md rounded-2xl border border-[#DCE7E1] dark:border-[#302848] bg-white dark:bg-[#171329] p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Compass className="w-4 h-4 text-indigo-500" /> Thần số học Pythagorean trong Chat
              </h3>
              <button type="button" onClick={() => setShowNumerologyModal(false)}><X className="w-4 h-4" /></button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Họ và tên đầy đủ *</label>
                <input
                  required
                  value={numFullName}
                  onChange={(e) => setNumFullName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Minh Thuận"
                  className="w-full px-3 py-2 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Ngày sinh dương lịch *</label>
                <input
                  required
                  type="date"
                  value={numBirthDate}
                  onChange={(e) => setNumBirthDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Ghi chú diễn giải (tùy chọn)</label>
                <textarea
                  rows={2}
                  value={numInterp}
                  onChange={(e) => setNumInterp(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent"
                />
              </div>

              <label className="flex items-start gap-2 cursor-pointer p-2.5 rounded-xl bg-[#F7F4EC] dark:bg-[#090813] border border-[#DCE7E1] dark:border-[#302848]">
                <input
                  type="checkbox"
                  required
                  checked={numConsent}
                  onChange={(e) => setNumConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span className="text-[11px] leading-relaxed">
                  Tôi đồng ý cung cấp họ tên &amp; ngày sinh cho báo cáo Thần số học mang tính chiêm nghiệm/giải trí này (không lấy tự động từ hồ sơ hay nhật ký cá nhân; có thể xóa bất cứ lúc nào).
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowNumerologyModal(false)} className="px-3.5 py-2 rounded-xl text-xs border border-[#DCE7E1] dark:border-[#302848]">
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSubmittingTool || !numConsent}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-40"
              >
                {isSubmittingTool ? "Đang tính..." : "Tính & Gửi báo cáo"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
