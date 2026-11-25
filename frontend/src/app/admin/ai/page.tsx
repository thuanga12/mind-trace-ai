"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Sparkles,
  BrainCircuit,
  RefreshCw,
  AlertCircle,
  Compass,
  Hash,
  BotMessageSquare,
  MessageSquare,
  ShieldAlert,
  Lock,
  Search,
  Clock,
  X,
} from "lucide-react";
import {
  adminApi,
  AdminAIConversationMeta,
  EmergencyAIChatMessage,
} from "@/lib/adminApi";

export default function AdminAiPage() {
  const [stats, setStats] = useState<any | null>(null);
  const [conversations, setConversations] = useState<AdminAIConversationMeta[]>([]);
  const [totalConvs, setTotalConvs] = useState<number>(0);
  const [search, setSearch] = useState<string>("");
  const [crisisOnly, setCrisisOnly] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingConvs, setIsLoadingConvs] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Break-glass emergency access modal state
  const [targetConv, setTargetConv] = useState<AdminAIConversationMeta | null>(null);
  const [legalBasis, setLegalBasis] = useState<"SAFETY_INCIDENT" | "USER_COMPLAINT" | "LEGAL_REQUEST">(
    "SAFETY_INCIDENT"
  );
  const [reason, setReason] = useState<string>("");
  const [consentConfirmed, setConsentConfirmed] = useState<boolean>(false);
  const [isRequestingAccess, setIsRequestingAccess] = useState<boolean>(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [revealedMessages, setRevealedMessages] = useState<EmergencyAIChatMessage[] | null>(null);

  const fetchAiStats = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await adminApi.getAiStats();
      setStats(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Không thể tải số liệu AI.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchAiConversations = useCallback(async () => {
    try {
      setIsLoadingConvs(true);
      const res = await adminApi.getAiConversations({
        search: search.trim() || undefined,
        crisis_only: crisisOnly,
      });
      setConversations(res.items || []);
      setTotalConvs(res.total || 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Không thể tải danh sách hội thoại AI.");
    } finally {
      setIsLoadingConvs(false);
    }
  }, [search, crisisOnly]);

  useEffect(() => {
    void fetchAiStats();
  }, [fetchAiStats]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchAiConversations();
    }, 250);
    return () => clearTimeout(t);
  }, [fetchAiConversations]);

  const handleRefreshAll = () => {
    void fetchAiStats();
    void fetchAiConversations();
  };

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
      const res = await adminApi.requestEmergencyAiConversationAccess(targetConv.id, {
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

  const formatDateTime = (iso?: string) => {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F7F5FF] tracking-tight flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#FFCB24]" />
            <span>Giám sát & Thống kê Tác vụ AI</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Theo dõi lưu lượng Trợ lý AI Tâm sự (Gemini), cảnh báo an toàn sức khỏe tinh thần và các module chiêm nghiệm.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefreshAll}
          disabled={isLoading || isLoadingConvs}
          className="self-start sm:self-auto flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-all disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading || isLoadingConvs ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-3 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Row 1: AI Companion Monitoring KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="p-6 rounded-2xl bg-[#171329] border border-[#302848] shadow-card space-y-3">
          <div className="p-2.5 rounded-xl bg-[#6457E8]/15 text-[#9F96FF] w-fit">
            <BotMessageSquare className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-[#A6A0BF]">Hội thoại Trợ lý AI Tâm sự</span>
            <p className="text-3xl font-extrabold text-[#F7F5FF] mt-1">
              {isLoading ? "..." : (stats?.total_ai_conversations ?? 0)}
            </p>
          </div>
          <p className="text-[11px] text-[#716A8E]">
            Số phiên trò chuyện AI đã được người dùng bật lưu lịch sử
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-[#171329] border border-[#302848] shadow-card space-y-3">
          <div className="p-2.5 rounded-xl bg-[#49C8DC]/15 text-[#49C8DC] w-fit">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-[#A6A0BF]">Tổng tin nhắn Trợ lý AI</span>
            <p className="text-3xl font-extrabold text-[#49C8DC] mt-1">
              {isLoading ? "..." : (stats?.total_ai_messages ?? 0)}
            </p>
          </div>
          <p className="text-[11px] text-[#716A8E]">
            Tổng lượt trao đổi giữa người dùng và Gemini API được lưu trữ
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-[#171329] border border-[#FF4D8D]/30 shadow-card space-y-3">
          <div className="p-2.5 rounded-xl bg-[#FF4D8D]/15 text-[#FF4D8D] w-fit">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-[#A6A0BF]">Cảnh báo tín hiệu khủng hoảng</span>
            <p className="text-3xl font-extrabold text-[#FF4D8D] mt-1">
              {isLoading ? "..." : (stats?.total_crisis_signals ?? 0)}
            </p>
          </div>
          <p className="text-[11px] text-[#716A8E]">
            Số lần quy trình an toàn khủng hoảng được kích hoạt tự động
          </p>
        </div>
      </div>

      {/* Row 2: Other AI & Reflection Modules */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] flex items-center justify-between">
          <div>
            <span className="text-xs text-[#A6A0BF]">Phân tích cảm xúc văn bản</span>
            <p className="text-2xl font-extrabold text-[#F7F5FF] mt-1">
              {isLoading ? "..." : (stats?.total_emotion_analyses ?? 0)}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#6457E8]/15 text-[#6457E8]">
            <BrainCircuit className="w-5 h-5" />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] flex items-center justify-between">
          <div>
            <span className="text-xs text-[#A6A0BF]">Lượt trải bài Tarot nội tâm</span>
            <p className="text-2xl font-extrabold text-[#FFCB24] mt-1">
              {isLoading ? "..." : (stats?.total_tarot_readings ?? 0)}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#FFCB24]/15 text-[#FFCB24]">
            <Compass className="w-5 h-5" />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] flex items-center justify-between">
          <div>
            <span className="text-xs text-[#A6A0BF]">Lượt tra cứu Thần số học</span>
            <p className="text-2xl font-extrabold text-[#49C8DC] mt-1">
              {isLoading ? "..." : (stats?.total_numerology_records ?? 0)}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#49C8DC]/15 text-[#49C8DC]">
            <Hash className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Privacy-First AI Companion Conversations Table */}
      <div className="space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#F7F5FF] flex items-center gap-2">
            <BotMessageSquare className="w-4 h-4 text-[#6457E8]" />
            <span>Danh sách Hội thoại Trợ lý AI ({totalConvs})</span>
          </h2>
        </div>

        <div className="p-4 rounded-2xl bg-[#171329] border border-[#FFCB24]/35 flex items-start gap-3 text-xs text-[#A6A0BF]">
          <Lock className="w-4 h-4 text-[#FFCB24] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-[#F7F5FF]">Nguyên tắc bảo mật riêng tư:</strong> Bảng quản trị chỉ hiển thị{" "}
            <strong>siêu dữ liệu hội thoại</strong> (không lộ nội dung tâm sự của người dùng). Chỉ{" "}
            <strong>ADMIN</strong> mới có thể mở <strong>Truy cập khẩn cấp</strong> (tối đa 20 tin gần nhất) khi xảy ra
            tín hiệu khủng hoảng an toàn hoặc khiếu nại, và mọi lần mở đều tự động ghi vào{" "}
            <strong>Nhật ký hệ thống (Audit Logs)</strong>.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm theo tên/email người dùng hoặc tiêu đề hội thoại AI..."
              className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
            />
          </div>

          <button
            type="button"
            onClick={() => setCrisisOnly((prev) => !prev)}
            className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors ${
              crisisOnly
                ? "bg-[#FF4D8D]/20 border-[#FF4D8D]/50 text-[#FF8FB6]"
                : "bg-[#171329] border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF]"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>{crisisOnly ? "Đang lọc: Có cảnh báo khủng hoảng" : "Chỉ xem cảnh báo khủng hoảng"}</span>
          </button>
        </div>

        <div className="rounded-2xl bg-[#171329] border border-[#302848] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#302848] text-[11px] uppercase tracking-wider text-[#716A8E]">
                  <th className="px-4 py-3.5 font-semibold">Người dùng</th>
                  <th className="px-4 py-3.5 font-semibold">Tiêu đề phiên AI</th>
                  <th className="px-4 py-3.5 font-semibold">Số tin nhắn</th>
                  <th className="px-4 py-3.5 font-semibold">An toàn</th>
                  <th className="px-4 py-3.5 font-semibold">Cập nhật cuối</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Kiểm tra sự cố</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252040] text-xs">
                {isLoadingConvs ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#716A8E]">
                      Đang tải danh sách hội thoại AI...
                    </td>
                  </tr>
                ) : conversations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#716A8E]">
                      Chưa có cuộc trò chuyện AI nào được lưu khớp với bộ lọc.
                    </td>
                  </tr>
                ) : (
                  conversations.map((conv) => (
                    <tr key={conv.id} className="hover:bg-[#1E1938]/60 transition-colors">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#F7F5FF]">{conv.user_name}</p>
                        <p className="text-[11px] text-[#716A8E]">{conv.user_email}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[#D8D3EE] max-w-[240px] truncate" title={conv.title}>
                        {conv.title}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#F7F5FF]">
                        {conv.message_count} tin
                      </td>
                      <td className="px-4 py-3.5">
                        {conv.has_crisis_signal ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-[11px] font-semibold text-[#FF8FB6]">
                            <ShieldAlert className="w-3 h-3" />
                            Khủng hoảng ({conv.crisis_count})
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#49C8DC]/10 border border-[#49C8DC]/25 text-[11px] font-medium text-[#49C8DC]">
                            Bình thường
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-[#A6A0BF]">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#716A8E]" />
                          {formatDateTime(conv.updated_at)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setTargetConv(conv)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF4D8D]/15 hover:bg-[#FF4D8D]/25 border border-[#FF4D8D]/35 text-[11px] font-semibold text-[#FF8FB6] transition-colors"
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
      </div>

      {/* Break-glass Emergency Access Modal */}
      {targetConv && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-[#171329] border border-[#302848] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-[#302848] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-5 h-5 text-[#FF4D8D]" />
                <div>
                  <h3 className="text-sm font-bold text-[#F7F5FF]">
                    Truy cập khẩn cấp hội thoại Trợ lý AI
                  </h3>
                  <p className="text-[11px] text-[#A6A0BF]">
                    {targetConv.user_name} ({targetConv.user_email}) • {targetConv.message_count} tin nhắn
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-lg text-[#A6A0BF] hover:text-white hover:bg-[#252040]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {!revealedMessages ? (
                <form onSubmit={handleEmergencySubmit} className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-[#FF4D8D]/10 border border-[#FF4D8D]/30 text-xs text-[#FFCADC] leading-relaxed">
                    Thao tác này sẽ mở tối đa <strong>20 tin nhắn gần nhất</strong> và bắt buộc ghi nhận vào{" "}
                    <strong>Nhật ký hệ thống (Audit Logs)</strong> cùng email quản trị viên, thời gian và địa chỉ IP.
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#D8D3EE] mb-1.5">
                      Căn cứ truy cập
                    </label>
                    <select
                      value={legalBasis}
                      onChange={(e) =>
                        setLegalBasis(e.target.value as "SAFETY_INCIDENT" | "USER_COMPLAINT" | "LEGAL_REQUEST")
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#100D1E] border border-[#302848] text-xs text-[#F7F5FF] focus:outline-none focus:border-[#6457E8]"
                    >
                      <option value="SAFETY_INCIDENT">Sự cố an toàn / Tín hiệu khủng hoảng (SAFETY_INCIDENT)</option>
                      <option value="USER_COMPLAINT">Khiếu nại chính thức từ người dùng (USER_COMPLAINT)</option>
                      <option value="LEGAL_REQUEST">Yêu cầu pháp lý hợp lệ (LEGAL_REQUEST)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#D8D3EE] mb-1.5">
                      Lý do chi tiết (tối thiểu 15 ký tự)
                    </label>
                    <textarea
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Ví dụ: Kiểm tra cảnh báo tín hiệu khủng hoảng an toàn theo yêu cầu hỗ trợ khẩn cấp..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#100D1E] border border-[#302848] text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-[#A6A0BF] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentConfirmed}
                      onChange={(e) => setConsentConfirmed(e.target.checked)}
                      className="mt-0.5 rounded border-[#302848] bg-[#100D1E]"
                    />
                    <span>
                      Tôi xác nhận có cơ sở hợp lệ / sự đồng ý phù hợp và chịu trách nhiệm bảo mật dữ liệu được xem.
                    </span>
                  </label>

                  {accessError && (
                    <div className="p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/35 text-xs text-[#FF8FB6]">
                      {accessError}
                    </div>
                  )}

                  <div className="flex justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={closeModal}
                      className="px-4 py-2 rounded-xl bg-[#252040] text-xs font-semibold text-[#A6A0BF] hover:text-white"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={isRequestingAccess}
                      className="px-4 py-2 rounded-xl bg-[#FF4D8D] hover:bg-[#e63e7b] text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {isRequestingAccess ? "Đang xác thực..." : "Xác nhận & Ghi Audit Log"}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-[#49C8DC]/10 border border-[#49C8DC]/30 text-xs text-[#49C8DC]">
                    Đã ghi nhận lượt truy cập vào Audit Logs. Hiển thị {revealedMessages.length} tin nhắn gần nhất (tối đa 20).
                  </div>

                  <div className="space-y-2.5 max-h-[50vh] overflow-y-auto pr-1">
                    {revealedMessages.length === 0 ? (
                      <p className="text-xs text-[#716A8E] text-center py-6">
                        Hội thoại này chưa có tin nhắn nào được lưu.
                      </p>
                    ) : (
                      revealedMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                            msg.is_crisis_signal
                              ? "bg-[#FF4D8D]/10 border-[#FF4D8D]/40"
                              : msg.role === "user"
                              ? "bg-[#1E1938] border-[#302848]"
                              : "bg-[#120F24] border-[#252040]"
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-[#F7F5FF]">
                              {msg.role === "user" ? targetConv.user_name : "Trợ lý AI Tâm sự"}
                              {msg.is_crisis_signal && (
                                <span className="ml-2 px-1.5 py-0.5 rounded bg-[#FF4D8D]/25 text-[#FF8FB6] text-[10px]">
                                  Tín hiệu khủng hoảng
                                </span>
                              )}
                            </span>
                            <span className="text-[#716A8E]">{formatDateTime(msg.created_at)}</span>
                          </div>
                          <p className="text-[#D8D3EE] whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      onClick={closeModal}
                      className="px-4 py-2 rounded-xl bg-[#6457E8] hover:bg-[#5346d4] text-xs font-semibold text-white"
                    >
                      Đóng cửa sổ
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
