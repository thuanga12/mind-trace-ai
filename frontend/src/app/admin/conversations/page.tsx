"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  MessageCircle,
  Search,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Lock,
  CalendarDays,
  AlertCircle,
  Clock,
  X,
} from "lucide-react";
import {
  adminApi,
  AdminConversationMeta,
  EmergencyChatMessage,
} from "@/lib/adminApi";

export default function AdminConversationsPage() {
  const [conversations, setConversations] = useState<AdminConversationMeta[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [search, setSearch] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Break-glass emergency access modal
  const [targetConv, setTargetConv] = useState<AdminConversationMeta | null>(null);
  const [legalBasis, setLegalBasis] = useState<"SAFETY_INCIDENT" | "USER_COMPLAINT" | "LEGAL_REQUEST">(
    "SAFETY_INCIDENT"
  );
  const [reason, setReason] = useState<string>("");
  const [consentConfirmed, setConsentConfirmed] = useState<boolean>(false);
  const [isRequestingAccess, setIsRequestingAccess] = useState<boolean>(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [revealedMessages, setRevealedMessages] = useState<EmergencyChatMessage[] | null>(null);

  const loadConversations = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await adminApi.getConversations({
        search: search.trim() || undefined,
        status: statusFilter,
      });
      setConversations(res.items || []);
      setTotal(res.total || 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Không thể tải danh sách hội thoại.");
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadConversations();
    }, 250);
    return () => clearTimeout(t);
  }, [loadConversations]);

  const handleEmergencySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetConv) return;
    if (reason.trim().length < 15) {
      setAccessError("Vui lòng nhập lý do chi tiết ít nhất 15 ký tự.");
      return;
    }
    if (!consentConfirmed) {
      setAccessError("Cần xác nhận cơ sở hợp lệ hoặc sự đồng ý trước khi truy cập.");
      return;
    }

    setIsRequestingAccess(true);
    setAccessError(null);
    try {
      const res = await adminApi.requestEmergencyConversationAccess(targetConv.id, {
        reason: reason.trim(),
        legal_basis: legalBasis,
        consent_confirmed: true,
        limit: 20,
      });
      setRevealedMessages(res.messages || []);
    } catch (err: unknown) {
      setAccessError(err instanceof Error ? err.message : "Truy cập khẩn cấp bị từ chối.");
    } finally {
      setIsRequestingAccess(false);
    }
  };

  const closeModal = () => {
    setTargetConv(null);
    setReason("");
    setConsentConfirmed(false);
    setAccessError(null);
    setRevealedMessages(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F7F5FF] flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-[#49C8DC]" />
            <span>Quản lý Hội thoại Tư vấn ({total})</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Giám sát siêu dữ liệu cuộc hội thoại giữa Người dùng và Chuyên gia theo chuẩn bảo mật y tế.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadConversations()}
          disabled={isLoading}
          className="self-start sm:self-auto flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Strict Privacy Banner */}
      <div className="p-4 rounded-2xl bg-[#171329] border border-[#FFCB24]/35 flex items-start gap-3 text-xs text-[#A6A0BF]">
        <Lock className="w-4 h-4 text-[#FFCB24] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[#F7F5FF]">Nguyên tắc bảo mật mặc định:</strong> Danh sách quản trị{" "}
          <strong>không hiển thị nội dung tin nhắn tư vấn</strong>. Chỉ Quản trị viên tối cao (ADMIN) mới được phép mở truy cập khẩn cấp có giới hạn khi có khiếu nại hoặc sự cố an toàn, và mọi lượt xem đều được ghi nhận vào{" "}
          <strong>Nhật ký hệ thống (Audit Logs)</strong>.
        </p>
      </div>

      {/* Search & Status Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm theo tên/email người dùng hoặc tên chuyên gia..."
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF] focus:outline-none focus:border-[#6457E8]"
        >
          <option value="ALL">Tất cả trạng thái lịch hẹn</option>
          <option value="confirmed">Đã xác nhận (confirmed)</option>
          <option value="pending">Chờ duyệt (pending)</option>
          <option value="completed">Đã hoàn tất (completed)</option>
          <option value="cancelled">Đã hủy (cancelled)</option>
        </select>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-2.5 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Conversations Table */}
      <div className="rounded-2xl bg-[#171329] border border-[#302848] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#302848] bg-[#110E22] text-[11px] uppercase tracking-wider text-[#716A8E]">
                <th className="py-3.5 px-4">Người dùng</th>
                <th className="py-3.5 px-4">Chuyên gia</th>
                <th className="py-3.5 px-4">Số tin nhắn</th>
                <th className="py-3.5 px-4">Tin nhắn cuối</th>
                <th className="py-3.5 px-4">Lịch hẹn liên quan</th>
                <th className="py-3.5 px-4 text-right">Kiểm tra sự cố</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#302848]/60">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#716A8E]">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
                    Đang tải danh sách hội thoại...
                  </td>
                </tr>
              ) : conversations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#716A8E]">
                    Không tìm thấy cuộc hội thoại nào phù hợp.
                  </td>
                </tr>
              ) : (
                conversations.map((conv) => (
                  <tr key={conv.id} className="hover:bg-[#211B38]/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#F7F5FF]">{conv.user_name}</p>
                      <p className="text-[11px] text-[#716A8E]">{conv.user_email}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[#49C8DC]">{conv.professional_name}</span>
                        {conv.professional_is_verified && (
                          <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                        )}
                      </div>
                      <p className="text-[11px] text-[#716A8E]">{conv.professional_title}</p>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#F7F5FF]">
                      {conv.message_count} tin
                    </td>
                    <td className="py-3.5 px-4 text-[#A6A0BF]">
                      <span className="inline-flex items-center gap-1 text-[11px]">
                        <Clock className="w-3 h-3 text-[#716A8E]" />
                        {conv.last_message_at
                          ? new Date(conv.last_message_at).toLocaleString("vi-VN")
                          : "Chưa có"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#211B38] text-[#F7F5FF] text-[10px] font-semibold">
                          <CalendarDays className="w-3 h-3 text-[#FFCB24]" />
                          {conv.appointments_count} lịch
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#6457E8]/20 text-[#C4B5FD] text-[10px] font-bold uppercase">
                          {conv.latest_appointment_status}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setTargetConv(conv);
                          setRevealedMessages(null);
                          setAccessError(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF4D8D]/15 hover:bg-[#FF4D8D]/25 border border-[#FF4D8D]/35 text-[#FF4D8D] text-[11px] font-bold transition-colors"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Truy cập khẩn cấp</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Break-Glass Emergency Access Modal */}
      {targetConv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-xl bg-[#110E22] border border-[#FF4D8D]/40 rounded-2xl p-6 space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#302848] pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-[#FF4D8D]" />
                <h3 className="text-sm font-bold text-[#F7F5FF]">
                  Truy cập khẩn cấp có kiểm toán (Audit Logged)
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 text-[#A6A0BF] hover:text-[#F7F5FF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!revealedMessages ? (
              <form onSubmit={handleEmergencySubmit} className="space-y-4">
                <p className="text-xs text-[#A6A0BF] leading-relaxed">
                  Hội thoại giữa <strong className="text-[#F7F5FF]">{targetConv.user_name}</strong> và{" "}
                  <strong className="text-[#49C8DC]">{targetConv.professional_name}</strong>. Tối đa 20 tin nhắn gần nhất được hiển thị và toàn bộ thao tác sẽ lưu vào Audit Log.
                </p>

                {accessError && (
                  <p className="text-xs text-[#FF4D8D] bg-[#FF4D8D]/15 p-2.5 rounded-xl">{accessError}</p>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#A6A0BF] mb-1">
                    Căn cứ truy cập *
                  </label>
                  <select
                    value={legalBasis}
                    onChange={(e) =>
                      setLegalBasis(
                        e.target.value as "SAFETY_INCIDENT" | "USER_COMPLAINT" | "LEGAL_REQUEST"
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF]"
                  >
                    <option value="SAFETY_INCIDENT">Sự cố an toàn / Khủng hoảng tâm lý</option>
                    <option value="USER_COMPLAINT">Khiếu nại chính thức từ người dùng / chuyên gia</option>
                    <option value="LEGAL_REQUEST">Yêu cầu pháp lý hợp lệ</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#A6A0BF] mb-1">
                    Lý do truy cập chi tiết (tối thiểu 15 ký tự) *
                  </label>
                  <textarea
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    required
                    placeholder="Ghi rõ mã khiếu nại, bối cảnh sự cố an toàn và căn cứ cần kiểm tra..."
                    className="w-full px-3 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF]"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#D7D2EC] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentConfirmed}
                    onChange={(e) => setConsentConfirmed(e.target.checked)}
                    className="mt-0.5 rounded border-[#302848] bg-[#171329]"
                  />
                  <span>
                    Tôi xác nhận có sự đồng ý hợp lệ của người liên quan hoặc cơ sở khẩn cấp về an toàn và chịu trách nhiệm trước nhật ký kiểm toán.
                  </span>
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-4 py-2 rounded-xl bg-[#171329] text-xs text-[#A6A0BF]"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isRequestingAccess}
                    className="px-4 py-2 rounded-xl bg-[#FF4D8D] text-white text-xs font-bold disabled:opacity-50"
                  >
                    {isRequestingAccess ? "Đang xác thực..." : "Xác nhận & Xem giới hạn"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-3">
                <div className="p-2.5 rounded-xl bg-[#FFCB24]/15 border border-[#FFCB24]/30 text-[11px] text-[#FFCB24]">
                  Lượt truy cập đã được ghi nhận vào Audit Logs. Hiển thị tối đa 20 tin nhắn gần nhất.
                </div>
                {revealedMessages.length === 0 ? (
                  <p className="text-xs text-[#716A8E] text-center py-6">
                    Chưa có tin nhắn nào trong cuộc hội thoại này.
                  </p>
                ) : (
                  revealedMessages.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl bg-[#171329] border border-[#302848] space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#49C8DC]">
                          {m.sender_name} ({m.sender_role})
                        </span>
                        <span className="text-[#716A8E]">
                          {m.created_at ? new Date(m.created_at).toLocaleString("vi-VN") : ""}
                        </span>
                      </div>
                      <p className="text-[#F7F5FF] whitespace-pre-wrap">{m.content}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
