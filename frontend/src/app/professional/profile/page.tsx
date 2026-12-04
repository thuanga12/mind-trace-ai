"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  UserCheck,
  ShieldCheck,
  AlertCircle,
  Save,
  CheckCircle2,
  Sparkles,
  Info,
  Upload,
  Trash2,
} from "lucide-react";
import {
  professionalApi,
  ProfessionalProfile,
  ProviderType,
  getErrorMessage,
} from "@/lib/professionalApi";
import { useAuth } from "@/features/auth/AuthContext";

const MODERATION_BADGE: Record<string, { label: string; cls: string }> = {
  approved: {
    label: "Đã được Admin duyệt hiển thị",
    cls: "bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]",
  },
  pending: {
    label: "Đang chờ Quản trị viên duyệt",
    cls: "bg-[#FFCB24]/15 border-[#FFCB24]/40 text-[#FFCB24]",
  },
  rejected: {
    label: "Hồ sơ bị từ chối — cần chỉnh sửa",
    cls: "bg-rose-500/15 border-rose-500/40 text-rose-400",
  },
  hidden: {
    label: "Hồ sơ đang bị ẩn bởi Quản trị viên",
    cls: "bg-slate-500/15 border-slate-500/40 text-slate-300",
  },
};

export default function ProfessionalProfilePage() {
  const { updateUserProfile, refreshUser } = useAuth();
  const [profile, setProfile] = useState<ProfessionalProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Form states matching Phase 2 Provider Profile
  const [fullName, setFullName] = useState("");
  const [title, setTitle] = useState("");
  const [providerType, setProviderType] = useState<ProviderType>("BOTH");
  const [experienceYears, setExperienceYears] = useState(2);
  const [hourlyRate, setHourlyRate] = useState("300.000 đ / phiên 45 phút");
  const [sessionDurationMinutes, setSessionDurationMinutes] = useState(45);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [bio, setBio] = useState("");
  const [specializationsStr, setSpecializationsStr] = useState("");
  const [consultationFormats, setConsultationFormats] = useState<string[]>(["online"]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2MB

  const handleSelectAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg("");
    setSuccessMsg("");
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      setErrorMsg("Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WEBP.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_SIZE) {
      setErrorMsg("Dung lượng ảnh vượt quá giới hạn 2MB. Vui lòng chọn ảnh nhỏ hơn.");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarUrl(reader.result);
      }
    };
    reader.onerror = () => {
      setErrorMsg("Không thể đọc file ảnh. Vui lòng thử lại.");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const data: ProfessionalProfile = await professionalApi.getProfile();
        setProfile(data);
        setFullName(data.full_name || "");
        setTitle(data.title || "");
        setProviderType((data.provider_type as ProviderType) || "BOTH");
        setExperienceYears(data.experience_years ?? 0);
        setHourlyRate(data.hourly_rate || "300.000 đ / phiên 45 phút");
        setSessionDurationMinutes(data.session_duration_minutes ?? 45);
        setAvatarUrl(data.avatar_url || "");
        setBio(data.bio || "");
        setSpecializationsStr(data.specializations ? data.specializations.join(", ") : "");
        setConsultationFormats(
          data.consultation_formats && data.consultation_formats.length > 0
            ? data.consultation_formats
            : ["online"]
        );
      } catch (err: unknown) {
        setErrorMsg(getErrorMessage(err, "Không thể tải hồ sơ Reader."));
      } finally {
        setIsLoading(false);
      }
    };

    void loadProfile();
  }, []);

  const handleToggleConsultationFormat = (format: string) => {
    if (consultationFormats.includes(format)) {
      if (consultationFormats.length > 1) {
        setConsultationFormats(consultationFormats.filter((t) => t !== format));
      }
    } else {
      setConsultationFormats([...consultationFormats, format]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSuccessMsg("");
    setErrorMsg("");

    const specializations = specializationsStr
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    try {
      await professionalApi.updateProfile({
        full_name: fullName,
        title,
        provider_type: providerType,
        experience_years: Number(experienceYears),
        hourly_rate: hourlyRate,
        session_duration_minutes: Number(sessionDurationMinutes),
        avatar_url: avatarUrl,
        bio,
        specializations,
        consultation_formats: consultationFormats,
      });
      const refreshed = await professionalApi.getProfile();
      setProfile(refreshed);
      updateUserProfile({
        fullName: refreshed.full_name,
        avatarUrl: refreshed.avatar_url || undefined,
      });
      void refreshUser();
      setSuccessMsg("Cập nhật hồ sơ dịch vụ Tarot & Thần số học thành công!");
      setTimeout(() => setSuccessMsg(""), 4000);
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err, "Cập nhật hồ sơ thất bại."));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-16 text-center text-xs text-[#A6A0BF]">
        Đang tải thông tin hồ sơ Reader...
      </div>
    );
  }

  const modStatus = profile?.moderation_status || (profile?.is_verified ? "approved" : "pending");
  const modMeta = MODERATION_BADGE[modStatus] || MODERATION_BADGE.pending;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[var(--text-primary)]">
            Hồ Sơ Người Cung Cấp Dịch Vụ (Tarot & Thần số học)
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Quản lý thông tin công khai, loại dịch vụ, giá phiên và thời lượng hiển thị tới khách đặt lịch
          </p>
        </div>

        <div className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs font-bold ${modMeta.cls}`}>
          {modStatus === "approved" ? <ShieldCheck className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{modMeta.label}</span>
        </div>
      </div>

      {profile?.moderation_reason && modStatus !== "approved" && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
          <strong>Ghi chú kiểm duyệt từ Admin:</strong> {profile.moderation_reason}
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 text-[#FF4D8D] text-xs">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="astra-card p-6 space-y-5">
          <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2 border-b border-[var(--border)] pb-3">
            <UserCheck className="w-4 h-4 text-[#49C8DC]" />
            <span>Thông tin hiển thị công khai</span>
          </h2>

          {/* Avatar Upload & Preview */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)]">
            <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-[#548E84]/40 bg-[var(--surface)] flex items-center justify-center shrink-0">
              {avatarUrl ? (
                <img src={avatarUrl} alt={fullName || "Ảnh đại diện"} className="w-full h-full object-cover" />
              ) : (
                <span className="text-2xl font-bold text-[#548E84]">
                  {(fullName || "R").charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div className="flex-1 space-y-2">
              <div>
                <p className="text-xs font-bold text-[var(--text-primary)]">Ảnh đại diện Reader</p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Hỗ trợ tải ảnh trực tiếp từ máy (JPG, PNG, WEBP — tối đa 2MB) hoặc dán link ảnh bên dưới.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleSelectAvatarFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#326F65] hover:bg-[#28594F] text-white text-xs font-semibold transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Tải ảnh lên</span>
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl("")}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-500 text-xs font-semibold hover:bg-rose-500/20 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa ảnh</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Provider Type Selector (Phase 2) */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Loại dịch vụ cung cấp *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  { id: "TAROT_READER", label: "Tarot Reader", desc: "Trải bài Tarot chiêm nghiệm" },
                  { id: "NUMEROLOGY_READER", label: "Numerology Reader", desc: "Giải mã Thần số học" },
                  { id: "BOTH", label: "Cả hai (Tarot & Thần số)", desc: "Cung cấp cả 2 dịch vụ" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setProviderType(opt.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    providerType === opt.id
                      ? "bg-[#6457E8]/20 border-[#6457E8] text-[var(--text-primary)]"
                      : "bg-[var(--surface-secondary)] border-[var(--border)] text-[var(--text-secondary)] hover:border-[#6457E8]/50"
                  }`}
                >
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="text-[11px] opacity-80 mt-0.5">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Tên hiển thị *
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-xs focus:outline-none focus:border-[#49C8DC]"
                placeholder="VD: Minh Anh Tarot"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Tiêu đề dịch vụ *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-xs focus:outline-none focus:border-[#49C8DC]"
                placeholder="VD: Tarot Reader • Trải bài chiêm nghiệm & định hướng"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Kinh nghiệm tự khai báo (số năm)
              </label>
              <input
                type="number"
                min="0"
                max="70"
                value={experienceYears}
                onChange={(e) => setExperienceYears(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-xs focus:outline-none focus:border-[#49C8DC]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Thời lượng mỗi phiên (phút)
              </label>
              <input
                type="number"
                min="15"
                max="180"
                step="5"
                value={sessionDurationMinutes}
                onChange={(e) => setSessionDurationMinutes(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-xs focus:outline-none focus:border-[#49C8DC]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Giá mỗi phiên *
              </label>
              <input
                type="text"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-xs focus:outline-none focus:border-[#49C8DC]"
                placeholder="VD: 300.000 đ / phiên 45 phút"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Hoặc dán URL Ảnh đại diện (tùy chọn)
              </label>
              <input
                type="text"
                value={avatarUrl.startsWith("data:image/") ? "" : avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-xs focus:outline-none focus:border-[#49C8DC]"
                placeholder={avatarUrl.startsWith("data:image/") ? "Đã chọn ảnh tải lên từ máy" : "https://..."}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Chuyên môn tự khai báo (cách nhau bằng dấu phẩy)
            </label>
            <input
              type="text"
              value={specializationsStr}
              onChange={(e) => setSpecializationsStr(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-xs focus:outline-none focus:border-[#49C8DC]"
              placeholder="VD: Trải bài công việc, Tarot tình cảm, Thần số học năm cá nhân, Biểu đồ ngày sinh"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Hình thức kết nối hỗ trợ
            </label>
            <div className="flex items-center gap-3 flex-wrap">
              {[
                { key: "online", label: "💻 Trực tuyến (Video / Voice / Chat)" },
                { key: "chat", label: "💬 Đọc bài qua Tin nhắn 1-1" },
              ].map((item) => {
                const isSelected = consultationFormats.includes(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleToggleConsultationFormat(item.key)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all border ${
                      isSelected
                        ? "bg-[#6457E8]/20 border-[#6457E8] text-[var(--text-primary)]"
                        : "bg-[var(--surface-secondary)] border-[var(--border)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Giới thiệu bản thân & Phong cách đọc bài (Bio)
            </label>
            <textarea
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-xs focus:outline-none focus:border-[#49C8DC]"
              placeholder="Giới thiệu phong cách trải bài Tarot hoặc giải mã Thần số học của bạn theo hướng chiêm nghiệm, tích cực..."
            />
          </div>
        </div>

        {/* Service Policy & Moderation Card (NO medical degrees) */}
        <div className="astra-card p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Sparkles className="w-4 h-4 text-[#FFCB24]" />
            <span>Quy chuẩn dịch vụ & Trạng thái kiểm duyệt</span>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-xs text-[var(--text-secondary)] space-y-2 leading-relaxed">
            <p className="flex items-start gap-2">
              <Info className="w-4 h-4 text-[#49C8DC] shrink-0 mt-0.5" />
              <span>
                Tarot và Thần số học trên Mind Trace AI là dịch vụ chiêm nghiệm & giải trí. Hồ sơ <strong>không sử dụng bằng cấp y khoa</strong> và <strong>không được quảng cáo chữa trầm cảm, rối loạn lo âu hoặc thay thế điều trị y tế</strong>.
              </span>
            </p>
            <p>
              Trạng thái hiện tại: <strong className="text-[var(--text-primary)]">{modMeta.label}</strong> (do Quản trị viên kiểm duyệt).
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#6457E8] to-[#49C8DC] hover:opacity-90 text-white font-bold text-xs transition-opacity shadow-glow disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? "Đang lưu..." : "Lưu thay đổi hồ sơ"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
