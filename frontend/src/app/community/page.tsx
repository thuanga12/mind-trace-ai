"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Users,
  Heart,
  MessageSquare,
  Flag,
  Send,
  Plus,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  X,
  Trash2,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";
import { CommunityPost } from "@/types";
import { formatDateVi } from "@/lib/utils";

export default function CommunityPage() {
  const { user, isAuthenticated } = useAuth();

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Post creation state
  const [isPosting, setIsPosting] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [tagInput, setTagInput] = useState("Chia sẻ");
  const [isSubmittingPost, setIsSubmittingPost] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  // Comment state
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [isCommentAnon, setIsCommentAnon] = useState(false);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  // Report modal state
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportDetails, setReportDetails] = useState("");
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Delete state
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);

  // Load posts from MongoDB Atlas
  const loadPosts = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchWithAuth("/api/v1/community/posts?limit=50");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const mapped: CommunityPost[] = data.map((d: any) => ({
            id: String(d.id),
            authorId: String(d.author_id || d.authorId || ""),
            authorName: d.author_name || d.authorName || "Thành viên",
            isAnonymous: Boolean(d.is_anonymous ?? d.isAnonymous),
            title: d.title || "",
            content: d.content || "",
            tags: Array.isArray(d.tags) ? d.tags : [],
            likesCount: Number(d.likes_count ?? d.likesCount ?? 0),
            commentsCount: Number(d.comments_count ?? d.commentsCount ?? 0),
            isLikedByUser: Boolean(d.is_liked_by_user ?? d.isLikedByUser),
            createdAt: d.created_at || d.createdAt || new Date().toISOString(),
            comments: (d.comments || []).map((c: any) => ({
              id: String(c.id),
              authorId: String(c.author_id || c.authorId || ""),
              authorName: c.author_name || c.authorName || "Thành viên",
              isAuthorAnonymous: Boolean(c.is_author_anonymous ?? c.isAuthorAnonymous),
              content: c.content || "",
              createdAt: c.created_at || c.createdAt || new Date().toISOString(),
              likesCount: Number(c.likes_count ?? c.likesCount ?? 0),
            })),
          }));
          setPosts(mapped);
        }
      } else {
        setErrorMessage("Không thể tải danh sách bài viết từ máy chủ.");
      }
    } catch {
      setErrorMessage("Lỗi kết nối máy chủ MongoDB Atlas.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  // Handle Post Creation
  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    if (!isAuthenticated) {
      setPostError("Vui lòng đăng nhập để đăng bài lên cộng đồng.");
      return;
    }

    setIsSubmittingPost(true);
    setPostError(null);

    const tagsArray = tagInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    try {
      const res = await fetchWithAuth("/api/v1/community/posts", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          content: content.trim(),
          tags: tagsArray,
          is_anonymous: isAnonymous,
        }),
      });

      if (res.ok) {
        const newPostData = await res.json();
        const mappedPost: CommunityPost = {
          id: String(newPostData.id),
          authorId: String(newPostData.author_id || user?.id || ""),
          authorName: newPostData.author_name || (isAnonymous ? "Thành viên Ẩn danh" : user?.fullName || "Tôi"),
          isAnonymous: Boolean(newPostData.is_anonymous),
          title: newPostData.title,
          content: newPostData.content,
          tags: newPostData.tags || [],
          likesCount: 0,
          commentsCount: 0,
          isLikedByUser: false,
          createdAt: newPostData.created_at || new Date().toISOString(),
          comments: [],
        };

        setPosts((prev) => [mappedPost, ...prev]);
        setTitle("");
        setContent("");
        setTagInput("Chia sẻ");
        setIsPosting(false);
        setFeedbackMessage("Bài viết đã được chia sẻ thành công lên cộng đồng!");
        setTimeout(() => setFeedbackMessage(null), 3500);
      } else {
        const errData = await res.json().catch(() => ({}));
        setPostError(errData.detail || "Không thể đăng bài viết. Vui lòng kiểm tra lại dữ liệu.");
      }
    } catch {
      setPostError("Lỗi kết nối máy chủ khi đăng bài.");
    } finally {
      setIsSubmittingPost(false);
    }
  };

  // Toggle Like
  const handleToggleLike = async (postId: string) => {
    if (!isAuthenticated) {
      setErrorMessage("Vui lòng đăng nhập để bày tỏ đồng cảm với bài viết.");
      setTimeout(() => setErrorMessage(null), 3000);
      return;
    }

    try {
      const res = await fetchWithAuth(`/api/v1/community/posts/${postId}/like`, {
        method: "POST",
      });

      if (res.ok) {
        const data = await res.json();
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id === postId) {
              return {
                ...p,
                isLikedByUser: data.is_liked,
                likesCount: data.likes_count,
              };
            }
            return p;
          })
        );
      }
    } catch {
      // Ignore background like error
    }
  };

  // Add Comment
  const handleAddComment = async (postId: string) => {
    if (!commentText.trim()) return;

    if (!isAuthenticated) {
      setCommentError("Vui lòng đăng nhập để bình luận.");
      return;
    }

    setIsSubmittingComment(true);
    setCommentError(null);

    try {
      const res = await fetchWithAuth(`/api/v1/community/posts/${postId}/comments`, {
        method: "POST",
        body: JSON.stringify({
          content: commentText.trim(),
          is_anonymous: isCommentAnon,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const c = data.comment;
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id === postId) {
              const updatedComments = [
                ...(p.comments || []),
                {
                  id: String(c.id),
                  authorId: String(c.author_id),
                  authorName: c.author_name,
                  isAuthorAnonymous: Boolean(c.is_author_anonymous),
                  content: c.content,
                  createdAt: c.created_at,
                  likesCount: 0,
                },
              ];
              return {
                ...p,
                commentsCount: updatedComments.length,
                comments: updatedComments,
              };
            }
            return p;
          })
        );
        setCommentText("");
      } else {
        const errData = await res.json().catch(() => ({}));
        setCommentError(errData.detail || "Không thể gửi bình luận.");
      }
    } catch {
      setCommentError("Lỗi kết nối khi gửi bình luận.");
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // Delete Own Post
  const handleDeletePost = async (postId: string) => {
    if (!window.confirm("Bạn có chắc chắn muốn xóa bài viết này không? Hành động này không thể hoàn tác.")) {
      return;
    }

    setDeletingPostId(postId);
    try {
      const res = await fetchWithAuth(`/api/v1/community/posts/${postId}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
        setFeedbackMessage("Đã xóa bài viết thành công.");
        setTimeout(() => setFeedbackMessage(null), 3000);
      } else {
        const errData = await res.json().catch(() => ({}));
        alert(errData.detail || "Không thể xóa bài viết này.");
      }
    } catch {
      alert("Lỗi kết nối khi xóa bài viết.");
    } finally {
      setDeletingPostId(null);
    }
  };

  // Submit Report
  const submitReport = async () => {
    if (!reportingPostId || !reportReason.trim()) return;

    setIsSubmittingReport(true);
    setReportError(null);

    try {
      const res = await fetchWithAuth(`/api/v1/community/posts/${reportingPostId}/report`, {
        method: "POST",
        body: JSON.stringify({
          reason: reportReason,
          details: reportDetails.trim() || undefined,
        }),
      });

      if (res.ok) {
        setReportSuccess(true);
        setTimeout(() => {
          setReportSuccess(false);
          setReportingPostId(null);
          setReportReason("");
          setReportDetails("");
        }, 2000);
      } else {
        const errData = await res.json().catch(() => ({}));
        setReportError(errData.detail || "Không thể gửi báo cáo vi phạm.");
      }
    } catch {
      setReportError("Lỗi kết nối khi gửi báo cáo.");
    } finally {
      setIsSubmittingReport(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#302848] gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#9D4EDD] text-xs font-semibold mb-1">
            <Users className="w-4 h-4" />
            <span>KHÔNG GIAN CỘNG ĐỒNG ĐỒNG CẢM & NÂNG ĐỠ</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF]">Cộng đồng Mind Trace</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Chia sẻ trải nghiệm, nhận lời khuyên chân thành và cùng nhau vượt qua thử thách cảm xúc.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={loadPosts}
            disabled={isLoading}
            className="p-2.5 rounded-xl border border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-colors"
            title="Làm mới danh sách"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#6457E8]" : ""}`} />
          </button>
          <button
            onClick={() => {
              setPostError(null);
              setIsPosting(true);
            }}
            className="gradient-btn-primary px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo bài viết mới</span>
          </button>
        </div>
      </div>

      {/* Feedback & Error banners */}
      {feedbackMessage && (
        <div className="p-3.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 flex items-center gap-3 text-xs text-[#10B981]">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 flex items-center gap-3 text-xs text-[#FF4D8D]">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Strict Privacy & Safety Notice */}
      <div className="p-3.5 rounded-xl bg-[#211B38]/60 border border-[#302848] flex items-center gap-3 text-xs text-[#A6A0BF]">
        <ShieldCheck className="w-5 h-5 text-[#10B981] flex-shrink-0" />
        <span>
          <strong>Cam kết bảo mật:</strong> Nhật ký cá nhân, kết quả sàng lọc y khoa và dữ liệu phân tích AI của bạn là <strong>hoàn toàn riêng tư</strong> và KHÔNG BAO GIỜ bị chia sẻ tại đây. Bạn có toàn quyền chọn đăng bài dưới tên ẩn danh.
        </span>
      </div>

      {/* Post Creator Modal */}
      {isPosting && (
        <div className="astra-card p-6 md:p-8 space-y-4 border-[#6457E8]/60 shadow-glow">
          <div className="flex items-center justify-between pb-3 border-b border-[#302848]">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FFCB24]" />
              <h3 className="text-sm font-bold text-[#F7F5FF]">Tạo bài chia sẻ cộng đồng</h3>
            </div>
            <button
              onClick={() => setIsPosting(false)}
              className="text-[#A6A0BF] hover:text-[#F7F5FF]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {postError && (
            <div className="p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{postError}</span>
            </div>
          )}

          <form onSubmit={handleCreatePost} className="space-y-4">
            <div>
              <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">
                Tiêu đề bài viết: <span className="text-[#FF4D8D]">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="Ví dụ: Làm sao để cân bằng giữa công việc và gia đình?..."
                className="w-full bg-[#090813] border border-[#302848] rounded-xl px-4 py-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>

            <div>
              <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">
                Nội dung chia sẻ: <span className="text-[#FF4D8D]">*</span>
              </label>
              <textarea
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                required
                placeholder="Chia sẻ trải nghiệm hoặc câu hỏi của bạn với thái độ tôn trọng và xây dựng..."
                className="w-full bg-[#090813] border border-[#302848] rounded-xl p-4 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8] resize-none"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">
                  Thẻ chủ đề (cách nhau bằng dấu phẩy):
                </label>
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  placeholder="Ví dụ: Lo âu, Giấc ngủ, Động lực"
                  className="w-full bg-[#090813] border border-[#302848] rounded-xl px-3 py-2 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
                />
              </div>

              <div className="flex items-center gap-2 pt-6">
                <input
                  type="checkbox"
                  id="anonCheck"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="accent-[#6457E8] rounded cursor-pointer w-4 h-4"
                />
                <label htmlFor="anonCheck" className="text-xs text-[#F7F5FF] font-medium cursor-pointer">
                  Đăng dưới dạng Ẩn danh (Bảo vệ danh tính)
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsPosting(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium border border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSubmittingPost || !title.trim() || !content.trim()}
                className="gradient-btn-primary px-6 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
              >
                {isSubmittingPost ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang lưu lên Atlas...</span>
                  </>
                ) : (
                  <span>Đăng bài lên cộng đồng</span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Feed list */}
      <div className="space-y-4">
        {isLoading && posts.length === 0 ? (
          <div className="astra-card p-12 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-[#6457E8] animate-spin mx-auto" />
            <p className="text-xs text-[#A6A0BF]">Đang tải dữ liệu từ cộng đồng Mind Trace...</p>
          </div>
        ) : posts.length === 0 ? (
          <div className="astra-card p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-[#211B38] border border-[#6457E8]/40 flex items-center justify-center text-[#FFCB24] mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-[#F7F5FF]">Chưa có bài viết nào trong cộng đồng</h3>
            <p className="text-xs text-[#A6A0BF] max-w-md mx-auto">
              Không gian an toàn này đang chờ đón câu chuyện của bạn. Hãy là người đầu tiên chia sẻ cảm xúc và suy nghĩ hôm nay!
            </p>
            <button
              onClick={() => setIsPosting(true)}
              className="gradient-btn-primary px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 mt-2"
            >
              <Plus className="w-4 h-4" />
              <span>Viết bài đầu tiên</span>
            </button>
          </div>
        ) : (
          posts.map((post) => {
            const isAuthor = Boolean(
              user && (post.authorId === user.id || (user as any)._id === post.authorId || user.role === "ADMIN")
            );

            return (
              <div key={post.id} className="astra-card p-6 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-[#211B38] border border-[#6457E8]/40 flex items-center justify-center text-xs font-bold text-[#FFCB24]">
                      {post.authorName ? post.authorName.charAt(0).toUpperCase() : "U"}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-[#F7F5FF] flex items-center gap-1.5">
                        {post.authorName}
                        {post.isAnonymous && (
                          <span className="text-[10px] font-normal text-[#716A8E]">(Thành viên ẩn danh)</span>
                        )}
                      </span>
                      <span className="text-[10px] text-[#716A8E]">{formatDateVi(post.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    {/* Delete button (Author only) */}
                    {isAuthor && (
                      <button
                        onClick={() => handleDeletePost(post.id)}
                        disabled={deletingPostId === post.id}
                        className="text-[#716A8E] hover:text-[#FF4D8D] p-1.5 rounded-lg transition-colors"
                        title="Xóa bài viết của bạn"
                      >
                        {deletingPostId === post.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF4D8D]" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    {/* Report button */}
                    <button
                      onClick={() => {
                        setReportingPostId(post.id);
                        setReportError(null);
                        setReportSuccess(false);
                      }}
                      className="text-[#716A8E] hover:text-[#FF4D8D] p-1.5 rounded-lg transition-colors"
                      title="Báo cáo bài viết"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="text-sm font-bold text-[#F7F5FF]">{post.title}</h3>
                <p className="text-xs text-[#A6A0BF] leading-relaxed whitespace-pre-line">
                  {post.content}
                </p>

                {/* Tags */}
                {post.tags && post.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {post.tags.map((tag, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-[#090813] text-[#49C8DC] border border-[#302848]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Action Bar */}
                <div className="flex items-center gap-6 pt-3 border-t border-[#302848] text-xs">
                  <button
                    onClick={() => handleToggleLike(post.id)}
                    className={`flex items-center gap-1.5 transition-colors ${
                      post.isLikedByUser ? "text-[#FF4D8D] font-bold" : "text-[#A6A0BF] hover:text-[#FF4D8D]"
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${post.isLikedByUser ? "fill-[#FF4D8D]" : ""}`} />
                    <span>{post.likesCount} đồng cảm</span>
                  </button>

                  <button
                    onClick={() =>
                      setActiveCommentPostId(activeCommentPostId === post.id ? null : post.id)
                    }
                    className="flex items-center gap-1.5 text-[#A6A0BF] hover:text-[#49C8DC] transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>{post.commentsCount} bình luận</span>
                  </button>
                </div>

                {/* Comments Thread */}
                {activeCommentPostId === post.id && (
                  <div className="mt-4 pt-4 border-t border-[#302848] space-y-3 bg-[#090813] p-4 rounded-xl">
                    {/* Existing comments */}
                    {post.comments && post.comments.length > 0 ? (
                      <div className="space-y-2.5">
                        {post.comments.map((c) => (
                          <div
                            key={c.id}
                            className="p-2.5 rounded-lg bg-[#171329] border border-[#302848] text-xs"
                          >
                            <div className="flex justify-between items-center mb-1">
                              <span className="font-semibold text-[#FFCB24] flex items-center gap-1.5">
                                {c.authorName}
                                {c.isAuthorAnonymous && (
                                  <span className="text-[10px] text-[#716A8E] font-normal">(Ẩn danh)</span>
                                )}
                              </span>
                              <span className="text-[10px] text-[#716A8E]">{formatDateVi(c.createdAt)}</span>
                            </div>
                            <p className="text-[#A6A0BF] leading-relaxed">{c.content}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#716A8E] italic">
                        Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ góc nhìn đồng cảm!
                      </p>
                    )}

                    {commentError && (
                      <div className="p-2 rounded-lg bg-[#FF4D8D]/15 text-[#FF4D8D] text-xs">
                        {commentError}
                      </div>
                    )}

                    {/* Add comment box */}
                    <div className="space-y-2 pt-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              handleAddComment(post.id);
                            }
                          }}
                          placeholder="Viết lời nhắn gửi ấm áp..."
                          className="flex-1 bg-[#171329] border border-[#302848] rounded-xl px-3 py-2 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
                        />
                        <button
                          onClick={() => handleAddComment(post.id)}
                          disabled={isSubmittingComment || !commentText.trim()}
                          className="px-4 py-2 rounded-xl gradient-btn-primary text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
                        >
                          {isSubmittingComment ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>Gửi</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-[#A6A0BF]">
                        <input
                          type="checkbox"
                          id={`anonCommentCheck-${post.id}`}
                          checked={isCommentAnon}
                          onChange={(e) => setIsCommentAnon(e.target.checked)}
                          className="accent-[#6457E8] rounded cursor-pointer"
                        />
                        <label
                          htmlFor={`anonCommentCheck-${post.id}`}
                          className="cursor-pointer hover:text-[#F7F5FF]"
                        >
                          Bình luận dưới dạng Ẩn danh
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Report Modal */}
      {reportingPostId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#171329] border border-[#FF4D8D]/40 rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setReportingPostId(null)}
              className="absolute top-4 right-4 text-[#A6A0BF] hover:text-[#F7F5FF]"
            >
              <X className="w-5 h-5" />
            </button>

            {reportSuccess ? (
              <div className="text-center py-6 space-y-2">
                <CheckCircle2 className="w-12 h-12 text-[#10B981] mx-auto" />
                <h3 className="text-sm font-bold text-[#F7F5FF]">Đã gửi báo cáo thành công</h3>
                <p className="text-xs text-[#A6A0BF]">
                  Đội ngũ kiểm duyệt (Moderators) sẽ xem xét và xử lý bài viết trong thời gian sớm nhất.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-[#FF4D8D]">
                  <AlertTriangle className="w-5 h-5" />
                  <h3 className="text-sm font-bold">Báo cáo bài viết không phù hợp</h3>
                </div>
                <p className="text-xs text-[#A6A0BF]">
                  Vui lòng chọn lý do để giúp giữ gìn không gian cộng đồng Mind Trace an toàn và tôn trọng:
                </p>

                {reportError && (
                  <div className="p-2.5 rounded-lg bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D]">
                    {reportError}
                  </div>
                )}

                <div className="space-y-2">
                  {[
                    "Nội dung công kích, quấy rối hoặc bạo lực ngôn từ",
                    "Chia sẻ thông tin y khoa sai lệch hoặc nguy hiểm",
                    "Tín hiệu khủng hoảng hoặc tự làm hại bản thân cần hỗ trợ",
                    "Nội dung spam hoặc quảng cáo thương mại trái phép",
                  ].map((reason, idx) => (
                    <label
                      key={idx}
                      className="flex items-center gap-2 p-2.5 rounded-xl bg-[#090813] border border-[#302848] text-xs text-[#F7F5FF] cursor-pointer hover:border-[#6457E8]"
                    >
                      <input
                        type="radio"
                        name="report"
                        value={reason}
                        checked={reportReason === reason}
                        onChange={(e) => setReportReason(e.target.value)}
                        className="accent-[#6457E8]"
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                </div>

                <div>
                  <label className="text-[11px] text-[#A6A0BF] block mb-1">
                    Chi tiết bổ sung (tùy chọn):
                  </label>
                  <input
                    type="text"
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Mô tả cụ thể hơn nếu cần..."
                    className="w-full bg-[#090813] border border-[#302848] rounded-xl px-3 py-2 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    onClick={() => setReportingPostId(null)}
                    className="px-4 py-2 rounded-xl text-xs text-[#A6A0BF]"
                  >
                    Hủy
                  </button>
                  <button
                    onClick={submitReport}
                    disabled={isSubmittingReport || !reportReason}
                    className="px-4 py-2 rounded-xl bg-[#FF4D8D] text-white text-xs font-semibold disabled:opacity-40 flex items-center gap-1.5"
                  >
                    {isSubmittingReport && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Gửi báo cáo</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
