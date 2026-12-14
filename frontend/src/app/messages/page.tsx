"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  MessageCircle,
  UserPlus,
  Users,
  Search,
  Send,
  Check,
  CheckCheck,
  X,
  UserMinus,
  Smile,
  Loader2,
  RefreshCw,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { fetchWithAuth } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthContext";

interface FriendChatItem {
  friend_id: string;
  pair_key: string;
  full_name: string;
  email: string;
  avatar_url?: string;
  role: string;
  last_message?: string | null;
  last_message_at?: string | null;
  unread_count: number;
}

interface FriendRequestItem {
  request_id: string;
  user_id: string;
  full_name: string;
  email: string;
  avatar_url?: string;
  role: string;
  created_at?: string;
}

interface SearchUserItem {
  id: string;
  full_name: string;
  email: string;
  avatar_url?: string;
  role: string;
  friendship_status: "NONE" | "PENDING_SENT" | "PENDING_RECEIVED" | "ACCEPTED";
  request_id?: string | null;
}

interface DirectMessage {
  id: string;
  pair_key: string;
  sender_id: string;
  recipient_id: string;
  sender_name: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

const QUICK_EMOJIS = ["😊", "😂", "❤️", "👍", "🙏", "✨", "🎉", "😢", "🤗", "🌿", "🔥", "💛"];

export default function SocialMessengerPage() {
  const { user } = useAuth();
  const [leftTab, setLeftTab] = useState<"chats" | "requests" | "find">("chats");

  // Friends / Chats
  const [friends, setFriends] = useState<FriendChatItem[]>([]);
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  // Requests
  const [incomingReqs, setIncomingReqs] = useState<FriendRequestItem[]>([]);
  const [outgoingReqs, setOutgoingReqs] = useState<FriendRequestItem[]>([]);

  // Search users
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchUserItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Active Chat Thread
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);

  const [isLoadingFriends, setIsLoadingFriends] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadFriendsAndRequests = useCallback(async (silent = false) => {
    if (!silent) setIsLoadingFriends(true);
    try {
      const [friendsRes, reqsRes] = await Promise.all([
        fetchWithAuth("/api/v1/social/friends"),
        fetchWithAuth("/api/v1/social/friends/requests"),
      ]);
      if (friendsRes.ok) {
        const fData = (await friendsRes.json()) as FriendChatItem[];
        setFriends(fData);
        setSelectedFriendId((prev) => {
          if (prev && fData.some((f) => f.friend_id === prev)) return prev;
          return fData.length > 0 ? fData[0].friend_id : null;
        });
      }
      if (reqsRes.ok) {
        const rData = (await reqsRes.json()) as {
          incoming: FriendRequestItem[];
          outgoing: FriendRequestItem[];
        };
        setIncomingReqs(rData.incoming || []);
        setOutgoingReqs(rData.outgoing || []);
      }
    } catch {
      if (!silent) setErrorMsg("Không thể tải danh sách bạn bè.");
    } finally {
      if (!silent) setIsLoadingFriends(false);
    }
  }, []);

  const loadMessages = useCallback(async (friendId: string, silent = false) => {
    if (!silent) setIsLoadingMessages(true);
    try {
      const res = await fetchWithAuth(`/api/v1/social/messages/${friendId}`);
      if (res.ok) {
        const data = (await res.json()) as DirectMessage[];
        setMessages(data);
        setFriends((prev) =>
          prev.map((f) => (f.friend_id === friendId ? { ...f, unread_count: 0 } : f))
        );
      }
    } catch {
      // Ignore silent polling errors
    } finally {
      if (!silent) setIsLoadingMessages(false);
    }
  }, []);

