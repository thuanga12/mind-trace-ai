"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Sparkles,
  Compass,
  Layers,
  Star,
  Calendar,
  Clock,
  Video,
  Phone,
  MessageCircle,
  CheckCircle2,
  X,
  AlertCircle,
  Loader2,
  RefreshCw,
  Info,
  Flag,
  Eye,
  HeartHandshake,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";
import { Professional, ProviderType } from "@/types";

type FilterTab = "ALL" | "TAROT" | "NUMEROLOGY" | "BOTH";
type BookingService = "TAROT" | "NUMEROLOGY" | "BOTH";

const PROVIDER_TYPE_META: Record<
  ProviderType,
  { label: string; badgeClass: string; icon: React.ElementType }
> = {
  TAROT_READER: {
    label: "Tarot Reader",
    badgeClass: "bg-[#6457E8]/15 border-[#6457E8]/40 text-[#6457E8]",
    icon: Layers,
  },
  NUMEROLOGY_READER: {
    label: "Numerology Reader",
    badgeClass: "bg-[#49C8DC]/15 border-[#49C8DC]/40 text-[#49C8DC]",
    icon: Compass,
  },
  BOTH: {
    label: "Tarot & Thần số học",
    badgeClass: "bg-[#FFCB24]/15 border-[#FFCB24]/40 text-[#B48200]",
    icon: Sparkles,
  },
};

