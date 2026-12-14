"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Save,
  Eye,
  Upload,
  Loader2,
  Bold,
  Italic,
  Heading2,
  List,
  Quote,
  Link2,
  ArrowLeft,
} from "lucide-react";
import Link from "next/link";
import { fetchWithAuth, resolveApiUrl } from "@/lib/api";

interface Category {
  id: string;
  name: string;
  slug: string;
}

interface ArticleEditorFormProps {
  articleId?: string;
}

export function ArticleEditorForm({ articleId }: ArticleEditorFormProps) {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("<p></p>");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [authorName, setAuthorName] = useState("Ban Biên Tập Mind Trace AI");
  const [statusVal, setStatusVal] = useState<"DRAFT" | "SCHEDULED" | "PUBLISHED">("DRAFT");
  const [publishedAt, setPublishedAt] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [previewMode, setPreviewMode] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch(resolveApiUrl("/api/v1/news/categories"))
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setCategories(data);
          if (!articleId && data[0]?.id) setCategoryId(data[0].id);
        }
      })
      .catch(() => {});

    if (articleId) {
      fetchWithAuth(`/api/v1/admin/articles/${articleId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((art) => {
          if (!art) return;
          setTitle(art.title || "");
          setSlug(art.slug || "");
          setExcerpt(art.excerpt || "");
          setContent(art.content || "");
          setCoverImageUrl(art.cover_image_url || "");
          setCategoryId(art.category_id || "");
          setAuthorName(art.author_name || "Ban Biên Tập Mind Trace AI");
          setStatusVal(art.status || "DRAFT");
          setPublishedAt(art.published_at ? art.published_at.slice(0, 16) : "");
          setSeoTitle(art.seo_title || "");
          setMetaDescription(art.meta_description || "");
        });
    }
  }, [articleId]);

  const insertTag = (before: string, after: string) => {
    setContent((prev) => `${prev}\n${before}Nội dung${after}`);
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    setErrorMsg(null);
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("mindtrace_token") : null;
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(resolveApiUrl("/api/v1/admin/articles/upload-cover"), {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Tải ảnh bìa thất bại.");
      }
      const data = await res.json();
      setCoverImageUrl(data.url);
    } catch (err: any) {
      setErrorMsg(err.message || "Lỗi tải ảnh bìa.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const body: any = {
        title,
        slug: slug || undefined,
        excerpt,
        content,
        cover_image_url: coverImageUrl || null,
        category_id: categoryId || null,
        author_name: authorName,
        status: statusVal,
        published_at: publishedAt ? new Date(publishedAt).toISOString() : null,
        seo_title: seoTitle || null,
        meta_description: metaDescription || null,
      };
      const url = articleId ? `/api/v1/admin/articles/${articleId}` : "/api/v1/admin/articles";
      const res = await fetchWithAuth(url, {
        method: articleId ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Không thể lưu bài viết.");
      }
      router.push("/admin/articles");
    } catch (err: any) {
      setErrorMsg(err.message || "Lỗi khi lưu bài viết.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link href="/admin/articles" className="text-xs text-[#A6A0BF] hover:text-white inline-flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại danh sách bài viết
          </Link>
          <h1 className="text-2xl font-bold text-white">
            {articleId ? "Chỉnh sửa bài viết" : "Tạo bài viết Tin tức mới"}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewMode((v) => !v)}
            className="px-3.5 py-2 rounded-xl border border-[#302848] text-xs font-medium text-[#F7F5FF] inline-flex items-center gap-1.5 hover:border-[#6457E8]"
          >
            <Eye className="w-4 h-4" /> {previewMode ? "Quay lại soạn thảo" : "Xem trước"}
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-4 py-2 rounded-xl bg-[#2D6A5B] hover:bg-[#235347] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Lưu bài viết</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs">
          {errorMsg}
        </div>
      )}

      {previewMode ? (
        <div className="rounded-2xl border border-[#302848] bg-[#171329] p-6 space-y-4">
          <h2 className="text-2xl font-bold text-white">{title || "(Chưa có tiêu đề)"}</h2>
          <p className="text-sm text-[#A6A0BF]">{excerpt}</p>
          {coverImageUrl && <img src={coverImageUrl} alt="cover" className="w-full max-h-80 object-cover rounded-xl" />}
          <div className="prose prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: content }} />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-2xl border border-[#302848] bg-[#171329] p-5 space-y-4">
              <div>
                <label className="text-xs font-medium text-[#A6A0BF] block mb-1.5">Tiêu đề bài viết *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090813] border border-[#302848] text-sm text-white"
                  placeholder="Ví dụ: 5 cách nhận diện căng thẳng sớm..."
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#A6A0BF] block mb-1.5">Tóm tắt ngắn (Excerpt)</label>
                <textarea
                  rows={2}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090813] border border-[#302848] text-sm text-white"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-[#A6A0BF]">Nội dung bài viết (HTML an toàn)</label>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => insertTag("<h2>", "</h2>")} className="p-1.5 rounded bg-[#211B38] text-[#F7F5FF]" title="Tiêu đề H2"><Heading2 className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => insertTag("<strong>", "</strong>")} className="p-1.5 rounded bg-[#211B38] text-[#F7F5FF]" title="In đậm"><Bold className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => insertTag("<em>", "</em>")} className="p-1.5 rounded bg-[#211B38] text-[#F7F5FF]" title="In nghiêng"><Italic className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => insertTag("<ul><li>", "</li></ul>")} className="p-1.5 rounded bg-[#211B38] text-[#F7F5FF]" title="Danh sách"><List className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => insertTag("<blockquote>", "</blockquote>")} className="p-1.5 rounded bg-[#211B38] text-[#F7F5FF]" title="Trích dẫn"><Quote className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => insertTag('<a href="https://">', "</a>")} className="p-1.5 rounded bg-[#211B38] text-[#F7F5FF]" title="Liên kết"><Link2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
                <textarea
                  rows={14}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090813] border border-[#302848] text-sm font-mono text-white"
                />
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-[#302848] bg-[#171329] p-5 space-y-4">
              <div>
                <label className="text-xs font-medium text-[#A6A0BF] block mb-1.5">Trạng thái</label>
                <select
                  value={statusVal}
                  onChange={(e) => setStatusVal(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#090813] border border-[#302848] text-sm text-white"
                >
                  <option value="DRAFT">Nháp (DRAFT)</option>
                  <option value="PUBLISHED">Xuất bản ngay (PUBLISHED)</option>
                  <option value="SCHEDULED">Lên lịch xuất bản (SCHEDULED)</option>
                </select>
              </div>

              {statusVal === "SCHEDULED" && (
                <div>
                  <label className="text-xs font-medium text-[#A6A0BF] block mb-1.5">Thời gian xuất bản *</label>
                  <input
                    type="datetime-local"
                    required
                    value={publishedAt}
                    onChange={(e) => setPublishedAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#090813] border border-[#302848] text-xs text-white"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-[#A6A0BF] block mb-1.5">Danh mục</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#090813] border border-[#302848] text-sm text-white"
                >
                  <option value="">-- Chọn danh mục --</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-[#A6A0BF] block mb-1.5">Ảnh bìa (Cloudinary)</label>
                <div className="space-y-2">
                  <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-dashed border-[#6457E8]/60 text-xs text-[#49C8DC] cursor-pointer hover:bg-[#211B38]">
                    {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    <span>{isUploading ? "Đang tải lên..." : "Tải ảnh bìa (≤ 5MB)"}</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleUploadCover} className="hidden" />
                  </label>
                  <input
                    value={coverImageUrl}
                    onChange={(e) => setCoverImageUrl(e.target.value)}
                    placeholder="Hoặc dán URL ảnh https://..."
                    className="w-full px-3 py-2 rounded-xl bg-[#090813] border border-[#302848] text-xs text-white"
                  />
                  {coverImageUrl && <img src={coverImageUrl} alt="cover preview" className="w-full h-32 object-cover rounded-xl" />}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-[#A6A0BF] block mb-1.5">Tác giả</label>
                <input
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#090813] border border-[#302848] text-xs text-white"
                />
              </div>

              <div className="pt-3 border-t border-[#302848] space-y-2.5">
                <p className="text-xs font-semibold text-[#49C8DC]">Tối ưu SEO</p>
                <input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="Slug URL (tự tạo nếu để trống)"
                  className="w-full px-3 py-2 rounded-xl bg-[#090813] border border-[#302848] text-xs text-white"
                />
                <input
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder="SEO Title"
                  className="w-full px-3 py-2 rounded-xl bg-[#090813] border border-[#302848] text-xs text-white"
                />
                <textarea
                  rows={2}
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  placeholder="Meta Description (≤ 160 ký tự)"
                  className="w-full px-3 py-2 rounded-xl bg-[#090813] border border-[#302848] text-xs text-white"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
