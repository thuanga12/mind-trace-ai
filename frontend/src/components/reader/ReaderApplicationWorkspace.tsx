"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Send,
  Save,
  Upload,
  FileCheck2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Loader2,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { fetchWithAuth, resolveApiUrl } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthContext";
import { formatDateVi } from "@/lib/utils";

interface ReaderAppDoc {
  id: string;
  file_name: string;
  file_size: number;
  document_type: string;
  created_at?: string | null;
}

interface ReviewLog {
  id: string;
  actor_role: string;
  from_status: string;
  to_status: string;
  note?: string | null;
  created_at?: string | null;
}

interface ReaderApplication {
  id: string;
  provider_type: "TAROT_READER" | "NUMEROLOGY_READER" | "BOTH";
  display_name: string;
  avatar_url?: string | null;
  bio: string;
  specializations: string[];
  experience_years: number;
  skills: string[];
  services: string[];
  hourly_rate: string;
  session_duration_minutes: number;
  available_slots: string[];
  status: "DRAFT" | "PENDING" | "NEEDS_CHANGES" | "APPROVED" | "REJECTED";
  review_notes?: string | null;
  documents: ReaderAppDoc[];
  review_logs: ReviewLog[];
}

export function ReaderApplicationWorkspace({ mode = "form" }: { mode?: "landing" | "form" | "status" }) {
  const { user, refreshUser } = useAuth();
  const [app, setApp] = useState<ReaderApplication | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [providerType, setProviderType] = useState<"TAROT_READER" | "NUMEROLOGY_READER" | "BOTH">("BOTH");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [specializationsText, setSpecializationsText] = useState("");
  const [experienceYears, setExperienceYears] = useState(1);
  const [skillsText, setSkillsText] = useState("");
  const [servicesText, setServicesText] = useState("");
  const [hourlyRate, setHourlyRate] = useState("300.000 đ / phiên");
  const [duration, setDuration] = useState(45);
  const [slotsText, setSlotsText] = useState("Thứ Bảy: 20:00 - 20:45 (GMT+7)\nChủ Nhật: 09:30 - 10:15 (GMT+7)");

  const loadMyApp = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetchWithAuth("/api/v1/reader-applications/me");
      if (res.ok) {
        const data = await res.json();
        const latest: ReaderApplication | null = data.application || null;
        setApp(latest);
        if (latest) {
          setProviderType(latest.provider_type);
          setDisplayName(latest.display_name || "");
          setBio(latest.bio || "");
          setSpecializationsText((latest.specializations || []).join(", "));
          setExperienceYears(latest.experience_years || 0);
          setSkillsText((latest.skills || []).join(", "));
          setServicesText((latest.services || []).join(", "));
          setHourlyRate(latest.hourly_rate || "300.000 đ / phiên");
          setDuration(latest.session_duration_minutes || 45);
          if ((latest.available_slots || []).length > 0) {
            setSlotsText(latest.available_slots.join("\n"));
          }
        } else if (user?.fullName) {
          setDisplayName(user.fullName);
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, [user?.fullName]);

  useEffect(() => {
    void loadMyApp();
  }, [loadMyApp]);

  const buildPayload = () => ({
    provider_type: providerType,
    display_name: displayName.trim(),
    avatar_url: user?.avatarUrl || null,
    bio: bio.trim(),
    specializations: specializationsText.split(",").map((s) => s.trim()).filter(Boolean),
    experience_years: Number(experienceYears) || 0,
    skills: skillsText.split(",").map((s) => s.trim()).filter(Boolean),
    services: servicesText.split(",").map((s) => s.trim()).filter(Boolean),
    hourly_rate: hourlyRate.trim(),
    session_duration_minutes: Number(duration) || 45,
    available_slots: slotsText.split("\n").map((s) => s.trim()).filter(Boolean),
  });

  const handleSaveDraft = async (): Promise<ReaderApplication | null> => {
    setIsSaving(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const isEdit = app && ["DRAFT", "NEEDS_CHANGES", "REJECTED"].includes(app.status);
      const url = isEdit ? `/api/v1/reader-applications/${app.id}` : "/api/v1/reader-applications";
      const res = await fetchWithAuth(url, {
        method: isEdit ? "PUT" : "POST",
        body: JSON.stringify(buildPayload()),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Không thể lưu bản nháp hồ sơ.");
      }
      const saved: ReaderApplication = await res.json();
      setApp(saved);
      setMessage("Đã lưu bản nháp hồ sơ Reader.");
      return saved;
    } catch (err: any) {
      setErrorMsg(err.message || "Lỗi lưu bản nháp.");
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const saved = await handleSaveDraft();
      if (!saved) return;
      const res = await fetchWithAuth(`/api/v1/reader-applications/${saved.id}/submit`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Không thể nộp hồ sơ.");
      }
      const submitted: ReaderApplication = await res.json();
      setApp(submitted);
      setMessage("Đã nộp hồ sơ đăng ký Reader! Quản trị viên sẽ xem xét và phản hồi sớm.");
    } catch (err: any) {
      setErrorMsg(err.message || "Lỗi nộp hồ sơ.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingDoc(true);
    setErrorMsg(null);
    try {
      let targetApp = app;
      if (!targetApp) {
        targetApp = await handleSaveDraft();
      }
      if (!targetApp) return;
      const token = typeof window !== "undefined" ? localStorage.getItem("mindtrace_token") : null;
      const fd = new FormData();
      fd.append("file", file);
      fd.append("document_type", "portfolio");
      const res = await fetch(resolveApiUrl(`/api/v1/reader-applications/${targetApp.id}/documents`), {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Tải tài liệu thất bại.");
      }
      await loadMyApp();
      setMessage("Đã tải lên tài liệu minh chứng (được bảo vệ riêng tư).");
    } catch (err: any) {
      setErrorMsg(err.message || "Lỗi tải tài liệu.");
    } finally {
      setIsUploadingDoc(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#2D6A5B]" />
      </div>
    );
  }

  const canEdit = !app || ["DRAFT", "NEEDS_CHANGES", "REJECTED"].includes(app.status);

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Banner */}
      <div className="rounded-2xl border border-[#DCE7E1] dark:border-[#302848] bg-[#FBF9F4] dark:bg-[#171329] p-6 space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E6F4EE] dark:bg-[#6457E8]/20 text-[#28594F] dark:text-[#7EC4B2] text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Chương trình Reader Tarot &amp; Thần số học</span>
        </div>
        <h1 className="text-2xl font-bold">Đăng ký trở thành Reader trên Mind Trace AI</h1>
        <p className="text-xs sm:text-sm text-[#5E6A65] dark:text-[#A6A0BF] leading-relaxed">
          Sau khi Admin phê duyệt, tài khoản hiện tại của bạn sẽ được cấp quyền <strong>PROFESSIONAL (Reader)</strong> mà vẫn giữ nguyên toàn bộ nhật ký, lịch sử DASS-21 và dữ liệu cá nhân cũ. Lưu ý: Reader chỉ cung cấp dịch vụ Tarot &amp; Thần số học chiêm nghiệm, không thay thế chuyên gia tâm lý hay bác sĩ.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href="/reader/application" className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${mode !== "status" ? "bg-[#2D6A5B] text-white border-[#2D6A5B]" : "border-[#DCE7E1] dark:border-[#302848]"}`}>
            Biểu mẫu đăng ký
          </Link>
          <Link href="/reader/application/status" className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${mode === "status" ? "bg-[#2D6A5B] text-white border-[#2D6A5B]" : "border-[#DCE7E1] dark:border-[#302848]"}`}>
            Trạng thái hồ sơ
          </Link>
          {user?.role === "PROFESSIONAL" && (
            <Link href="/professional" className="ml-auto px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white inline-flex items-center gap-1">
              Mở Portal Reader <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Status Card */}
      {app && (
        <div className="rounded-2xl border border-[#DCE7E1] dark:border-[#302848] bg-white dark:bg-[#171329] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {app.status === "APPROVED" && <CheckCircle2 className="w-5 h-5 text-emerald-500" />}
              {app.status === "PENDING" && <Clock className="w-5 h-5 text-amber-500" />}
              {app.status === "NEEDS_CHANGES" && <AlertTriangle className="w-5 h-5 text-orange-500" />}
              {app.status === "REJECTED" && <XCircle className="w-5 h-5 text-rose-500" />}
              <span className="font-bold text-sm">Trạng thái hồ sơ: {app.status}</span>
            </div>
            {app.status === "APPROVED" && (
              <button
                type="button"
                onClick={() => void refreshUser()}
                className="text-xs font-semibold text-[#2D6A5B] hover:underline"
              >
                Làm mới quyền Reader
              </button>
            )}
          </div>
          {app.review_notes && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs">
              <strong>Phản hồi từ Quản trị viên:</strong> {app.review_notes}
            </div>
          )}
          {app.review_logs.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[#DCE7E1]/60 dark:border-[#302848]">
              <p className="text-[11px] font-semibold text-[#6D756F]">Lịch sử xét duyệt</p>
              {app.review_logs.map((l) => (
                <div key={l.id} className="text-xs flex flex-wrap items-center justify-between gap-2 text-[#5E6A65] dark:text-[#A6A0BF]">
                  <span>
                    {l.from_status} → <strong>{l.to_status}</strong> {l.note ? `— ${l.note}` : ""}
                  </span>
                  <span className="text-[10px]">{l.created_at ? formatDateVi(l.created_at) : ""}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {message && <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs">{message}</div>}
      {errorMsg && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs">{errorMsg}</div>}

      {/* Application Form */}
      {mode !== "status" && (
        <form onSubmit={handleSubmit} className="rounded-2xl border border-[#DCE7E1] dark:border-[#302848] bg-white dark:bg-[#171329] p-6 space-y-5">
          <div>
            <label className="text-xs font-semibold block mb-2">Chuyên môn đăng ký *</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { val: "TAROT_READER", label: "Tarot Reader", desc: "Trải bài Tarot 78 lá chiêm nghiệm" },
                { val: "NUMEROLOGY_READER", label: "Numerology Reader", desc: "Giải mã Thần số học Pythagorean" },
                { val: "BOTH", label: "Cả hai (Tarot & Thần số)", desc: "Cung cấp cả 2 dịch vụ" },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setProviderType(opt.val as any)}
                  className={`p-3.5 rounded-xl border text-left transition-colors ${
                    providerType === opt.val
                      ? "bg-[#E6F4EE] dark:bg-[#6457E8]/20 border-[#2D6A5B] dark:border-[#6457E8]"
                      : "border-[#DCE7E1] dark:border-[#302848]"
                  }`}
                >
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="text-[11px] text-[#6D756F] dark:text-[#A6A0BF] mt-0.5">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold block mb-1">Tên hiển thị Reader *</label>
              <input
                required
                disabled={!canEdit}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Kinh nghiệm (số năm)</label>
              <input
                type="number"
                min={0}
                max={60}
                disabled={!canEdit}
                value={experienceYears}
                onChange={(e) => setExperienceYears(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold block mb-1">Giới thiệu bản thân &amp; phong cách đọc bài (≥ 20 ký tự) *</label>
            <textarea
              required
              rows={4}
              disabled={!canEdit}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Chia sẻ kinh nghiệm, bộ bài sử dụng, phong cách chiêm nghiệm tích cực..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold block mb-1">Chuyên môn (cách nhau bằng dấu phẩy)</label>
              <input
                disabled={!canEdit}
                value={specializationsText}
                onChange={(e) => setSpecializationsText(e.target.value)}
                placeholder="Tarot định hướng, Thần số học ngày sinh"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Kỹ năng &amp; bộ bài</label>
              <input
                disabled={!canEdit}
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="Rider-Waite-Smith, Pythagorean"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-semibold block mb-1">Dịch vụ muốn cung cấp</label>
              <input
                disabled={!canEdit}
                value={servicesText}
                onChange={(e) => setServicesText(e.target.value)}
                placeholder="Trải bài 3 lá, Năm cá nhân"
                className="w-full px-3 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Giá dự kiến / phiên</label>
              <input
                disabled={!canEdit}
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Thời lượng (phút)</label>
              <input
                type="number"
                min={15}
                max={180}
                disabled={!canEdit}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold block mb-1">Khung giờ làm việc (mỗi dòng 1 khung giờ)</label>
            <textarea
              rows={3}
              disabled={!canEdit}
              value={slotsText}
              onChange={(e) => setSlotsText(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] bg-transparent text-sm"
            />
          </div>

          {/* Protected Documents Upload */}
          <div className="p-4 rounded-xl border border-dashed border-[#DCE7E1] dark:border-[#302848] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <ShieldCheck className="w-4 h-4 text-[#2D6A5B]" />
                <span>Tài liệu minh chứng (Bảo mật riêng tư, chỉ bạn &amp; Admin xem được)</span>
              </div>
              {canEdit && (
                <label className="px-3 py-1.5 rounded-lg bg-[#E6F4EE] dark:bg-[#211B38] text-[#28594F] dark:text-[#49C8DC] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                  {isUploadingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>Tải ảnh minh chứng</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleUploadDoc} className="hidden" />
                </label>
              )}
            </div>
            {app?.documents && app.documents.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {app.documents.map((d) => (
                  <span key={d.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F4EC] dark:bg-[#090813] border border-[#DCE7E1] dark:border-[#302848] text-xs">
                    <FileCheck2 className="w-3.5 h-3.5 text-emerald-600" /> {d.file_name}
                  </span>
                ))}
              </div>
            )}
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSaveDraft()}
                className="px-4 py-2.5 rounded-xl border border-[#DCE7E1] dark:border-[#302848] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Lưu nháp</span>
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl bg-[#2D6A5B] hover:bg-[#235347] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{app?.status === "NEEDS_CHANGES" || app?.status === "REJECTED" ? "Nộp lại hồ sơ" : "Gửi hồ sơ xét duyệt"}</span>
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
