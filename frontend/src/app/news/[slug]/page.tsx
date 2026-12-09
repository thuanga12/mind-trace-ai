"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Bookmark,
  Share2,
  Calendar,
  User as UserIcon,
  Check,
  Loader2,
  Newspaper,
} from "lucide-react";
import { fetchWithAuth, resolveApiUrl } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthContext";
import { formatDateVi } from "@/lib/utils";

interface ArticleDetail {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  cover_image_url?: string | null;
  category?: { id: string; name: string; slug: string } | null;
  author_name: string;
  published_at?: string | null;
  is_bookmarked?: boolean;
  related?: Array<{
    id: string;
    title: string;
    slug: string;
    excerpt: string;
    cover_image_url?: string | null;
    published_at?: string | null;
  }>;
}

export default function NewsDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "";
  const { isAuthenticated } = useAuth();
  const [article, setArticle] = useState<ArticleDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!slug) return;
    setIsLoading(true);
    const url = `/api/v1/news/${slug}`;
    const req = isAuthenticated ? fetchWithAuth(url) : fetch(resolveApiUrl(url));
    req
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setArticle(data))
      .finally(() => setIsLoading(false));
  }, [slug, isAuthenticated]);

  const handleBookmark = async () => {
    if (!article || !isAuthenticated) return;
    const res = await fetchWithAuth(`/api/v1/news/${article.id}/bookmark`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setArticle((prev) => (prev ? { ...prev, is_bookmarked: data.is_bookmarked } : prev));
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 flex flex-col items-center gap-3 text-sm text-[#5E6A65]">
        <Loader2 className="w-6 h-6 animate-spin text-[#2D6A5B]" />
        <span>Đang tải bài viết...</span>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <Newspaper className="w-12 h-12 mx-auto text-[#7A847D]" />
        <h1 className="text-xl font-bold">Không tìm thấy bài viết</h1>
        <Link href="/news" className="inline-flex items-center gap-2 text-sm text-[#2D6A5B] font-medium hover:underline">
          <ArrowLeft className="w-4 h-4" /> Quay lại trang Tin tức
        </Link>
      </div>
    );
  }

  return (
    <article className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <Link
        href="/news"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5E6A65] hover:text-[#2D6A5B]"
      >
        <ArrowLeft className="w-4 h-4" /> Quay lại danh sách Tin tức
      </Link>

      <header className="space-y-4">
        {article.category && (
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[#E6F4EE] dark:bg-[#6457E8]/20 text-[#28594F] dark:text-[#7EC4B2]">
            {article.category.name}
          </span>
        )}
        <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight">
          {article.title}
        </h1>
        {article.excerpt && (
          <p className="text-base text-[#5E6A65] dark:text-[#A6A0BF] leading-relaxed">
            {article.excerpt}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DCE7E1] dark:border-[#302848]">
          <div className="flex items-center gap-4 text-xs text-[#6D756F] dark:text-[#A6A0BF]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <UserIcon className="w-3.5 h-3.5" /> {article.author_name}
            </span>
            {article.published_at && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> {formatDateVi(article.published_at)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated && (
              <button
                onClick={handleBookmark}
                className={`px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                  article.is_bookmarked
                    ? "bg-amber-500 text-white border-amber-500"
                    : "border-[#DCE7E1] dark:border-[#302848] hover:border-amber-500"
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" fill={article.is_bookmarked ? "currentColor" : "none"} />
                <span>{article.is_bookmarked ? "Đã lưu" : "Lưu bài"}</span>
              </button>
            )}
            <button
              onClick={handleShare}
              className="px-3 py-1.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] text-xs font-medium inline-flex items-center gap-1.5 hover:border-[#2D6A5B]"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copied ? "Đã sao chép liên kết" : "Chia sẻ"}</span>
            </button>
          </div>
        </div>
      </header>

      {article.cover_image_url && (
        <div className="rounded-2xl overflow-hidden border border-[#DCE7E1] dark:border-[#302848]">
          <img src={article.cover_image_url} alt={article.title} className="w-full max-h-[460px] object-cover" />
        </div>
      )}

      {/* Server-sanitized HTML editorial body */}
      <div
        className="prose prose-sm sm:prose-base dark:prose-invert max-w-none rounded-2xl border border-[#DCE7E1] dark:border-[#302848] bg-white dark:bg-[#171329] p-6 sm:p-8 leading-relaxed"
        dangerouslySetInnerHTML={{ __html: article.content }}
      />

      {article.related && article.related.length > 0 && (
        <section className="pt-6 space-y-4">
          <h2 className="text-lg font-bold">Bài viết liên quan</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {article.related.map((rel) => (
              <Link
                key={rel.id}
                href={`/news/${rel.slug}`}
                className="p-4 rounded-2xl border border-[#DCE7E1] dark:border-[#302848] bg-white dark:bg-[#171329] hover:border-[#2D6A5B] transition-colors space-y-1.5"
              >
                <h3 className="font-semibold text-sm line-clamp-2">{rel.title}</h3>
                <p className="text-xs text-[#6D756F] dark:text-[#A6A0BF] line-clamp-2">{rel.excerpt}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