  const runUserSearch = useCallback(async (q: string) => {
    setIsSearching(true);
    try {
      const res = await fetchWithAuth(`/api/v1/social/users/search?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = (await res.json()) as SearchUserItem[];
        setSearchResults(data);
      }
    } catch {
      // Ignore
    } finally {
      setIsSearching(false);
    }
  }, []);

  useEffect(() => {
    void loadFriendsAndRequests(false);
  }, [loadFriendsAndRequests]);

  useEffect(() => {
    if (leftTab === "find") {
      const t = setTimeout(() => void runUserSearch(searchQuery), 250);
      return () => clearTimeout(t);
    }
  }, [leftTab, searchQuery, runUserSearch]);

  useEffect(() => {
    if (!selectedFriendId) {
      setMessages([]);
      return;
    }
    void loadMessages(selectedFriendId, false);
    let inFlight = false;
    const timer = setInterval(async () => {
      if (inFlight || (typeof document !== "undefined" && document.visibilityState !== "visible")) {
        return;
      }
      inFlight = true;
      try {
        await Promise.all([
          loadMessages(selectedFriendId, true),
          loadFriendsAndRequests(true),
        ]);
      } finally {
        inFlight = false;
      }
    }, 6000);
    return () => clearInterval(timer);
  }, [selectedFriendId, loadMessages, loadFriendsAndRequests]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedFriendId]);

  const handleSendFriendRequest = async (targetUserId: string) => {
    setErrorMsg(null);
    try {
      const res = await fetchWithAuth("/api/v1/social/friends/request", {
        method: "POST",
        body: JSON.stringify({ target_user_id: targetUserId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "Không thể gửi lời mời kết bạn.");
      setFeedback(data.message || "Đã gửi lời mời kết bạn!");
      setTimeout(() => setFeedback(null), 3500);
      await Promise.all([runUserSearch(searchQuery), loadFriendsAndRequests(true)]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Gửi lời mời thất bại.");
    }
  };

  const handleRespondRequest = async (requestId: string, action: "ACCEPT" | "REJECT") => {
    setErrorMsg(null);
    try {
      const res = await fetchWithAuth(`/api/v1/social/friends/requests/${requestId}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "Không thể xử lý lời mời.");
      setFeedback(action === "ACCEPT" ? "Đã chấp nhận kết bạn! Giờ hai bạn có thể nhắn tin." : "Đã từ chối lời mời.");
      setTimeout(() => setFeedback(null), 3500);
      await loadFriendsAndRequests(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Thao tác thất bại.");
    }
  };

  const handleUnfriend = async (friendId: string, name: string) => {
    if (!confirm(`Bạn có chắc muốn hủy kết bạn với ${name}?`)) return;
    try {
      const res = await fetchWithAuth(`/api/v1/social/friends/${friendId}`, { method: "DELETE" });
      if (res.ok) {
        setFriends((prev) => prev.filter((f) => f.friend_id !== friendId));
        if (selectedFriendId === friendId) {
          setSelectedFriendId(null);
          setMobileShowThread(false);
        }
        setFeedback(`Đã hủy kết bạn với ${name}.`);
        setTimeout(() => setFeedback(null), 3000);
      }
    } catch {
      setErrorMsg("Không thể hủy kết bạn.");
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFriendId || !inputText.trim() || isSending) return;
    setIsSending(true);
    setShowEmoji(false);
    setErrorMsg(null);
    const content = inputText.trim();
    try {
      const res = await fetchWithAuth(`/api/v1/social/messages/${selectedFriendId}`, {
        method: "POST",
        body: JSON.stringify({ content }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Không thể gửi tin nhắn.");
      }
      const sent = (await res.json()) as DirectMessage;
      setMessages((prev) => [...prev, sent]);
      setFriends((prev) => {
        const updated = prev.map((f) =>
          f.friend_id === selectedFriendId
            ? { ...f, last_message: sent.content, last_message_at: sent.created_at }
            : f
        );
        return [...updated].sort((a, b) =>
          String(b.last_message_at || "").localeCompare(String(a.last_message_at || ""))
        );
      });
      setInputText("");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Gửi tin nhắn thất bại.");
    } finally {
      setIsSending(false);
    }
  };

  const selectedFriend = friends.find((f) => f.friend_id === selectedFriendId) || null;

  const formatTime = (iso?: string | null) => {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  };

  const renderAvatar = (name: string, avatarUrl?: string, size = "w-9 h-9") => {
    if (avatarUrl) {
      return (
        <img
          src={avatarUrl}
          alt={name}
          className={`${size} rounded-full object-cover border border-[#6457E8]/50 shrink-0`}
        />
      );
    }
    return (
      <div
        className={`${size} rounded-full bg-gradient-to-tr from-[#6457E8] to-[#EC4899] flex items-center justify-center text-white text-xs font-bold shrink-0`}
      >
        {name ? name[0].toUpperCase() : "U"}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF] flex items-center gap-2">
            <MessageCircle className="w-6 h-6 text-[#6457E8]" />
            <span>Tin nhắn & Bạn bè</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Kết bạn và trò chuyện trực tiếp 1-1 cùng các thành viên trong cộng đồng Mind Trace AI.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadFriendsAndRequests(false)}
          className="self-start sm:self-auto flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFriends ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-[#10B981]/15 border border-[#10B981]/35 flex items-center gap-2 text-xs text-[#10B981]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/35 flex items-center gap-2 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Messenger Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[580px]">
        {/* Left Sidebar */}
        <div
          className={`lg:col-span-4 astra-card p-3 flex flex-col space-y-3 h-[620px] ${
            mobileShowThread ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* 3 Messenger Tabs */}
          <div className="grid grid-cols-3 gap-1 bg-[#0F0D1E] p-1 rounded-xl border border-[#302848]">
            <button
              type="button"
              onClick={() => setLeftTab("chats")}
              className={`py-1.5 rounded-lg text-[11px] font-bold transition-colors flex items-center justify-center gap-1 ${
                leftTab === "chats" ? "bg-[#6457E8] text-white" : "text-[#A6A0BF] hover:text-white"
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Chat ({friends.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setLeftTab("requests")}
              className={`py-1.5 rounded-lg text-[11px] font-bold transition-colors flex items-center justify-center gap-1 relative ${
                leftTab === "requests" ? "bg-[#6457E8] text-white" : "text-[#A6A0BF] hover:text-white"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Lời mời</span>
              {incomingReqs.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#FF4D8D] text-white text-[9px]">
                  {incomingReqs.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setLeftTab("find")}
              className={`py-1.5 rounded-lg text-[11px] font-bold transition-colors flex items-center justify-center gap-1 ${
                leftTab === "find" ? "bg-[#6457E8] text-white" : "text-[#A6A0BF] hover:text-white"
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Tìm bạn</span>
            </button>
          </div>

          {/* TAB: Friends Chat List */}
          {leftTab === "chats" && (
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
              {isLoadingFriends ? (
                <div className="py-12 text-center text-xs text-[#716A8E]">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
                  Đang tải danh sách bạn bè...
                </div>
              ) : friends.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-3">
                  <Users className="w-9 h-9 text-[#716A8E] mx-auto opacity-40" />
                  <p className="text-xs font-semibold text-[#F7F5FF]">Chưa có bạn bè nào</p>
                  <p className="text-[11px] text-[#716A8E]">
                    Chuyển sang tab &ldquo;Tìm bạn&rdquo; để kết bạn và nhắn tin giống Messenger!
                  </p>
                  <button
                    type="button"
                    onClick={() => setLeftTab("find")}
                    className="px-4 py-2 rounded-xl bg-[#6457E8] text-white text-xs font-semibold"
                  >
                    Tìm bạn ngay
                  </button>
                </div>
              ) : (
                friends.map((f) => {
                  const isSelected = f.friend_id === selectedFriendId;
                  return (
                    <button
                      key={f.friend_id}
                      type="button"
                      onClick={() => {
                        setSelectedFriendId(f.friend_id);
                        setMobileShowThread(true);
                      }}
                      className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center gap-3 ${
                        isSelected
                          ? "bg-[#211B38] border-[#6457E8]/60 shadow-glow"
                          : "bg-[#110E22] border-[#302848]/50 hover:bg-[#171329]"
                      }`}
                    >
                      {renderAvatar(f.full_name, f.avatar_url, "w-10 h-10")}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-[#F7F5FF] truncate">{f.full_name}</p>
                          <span className="text-[10px] text-[#716A8E] shrink-0">
                            {formatTime(f.last_message_at)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p className="text-[11px] text-[#A6A0BF] truncate">
                            {f.last_message || "Hai bạn đã là bạn bè. Hãy gửi lời chào!"}
                          </p>
                          {f.unread_count > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#FF4D8D] text-white text-[10px] font-bold shrink-0">
                              {f.unread_count}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {/* TAB: Friend Requests */}
          {leftTab === "requests" && (
            <div className="flex-1 overflow-y-auto space-y-4 pr-0.5">
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase text-[#49C8DC] px-1">
                  Lời mời đến ({incomingReqs.length})
                </p>
                {incomingReqs.length === 0 ? (
                  <p className="text-xs text-[#716A8E] px-1">Không có lời mời kết bạn nào.</p>
                ) : (
                  incomingReqs.map((req) => (
                    <div
                      key={req.request_id}
                      className="p-3 rounded-xl bg-[#110E22] border border-[#302848] space-y-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        {renderAvatar(req.full_name, req.avatar_url)}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#F7F5FF] truncate">{req.full_name}</p>
                          <p className="text-[10px] text-[#716A8E] truncate">{req.email}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void handleRespondRequest(req.request_id, "ACCEPT")}
                          className="py-1.5 rounded-lg bg-[#6457E8] hover:bg-[#786DF0] text-white text-xs font-bold flex items-center justify-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Chấp nhận</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRespondRequest(req.request_id, "REJECT")}
                          className="py-1.5 rounded-lg bg-[#171329] border border-[#302848] text-[#A6A0BF] hover:text-[#FF4D8D] text-xs font-semibold flex items-center justify-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Từ chối</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-[#302848]/70">
                <p className="text-[11px] font-bold uppercase text-[#716A8E] px-1">
                  Đã gửi ({outgoingReqs.length})
                </p>
                {outgoingReqs.length === 0 ? (
                  <p className="text-xs text-[#716A8E] px-1">Chưa gửi lời mời nào.</p>
                ) : (
                  outgoingReqs.map((req) => (
                    <div
                      key={req.request_id}
                      className="p-2.5 rounded-xl bg-[#110E22] border border-[#302848]/60 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {renderAvatar(req.full_name, req.avatar_url, "w-8 h-8")}
                        <p className="text-xs font-semibold text-[#F7F5FF] truncate">{req.full_name}</p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[10px] text-[#FFCB24] shrink-0">
                        <Clock className="w-3 h-3" />
                        Đang chờ
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB: Find Friends */}
          {leftTab === "find" && (
            <div className="flex-1 flex flex-col space-y-3 overflow-hidden">
              <div className="relative">
                <Search className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo tên hoặc email..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF] focus:outline-none focus:border-[#6457E8]"
                />
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                {isSearching ? (
                  <div className="py-8 text-center text-xs text-[#716A8E]">Đang tìm kiếm...</div>
                ) : searchResults.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#716A8E]">Không tìm thấy thành viên nào.</div>
                ) : (
                  searchResults.map((u) => (
                    <div
                      key={u.id}
                      className="p-2.5 rounded-xl bg-[#110E22] border border-[#302848]/70 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {renderAvatar(u.full_name, u.avatar_url, "w-9 h-9")}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#F7F5FF] truncate">{u.full_name}</p>
                          <p className="text-[10px] text-[#716A8E] truncate">{u.email}</p>
                        </div>
                      </div>

                      {u.friendship_status === "ACCEPTED" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFriendId(u.id);
                            setLeftTab("chats");
                            setMobileShowThread(true);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#10B981]/15 text-[#10B981] text-[11px] font-bold shrink-0"
                        >
                          Nhắn tin
                        </button>
                      ) : u.friendship_status === "PENDING_SENT" ? (
                        <span className="px-2.5 py-1 rounded-lg bg-[#FFCB24]/15 text-[#FFCB24] text-[10px] font-bold shrink-0">
                          Đã gửi
                        </span>
                      ) : u.friendship_status === "PENDING_RECEIVED" && u.request_id ? (
                        <button
                          type="button"
                          onClick={() => void handleRespondRequest(u.request_id!, "ACCEPT")}
                          className="px-2.5 py-1.5 rounded-lg bg-[#6457E8] text-white text-[11px] font-bold shrink-0"
                        >
                          Chấp nhận
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleSendFriendRequest(u.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#6457E8] hover:bg-[#786DF0] text-white text-[11px] font-bold flex items-center gap-1 shrink-0"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Kết bạn</span>
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right: Active Messenger Thread */}
        <div
          className={`lg:col-span-8 astra-card flex flex-col h-[620px] overflow-hidden relative ${
            !mobileShowThread ? "hidden lg:flex" : "flex"
          }`}
        >
          {!selectedFriend ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
              <MessageCircle className="w-10 h-10 text-[#6457E8] opacity-50" />
              <p className="text-sm font-bold text-[#F7F5FF]">Chọn một người bạn để nhắn tin</p>
              <p className="text-xs text-[#716A8E] max-w-sm">
                Kết bạn và nhắn tin trực tiếp với nhau hoàn toàn miễn phí trong cộng đồng Mind Trace AI.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="p-4 border-b border-[#302848] bg-[#110E22] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    className="lg:hidden p-1.5 rounded-lg text-[#A6A0BF] hover:text-white"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  {renderAvatar(selectedFriend.full_name, selectedFriend.avatar_url, "w-10 h-10")}
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-[#F7F5FF] truncate">
                      {selectedFriend.full_name}
                    </h2>
                    <p className="text-[11px] text-[#10B981]">Bạn bè • Nhắn tin 1-1</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleUnfriend(selectedFriend.friend_id, selectedFriend.full_name)}
                  title="Hủy kết bạn"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#171329] border border-[#302848] text-[11px] text-[#A6A0BF] hover:text-[#FF4D8D] hover:border-[#FF4D8D]/40 transition-colors"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Hủy kết bạn</span>
                </button>
              </div>

              {/* Messages Thread */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0B0916]/60">
                {isLoadingMessages ? (
                  <div className="py-12 text-center text-xs text-[#716A8E]">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
                    Đang tải tin nhắn...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-12 text-center space-y-1.5">
                    <p className="text-xs font-semibold text-[#F7F5FF]">
                      Các bạn đã trở thành bạn bè!
                    </p>
                    <p className="text-[11px] text-[#716A8E]">
                      Gửi một lời chào tới {selectedFriend.full_name} ngay nhé.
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
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                            isMine
                              ? "bg-gradient-to-r from-[#6457E8] to-[#8B5CF6] text-white rounded-br-sm shadow-glow"
                              : "bg-[#171329] border border-[#302848] text-[#F7F5FF] rounded-bl-sm"
                          }`}
                        >
                          <p>{msg.content}</p>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-[#716A8E] mt-1 px-1">
                          <span>{formatTime(msg.created_at)}</span>
                          {isMine &&
                            (msg.is_read ? (
                              <CheckCheck className="w-3.5 h-3.5 text-[#49C8DC]" />
                            ) : (
                              <Check className="w-3 h-3 text-[#716A8E]" />
                            ))}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input Footer */}
              <div className="p-3.5 border-t border-[#302848] bg-[#110E22] relative">
                {showEmoji && (
                  <div className="absolute bottom-full left-3 mb-2 p-2.5 rounded-xl bg-[#171329] border border-[#302848] shadow-xl flex flex-wrap gap-1.5 max-w-[260px] z-20">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          setInputText((prev) => prev + em);
                          setShowEmoji(false);
                        }}
                        className="w-8 h-8 rounded-lg hover:bg-[#211B38] text-base flex items-center justify-center"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEmoji((prev) => !prev)}
                    className="p-2.5 rounded-xl bg-[#171329] border border-[#302848] text-[#A6A0BF] hover:text-[#FFCB24] shrink-0"
                  >
                    <Smile className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={`Nhắn tin cho ${selectedFriend.full_name}...`}
                    maxLength={2000}
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
                  />
                  <button
                    type="submit"
                    disabled={isSending || !inputText.trim()}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#6457E8] to-[#EC4899] hover:opacity-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-glow disabled:opacity-50 shrink-0"
                  >
                    {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span className="hidden sm:inline">Gửi</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
