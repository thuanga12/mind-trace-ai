"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Newspaper,
  Search,
  Bookmark,
  Calendar,
  User as UserIcon,
  ArrowRight,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { fetchWithAuth, resolveApiUrl } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthContext";
import { formatDateVi } from "@/lib/utils";

interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
}

interface ArticleSummary {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  cover_image_url?: string | null;
  category?: Category | null;
  author_name: string;
  published_at?: string | null;
  created_at?: string | null;
  is_bookmarked?: boolean;
}

export default function NewsListPage() {
  const { isAuthenticated } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [searchText, setSearchText] = useState("");
  const [queryText, setQueryText] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch(resolveApiUrl("/api/v1/news/categories"))
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => Array.isArray(data) && setCategories(data))
      .catch(() => {});
  }, []);

  const loadArticles = useCallback(async () => {
    setIsLoading(true);
    try {
      if (showSavedOnly && isAuthenticated) {
        const res = await fetchWithAuth("/api/v1/news/bookmarks/me");
        if (res.ok) {
          const data = await res.json();
          setArticles(data.items || []);
          setTotalPages(1);
        }
        return;
      }
      const params = new URLSearchParams({ page: String(page), limit: "9" });
      if (selectedCategory) params.set("category_slug", selectedCategory);
      if (queryText.trim()) params.set("q", queryText.trim());
      const url = `/api/v1/news?${params.toString()}`;
      const res = isAuthenticated ? await fetchWithAuth(url) : await fetch(resolveApiUrl(url));
      if (res.ok) {
        const data = await res.json();
        setArticles(data.items || []);
        setTotalPages(Math.max(1, data.total_pages || 1));
      }
    } finally {
      setIsLoading(false);
    }
  }, [page, selectedCategory, queryText, showSavedOnly, isAuthenticated]);

  useEffect(() => {
    void loadArticles();
  }, [loadArticles]);

  const handleToggleBookmark = async (e: React.MouseEvent, articleId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) return;
    const res = await fetchWithAuth(`/api/v1/news/${articleId}/bookmark`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setArticles((prev) =>
        prev.map((a) => (a.id === articleId ? { ...a, is_bookmarked: data.is_bookmarked } : a))
      );
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-[#DCE7E1] dark:border-[#302848] bg-[#FBF9F4] dark:bg-[#171329] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E6F4EE] dark:bg-[#6457E8]/20 text-[#28594F] dark:text-[#7EC4B2] text-xs font-semibold">
            <Newspaper className="w-3.5 h-3.5" />
            <span>Tin tức &amp; Biên tập Mind Trace AI</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Góc Kiến Thức &amp; Tin Tức
          </h1>
          <p className="text-sm text-[#5E6A65] dark:text-[#A6A0BF] max-w-2xl">
            Bài viết chọn lọc về sức khỏe tinh thần, lối sống cân bằng, cảm xúc, Tarot chiêm nghiệm và Thần số học.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQueryText(searchText);
          }}
          className="flex items-center gap-2 w-full md:w-80"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6D756F]" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm bài viết..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-white dark:bg-[#090813] text-sm focus:outline-none focus:border-[#2D6A5B]"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-[#2D6A5B] hover:bg-[#235347] text-white text-sm font-medium shrink-0"
          >
            Tìm
          </button>
        </form>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => {
            setShowSavedOnly(false);
            setSelectedCategory("");
            setPage(1);
          }}
          className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
            !showSavedOnly && !selectedCategory
              ? "bg-[#2D6A5B] text-white border-[#2D6A5B]"
              : "bg-white dark:bg-[#171329] border-[#DCE7E1] dark:border-[#302848] hover:border-[#2D6A5B]"
          }`}
        >
          Tất cả
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => {
              setShowSavedOnly(false);
              setSelectedCategory(cat.slug);
              setPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              !showSavedOnly && selectedCategory === cat.slug
                ? "bg-[#2D6A5B] text-white border-[#2D6A5B]"
                : "bg-white dark:bg-[#171329] border-[#DCE7E1] dark:border-[#302848] hover:border-[#2D6A5B]"
            }`}
          >
            {cat.name}
          </button>
        ))}
        {isAuthenticated && (
          <button
            onClick={() => {
              setShowSavedOnly((v) => !v);
              setPage(1);
            }}
            className={`ml-auto px-3.5 py-1.5 rounded-full text-xs font-medium border inline-flex items-center gap-1.5 transition-colors ${
              showSavedOnly
                ? "bg-amber-500 text-white border-amber-500"
                : "bg-white dark:bg-[#171329] border-[#DCE7E1] dark:border-[#302848] hover:border-amber-500"
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Đã lưu</span>
          </button>
        )}
      </div>

      {/* Articles Grid */}
      {isLoading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-[#5E6A65]">
          <Loader2 className="w-6 h-6 animate-spin text-[#2D6A5B]" />
          <span>Đang tải danh sách bài viết...</span>
        </div>
      ) : articles.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE7E1] dark:border-[#302848] bg-white dark:bg-[#171329] p-12 text-center space-y-2">
          <Newspaper className="w-10 h-10 mx-auto text-[#7A847D]" />
          <p className="font-semibold">Chưa có bài viết phù hợp</p>
          <p className="text-xs text-[#6D756F]">Hãy thử chọn danh mục khác hoặc quay lại sau nhé.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {articles.map((art) => (
            <Link
              key={art.id}
              href={`/news/${art.slug}`}
              className="group rounded-2xl border border-[#DCE7E1] dark:border-[#302848] bg-white dark:bg-[#171329] overflow-hidden flex flex-col hover:shadow-md transition-all"
            >
              <div className="aspect-[16/9] bg-[#E6F4EE] dark:bg-[#211B38] relative overflow-hidden">
                {art.cover_image_url ? (
                  <img
                    src={art.cover_image_url}
                    alt={art.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#548E84]">
                    <Newspaper className="w-10 h-10 opacity-50" />
                  </div>
                )}
                {art.category && (
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/90 dark:bg-[#090813]/85 text-[#28594F] dark:text-[#7EC4B2]">
                    {art.category.name}
                  </span>
                )}
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={(e) => handleToggleBookmark(e, art.id)}
                    aria-label="Lưu bài viết"
                    className={`absolute top-3 right-3 p-2 rounded-full backdrop-blur-sm transition-colors ${
                      art.is_bookmarked
                        ? "bg-amber-500 text-white"
                        : "bg-white/85 dark:bg-[#090813]/80 text-[#5E6A65] hover:text-amber-500"
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" fill={art.is_bookmarked ? "currentColor" : "none"} />
                  </button>
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <h2 className="font-bold text-base leading-snug line-clamp-2 group-hover:text-[#2D6A5B] dark:group-hover:text-[#7EC4B2]">
                    {art.title}
                  </h2>
                  <p className="text-xs text-[#5E6A65] dark:text-[#A6A0BF] line-clamp-3 leading-relaxed">
                    {art.excerpt}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#DCE7E1]/70 dark:border-[#302848] flex items-center justify-between text-[11px] text-[#6D756F] dark:text-[#8E86A8]">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="inline-flex items-center gap-1 truncate">
                      <UserIcon className="w-3 h-3 shrink-0" />
                      <span className="truncate">{art.author_name}</span>
                    </span>
                    {art.published_at && (
                      <span className="inline-flex items-center gap-1 shrink-0">
                        <Calendar className="w-3 h-3" />
                        {formatDateVi(art.published_at)}
                      </span>
                    )}
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[#2D6A5B] group-hover:translate-x-0.5 transition-transform" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Pagination */}
      {!showSavedOnly && totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-4">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] text-xs disabled:opacity-40 inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" /> Trước
          </button>
          <span className="text-xs font-medium">
            Trang {page} / {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3 py-1.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] text-xs disabled:opacity-40 inline-flex items-center gap-1"
          >
            Sau <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
