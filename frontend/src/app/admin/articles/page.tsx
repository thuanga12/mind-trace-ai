"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Search, Pencil, Trash2, ExternalLink, Loader2, Tag, Newspaper } from "lucide-react";
import { fetchWithAuth } from "@/lib/api";
import { formatDateVi } from "@/lib/utils";

interface ArticleRow {
  id: string;
  title: string;
  slug: string;
  status: string;
  effective_status: string;
  category?: { id: string; name: string } | null;
  author_name: string;
  published_at?: string | null;
  updated_at?: string | null;
}

interface Category {
  id: string;
  name: string;
  slug: string;
}

export default function AdminArticlesPage() {
  const [items, setItems] = useState<ArticleRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (q.trim()) params.set("q", q.trim());
      const res = await fetchWithAuth(`/api/v1/admin/articles?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setCategories(data.categories || []);
      }
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, q]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSoftDelete = async (id: string) => {
    if (!confirm("Chuyển bài viết này vào thùng rác (xóa mềm)?")) return;
    const res = await fetchWithAuth(`/api/v1/admin/articles/${id}`, { method: "DELETE" });
    if (res.ok) void load();
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await fetchWithAuth("/api/v1/admin/articles/categories", {
      method: "POST",
      body: JSON.stringify({ name: newCatName.trim() }),
    });
    if (res.ok) {
      setNewCatName("");
      void load();
    }
  };

  const badgeStyle = (st: string) => {
    if (st === "PUBLISHED") return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
    if (st === "SCHEDULED") return "bg-amber-500/20 text-amber-300 border-amber-500/40";
    return "bg-slate-500/20 text-slate-300 border-slate-500/40";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Newspaper className="w-6 h-6 text-[#49C8DC]" />
            Quản lý bài viết &amp; Tin tức
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Biên tập nội dung chính thức (tách biệt hoàn toàn với Cộng đồng người dùng).
          </p>
        </div>
        <Link
          href="/admin/articles/new"
          className="px-4 py-2.5 rounded-xl bg-[#2D6A5B] hover:bg-[#235347] text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Tạo bài viết mới
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#716A8E]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tiêu đề..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs text-white"
          />
        </div>
        {["", "PUBLISHED", "SCHEDULED", "DRAFT"].map((st) => (
          <button
            key={st || "ALL"}
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-2 rounded-xl text-xs font-medium border ${
              statusFilter === st
                ? "bg-[#6457E8] text-white border-[#6457E8]"
                : "bg-[#171329] text-[#A6A0BF] border-[#302848]"
            }`}
          >
            {st || "Tất cả"}
          </button>
        ))}
      </div>

      {/* Articles Table */}
      <div className="rounded-2xl border border-[#302848] bg-[#171329] overflow-x-auto">
        {isLoading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#49C8DC]" />
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#A6A0BF]">Chưa có bài viết nào.</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#302848] text-[#716A8E] uppercase text-[10px]">
              <tr>
                <th className="py-3 px-4">Tiêu đề</th>
                <th className="py-3 px-4">Danh mục</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4">Tác giả</th>
                <th className="py-3 px-4">Cập nhật</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#302848]/60">
              {items.map((art) => (
                <tr key={art.id} className="hover:bg-[#211B38]/40">
                  <td className="py-3 px-4 font-semibold text-white max-w-xs truncate">{art.title}</td>
                  <td className="py-3 px-4 text-[#A6A0BF]">{art.category?.name || "—"}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badgeStyle(art.status)}`}>
                      {art.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-[#A6A0BF]">{art.author_name}</td>
                  <td className="py-3 px-4 text-[#A6A0BF]">{art.updated_at ? formatDateVi(art.updated_at) : "—"}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {art.effective_status === "PUBLISHED" && (
                        <Link
                          href={`/news/${art.slug}`}
                          target="_blank"
                          className="p-1.5 rounded-lg bg-[#211B38] text-[#49C8DC] hover:bg-[#302848]"
                          title="Xem công khai"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      )}
                      <Link
                        href={`/admin/articles/${art.id}/edit`}
                        className="p-1.5 rounded-lg bg-[#211B38] text-white hover:bg-[#302848]"
                        title="Chỉnh sửa"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Link>
                      <button
                        onClick={() => handleSoftDelete(art.id)}
                        className="p-1.5 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
                        title="Xóa mềm"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Category Quick Manager */}
      <div className="rounded-2xl border border-[#302848] bg-[#171329] p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <Tag className="w-4 h-4 text-[#FFCB24]" /> Danh mục bài viết ({categories.length})
        </h2>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <span key={c.id} className="px-3 py-1 rounded-full text-xs bg-[#211B38] border border-[#302848] text-[#F7F5FF]">
              {c.name}
            </span>
          ))}
        </div>
        <form onSubmit={handleAddCategory} className="flex items-center gap-2 max-w-sm pt-1">
          <input
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="Thêm danh mục mới..."
            className="flex-1 px-3 py-2 rounded-xl bg-[#090813] border border-[#302848] text-xs text-white"
          />
          <button type="submit" className="px-3.5 py-2 rounded-xl bg-[#6457E8] text-white text-xs font-semibold">
            Thêm
          </button>
        </form>
      </div>
    </div>
  );
}
