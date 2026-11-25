"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldAlert,
  CheckCircle,
  XCircle,
  Eye,
  EyeOff,
  RefreshCw,
  AlertCircle,
  X,
  MessageSquare,
  User,
  Clock,
  Shield,
  FileCheck2,
  Image as ImageIcon,
  CheckCircle2,
} from "lucide-react";
import { adminApi, AdminReport, AdminModerationPost } from "@/lib/adminApi";

export default function AdminModerationPage() {
  const [activeTab, setActiveTab] = useState<"posts" | "reports">("posts");

  // --- Tab 1: Pending Posts Pre-Moderation ---
  const [posts, setPosts] = useState<AdminModerationPost[]>([]);
  const [postStatusFilter, setPostStatusFilter] = useState<string>("PENDING");
  const [isLoadingPosts, setIsLoadingPosts] = useState<boolean>(true);
  const [postError, setPostError] = useState<string | null>(null);
  const [postSuccess, setPostSuccess] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  // Reject Modal for post
  const [rejectModalPost, setRejectModalPost] = useState<AdminModerationPost | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  // --- Tab 2: Community Reports (Existing feature preserved) ---
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [reportStatusFilter, setReportStatusFilter] = useState<string>("pending");
  const [isLoadingReports, setIsLoadingReports] = useState<boolean>(true);
  const [reportError, setReportError] = useState<string | null>(null);
  const [actionModal, setActionModal] = useState<{
    report: AdminReport;
    action: "hide_post" | "unhide_post" | "dismiss";
  } | null>(null);
  const [reason, setReason] = useState<string>("");
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchModerationPosts = useCallback(async () => {
    try {
      setIsLoadingPosts(true);
      setPostError(null);
      const data = await adminApi.getCommunityPosts(
        undefined,
        undefined,
        postStatusFilter !== "ALL" ? postStatusFilter : undefined
      );
      setPosts(data.items || []);
    } catch (err: unknown) {
      setPostError(err instanceof Error ? err.message : "Không thể tải danh sách bài viết kiểm duyệt.");
    } finally {
      setIsLoadingPosts(false);
    }
  }, [postStatusFilter]);

  const fetchReports = useCallback(async () => {
    try {
      setIsLoadingReports(true);
      setReportError(null);
      const data = await adminApi.getReports(reportStatusFilter !== "ALL" ? reportStatusFilter : undefined);
      setReports(data);
    } catch (err: unknown) {
      setReportError(err instanceof Error ? err.message : "Không thể tải danh sách báo cáo vi phạm.");
    } finally {
      setIsLoadingReports(false);
    }
  }, [reportStatusFilter]);

  useEffect(() => {
    if (activeTab === "posts") {
      void fetchModerationPosts();
    } else {
      void fetchReports();
    }
  }, [activeTab, fetchModerationPosts, fetchReports]);

  const handleApprovePost = async (post: AdminModerationPost) => {
    try {
      setReviewingId(post.id);
      setPostError(null);
      setPostSuccess(null);
      await adminApi.reviewCommunityPost(post.id, "APPROVE", "Bài viết đạt tiêu chuẩn cộng đồng");
      setPostSuccess(`Đã phê duyệt bài viết "${post.title}". Bài viết đã xuất hiện công khai.`);
      setTimeout(() => setPostSuccess(null), 4000);
      await fetchModerationPosts();
    } catch (err: unknown) {
      setPostError(err instanceof Error ? err.message : "Phê duyệt bài viết thất bại.");
    } finally {
      setReviewingId(null);
    }
  };

  const handleRejectPost = async () => {
    if (!rejectModalPost) return;
    if (!rejectReason.trim()) {
      setRejectError("Vui lòng nhập lý do từ chối bài viết.");
      return;
    }
    try {
      setReviewingId(rejectModalPost.id);
      setRejectError(null);
      await adminApi.reviewCommunityPost(rejectModalPost.id, "REJECT", rejectReason.trim());
      setRejectModalPost(null);
      setRejectReason("");
      setPostSuccess("Đã từ chối bài viết và gửi thông báo kèm lý do tới tác giả.");
      setTimeout(() => setPostSuccess(null), 4000);
      await fetchModerationPosts();
    } catch (err: unknown) {
      setRejectError(err instanceof Error ? err.message : "Từ chối bài viết thất bại.");
    } finally {
      setReviewingId(null);
    }
  };

  const handleExecuteReportAction = async () => {
    if (!actionModal) return;
    if (!reason.trim()) {
      setActionError("Vui lòng ghi rõ lý do kiểm duyệt.");
      return;
    }
    try {
      setActionLoading(true);
      setActionError(null);
      await adminApi.handleReportAction(actionModal.report.id, actionModal.action, reason.trim());
      setActionModal(null);
      setReason("");
      await fetchReports();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Thao tác thất bại.");
    } finally {
      setActionLoading(false);
    }
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case "PENDING":
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
            CHỜ DUYỆT
          </span>
        );
      case "APPROVED":
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
            ĐÃ DUYỆT
          </span>
        );
      case "REJECTED":
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#FF4D8D]/15 text-[#FF4D8D] border border-[#FF4D8D]/30">
            TỪ CHỐI
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F7F5FF] tracking-tight flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#FF4D8D]" />
            <span>Kiểm duyệt Nội dung & Báo cáo Cộng đồng</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Phê duyệt bài viết trước khi công khai và xử lý báo cáo vi phạm (không hiển thị dữ liệu nhật ký riêng tư).
          </p>
        </div>

        {/* Main Tabs */}
        <div className="flex items-center gap-2 bg-[#171329] p-1 rounded-xl border border-[#302848]">
          <button
            type="button"
            onClick={() => setActiveTab("posts")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "posts"
                ? "bg-[#6457E8] text-white shadow-glow"
                : "text-[#A6A0BF] hover:text-[#F7F5FF]"
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Bài viết chờ duyệt</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("reports")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "reports"
                ? "bg-[#FF4D8D] text-white shadow-glow"
                : "text-[#A6A0BF] hover:text-[#F7F5FF]"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Báo cáo cộng đồng</span>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* TAB 1: PRE-MODERATION POSTS                                 */}
      {/* ============================================================ */}
      {activeTab === "posts" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={postStatusFilter}
              onChange={(e) => setPostStatusFilter(e.target.value)}
              className="bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs rounded-xl px-3.5 py-2 focus:outline-none focus:border-[#6457E8]"
            >
              <option value="PENDING">Bài viết chờ duyệt (PENDING)</option>
              <option value="APPROVED">Đã phê duyệt (APPROVED)</option>
              <option value="REJECTED">Đã từ chối (REJECTED)</option>
              <option value="ALL">Tất cả trạng thái</option>
            </select>

            <button
              type="button"
              onClick={() => void fetchModerationPosts()}
              disabled={isLoadingPosts}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPosts ? "animate-spin" : ""}`} />
              <span>Làm mới</span>
            </button>
          </div>

          {postSuccess && (
            <div className="p-4 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center gap-2.5 text-xs text-[#10B981]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{postSuccess}</span>
            </div>
          )}

          {postError && (
            <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-2.5 text-xs text-[#FF4D8D]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{postError}</span>
            </div>
          )}

          {isLoadingPosts ? (
            <div className="p-12 text-center text-xs text-[#716A8E] bg-[#171329] rounded-2xl border border-[#302848]">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
              Đang tải danh sách bài viết kiểm duyệt...
            </div>
          ) : posts.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#716A8E] bg-[#171329] rounded-2xl border border-[#302848]">
              <CheckCircle className="w-7 h-7 text-[#10B981] mx-auto mb-2 opacity-70" />
              Không có bài viết nào trong mục này.
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map((post) => {
                const isActing = reviewingId === post.id;
                return (
                  <div
                    key={post.id}
                    className="p-5 rounded-2xl bg-[#171329] border border-[#302848] space-y-4 shadow-card"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {renderStatusBadge(post.status)}
                          {post.is_anonymous ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#211B38] text-[#A6A0BF] border border-[#302848]">
                              Đăng ẩn danh
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#49C8DC] font-medium">
                              <User className="w-3 h-3" />
                              {post.author_name}
                            </span>
                          )}
                          {post.created_at && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#716A8E]">
                              <Clock className="w-3 h-3" />
                              {new Date(post.created_at).toLocaleString("vi-VN")}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-[#F7F5FF]">{post.title}</h3>
                      </div>

                      {/* Approve / Reject buttons */}
                      <div className="flex items-center gap-2 shrink-0">
                        {post.status !== "APPROVED" && (
                          <button
                            type="button"
                            disabled={isActing}
                            onClick={() => void handleApprovePost(post)}
                            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-bold transition-colors disabled:opacity-50"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>{isActing ? "Đang duyệt..." : "Duyệt bài"}</span>
                          </button>
                        )}
                        {post.status !== "REJECTED" && (
                          <button
                            type="button"
                            disabled={isActing}
                            onClick={() => {
                              setRejectModalPost(post);
                              setRejectReason("");
                              setRejectError(null);
                            }}
                            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF4D8D]/15 hover:bg-[#FF4D8D]/25 border border-[#FF4D8D]/40 text-[#FF4D8D] text-xs font-bold transition-colors disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Từ chối</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-[#D7D2EC] whitespace-pre-line leading-relaxed bg-[#0F0D1E] p-3.5 rounded-xl border border-[#302848]/70">
                      {post.content}
                    </p>

                    {/* Attached Images Preview (Signed URLs for PENDING/REJECTED) */}
                    {post.images && post.images.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A6A0BF]">
                          <ImageIcon className="w-3.5 h-3.5 text-[#49C8DC]" />
                          Ảnh đính kèm ({post.images.length})
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {post.images.map((img) => (
                            <a
                              key={img.public_id}
                              href={img.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block rounded-xl overflow-hidden border border-[#302848] bg-[#0B0916] hover:border-[#49C8DC]/60 transition-colors"
                            >
                              <img
                                src={img.url}
                                alt="Ảnh bài viết chờ duyệt"
                                className="w-full h-40 object-cover"
                              />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Rejection Reason & Reviewer Audit Info */}
                    {(post.rejection_reason || post.reviewed_by) && (
                      <div className="pt-2.5 border-t border-[#302848]/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A6A0BF]">
                        {post.rejection_reason && (
                          <span className="text-[#FF4D8D]">
                            <strong>Lý do từ chối:</strong> {post.rejection_reason}
                          </span>
                        )}
                        {post.reviewed_by && (
                          <span className="text-[#716A8E]">
                            Người duyệt: <strong className="text-[#F7F5FF]">{post.reviewed_by}</strong>
                            {post.reviewed_at
                              ? ` • ${new Date(post.reviewed_at).toLocaleString("vi-VN")}`
                              : ""}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: COMMUNITY REPORTS (EXISTING FEATURE PRESERVED)       */}
      {/* ============================================================ */}
      {activeTab === "reports" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <select
              value={reportStatusFilter}
              onChange={(e) => setReportStatusFilter(e.target.value)}
              className="bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-[#6457E8]"
            >
              <option value="pending">Chờ xử lý</option>
              <option value="hidden">Đã ẩn bài viết</option>
              <option value="dismissed">Đã bỏ qua báo cáo</option>
              <option value="ALL">Tất cả báo cáo</option>
            </select>

            <button
              type="button"
              onClick={() => void fetchReports()}
              disabled={isLoadingReports}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingReports ? "animate-spin" : ""}`} />
              <span>Làm mới</span>
            </button>
          </div>

          {reportError && (
            <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-3 text-xs text-[#FF4D8D]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{reportError}</span>
            </div>
          )}

          {isLoadingReports ? (
            <div className="p-12 text-center text-xs text-[#716A8E] bg-[#171329] rounded-2xl border border-[#302848]">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
              Đang tải danh sách báo cáo...
            </div>
          ) : reports.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#716A8E] bg-[#171329] rounded-2xl border border-[#302848]">
              <Shield className="w-8 h-8 text-[#10B981] mx-auto mb-2 opacity-70" />
              Không có báo cáo nào ở trạng thái này.
            </div>
          ) : (
            reports.map((report) => (
              <div
                key={report.id}
                className="p-5 rounded-2xl bg-[#171329] border border-[#302848] space-y-3 shadow-card"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-[#FF4D8D]/15 text-[#FF4D8D] border border-[#FF4D8D]/30">
                      {report.status}
                    </span>
                    <span className="text-xs font-semibold text-[#F7F5FF]">
                      Lý do: {report.reason}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#716A8E]">
                    Người báo cáo: {report.reporter_email || report.reporter_id}
                  </span>
                </div>

                {report.post_title && (
                  <div className="p-3 rounded-xl bg-[#0F0D1E] border border-[#302848]/70 space-y-1">
                    <p className="text-xs font-bold text-[#F7F5FF] flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-[#49C8DC]" />
                      {report.post_title}
                    </p>
                    {report.post_content && (
                      <p className="text-xs text-[#A6A0BF] line-clamp-3">{report.post_content}</p>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#302848]/60">
                  {report.post_is_hidden ? (
                    <button
                      type="button"
                      onClick={() => {
                        setActionModal({ report, action: "unhide_post" });
                        setReason("");
                        setActionError(null);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-xs font-semibold"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Hiện lại bài</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setActionModal({ report, action: "hide_post" });
                        setReason("");
                        setActionError(null);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 text-[#FF4D8D] text-xs font-semibold"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Ẩn bài viết</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActionModal({ report, action: "dismiss" });
                      setReason("");
                      setActionError(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#211B38] border border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF] text-xs font-semibold"
                  >
                    Bỏ qua báo cáo
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Reject Post Modal */}
      {rejectModalPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#110E22] border border-[#302848] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F7F5FF]">Từ chối bài viết</h3>
              <button
                type="button"
                onClick={() => setRejectModalPost(null)}
                className="p-1 text-[#A6A0BF] hover:text-[#F7F5FF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#A6A0BF]">
              Nhập lý do từ chối cho bài viết <strong className="text-[#F7F5FF]">&ldquo;{rejectModalPost.title}&rdquo;</strong>. Lý do sẽ được gửi tới tác giả.
            </p>
            {rejectError && (
              <p className="text-xs text-[#FF4D8D] bg-[#FF4D8D]/15 p-2.5 rounded-lg">{rejectError}</p>
            )}
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="VD: Hình ảnh chứa thông tin cá nhân nhạy cảm hoặc nội dung chưa phù hợp tiêu chuẩn cộng đồng..."
              className="w-full bg-[#171329] border border-[#302848] rounded-xl p-3 text-xs text-[#F7F5FF] focus:outline-none focus:border-[#FF4D8D]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalPost(null)}
                className="px-4 py-2 rounded-xl bg-[#171329] text-xs text-[#A6A0BF]"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={reviewingId === rejectModalPost.id}
                onClick={() => void handleRejectPost()}
                className="px-4 py-2 rounded-xl bg-[#FF4D8D] text-white text-xs font-bold disabled:opacity-50"
              >
                {reviewingId === rejectModalPost.id ? "Đang xử lý..." : "Xác nhận từ chối"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Action Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#110E22] border border-[#302848] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F7F5FF]">Xác nhận thao tác kiểm duyệt</h3>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="p-1 text-[#A6A0BF] hover:text-[#F7F5FF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {actionError && (
              <p className="text-xs text-[#FF4D8D] bg-[#FF4D8D]/15 p-2.5 rounded-lg">{actionError}</p>
            )}
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ghi rõ lý do xử lý báo cáo (lưu vào nhật ký kiểm toán)..."
              className="w-full bg-[#171329] border border-[#302848] rounded-xl p-3 text-xs text-[#F7F5FF] focus:outline-none focus:border-[#6457E8]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-4 py-2 rounded-xl bg-[#171329] text-xs text-[#A6A0BF]"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => void handleExecuteReportAction()}
                className="px-4 py-2 rounded-xl bg-[#6457E8] text-white text-xs font-bold disabled:opacity-50"
              >
                {actionLoading ? "Đang xử lý..." : "Xác nhận"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
