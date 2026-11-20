"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  BookOpen,
  Plus,
  Search,
  Lock,
  Sparkles,
  Calendar,
  Smile,
  Trash2,
  Edit3,
  CheckCircle,
  Tag,
  AlertCircle,
  UserCheck,
  Server,
  X,
  RefreshCw
} from "lucide-react";
import { MOCK_JOURNAL_ENTRIES } from "@/lib/mockData";
import { JournalEntry } from "@/types";
import { formatDateVi } from "@/lib/utils";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";

export default function JournalPage() {
  const { user, isAuthenticated, login, isDemoMode } = useAuth();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isWriting, setIsWriting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isUsingApi, setIsUsingApi] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form State
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [moodTag, setMoodTag] = useState("Thư thái");
  const [moodScore, setMoodScore] = useState(4);
  const [tagInput, setTagInput] = useState("");
  const [isPrivate, setIsPrivate] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Load journals from backend API
  const loadJournals = useCallback(async () => {
    if (!isAuthenticated || isDemoMode) {
      setEntries(MOCK_JOURNAL_ENTRIES);
      setIsUsingApi(false);
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchWithAuth("/api/v1/journals");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const mapped: JournalEntry[] = data.map((d: any) => ({
            id: String(d.id),
            title: d.title,
            content: d.content,
            moodScore: d.mood_score,
            moodTag: d.mood_tag,
            tags: d.tags || [],
            isPrivate: d.is_private,
            createdAt: d.created_at,
            updatedAt: d.updated_at,
          }));
          setEntries(mapped);
          setIsUsingApi(true);
        }
      } else {
        setIsUsingApi(false);
        setErrorMsg("Không thể tải danh sách nhật ký từ máy chủ.");
      }
    } catch {
      setIsUsingApi(false);
      setErrorMsg("Lỗi kết nối đến máy chủ MongoDB Atlas.");
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, isDemoMode]);

  useEffect(() => {
    loadJournals();
  }, [loadJournals]);

  const handleOpenNew = () => {
    setTitle("");
    setContent("");
    setMoodTag("Thư thái");
    setMoodScore(4);
    setTagInput("");
    setIsPrivate(true);
    setEditingId(null);
    setErrorMsg(null);
    setIsWriting(true);
  };

  const handleEdit = (entry: JournalEntry) => {
    setTitle(entry.title);
    setContent(entry.content);
    setMoodTag(entry.moodTag);
    setMoodScore(entry.moodScore);
    setTagInput(entry.tags.join(", "));
    setIsPrivate(entry.isPrivate);
    setEditingId(entry.id);
    setErrorMsg(null);
    setIsWriting(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Bạn có chắc chắn muốn xóa bài nhật ký này?")) return;

    if (!isAuthenticated || isDemoMode) {
      setEntries((prev) => prev.filter((e) => e.id !== id));
      setFeedbackMsg("Đã xóa bài nhật ký mẫu.");
      setTimeout(() => setFeedbackMsg(null), 3000);
      return;
    }

    try {
      const res = await fetchWithAuth(`/api/v1/journals/${id}`, { method: "DELETE" });
      if (res.ok) {
        setEntries((prev) => prev.filter((e) => e.id !== id));
        setFeedbackMsg("Đã xóa bài nhật ký thành công khỏi MongoDB Atlas.");
      } else {
        const err = await res.json().catch(() => null);
        alert(err?.detail || "Không thể xóa bài nhật ký.");
      }
    } catch {
      alert("Lỗi kết nối khi xóa bài nhật ký.");
    }

    setTimeout(() => setFeedbackMsg(null), 3000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    const tagsArray = tagInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      title: title.trim(),
      content: content.trim(),
      mood_score: moodScore,
      mood_tag: moodTag,
      tags: tagsArray.length > 0 ? tagsArray : ["Tự sự"],
      is_private: isPrivate,
    };

    setIsSaving(true);
    setErrorMsg(null);

    // If demo mode or unauthenticated
    if (!isAuthenticated || isDemoMode) {
      if (editingId) {
        setEntries((prev) =>
          prev.map((item) =>
            item.id === editingId
              ? {
                  ...item,
                  title: payload.title,
                  content: payload.content,
                  moodTag: payload.mood_tag,
                  moodScore: payload.mood_score,
                  tags: payload.tags,
                  isPrivate: payload.is_private,
                  updatedAt: new Date().toISOString(),
                }
              : item
          )
        );
        setFeedbackMsg("Cập nhật bài nhật ký (chế độ demo).");
      } else {
        const newEntry: JournalEntry = {
          id: "j_" + Date.now(),
          title: payload.title,
          content: payload.content,
          moodTag: payload.mood_tag,
          moodScore: payload.mood_score,
          tags: payload.tags,
          isPrivate: payload.is_private,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setEntries([newEntry, ...entries]);
        setFeedbackMsg("Đã lưu bài viết nhật ký mới (chế độ demo).");
      }
      setIsSaving(false);
      setIsWriting(false);
      setTimeout(() => setFeedbackMsg(null), 3000);
      return;
    }

    // Authenticated: Persist strictly into MongoDB Atlas
    try {
      if (editingId) {
        const res = await fetchWithAuth(`/api/v1/journals/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const updated = await res.json();
          setEntries((prev) =>
            prev.map((item) =>
              item.id === editingId
                ? {
                    id: String(updated.id),
                    title: updated.title,
                    content: updated.content,
                    moodScore: updated.mood_score,
                    moodTag: updated.mood_tag,
                    tags: updated.tags || [],
                    isPrivate: updated.is_private,
                    createdAt: updated.created_at,
                    updatedAt: updated.updated_at,
                  }
                : item
            )
          );
          setFeedbackMsg("Đã cập nhật bài nhật ký trên MongoDB Atlas.");
          setIsWriting(false);
        } else {
          const err = await res.json().catch(() => null);
          setErrorMsg(err?.detail || "Lỗi cập nhật nhật ký trên máy chủ.");
        }
      } else {
        const res = await fetchWithAuth("/api/v1/journals", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const created = await res.json();
          const newEntry: JournalEntry = {
            id: String(created.id),
            title: created.title,
            content: created.content,
            moodScore: created.mood_score,
            moodTag: created.mood_tag,
            tags: created.tags || [],
            isPrivate: created.is_private,
            createdAt: created.created_at,
            updatedAt: created.updated_at,
          };
          setEntries((prev) => [newEntry, ...prev]);
          setFeedbackMsg("Đã lưu thành công bài nhật ký mới vào cơ sở dữ liệu MongoDB Atlas.");
          setIsWriting(false);
        } else {
          const err = await res.json().catch(() => null);
          setErrorMsg(err?.detail || "Lỗi ghi nhật ký vào cơ sở dữ liệu.");
        }
      }
    } catch {
      setErrorMsg("Không thể kết nối đến máy chủ. Dữ liệu chưa được lưu.");
    } finally {
      setIsSaving(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  const filteredEntries = entries.filter((e) => {
    const q = searchTerm.toLowerCase();
    return (
      e.title.toLowerCase().includes(q) ||
      e.content.toLowerCase().includes(q) ||
      e.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="border-b border-[#302848] pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#6457E8] text-xs font-semibold mb-1">
            <BookOpen className="w-4 h-4" />
            <span>KHÔNG GIAN LƯU TRỮ TÂM TƯ RIÊNG TƯ</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF]">Nhật ký Cảm xúc & Suy ngẫm</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Ghi chép chân thực từng chuyển động nội tâm. Mọi dòng viết đều được bảo vệ với mã hóa quyền riêng tư theo tài khoản.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] px-2.5 py-1 rounded-full border flex items-center gap-1.5 ${
              isUsingApi
                ? "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30"
                : "bg-[#FFCB24]/10 text-[#FFCB24] border-[#FFCB24]/30"
            }`}
          >
            <Server className="w-3 h-3" />
            <span>{isUsingApi ? "MongoDB Atlas: Đã kết nối" : "Chế độ xem mẫu (Demo)"}</span>
          </span>

          <button
            type="button"
            onClick={handleOpenNew}
            className="gradient-btn-primary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-md"
          >
            <Plus className="w-4 h-4" />
            <span>Viết nhật ký mới</span>
          </button>
        </div>
      </div>

      {/* Auth verification notice for private data */}
      {!isAuthenticated && (
        <div className="p-4 rounded-xl bg-[#211B38]/90 border border-[#6457E8]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 text-[#FFCB24] flex-shrink-0" />
            <div className="text-xs text-[#A6A0BF]">
              <span className="font-bold text-[#F7F5FF]">Quyền riêng tư nhật ký: </span>
              Bạn đang ở chế độ xem khách. Đăng nhập để đồng bộ và lưu trữ bảo mật lên MongoDB Atlas.
            </div>
          </div>
          <button
            type="button"
            onClick={() => login("demo@mindtrace.ai")}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#6457E8] text-white hover:bg-[#5244d4] transition-colors whitespace-nowrap"
          >
            Đăng nhập tài khoản Demo
          </button>
        </div>
      )}

      {/* Feedback Message */}
      {feedbackMsg && (
        <div className="p-3 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 text-xs text-[#10B981] flex items-center gap-2 animate-in fade-in">
          <CheckCircle className="w-4 h-4 flex-shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Global Error Banner */}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center gap-2.5 animate-in fade-in">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Writing Form Modal/Drawer */}
      {isWriting && (
        <div className="astra-card p-6 md:p-8 space-y-4 border-[#6457E8]/50 animate-in fade-in duration-200">
          <div className="flex items-center justify-between pb-3 border-b border-[#302848]">
            <h3 className="text-base font-bold text-[#F7F5FF] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FFCB24]" />
              <span>{editingId ? "Chỉnh sửa bài nhật ký" : "Viết bài nhật ký mới"}</span>
            </h3>
            <button
              type="button"
              onClick={() => setIsWriting(false)}
              className="p-1 text-[#A6A0BF] hover:text-[#F7F5FF]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">Tiêu đề bài viết:</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Một chiều tĩnh lặng bên tách trà..."
                className="w-full bg-[#090813] border border-[#302848] rounded-xl px-4 py-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">
                  Nhãn cảm xúc chủ đạo:
                </label>
                <select
                  value={moodTag}
                  onChange={(e) => setMoodTag(e.target.value)}
                  className="w-full bg-[#090813] border border-[#302848] rounded-xl px-3 py-2 text-xs text-[#F7F5FF] focus:outline-none focus:border-[#6457E8]"
                >
                  <option value="Thư thái">Thư thái & Bình an</option>
                  <option value="Tích cực">Hân hoan & Tự tin</option>
                  <option value="Bình thường">Cân bằng / Bình thường</option>
                  <option value="Căng thẳng">Căng thẳng / Áp lực</option>
                  <option value="Mệt mỏi">Mệt mỏi & Buồn bã</option>
                </select>
              </div>

              <div>
                <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">
                  Chỉ số năng lượng (1 = Kiệt sức, 5 = Tràn đầy):
                </label>
                <div className="flex items-center gap-2 pt-1">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() => setMoodScore(score)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        moodScore === score
                          ? "bg-[#6457E8] text-white border-[#6457E8]"
                          : "bg-[#090813] text-[#A6A0BF] border-[#302848] hover:border-[#6457E8]"
                      }`}
                    >
                      {score}★
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">Nội dung suy nghĩ:</label>
              <textarea
                rows={6}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Hãy viết ra mọi điều mà không cần phán xét đúng sai..."
                className="w-full bg-[#090813] border border-[#302848] rounded-xl p-4 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8] resize-none"
              />
            </div>

            <div>
              <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">
                Gắn thẻ phân loại (cách nhau bởi dấu phẩy):
              </label>
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="Ví dụ: Công việc, Gia đình, Thư giãn"
                className="w-full bg-[#090813] border border-[#302848] rounded-xl px-4 py-2 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#302848]">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-[#A6A0BF]">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="rounded border-[#302848] bg-[#090813] text-[#6457E8] focus:ring-0"
                />
                <span className="flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-[#FFCB24]" /> Chế độ riêng tư (Chỉ mình tôi xem)
                </span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsWriting(false)}
                  disabled={isSaving}
                  className="px-4 py-2 rounded-xl text-xs font-medium border border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF]"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSaving || !title.trim() || !content.trim()}
                  className="gradient-btn-primary px-5 py-2 rounded-xl text-xs font-semibold shadow-md flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSaving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingId ? "Lưu thay đổi" : "Xuất bản bài viết"}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Search Bar */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#716A8E] absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm kiếm bài nhật ký theo tiêu đề, nội dung hoặc tag..."
            className="w-full bg-[#171329] border border-[#302848] rounded-xl pl-10 pr-4 py-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
          />
        </div>
        <span className="text-xs text-[#716A8E] whitespace-nowrap">
          {filteredEntries.length} bài viết
        </span>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="astra-card p-8 text-center text-xs text-[#A6A0BF] flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-[#6457E8]" />
          <span>Đang đồng bộ nhật ký từ MongoDB Atlas...</span>
        </div>
      )}

      {/* Journal Entries List or Empty State */}
      {!isLoading && filteredEntries.length === 0 ? (
        <div className="astra-card p-12 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-[#6457E8]/15 border border-[#6457E8]/30 flex items-center justify-center mx-auto text-[#6457E8]">
            <BookOpen className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#F7F5FF]">Chưa có bài nhật ký nào</h3>
            <p className="text-xs text-[#A6A0BF] max-w-sm mx-auto">
              {searchTerm
                ? "Không tìm thấy bài viết nào khớp với từ khóa tìm kiếm của bạn."
                : "Không gian nhật ký của bạn đang trống. Hãy bắt đầu ghi lại những suy nghĩ, cảm xúc và quan sát tâm trí đầu tiên của bạn hôm nay."}
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenNew}
            className="gradient-btn-primary px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-md"
          >
            <Plus className="w-4 h-4" />
            <span>Bắt đầu viết bài đầu tiên</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredEntries.map((entry) => (
            <div
              key={entry.id}
              className="astra-card p-5 space-y-3 flex flex-col justify-between hover:border-[#6457E8]/50 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="text-[#FFCB24] font-semibold">{entry.moodScore}★</span>
                    <span className="px-2 py-0.5 rounded-md bg-[#6457E8]/20 text-[#6457E8] font-medium border border-[#6457E8]/30">
                      {entry.moodTag}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[#716A8E]">
                    <Calendar className="w-3 h-3" />
                    <span>{formatDateVi(entry.createdAt)}</span>
                  </div>
                </div>

                <h3 className="text-sm font-bold text-[#F7F5FF] leading-snug line-clamp-1">
                  {entry.title}
                </h3>
                <p className="text-xs text-[#A6A0BF] line-clamp-3 leading-relaxed whitespace-pre-line">
                  {entry.content}
                </p>
              </div>

              <div className="space-y-3 pt-2 border-t border-[#302848]/60">
                <div className="flex flex-wrap items-center gap-1.5">
                  {entry.tags.map((t, idx) => (
                    <span
                      key={idx}
                      className="text-[10px] px-2 py-0.5 rounded bg-[#211B38] text-[#716A8E] border border-[#302848]"
                    >
                      #{t}
                    </span>
                  ))}
                  {entry.isPrivate && (
                    <span className="text-[10px] text-[#716A8E] flex items-center gap-1 ml-auto">
                      <Lock className="w-3 h-3 text-[#FFCB24]" /> Riêng tư
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleEdit(entry)}
                    className="p-1.5 rounded-lg text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#211B38] transition-colors"
                    title="Chỉnh sửa"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(entry.id)}
                    className="p-1.5 rounded-lg text-[#FF4D8D]/70 hover:text-[#FF4D8D] hover:bg-[#FF4D8D]/15 transition-colors"
                    title="Xóa bài"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
