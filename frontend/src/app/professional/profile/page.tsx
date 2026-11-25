"use client";

import React, { useState, useEffect } from "react";
import {
  UserCheck,
  ShieldCheck,
  AlertCircle,
  Save,
  CheckCircle2,
  GraduationCap,
} from "lucide-react";
import {
  professionalApi,
  ProfessionalProfile,
  getErrorMessage,
} from "@/lib/professionalApi";

export default function ProfessionalProfilePage() {
  const [profile, setProfile] = useState<ProfessionalProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Form states matching FastAPI ProfessionalProfile / ProfessionalProfileUpdate
  const [fullName, setFullName] = useState("");
  const [title, setTitle] = useState("");
  const [experienceYears, setExperienceYears] = useState(5);
  const [hourlyRate, setHourlyRate] = useState("500.000 đ / phiên");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [bio, setBio] = useState("");
  const [specializationsStr, setSpecializationsStr] = useState("");
  const [consultationFormats, setConsultationFormats] = useState<string[]>(["online"]);

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const data: ProfessionalProfile = await professionalApi.getProfile();
        setProfile(data);
        setFullName(data.full_name || "");
        setTitle(data.title || "");
        setExperienceYears(data.experience_years ?? 0);
        setHourlyRate(data.hourly_rate || "500.000 đ / phiên");
        setAvatarUrl(data.avatar_url || "");
        setBio(data.bio || "");
        setSpecializationsStr(data.specializations ? data.specializations.join(", ") : "");
        setConsultationFormats(
          data.consultation_formats && data.consultation_formats.length > 0
            ? data.consultation_formats
            : ["online"]
        );
      } catch (err: unknown) {
        setErrorMsg(getErrorMessage(err, "Không thể tải hồ sơ chuyên môn."));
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
        experience_years: Number(experienceYears),
        hourly_rate: hourlyRate,
        avatar_url: avatarUrl,
        bio,
        specializations,
        consultation_formats: consultationFormats,
      });
      const refreshed = await professionalApi.getProfile();
      setProfile(refreshed);
      setSuccessMsg("Cập nhật thông tin chuyên gia thành công!");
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
        Đang tải thông tin hồ sơ chuyên môn...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#F7F5FF]">Hồ Sơ Chuyên Môn & Xác Minh</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Quản lý thông tin hồ sơ hiển thị tới khách hàng tìm kiếm chuyên gia tư vấn
          </p>
        </div>

        {/* Verification Status Badge */}
        {profile?.is_verified ? (
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 text-[#10B981] text-xs font-bold shadow-glow">
            <ShieldCheck className="w-4 h-4" />
            <span>Đã Được Admin Duyệt Xác Minh</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#FFCB24]/15 border border-[#FFCB24]/40 text-[#FFCB24] text-xs font-bold animate-pulse">
            <AlertCircle className="w-4 h-4" />
            <span>Đang Chờ Quản Trị Viên Phê Duyệt</span>
          </div>
        )}
      </div>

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
        {/* Main Details Card */}
        <div className="astra-card p-6 space-y-5">
          <h2 className="text-sm font-bold text-[#F7F5FF] flex items-center gap-2 border-b border-[#302848] pb-3">
            <UserCheck className="w-4 h-4 text-[#49C8DC]" />
            <span>Thông tin hiển thị công khai</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#A6A0BF] mb-1.5">
                Họ và tên hiển thị *
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#49C8DC]"
                placeholder="VD: ThS. Lê Thanh Hà"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#A6A0BF] mb-1.5">
                Học vị & Tiêu đề chuyên môn *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#49C8DC]"
                placeholder="VD: Thạc sĩ Tâm lý học Lâm sàng"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#A6A0BF] mb-1.5">
                Số năm kinh nghiệm
              </label>
              <input
                type="number"
                min="0"
                max="70"
                value={experienceYears}
                onChange={(e) => setExperienceYears(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#49C8DC]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#A6A0BF] mb-1.5">
                Chi phí tư vấn dự kiến
              </label>
              <input
                type="text"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#49C8DC]"
                placeholder="VD: 500.000 đ / phiên 50 phút"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#A6A0BF] mb-1.5">
              URL Ảnh đại diện
            </label>
            <input
              type="text"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#49C8DC]"
              placeholder="https://..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#A6A0BF] mb-1.5">
              Lĩnh vực chuyên môn (cách nhau bằng dấu phẩy)
            </label>
            <input
              type="text"
              value={specializationsStr}
              onChange={(e) => setSpecializationsStr(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#49C8DC]"
              placeholder="VD: Trầm cảm, Rối loạn lo âu, Căng thẳng công việc, Mối quan hệ"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#A6A0BF] mb-2">
              Hình thức tư vấn hỗ trợ
            </label>
            <div className="flex items-center gap-3 flex-wrap">
              {[
                { key: "online", label: "💻 Tư vấn Trực tuyến (Online)" },
                { key: "in_person", label: "🏢 Trực tiếp tại phòng khám" },
              ].map((item) => {
                const isSelected = consultationFormats.includes(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleToggleConsultationFormat(item.key)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all border ${
                      isSelected
                        ? "bg-[#6457E8]/20 border-[#6457E8] text-[#F7F5FF]"
                        : "bg-[#171329] border-[#302848] text-[#716A8E] hover:text-[#A6A0BF]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#A6A0BF] mb-1.5">
              Giới thiệu bản thân & Phương pháp trị liệu (Bio)
            </label>
            <textarea
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#49C8DC]"
              placeholder="Chia sẻ kinh nghiệm làm việc, phương pháp tham vấn trị liệu (CBT, Tâm động học, Chánh niệm...)..."
            />
          </div>
        </div>

        {/* Verification Credentials Card (Admin-Supervised) */}
        <div className="astra-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#302848] pb-3">
            <h2 className="text-sm font-bold text-[#F7F5FF] flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-[#FFCB24]" />
              <span>Bằng cấp & Giấy phép hành nghề (Do Quản trị viên duyệt)</span>
            </h2>
            <span className="text-[10px] text-[#A6A0BF] px-2 py-0.5 rounded bg-[#171329] border border-[#302848]">
              Bảo mật pháp lý
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#171329] border border-[#302848] text-xs space-y-2">
            <p className="text-[#A6A0BF]">
              Theo quy định an toàn y tế và đạo đức nghề nghiệp, thông tin văn bằng và giấy phép hành nghề phải được Admin đối chiếu hồ sơ thực tế trước khi phê duyệt:
            </p>
            <ul className="list-disc list-inside text-[11px] text-[#716A8E] space-y-1">
              <li>
                Văn bằng & chứng chỉ đã duyệt:{" "}
                <span className="text-[#F7F5FF]">
                  {profile?.credentials && profile.credentials.length > 0
                    ? profile.credentials.join(", ")
                    : "Chưa có văn bằng"}
                </span>
              </li>
              <li>
                Trạng thái phê duyệt:{" "}
                <span className="text-[#FFCB24] font-semibold">
                  {profile?.is_verified ? "ĐÃ DUYỆT" : "CHỜ DUYỆT"}
                </span>
              </li>
            </ul>
            <p className="text-[11px] text-[#49C8DC] pt-1">
              * Để gửi bổ sung hồ sơ chứng chỉ hành nghề hoặc yêu cầu Admin xem xét, vui lòng liên hệ trực tiếp ban quản trị qua email support@mindtrace.ai.
            </p>
          </div>
        </div>

        {/* Submit Button */}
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
