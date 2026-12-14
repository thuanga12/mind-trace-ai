"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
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
  ImagePlus,
  Clock,
  XCircle,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth, resolveApiUrl } from "@/lib/api";
import { CommunityImage, CommunityPost } from "@/types";
import { formatDateVi } from "@/lib/utils";

const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface UploadedDraftImage extends CommunityImage {
  localPreviewUrl?: string;
}

interface RawCommentDto {
  id: string;
  author_id?: string;
  authorId?: string;
  author_name?: string;
  authorName?: string;
  is_author_anonymous?: boolean;
  isAuthorAnonymous?: boolean;
  content?: string;
  created_at?: string;
  createdAt?: string;
  likes_count?: number;
  likesCount?: number;
}

interface RawPostDto {
  id: string;
  author_id?: string;
  authorId?: string;
  author_name?: string;
  authorName?: string;
  is_anonymous?: boolean;
  isAnonymous?: boolean;
  title?: string;
  content?: string;
  tags?: string[];
  images?: CommunityImage[];
  status?: "PENDING" | "APPROVED" | "REJECTED";
  rejection_reason?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  likes_count?: number;
  likesCount?: number;
  comments_count?: number;
  commentsCount?: number;
  is_liked_by_user?: boolean;
  isLikedByUser?: boolean;
  created_at?: string;
  createdAt?: string;
  comments?: RawCommentDto[];
}

function mapRawPost(d: RawPostDto): CommunityPost {
  return {
    id: String(d.id),
    authorId: String(d.author_id || d.authorId || ""),
    authorName: d.author_name || d.authorName || "Thành viên",
    isAnonymous: Boolean(d.is_anonymous ?? d.isAnonymous),
    title: d.title || "",
    content: d.content || "",
    tags: Array.isArray(d.tags) ? d.tags : [],
    images: Array.isArray(d.images) ? d.images : [],
    status: d.status || "APPROVED",
    rejectionReason: d.rejection_reason ?? null,
    reviewedBy: d.reviewed_by ?? null,
    reviewedAt: d.reviewed_at ?? null,
    likesCount: Number(d.likes_count ?? d.likesCount ?? 0),
    commentsCount: Number(d.comments_count ?? d.commentsCount ?? 0),
    isLikedByUser: Boolean(d.is_liked_by_user ?? d.isLikedByUser),
    createdAt: d.created_at || d.createdAt || new Date().toISOString(),
    comments: (d.comments || []).map((c) => ({
      id: String(c.id),
      authorId: String(c.author_id || c.authorId || ""),
      authorName: c.author_name || c.authorName || "Thành viên",
      isAuthorAnonymous: Boolean(c.is_author_anonymous ?? c.isAuthorAnonymous),
      content: c.content || "",
      createdAt: c.created_at || c.createdAt || new Date().toISOString(),
      likesCount: Number(c.likes_count ?? c.likesCount ?? 0),
    })),
  };
}

