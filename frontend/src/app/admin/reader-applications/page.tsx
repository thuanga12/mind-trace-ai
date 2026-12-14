"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, XCircle, AlertTriangle, FileText, Loader2, UserCheck, ExternalLink } from "lucide-react";
import { fetchWithAuth } from "@/lib/api";
import { formatDateVi } from "@/lib/utils";

interface AdminReaderApp {
  id: string;
  applicant_email?: string | null;
  provider_type: string;
  display_name: string;
  bio: string;
  specializations: string[];
  experience_years: number;
  hourly_rate: string;
  session_duration_minutes: number;
  status: string;
  review_notes?: string | null;
  submitted_at?: string | null;
  documents: Array<{ id: string; file_name: string; signed_url_endpoint: string }>;
  review_logs: Array<{ id: string; from_status: string; to_status: string; note?: string | null; created_at?: string | null }>;
}

export default function AdminReaderApplicationsPage() {
  const [items, setItems] = useState<AdminReaderApp[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [selected, setSelected] = useState<AdminReaderApp | null>(null);
  const [note, setNote] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isActing, setIsActing] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      const res = await fetchWithAuth(`/api/v1/admin/reader-applications?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setCounts(data.counts || {});
      }
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReview = async (appId: string, action: "APPROVE" | "REJECT" | "REQUEST_CHANGES") => {
    if ((action === "REJECT" || action === "REQUEST_CHANGES") && !note.trim()) {
      alert("Vui lòng nhập lý do từ chối hoặc nội dung yêu cầu bổ sung.");
      return;
    }
    setIsActing(true);
    try {
      const res = await fetchWithAuth(`/api/v1/admin/reader-applications/${appId}/review`, {
        method: "POST",
        body: JSON.stringify({ action, note: note.trim() || undefined }),
      });
      if (res.ok) {
        setNote("");
        setSelected(null);
        await load();
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || "Không thể xử lý hồ sơ.");
      }
    } finally {
      setIsActing(false);
    }
  };

  const openProtectedDoc = async (docId: string) => {
    const res = await fetchWithAuth(`/api/v1/reader-applications/documents/${docId}/url`);
    if (res.ok) {
      const data = await res.json();
      if (data.signed_url) window.open(data.signed_url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <UserCheck className="w-6 h-6 text-[#FFCB24]" />
          Đơn đăng ký Reader (Tarot &amp; Thần số học)
        </h1>
        <p className="text-xs text-[#A6A0BF] mt-1">
          Xét duyệt hồ sơ ứng viên. Khi phê duyệt, tài khoản được cấp quyền PROFESSIONAL và giữ nguyên dữ liệu USER cũ.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { k: "PENDING", label: "Chờ duyệt" },
          { k: "NEEDS_CHANGES", label: "Cần bổ sung" },
          { k: "APPROVED", label: "Đã duyệt" },
          { k: "REJECTED", label: "Từ chối" },
          { k: "", label: "Tất cả" },
        ].map((tab) => (
          <button
            key={tab.k || "ALL"}
            onClick={() => setStatusFilter(tab.k)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
              statusFilter === tab.k
                ? "bg-[#6457E8] text-white border-[#6457E8]"
                : "bg-[#171329] text-[#A6A0BF] border-[#302848]"
            }`}
          >
            {tab.label} {tab.k && counts[tab.k] !== undefined ? `(${counts[tab.k]})` : ""}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#49C8DC]" /></div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-[#302848] bg-[#171329] p-10 text-center text-xs text-[#A6A0BF]">
          Không có hồ sơ nào trong trạng thái này.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {items.map((app) => (
            <div key={app.id} className="rounded-2xl border border-[#302848] bg-[#171329] p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-white">{app.display_name}</h3>
                  <p className="text-xs text-[#A6A0BF]">{app.applicant_email} • {app.provider_type} • {app.experience_years} năm</p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#211B38] text-[#49C8DC] border border-[#302848]">
                  {app.status}
                </span>
              </div>
              <p className="text-xs text-[#D1CBE6] line-clamp-3 leading-relaxed">{app.bio}</p>
              <div className="text-[11px] text-[#A6A0BF]">
                Giá: <strong>{app.hourly_rate}</strong> ({app.session_duration_minutes} phút)
              </div>

              {app.documents.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {app.documents.map((doc) => (
                    <button
                      key={doc.id}
                      onClick={() => void openProtectedDoc(doc.id)}
                      className="px-2.5 py-1 rounded-lg bg-[#211B38] text-[#49C8DC] text-[11px] inline-flex items-center gap-1 hover:bg-[#302848]"
                    >
                      <FileText className="w-3 h-3" /> {doc.file_name} <ExternalLink className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}

              {selected?.id === app.id ? (
                <div className="pt-3 border-t border-[#302848] space-y-2.5">
                  <textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ghi chú xét duyệt / lý do từ chối / yêu cầu bổ sung..."
                    className="w-full px-3 py-2 rounded-xl bg-[#090813] border border-[#302848] text-xs text-white"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button disabled={isActing} onClick={() => void handleReview(app.id, "APPROVE")} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Phê duyệt
                    </button>
                    <button disabled={isActing} onClick={() => void handleReview(app.id, "REQUEST_CHANGES")} className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> Yêu cầu bổ sung
                    </button>
                    <button disabled={isActing} onClick={() => void handleReview(app.id, "REJECT")} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> Từ chối
                    </button>
                    <button onClick={() => setSelected(null)} className="ml-auto text-xs text-[#A6A0BF]">Đóng</button>
                  </div>
                </div>
              ) : (
                <div className="pt-2 border-t border-[#302848] flex items-center justify-between">
                  <span className="text-[10px] text-[#716A8E]">
                    {app.submitted_at ? `Nộp lúc: ${formatDateVi(app.submitted_at)}` : ""}
                  </span>
                  <button
                    onClick={() => setSelected(app)}
                    className="px-3 py-1.5 rounded-xl bg-[#6457E8] text-white text-xs font-semibold"
                  >
                    Xét duyệt hồ sơ
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