export default function TarotNumerologyBookingPage() {
  const { isAuthenticated } = useAuth();

  const [providers, setProviders] = useState<Professional[]>([]);
  const [filterTab, setFilterTab] = useState<FilterTab>("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Detail Modal State
  const [detailPro, setDetailPro] = useState<Professional | null>(null);

  // Booking Modal State
  const [selectedPro, setSelectedPro] = useState<Professional | null>(null);
  const [bookingTime, setBookingTime] = useState("");
  const [bookingFormat, setBookingFormat] = useState<"online_video" | "voice_call" | "chat">("online_video");
  const [bookingServiceType, setBookingServiceType] = useState<BookingService>("TAROT");
  const [notes, setNotes] = useState("");
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState(false);

  // Report Violation Modal State (Phase 6)
  const [reportPro, setReportPro] = useState<Professional | null>(null);
  const [reportReason, setReportReason] = useState<
    "medical_claim" | "misleading_ads" | "inappropriate_behavior" | "scam" | "other"
  >("medical_claim");
  const [reportDescription, setReportDescription] = useState("");
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadProviders = useCallback(async (activeFilter: FilterTab = filterTab) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const qs = activeFilter !== "ALL" ? `?provider_type=${encodeURIComponent(activeFilter)}` : "";
      const res = await fetchWithAuth(`/api/v1/professionals${qs}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const mapped: Professional[] = data.map((p: any) => ({
            id: String(p.id),
            fullName: p.full_name || "Reader",
            title: p.title || "Reader Tarot & Thần số học",
            providerType: (p.provider_type || "BOTH") as ProviderType,
            avatarUrl:
              p.avatar_url ||
              "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80",
            specializations: p.specializations || [],
            experienceYears: Number(p.experience_years || 0),
            rating: Number(p.rating || 5.0),
            reviewsCount: Number(p.reviews_count || 0),
            hourlyRate: p.hourly_rate || "300.000 đ / phiên",
            sessionDurationMinutes: Number(p.session_duration_minutes || 45),
            isVerified: Boolean(p.is_verified),
            moderationStatus: p.moderation_status || "approved",
            isDemonstrationData: Boolean(p.is_demonstration_data ?? false),
            bio: p.bio || "",
            credentials: p.credentials || [],
            availableSlots: p.available_slots || [],
          }));
          setProviders(mapped);
        }
      } else {
        setErrorMessage("Không thể tải danh sách Reader từ máy chủ.");
      }
    } catch {
      setErrorMessage("Lỗi kết nối máy chủ.");
    } finally {
      setIsLoading(false);
    }
  }, [filterTab]);

  useEffect(() => {
    loadProviders(filterTab);
  }, [filterTab, loadProviders]);

  const handleOpenBooking = (pro: Professional) => {
    setDetailPro(null);
    setSelectedPro(pro);
    setBookingTime(pro.availableSlots[0] || "");
    setBookingFormat("online_video");
    const pt = pro.providerType || "BOTH";
    setBookingServiceType(pt === "NUMEROLOGY_READER" ? "NUMEROLOGY" : "TAROT");
    setNotes("");
    setBookingError(null);
    setBookingSuccess(false);
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPro || !bookingTime) return;

    if (!isAuthenticated) {
      setBookingError("Vui lòng đăng nhập để hoàn tất đặt lịch phiên Tarot / Thần số học.");
      return;
    }

    setIsSubmittingBooking(true);
    setBookingError(null);

    try {
      const res = await fetchWithAuth("/api/v1/professionals/appointments", {
        method: "POST",
        body: JSON.stringify({
          professional_id: selectedPro.id,
          scheduled_time: bookingTime,
          format: bookingFormat,
          service_type: bookingServiceType,
          notes: notes.trim() || undefined,
        }),
      });

      if (res.status === 201) {
        setBookingSuccess(true);
        loadProviders(filterTab);
      } else {
        const errorData = await res.json().catch(() => ({}));
        setBookingError(errorData.detail || "Không thể đặt lịch. Khung giờ có thể vừa được đặt.");
      }
    } catch {
      setBookingError("Lỗi kết nối đến máy chủ khi xác nhận đặt lịch.");
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const handleOpenReport = (pro: Professional) => {
    setDetailPro(null);
    setReportPro(pro);
    setReportReason("medical_claim");
    setReportDescription("");
    setReportFeedback(null);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportPro || reportDescription.trim().length < 5) {
      setReportFeedback({ type: "error", text: "Vui lòng mô tả cụ thể nội dung vi phạm (tối thiểu 5 ký tự)." });
      return;
    }
    if (!isAuthenticated) {
      setReportFeedback({ type: "error", text: "Vui lòng đăng nhập để gửi báo cáo vi phạm." });
      return;
    }

    setIsSubmittingReport(true);
    setReportFeedback(null);
    try {
      const res = await fetchWithAuth(`/api/v1/professionals/${reportPro.id}/report`, {
        method: "POST",
        body: JSON.stringify({
          reason_code: reportReason,
          description: reportDescription.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setReportFeedback({
          type: "success",
          text: data.message || "Đã gửi báo cáo vi phạm cho Quản trị viên xử lý.",
        });
        setReportDescription("");
      } else {
        setReportFeedback({ type: "error", text: data.detail || "Không thể gửi báo cáo lúc này." });
      }
    } catch {
      setReportFeedback({ type: "error", text: "Lỗi kết nối máy chủ." });
    } finally {
      setIsSubmittingReport(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[var(--border)] gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#548E84] text-xs font-semibold mb-1">
            <Sparkles className="w-4 h-4" />
            <span>DỊCH VỤ CHIÊM NGHIỆM & GIẢI TRÍ TRỰC TUYẾN</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
            Đặt lịch Tarot & Thần số học
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Kết nối 1-1 cùng Tarot Reader và Numerology Reader đã được kiểm duyệt hồ sơ để trải bài, khám phá bản đồ con số và góc nhìn cá nhân.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => loadProviders(filterTab)}
            disabled={isLoading}
            className="p-2.5 rounded-xl border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#548E84] transition-colors"
            title="Làm mới danh sách"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#548E84]" : ""}`} />
          </button>
          <Link
            href="/appointments"
            className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-[var(--border)] text-[var(--text-primary)] hover:border-[#548E84] transition-colors"
          >
            Lịch hẹn của tôi
          </Link>
        </div>
      </div>

      {/* Mandatory Entertainment & Reflection Disclaimer (Phase 3 & 6) */}
      <div className="p-4 rounded-2xl bg-[#FFCB24]/10 border border-[#FFCB24]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-[#B48200] flex-shrink-0 mt-0.5" />
          <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
            <p className="font-bold text-[var(--text-primary)] mb-0.5">
              Lưu ý về tính chất dịch vụ:
            </p>
            Tarot và thần số học là dịch vụ chiêm nghiệm và giải trí, không phải phương pháp chẩn đoán hoặc điều trị sức khỏe tinh thần. Dữ liệu sức khỏe tâm trí (DASS-21, nhật ký, phân tích cảm xúc AI) của bạn hoàn toàn tách biệt và không bao giờ được gửi sang Reader.
          </div>
        </div>
        <Link
          href="/support-centers"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#548E84]/15 border border-[#548E84]/35 text-[#2E6B61] dark:text-[#75B8AC] text-xs font-semibold shrink-0 hover:bg-[#548E84]/25 transition-colors"
        >
          <HeartHandshake className="w-3.5 h-3.5" />
          <span>Tìm cơ sở hỗ trợ tâm lý</span>
        </Link>
      </div>

      {/* Filter Bar (Phase 3) */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: "ALL", label: "Tất cả Reader", icon: Sparkles },
            { key: "TAROT", label: "Tarot", icon: Layers },
            { key: "NUMEROLOGY", label: "Thần số học", icon: Compass },
            { key: "BOTH", label: "Cả hai (Tarot & Thần số học)", icon: Star },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = filterTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setFilterTab(tab.key)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                active
                  ? "bg-[#326F65] text-white border-[#326F65] shadow-sm"
                  : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[#548E84]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Error message */}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Directory Grid */}
      {isLoading && providers.length === 0 ? (
        <div className="astra-card p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 text-[#548E84] animate-spin mx-auto" />
          <p className="text-xs text-[var(--text-secondary)]">Đang tải danh sách Reader...</p>
        </div>
      ) : providers.length === 0 ? (
        <div className="astra-card p-12 text-center space-y-3">
          <Sparkles className="w-9 h-9 text-[var(--text-secondary)] opacity-50 mx-auto" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Chưa có Reader phù hợp với bộ lọc này
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Chỉ những hồ sơ đã được Quản trị viên kiểm duyệt mới hiển thị trong danh bạ công khai.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {providers.map((pro) => {
            const ptype = pro.providerType || "BOTH";
            const meta = PROVIDER_TYPE_META[ptype] || PROVIDER_TYPE_META.BOTH;
            const TypeIcon = meta.icon;
            return (
              <div key={pro.id} className="astra-card p-6 flex flex-col justify-between space-y-4">
                <div>
                  {/* Header with Avatar & Details */}
                  <div className="flex items-start gap-3 mb-3">
                    <div className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-[#548E84]/40 flex-shrink-0 bg-[var(--surface-muted)]">
                      <img src={pro.avatarUrl} alt={pro.fullName} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">{pro.fullName}</h3>
                        <button
                          onClick={() => handleOpenReport(pro)}
                          className="text-[var(--text-secondary)] hover:text-rose-500 p-1 rounded-lg transition-colors shrink-0"
                          title="Báo cáo vi phạm"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${meta.badgeClass}`}
                      >
                        <TypeIcon className="w-3 h-3" />
                        <span>{meta.label}</span>
                      </span>
                      <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 mt-1">{pro.title}</p>
                    </div>
                  </div>

                  {/* Rating & Experience */}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)] mb-3">
                    <span className="flex items-center gap-1 text-[#D99B00] font-semibold">
                      <Star className="w-3.5 h-3.5 fill-[#D99B00]" />
                      {pro.rating.toFixed(1)} ({pro.reviewsCount})
                    </span>
                    <span>• {pro.experienceYears} năm kinh nghiệm</span>
                    <span>• {pro.sessionDurationMinutes || 45} phút/phiên</span>
                  </div>

                  {/* Bio */}
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-3 leading-relaxed mb-3">
                    {pro.bio}
                  </p>

                  {/* Self-declared Specializations */}
                  {pro.specializations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {pro.specializations.slice(0, 3).map((sp, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--text-primary)]"
                        >
                          {sp}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer & CTA */}
                <div className="pt-3 border-t border-[var(--border)] space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">Giá mỗi phiên:</span>
                    <span className="font-bold text-[var(--text-primary)]">{pro.hourlyRate}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#548E84]" />
                      Còn trống {pro.availableSlots.length} khung giờ
                    </span>
                    {pro.isDemonstrationData && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--surface-muted)] border border-[var(--border)]">
                        Mẫu minh họa
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setDetailPro(pro)}
                      className="flex-1 py-2.5 rounded-xl border border-[var(--border)] text-xs font-semibold text-[var(--text-primary)] hover:border-[#548E84] transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Chi tiết</span>
                    </button>
                    <button
                      onClick={() => handleOpenBooking(pro)}
                      disabled={pro.availableSlots.length === 0}
                      className="flex-1 py-2.5 rounded-xl bg-[#326F65] hover:bg-[#28594F] text-white text-xs font-semibold transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{pro.availableSlots.length > 0 ? "Đặt lịch" : "Hết lịch"}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Provider Detail Modal */}
      {detailPro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="astra-card max-w-lg w-full p-6 space-y-4 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setDetailPro(null)}
              className="absolute top-4 right-4 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-4">
              <img
                src={detailPro.avatarUrl}
                alt={detailPro.fullName}
                className="w-16 h-16 rounded-2xl object-cover border border-[var(--border)]"
              />
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">{detailPro.fullName}</h2>
                <p className="text-xs text-[var(--text-secondary)]">{detailPro.title}</p>
                <p className="text-xs font-semibold text-[#548E84] mt-1">
                  {detailPro.hourlyRate} • {detailPro.sessionDurationMinutes || 45} phút/phiên
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Giới thiệu & Phong cách đọc bài
              </h4>
              <p className="text-xs text-[var(--text-primary)] leading-relaxed">{detailPro.bio}</p>
            </div>

            {detailPro.specializations.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Chủ đề tự khai báo
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {detailPro.specializations.map((s, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg text-xs bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--text-primary)]"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Khung giờ còn trống ({detailPro.availableSlots.length})
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {detailPro.availableSlots.map((slot, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-lg text-[11px] bg-[#548E84]/10 border border-[#548E84]/30 text-[var(--text-primary)]"
                  >
                    {slot}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[var(--border)] gap-3">
              <button
                onClick={() => handleOpenReport(detailPro)}
                className="inline-flex items-center gap-1.5 text-xs text-rose-500 hover:underline"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Báo cáo vi phạm</span>
              </button>
              <button
                onClick={() => handleOpenBooking(detailPro)}
                disabled={detailPro.availableSlots.length === 0}
                className="px-5 py-2.5 rounded-xl bg-[#326F65] hover:bg-[#28594F] text-white text-xs font-semibold disabled:opacity-50"
              >
                Đặt lịch phiên này
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Booking Modal */}
      {selectedPro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="astra-card max-w-md w-full p-6 space-y-4 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setSelectedPro(null)}
              className="absolute top-4 right-4 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="w-5 h-5" />
            </button>

            {bookingSuccess ? (
              <div className="py-6 text-center space-y-4">
                <CheckCircle2 className="w-12 h-12 text-[#326F65] mx-auto" />
                <h3 className="text-lg font-bold text-[var(--text-primary)]">Đặt lịch thành công!</h3>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Phiên <strong>{bookingServiceType === "TAROT" ? "Tarot" : bookingServiceType === "NUMEROLOGY" ? "Thần số học" : "Tarot & Thần số học"}</strong> cùng{" "}
                  <strong>{selectedPro.fullName}</strong> vào <strong>{bookingTime}</strong> đã được xác nhận.
                </p>
                <div className="flex items-center justify-center gap-2 pt-2">
                  <Link
                    href="/appointments"
                    className="px-4 py-2 rounded-xl bg-[#326F65] text-white text-xs font-semibold"
                  >
                    Xem lịch hẹn của tôi
                  </Link>
                  <Link
                    href="/chat"
                    className="px-4 py-2 rounded-xl border border-[var(--border)] text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Nhắn tin Reader
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmBooking} className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    Đặt lịch cùng {selectedPro.fullName}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {selectedPro.hourlyRate} • {selectedPro.sessionDurationMinutes || 45} phút
                  </p>
                </div>

                {/* Service Type */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">Loại dịch vụ muốn đặt</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["TAROT", "NUMEROLOGY", "BOTH"] as BookingService[]).map((svc) => {
                      const pt = selectedPro.providerType || "BOTH";
                      const allowed =
                        pt === "BOTH" ||
                        (pt === "TAROT_READER" && svc === "TAROT") ||
                        (pt === "NUMEROLOGY_READER" && svc === "NUMEROLOGY");
                      return (
                        <button
                          key={svc}
                          type="button"
                          disabled={!allowed}
                          onClick={() => setBookingServiceType(svc)}
                          className={`py-2 px-2 rounded-xl border text-[11px] font-semibold transition-all ${
                            bookingServiceType === svc
                              ? "bg-[#326F65] text-white border-[#326F65]"
                              : "bg-[var(--surface-muted)] text-[var(--text-primary)] border-[var(--border)]"
                          } disabled:opacity-35 disabled:cursor-not-allowed`}
                        >
                          {svc === "TAROT" ? "Tarot" : svc === "NUMEROLOGY" ? "Thần số học" : "Cả hai"}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Time Slot */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">Chọn khung giờ</label>
                  <select
                    value={bookingTime}
                    onChange={(e) => setBookingTime(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#548E84]"
                  >
                    {selectedPro.availableSlots.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Format */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">Hình thức kết nối</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "online_video", label: "Video call", icon: Video },
                      { id: "voice_call", label: "Gọi thoại", icon: Phone },
                      { id: "chat", label: "Nhắn tin", icon: MessageCircle },
                    ].map((fmt) => {
                      const Icon = fmt.icon;
                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => setBookingFormat(fmt.id as any)}
                          className={`flex flex-col items-center gap-1 py-2 rounded-xl border text-[11px] font-medium ${
                            bookingFormat === fmt.id
                              ? "bg-[#326F65]/15 border-[#326F65] text-[#326F65]"
                              : "border-[var(--border)] text-[var(--text-secondary)]"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{fmt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Notes */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    Chủ đề hoặc câu hỏi bạn muốn xem (tùy chọn)
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ví dụ: Mình muốn xem định hướng công việc quý tới hoặc phân tích năm cá nhân..."
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#548E84]"
                  />
                </div>

                <p className="text-[11px] text-[var(--text-secondary)] bg-[var(--surface-muted)] p-2.5 rounded-xl border border-[var(--border)]">
                  Tarot và thần số học mang tính chiêm nghiệm & giải trí, không thay thế tư vấn hay điều trị y khoa.
                </p>

                {bookingError && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500">
                    {bookingError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmittingBooking}
                  className="w-full py-2.5 rounded-xl bg-[#326F65] hover:bg-[#28594F] text-white text-xs font-semibold disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSubmittingBooking && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Xác nhận đặt lịch</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Report Violation Modal (Phase 6) */}
      {reportPro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="astra-card max-w-md w-full p-6 space-y-4 relative">
            <button
              onClick={() => setReportPro(null)}
              className="absolute top-4 right-4 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-rose-500">
              <Flag className="w-5 h-5" />
              <h3 className="text-base font-bold">Báo cáo vi phạm: {reportPro.fullName}</h3>
            </div>

            <form onSubmit={handleSubmitReport} className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--text-primary)]">Lý do báo cáo</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value as any)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="medical_claim">Quảng cáo Tarot/Thần số học chữa trầm cảm hoặc bệnh tâm lý</option>
                  <option value="misleading_ads">Thông tin sai lệch / phóng đại</option>
                  <option value="inappropriate_behavior">Hành vi thiếu tôn trọng / gây áp lực tâm lý</option>
                  <option value="scam">Dấu hiệu lừa đảo / thu phí bất thường</option>
                  <option value="other">Lý do khác</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--text-primary)]">Mô tả chi tiết</label>
                <textarea
                  rows={3}
                  required
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                  placeholder="Vui lòng mô tả nội dung vi phạm để Quản trị viên xác minh và xử lý..."
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>

              {reportFeedback && (
                <div
                  className={`p-2.5 rounded-xl text-xs border ${
                    reportFeedback.type === "success"
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600"
                      : "bg-rose-500/10 border-rose-500/30 text-rose-500"
                  }`}
                >
                  {reportFeedback.text}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReportPro(null)}
                  className="px-4 py-2 rounded-xl border border-[var(--border)] text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReport}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {isSubmittingReport ? "Đang gửi..." : "Gửi báo cáo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