export default function CommunityPage() {
  const { user, isAuthenticated } = useAuth();

  const [activeFeedTab, setActiveFeedTab] = useState<"public" | "mine">("public");
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [myPosts, setMyPosts] = useState<CommunityPost[]>([]);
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

  // Image upload state (max 3 images, JPG/PNG/WebP, <= 3MB each)
  const [uploadedImages, setUploadedImages] = useState<UploadedDraftImage[]>([]);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const loadPosts = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [publicRes, mineRes] = await Promise.all([
        fetchWithAuth("/api/v1/community/posts?limit=50"),
        isAuthenticated ? fetchWithAuth("/api/v1/community/posts/me?limit=50") : Promise.resolve(null),
      ]);

      if (publicRes.ok) {
        const data = (await publicRes.json()) as RawPostDto[];
        if (Array.isArray(data)) {
          setPosts(data.map(mapRawPost));
        }
      } else {
        setErrorMessage("Không thể tải danh sách bài viết từ máy chủ.");
      }

      if (mineRes && mineRes.ok) {
        const mineData = (await mineRes.json()) as RawPostDto[];
        if (Array.isArray(mineData)) {
          setMyPosts(mineData.map(mapRawPost));
        }
      }
    } catch {
      setErrorMessage("Lỗi kết nối máy chủ.");
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  // Handle selecting & uploading images to backend -> Cloudinary authenticated storage
  const handleSelectImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (files.length === 0) return;

    setUploadError(null);

    if (uploadedImages.length + files.length > MAX_IMAGES) {
      setUploadError(`Mỗi bài viết chỉ được chọn tối đa ${MAX_IMAGES} hình ảnh.`);
      return;
    }

    for (const file of files) {
      if (!ALLOWED_MIME_TYPES.includes(file.type)) {
        setUploadError(`Tệp "${file.name}" không hợp lệ. Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.`);
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setUploadError(`Ảnh "${file.name}" vượt quá giới hạn tối đa 3 MB.`);
        return;
      }
    }

    setIsUploadingImage(true);
    setUploadProgress(15);

    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("mindtrace_token") : null;
      const headers: Record<string, string> = {};
      if (token && token !== "demo-jwt-token-active") {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const newlyUploaded: UploadedDraftImage[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch(resolveApiUrl("/api/v1/community/media/upload"), {
          method: "POST",
          headers,
          body: formData,
          credentials: "include",
        });

        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.detail || `Tải ảnh "${file.name}" thất bại.`);
        }

        const uploaded = (await res.json()) as CommunityImage;
        newlyUploaded.push({
          ...uploaded,
          localPreviewUrl: URL.createObjectURL(file),
        });
        setUploadProgress(Math.round(((i + 1) / files.length) * 100));
      }

      setUploadedImages((prev) => [...prev, ...newlyUploaded]);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : "Tải ảnh lên thất bại.");
    } finally {
      setIsUploadingImage(false);
      setTimeout(() => setUploadProgress(0), 600);
    }
  };

  // Remove a draft thumbnail & clean up orphan image on Cloudinary
  const handleRemoveDraftImage = async (img: UploadedDraftImage) => {
    setUploadedImages((prev) => prev.filter((item) => item.public_id !== img.public_id));
    if (img.localPreviewUrl) {
      URL.revokeObjectURL(img.localPreviewUrl);
    }
    try {
      await fetchWithAuth(`/api/v1/community/media/${encodeURIComponent(img.public_id)}`, {
        method: "DELETE",
      });
    } catch {
      // Best-effort orphan cleanup
    }
  };

  // Cancel composer & clean up all unattached orphan images
  const handleCancelComposer = async () => {
    const toCleanup = [...uploadedImages];
    setUploadedImages([]);
    setIsPosting(false);
    setPostError(null);
    setUploadError(null);

    for (const img of toCleanup) {
      if (img.localPreviewUrl) URL.revokeObjectURL(img.localPreviewUrl);
      try {
        await fetchWithAuth(`/api/v1/community/media/${encodeURIComponent(img.public_id)}`, {
          method: "DELETE",
        });
      } catch {
        // Ignore cleanup failure
      }
    }
  };

  // Handle Post Creation (defaults to status=PENDING at backend)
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
          image_public_ids: uploadedImages.map((img) => img.public_id),
        }),
      });

      if (res.ok) {
        const newPostData = (await res.json()) as RawPostDto;
        const mappedPost = mapRawPost(newPostData);
        setMyPosts((prev) => [mappedPost, ...prev]);

        uploadedImages.forEach((img) => {
          if (img.localPreviewUrl) URL.revokeObjectURL(img.localPreviewUrl);
        });
        setUploadedImages([]);
        setTitle("");
        setContent("");
        setIsPosting(false);
        setActiveFeedTab("mine");
        setFeedbackMessage("Bài viết của bạn đang chờ kiểm duyệt.");
        setTimeout(() => setFeedbackMessage(null), 6000);
      } else {
        const errData = await res.json().catch(() => ({}));
        setPostError(errData.detail || "Không thể gửi bài viết. Vui lòng thử lại.");
      }
    } catch {
      setPostError("Lỗi kết nối khi gửi bài viết.");
    } finally {
      setIsSubmittingPost(false);
    }
  };

  // Handle Like toggle
  const handleToggleLike = async (postId: string) => {
    if (!isAuthenticated) return;
    try {
      const res = await fetchWithAuth(`/api/v1/community/posts/${postId}/like`, {
        method: "POST",
      });
      if (res.ok) {
        const data = (await res.json()) as { is_liked: boolean; likes_count: number };
        const updater = (list: CommunityPost[]) =>
          list.map((p) =>
            p.id === postId
              ? { ...p, isLikedByUser: data.is_liked, likesCount: data.likes_count }
              : p
          );
        setPosts(updater);
        setMyPosts(updater);
      }
    } catch {
      // Ignore transient error
    }
  };

  // Handle Add Comment
  const handleAddComment = async (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    if (!commentText.trim()) return;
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
        const newComment = {
          id: String(c.id),
          authorId: String(c.author_id || ""),
          authorName: c.author_name || "Thành viên",
          isAuthorAnonymous: Boolean(c.is_author_anonymous),
          content: c.content || "",
          createdAt: c.created_at || new Date().toISOString(),
          likesCount: 0,
        };
        const updater = (list: CommunityPost[]) =>
          list.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  commentsCount: p.commentsCount + 1,
                  comments: [...(p.comments || []), newComment],
                }
              : p
          );
        setPosts(updater);
        setMyPosts(updater);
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

  // Handle Delete Post
  const handleDeletePost = async (postId: string) => {
    if (!confirm("Bạn có chắc chắn muốn xóa bài viết này (kèm toàn bộ ảnh đính kèm)?")) return;
    setDeletingPostId(postId);
    try {
      const res = await fetchWithAuth(`/api/v1/community/posts/${postId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
        setMyPosts((prev) => prev.filter((p) => p.id !== postId));
        setFeedbackMessage("Đã xóa bài viết thành công.");
        setTimeout(() => setFeedbackMessage(null), 4000);
      } else {
        const errData = await res.json().catch(() => ({}));
        setErrorMessage(errData.detail || "Không thể xóa bài viết này.");
      }
    } catch {
      setErrorMessage("Lỗi kết nối khi xóa bài viết.");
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

  const displayedPosts = activeFeedTab === "public" ? posts : myPosts;

  const renderPostStatusBadge = (status?: string) => {
    if (status === "PENDING") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFCB24]/15 border border-[#FFCB24]/35 text-[#FFCB24] text-[10px] font-bold">
          <Clock className="w-3 h-3" />
          Chờ kiểm duyệt
        </span>
      );
    }
    if (status === "REJECTED") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF4D8D]/15 border border-[#FF4D8D]/35 text-[#FF4D8D] text-[10px] font-bold">
          <XCircle className="w-3 h-3" />
          Chưa được duyệt
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#10B981]/15 border border-[#10B981]/35 text-[#10B981] text-[10px] font-bold">
        <CheckCircle2 className="w-3 h-3" />
        Đã công khai
      </span>
    );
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
            Chia sẻ trải nghiệm, hình ảnh tích cực và cùng nhau vượt qua thử thách cảm xúc trong môi trường được kiểm duyệt an toàn.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void loadPosts()}
            disabled={isLoading}
            className="p-2.5 rounded-xl border border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-colors"
            title="Làm mới danh sách"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#6457E8]" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setPostError(null);
              setUploadError(null);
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
          <strong>Cam kết bảo mật & Kiểm duyệt an toàn:</strong> Mọi bài viết mới sẽ được ban kiểm duyệt xem xét trước khi hiển thị công khai. Nhật ký cá nhân, kết quả sàng lọc y khoa và lịch sử AI của bạn là <strong>hoàn toàn riêng tư</strong>.
        </span>
      </div>

      {/* Feed Tabs: Public Approved vs Author's Own Posts */}
      <div className="flex items-center gap-2 border-b border-[#302848] pb-3">
        <button
          type="button"
          onClick={() => setActiveFeedTab("public")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeFeedTab === "public"
              ? "bg-[#6457E8] text-white shadow-glow"
              : "bg-[#171329] text-[#A6A0BF] hover:text-[#F7F5FF] border border-[#302848]"
          }`}
        >
          Bảng tin cộng đồng ({posts.length})
        </button>
        {isAuthenticated && (
          <button
            type="button"
            onClick={() => setActiveFeedTab("mine")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeFeedTab === "mine"
                ? "bg-[#6457E8] text-white shadow-glow"
                : "bg-[#171329] text-[#A6A0BF] hover:text-[#F7F5FF] border border-[#302848]"
            }`}
          >
            <UserIcon className="w-3.5 h-3.5" />
            <span>Bài viết của tôi ({myPosts.length})</span>
          </button>
        )}
      </div>

      {/* Post Creator Card */}
      {isPosting && (
        <div className="astra-card p-6 md:p-8 space-y-4 border-[#6457E8]/60 shadow-glow">
          <div className="flex items-center justify-between pb-3 border-b border-[#302848]">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FFCB24]" />
              <h2 className="text-sm font-bold text-[#F7F5FF]">Chia sẻ bài viết mới</h2>
            </div>
            <button
              type="button"
              onClick={() => void handleCancelComposer()}
              className="p-1 text-[#A6A0BF] hover:text-[#F7F5FF]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {postError && (
            <div className="p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 text-xs text-[#FF4D8D]">
              {postError}
            </div>
          )}

          <form onSubmit={handleCreatePost} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#A6A0BF] mb-1.5">Tiêu đề *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="VD: Cách mình tìm lại sự bình yên sau một tuần căng thẳng..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF] focus:outline-none focus:border-[#6457E8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#A6A0BF] mb-1.5">Nội dung chia sẻ *</label>
              <textarea
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                required
                placeholder="Chia sẻ câu chuyện, góc nhìn tích cực hoặc điều bạn muốn được lắng nghe..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF] focus:outline-none focus:border-[#6457E8]"
              />
            </div>

            {/* Image Upload Section (Max 3 images, JPG/PNG/WebP, <= 3MB) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#A6A0BF]">
                  Hình ảnh đính kèm (tối đa {MAX_IMAGES} ảnh • JPG, PNG, WebP • tối đa 3 MB/ảnh)
                </label>
                <span className="text-[11px] text-[#716A8E]">
                  {uploadedImages.length}/{MAX_IMAGES} ảnh
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleSelectImages}
                className="hidden"
              />

              {uploadedImages.length < MAX_IMAGES && (
                <button
                  type="button"
                  disabled={isUploadingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 px-4 rounded-xl border border-dashed border-[#6457E8]/50 bg-[#171329]/70 hover:bg-[#211B38] text-xs font-semibold text-[#49C8DC] flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  {isUploadingImage ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang xử lý & tải ảnh lên ({uploadProgress}%)...</span>
                    </>
                  ) : (
                    <>
                      <ImagePlus className="w-4 h-4" />
                      <span>Chọn ảnh từ thiết bị (tự động xóa EXIF & tối ưu kích thước)</span>
                    </>
                  )}
                </button>
              )}

              {isUploadingImage && uploadProgress > 0 && (
                <div className="w-full h-1.5 rounded-full bg-[#171329] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#6457E8] to-[#49C8DC] transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}

              {uploadError && (
                <div className="p-2.5 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 text-xs text-[#FF4D8D]">
                  {uploadError}
                </div>
              )}

              {uploadedImages.length > 0 && (
                <div className="grid grid-cols-3 gap-3">
                  {uploadedImages.map((img) => (
                    <div
                      key={img.public_id}
                      className="relative rounded-xl overflow-hidden border border-[#302848] bg-[#0B0916] group"
                    >
                      <img
                        src={img.localPreviewUrl || img.url}
                        alt="Ảnh đính kèm"
                        className="w-full h-28 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRemoveDraftImage(img)}
                        aria-label="Xóa ảnh đã chọn"
                        className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/75 text-white hover:bg-[#FF4D8D] transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-semibold text-[#A6A0BF] mb-1.5">
                  Thẻ chủ đề (cách nhau bằng dấu phẩy)
                </label>
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF] focus:outline-none focus:border-[#6457E8]"
                />
              </div>

              <label className="flex items-center gap-2.5 pt-4 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="rounded border-[#302848] bg-[#171329] text-[#6457E8] focus:ring-[#6457E8]"
                />
                <span className="text-xs text-[#F7F5FF] font-medium">
                  Đăng bài dưới chế độ Ẩn danh
                </span>
              </label>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#302848]">
              <span className="text-[11px] text-[#FFCB24]">
                * Bài viết sẽ chuyển trạng thái Chờ kiểm duyệt trước khi công khai.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCancelComposer()}
                  className="px-4 py-2 rounded-xl bg-[#171329] text-xs text-[#A6A0BF] hover:text-[#F7F5FF]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPost || isUploadingImage}
                  className="gradient-btn-primary px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSubmittingPost ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{isSubmittingPost ? "Đang gửi..." : "Gửi bài kiểm duyệt"}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Posts Feed */}
      {isLoading ? (
        <div className="astra-card p-12 text-center text-xs text-[#A6A0BF]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#6457E8]" />
          Đang tải bài viết cộng đồng...
        </div>
      ) : displayedPosts.length === 0 ? (
        <div className="astra-card p-12 text-center space-y-2">
          <Users className="w-9 h-9 text-[#716A8E] mx-auto opacity-40" />
          <p className="text-sm font-semibold text-[#F7F5FF]">
            {activeFeedTab === "public"
              ? "Chưa có bài viết nào được công khai"
              : "Bạn chưa có bài viết nào"}
          </p>
          <p className="text-xs text-[#716A8E]">
            Hãy là người đầu tiên chia sẻ câu chuyện tích cực cùng cộng đồng Mind Trace.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedPosts.map((post) => {
            const isOwner = Boolean(user && post.authorId === user.id);
            const isApproved = (post.status || "APPROVED") === "APPROVED";
            return (
              <article key={post.id} className="astra-card p-5 sm:p-6 space-y-4">
                {/* Post Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#211B38] border border-[#6457E8]/40 flex items-center justify-center text-xs font-bold text-[#FFCB24]">
                      {post.isAnonymous ? "?" : (post.authorName?.[0]?.toUpperCase() || "M")}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[#F7F5FF]">{post.authorName}</span>
                        {activeFeedTab === "mine" && renderPostStatusBadge(post.status)}
                      </div>
                      <span className="text-[11px] text-[#716A8E]">{formatDateVi(post.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {(isOwner || user?.role === "ADMIN" || user?.role === "MODERATOR") && (
                      <button
                        type="button"
                        disabled={deletingPostId === post.id}
                        onClick={() => void handleDeletePost(post.id)}
                        className="p-1.5 rounded-lg text-[#716A8E] hover:text-[#FF4D8D] hover:bg-[#171329] transition-colors"
                        title="Xóa bài viết"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    {isApproved && (
                      <button
                        type="button"
                        onClick={() => {
                          setReportingPostId(post.id);
                          setReportReason("");
                          setReportDetails("");
                          setReportError(null);
                        }}
                        className="p-1.5 rounded-lg text-[#716A8E] hover:text-[#FFCB24] hover:bg-[#171329] transition-colors"
                        title="Báo cáo bài viết"
                      >
                        <Flag className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Rejection reason banner (visible only to author in My Posts) */}
                {post.status === "REJECTED" && post.rejectionReason && (
                  <div className="p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/35 text-xs text-[#FF4D8D]">
                    <strong>Bài viết của bạn chưa được duyệt.</strong> Lý do: {post.rejectionReason}
                  </div>
                )}

                {/* Title & Body */}
                <div className="space-y-2">
                  <h3 className="text-base font-bold text-[#F7F5FF]">{post.title}</h3>
                  <p className="text-xs sm:text-sm text-[#D7D2EC] whitespace-pre-line leading-relaxed">
                    {post.content}
                  </p>
                </div>

                {/* Attached Images Gallery */}
                {post.images && post.images.length > 0 && (
                  <div
                    className={`grid gap-2.5 ${
                      post.images.length === 1
                        ? "grid-cols-1"
                        : post.images.length === 2
                          ? "grid-cols-2"
                          : "grid-cols-1 sm:grid-cols-3"
                    }`}
                  >
                    {post.images.map((img) => (
                      <a
                        key={img.public_id}
                        href={img.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block rounded-xl overflow-hidden border border-[#302848] bg-[#090813] hover:border-[#49C8DC]/60 transition-colors"
                      >
                        <img
                          src={img.url}
                          alt={post.title}
                          className={`w-full object-cover ${
                            post.images && post.images.length === 1 ? "max-h-96" : "h-48"
                          }`}
                        />
                      </a>
                    ))}
                  </div>
                )}

                {/* Tags */}
                {post.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {post.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#171329] border border-[#302848] text-[#49C8DC]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Interaction Footer (enabled for APPROVED posts) */}
                {isApproved && (
                  <div className="pt-3 border-t border-[#302848]/70 flex items-center gap-5 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleToggleLike(post.id)}
                      className={`flex items-center gap-1.5 font-semibold transition-colors ${
                        post.isLikedByUser
                          ? "text-[#FF4D8D]"
                          : "text-[#A6A0BF] hover:text-[#FF4D8D]"
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${post.isLikedByUser ? "fill-current" : ""}`} />
                      <span>{post.likesCount} đồng cảm</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setActiveCommentPostId((prev) => (prev === post.id ? null : post.id))
                      }
                      className="flex items-center gap-1.5 text-[#A6A0BF] hover:text-[#49C8DC] font-semibold transition-colors"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>{post.commentsCount} bình luận</span>
                    </button>
                  </div>
                )}

                {/* Comments Drawer */}
                {isApproved && activeCommentPostId === post.id && (
                  <div className="pt-3 border-t border-[#302848]/60 space-y-3">
                    {(post.comments || []).map((c) => (
                      <div
                        key={c.id}
                        className="p-3 rounded-xl bg-[#110E22] border border-[#302848]/70 space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-[#FFCB24]">{c.authorName}</span>
                          <span className="text-[#716A8E]">{formatDateVi(c.createdAt)}</span>
                        </div>
                        <p className="text-xs text-[#D7D2EC]">{c.content}</p>
                      </div>
                    ))}

                    {commentError && (
                      <p className="text-xs text-[#FF4D8D]">{commentError}</p>
                    )}

                    <form onSubmit={(e) => void handleAddComment(e, post.id)} className="space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder="Viết lời nhắn gửi ấm áp..."
                          className="flex-1 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF] focus:outline-none focus:border-[#6457E8]"
                        />
                        <button
                          type="submit"
                          disabled={isSubmittingComment}
                          className="px-4 py-2 rounded-xl bg-[#6457E8] hover:bg-[#786DF0] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Gửi</span>
                        </button>
                      </div>
                      <label className="flex items-center gap-2 text-[11px] text-[#A6A0BF] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isCommentAnon}
                          onChange={(e) => setIsCommentAnon(e.target.checked)}
                          className="rounded border-[#302848] bg-[#171329]"
                        />
                        <span>Bình luận dưới dạng Ẩn danh</span>
                      </label>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Report Modal */}
      {reportingPostId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md astra-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F7F5FF]">Báo cáo bài viết vi phạm</h3>
              <button
                type="button"
                onClick={() => setReportingPostId(null)}
                className="p-1 text-[#A6A0BF] hover:text-[#F7F5FF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {reportSuccess ? (
              <div className="p-4 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 text-xs text-[#10B981]">
                Báo cáo đã được gửi tới ban kiểm duyệt. Cảm ơn bạn đã góp phần giữ cộng đồng an toàn!
              </div>
            ) : (
              <>
                {reportError && (
                  <p className="text-xs text-[#FF4D8D]">{reportError}</p>
                )}
                <input
                  type="text"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Lý do báo cáo (VD: Ngôn từ tiêu cực, spam, thông tin nhạy cảm...)"
                  className="w-full px-3 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF]"
                />
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Chi tiết bổ sung (không bắt buộc)..."
                  className="w-full px-3 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportingPostId(null)}
                    className="px-4 py-2 rounded-xl bg-[#171329] text-xs text-[#A6A0BF]"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingReport || !reportReason.trim()}
                    onClick={() => void submitReport()}
                    className="px-4 py-2 rounded-xl bg-[#FF4D8D] text-white text-xs font-bold disabled:opacity-50"
                  >
                    {isSubmittingReport ? "Đang gửi..." : "Gửi báo cáo"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
