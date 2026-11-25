"use client";

import React, { useState, useEffect } from "react";
import {
  FileText,
  Search,
  Filter,
  RefreshCw,
  AlertCircle,
  Eye,
  EyeOff,
  Heart,
  MessageSquare,
  ShieldAlert,
  X,
} from "lucide-react";
import { adminApi } from "@/lib/adminApi";

export default function AdminContentPage() {
  const [posts, setPosts] = useState<any[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [visibilityFilter, setVisibilityFilter] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Toggle modal
  const [modalPost, setModalPost] = useState<any | null>(null);
  const [reason, setReason] = useState<string>("");
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  const fetchPosts = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const isHiddenParam =
        visibilityFilter === "hidden"
          ? true
          : visibilityFilter === "visible"
          ? false
          : undefined;
      const data = await adminApi.getCommunityPosts(isHiddenParam, searchTerm);
      setPosts(data.items || []);
      setTotal(data.total || 0);
    } catch (err: any) {
      setError(err.message || "Không thể tải danh sách bài viết.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPosts();
  }, [visibilityFilter]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchPosts();
  };

  const handleToggle = async () => {
    if (!modalPost) return;
    if (!reason.trim()) {
      alert("Vui lòng nhập lý do thay đổi trạng thái bài viết.");
      return;
    }

    try {
      setActionLoading(true);
      const action = modalPost.is_hidden ? "unhide_post" : "hide_post";
      await adminApi.togglePostVisibility(modalPost.id, action, reason.trim());
      setModalPost(null);
      setReason("");
      fetchPosts();
    } catch (err: any) {
      alert(err.message || "Thao tác thất bại.");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F7F5FF] tracking-tight flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#6457E8]" />
            <span>Quản trị Bài viết & Nội dung Cộng đồng</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Quản lý các chủ đề chia sẻ công khai, bài viết tích cực và xử lý bài vi phạm tiêu chuẩn.
          </p>
        </div>

        <button
          onClick={fetchPosts}
          disabled={isLoading}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-all disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Search & Filter */}
      <div className="p-4 rounded-2xl bg-[#171329] border border-[#302848] flex flex-col md:flex-row gap-3">
        <form onSubmit={handleSearch} className="flex-1 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm kiếm bài viết theo tiêu đề hoặc nội dung..."
              className="w-full bg-[#090813] border border-[#302848] text-[#F7F5FF] placeholder-[#716A8E] text-xs rounded-xl pl-9 pr-4 py-2.5 focus:outline-none focus:border-[#6457E8]"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-[#6457E8] hover:bg-[#6457E8]/80 text-white font-semibold text-xs shrink-0"
          >
            Tìm kiếm
          </button>
        </form>

        <select
          value={visibilityFilter}
          onChange={(e) => setVisibilityFilter(e.target.value)}
          className="bg-[#090813] border border-[#302848] text-[#F7F5FF] text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-[#6457E8]"
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="visible">Đang hiển thị</option>
          <option value="hidden">Đã bị ẩn</option>
        </select>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-3 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Posts List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {isLoading ? (
          <div className="col-span-full p-12 text-center text-xs text-[#716A8E] bg-[#171329] rounded-2xl border border-[#302848]">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
            Đang tải bài viết cộng đồng...
          </div>
        ) : posts.length === 0 ? (
          <div className="col-span-full p-12 text-center text-xs text-[#716A8E] bg-[#171329] rounded-2xl border border-[#302848]">
            Không tìm thấy bài viết nào.
          </div>
        ) : (
          posts.map((post) => (
            <div
              key={post.id}
              className={`p-5 rounded-2xl border shadow-card space-y-3 transition-all ${
                post.is_hidden
                  ? "bg-[#171329]/60 border-[#FF4D8D]/30 opacity-75"
                  : "bg-[#171329] border-[#302848] hover:border-[#6457E8]/50"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#6457E8]/15 text-[#6457E8] border border-[#6457E8]/30">
                    {post.category || "Chia sẻ"}
                  </span>
                  <h3 className="text-sm font-bold text-[#F7F5FF] mt-1.5 line-clamp-1">{post.title}</h3>
                  <p className="text-[11px] text-[#716A8E] mt-0.5">Tác giả: {post.author_name}</p>
                </div>

                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    post.is_hidden
                      ? "bg-[#FF4D8D]/15 text-[#FF4D8D] border border-[#FF4D8D]/30"
                      : "bg-[#49C8DC]/15 text-[#49C8DC] border border-[#49C8DC]/30"
                  }`}
                >
                  {post.is_hidden ? "Đã ẩn" : "Hiển thị"}
                </span>
              </div>

              <p className="text-xs text-[#A6A0BF] line-clamp-3 leading-relaxed">
                {post.content}
              </p>

              <div className="flex items-center justify-between pt-2 border-t border-[#302848]/60 text-xs">
                <div className="flex items-center gap-3 text-[#716A8E]">
                  <span className="flex items-center gap-1">
                    <Heart className="w-3.5 h-3.5 text-[#FF4D8D]" />
                    <span>{post.likes_count || 0}</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5 text-[#49C8DC]" />
                    <span>{post.comments_count || 0}</span>
                  </span>
                  {post.reports_count > 0 && (
                    <span className="flex items-center gap-1 text-[#FF4D8D] font-bold">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>{post.reports_count} báo cáo</span>
                    </span>
                  )}
                </div>

                <button
                  onClick={() => setModalPost(post)}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    post.is_hidden
                      ? "bg-[#49C8DC]/15 hover:bg-[#49C8DC]/25 text-[#49C8DC]"
                      : "bg-[#FF4D8D]/15 hover:bg-[#FF4D8D]/25 text-[#FF4D8D]"
                  }`}
                >
                  {post.is_hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{post.is_hidden ? "Bỏ ẩn bài" : "Ẩn bài"}</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Toggle Modal */}
      {modalPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#171329] border border-[#302848] rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#302848]">
              <h3 className="text-sm font-bold text-[#F7F5FF]">
                {modalPost.is_hidden ? "Khôi phục hiển thị bài viết" : "Xác nhận ẩn bài viết"}
              </h3>
              <button onClick={() => setModalPost(null)} className="text-[#716A8E] hover:text-[#F7F5FF]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#A6A0BF]">
              Bài viết: <span className="font-semibold text-[#F7F5FF]">{modalPost.title}</span>
            </p>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-[#F7F5FF]">
                Lý do thực hiện <span className="text-[#FF4D8D]">*</span>
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Nhập lý do ẩn hoặc khôi phục bài viết..."
                className="w-full bg-[#090813] border border-[#302848] rounded-xl p-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setModalPost(null)}
                className="px-3.5 py-2 rounded-xl bg-[#090813] border border-[#302848] text-xs font-semibold text-[#A6A0BF]"
              >
                Hủy
              </button>
              <button
                onClick={handleToggle}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl bg-[#6457E8] text-white font-semibold text-xs"
              >
                {actionLoading ? "Đang lưu..." : "Xác nhận & Lưu log"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
