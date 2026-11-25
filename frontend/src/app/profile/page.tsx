"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  User,
  Mail,
  CheckCircle2,
  Save,
  Calendar,
  MapPin,
  Camera,
  Trash2,
  AlertCircle,
  Crown,
  Lock,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";
import { UserProfile } from "@/types";
import { formatDateOnlyVi } from "@/lib/utils";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2MB

function computeAgeFromBirthDate(birthDateStr: string): number | null {
  if (!birthDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateStr)) return null;
  const [y, m, d] = birthDateStr.split("-").map(Number);
  const birth = new Date(y, m - 1, d);
  if (birth.getFullYear() !== y || birth.getMonth() !== m - 1 || birth.getDate() !== d) {
    return null;
  }
  const today = new Date();
  if (birth > today) return null;

  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() - (m - 1);
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age--;
  }
  return age >= 0 ? age : null;
}

function getTodayIsoString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function ProfilePage() {
  const { user, isAuthenticated, updateUserProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);

  // Editable fields
  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [address, setAddress] = useState("");
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarChanged, setAvatarChanged] = useState(false);
  const [removeAvatarFlag, setRemoveAvatarFlag] = useState(false);

  // UI feedback
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const todayStr = getTodayIsoString();
  const computedAge = computeAgeFromBirthDate(birthDate);

  // Fetch private profile from MongoDB Atlas
  useEffect(() => {
    let active = true;
    async function loadProfile() {
      if (!isAuthenticated) {
        setIsLoadingProfile(false);
        return;
      }
      setIsLoadingProfile(true);
      setErrorMsg(null);
      try {
        const res = await fetchWithAuth("/api/v1/profile/me");
        if (res.ok && active) {
          const data: UserProfile = await res.json();
          setProfile(data);
          setFullName(data.full_name || "");
          setBirthDate(data.birth_date || "");
          setAddress(data.address || "");
          setAvatarPreview(data.avatar_url || null);
          setAvatarChanged(false);
          setRemoveAvatarFlag(false);
        } else if (active) {
          const err = await res.json().catch(() => ({}));
          setErrorMsg(err.detail || "Không thể tải thông tin hồ sơ từ máy chủ.");
        }
      } catch {
        if (active) setErrorMsg("Lỗi kết nối máy chủ khi tải hồ sơ.");
      } finally {
        if (active) setIsLoadingProfile(false);
      }
    }
    loadProfile();
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const handleSelectAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
      setErrorMsg("Định dạng ảnh không hợp lệ. Vui lòng chọn ảnh JPEG, PNG hoặc WEBP.");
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
        setAvatarPreview(reader.result);
        setAvatarChanged(true);
        setRemoveAvatarFlag(false);
      }
    };
    reader.onerror = () => {
      setErrorMsg("Không thể đọc tệp ảnh đã chọn.");
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setAvatarPreview(null);
    setAvatarChanged(true);
    setRemoveAvatarFlag(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setErrorMsg("Họ và tên không được để trống.");
      return;
    }

    if (birthDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
        setErrorMsg("Ngày sinh không đúng định dạng YYYY-MM-DD.");
        return;
      }
      const [y, m, d] = birthDate.split("-").map(Number);
      const parsed = new Date(y, m - 1, d);
      if (parsed.getFullYear() !== y || parsed.getMonth() !== m - 1 || parsed.getDate() !== d) {
        setErrorMsg("Ngày tháng năm sinh không tồn tại trên lịch.");
        return;
      }
      if (y < 1900) {
        setErrorMsg("Năm sinh phải từ năm 1900 trở đi.");
        return;
      }
      if (birthDate > todayStr) {
        setErrorMsg("Ngày sinh không được ở tương lai.");
        return;
      }
    }

    setIsSaving(true);
    try {
      const payload: Record<string, any> = {
        full_name: trimmedName,
        birth_date: birthDate ? birthDate : null,
        address: address.trim() ? address.trim() : null,
      };

      if (avatarChanged) {
        if (removeAvatarFlag || !avatarPreview) {
          payload.remove_avatar = true;
        } else {
          payload.avatar_url = avatarPreview;
        }
      }

      const res = await fetchWithAuth("/api/v1/profile/me", {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const detail = Array.isArray(data?.detail)
          ? data.detail[0]?.msg || "Dữ liệu hồ sơ không hợp lệ."
          : data?.detail || "Không thể cập nhật hồ sơ. Vui lòng thử lại.";
        setErrorMsg(detail);
        return;
      }

      const updatedProfile: UserProfile = data;
      setProfile(updatedProfile);
      setFullName(updatedProfile.full_name || "");
      setBirthDate(updatedProfile.birth_date || "");
      setAddress(updatedProfile.address || "");
      setAvatarPreview(updatedProfile.avatar_url || null);
      setAvatarChanged(false);
      setRemoveAvatarFlag(false);

      // Update Navbar & Sidebar immediately
      updateUserProfile({
        fullName: updatedProfile.full_name,
        avatarUrl: updatedProfile.avatar_url ?? null,
        isVip: updatedProfile.is_vip,
        vipStatus: updatedProfile.vip_status,
        vipExpiresAt: updatedProfile.vip_expires_at ?? null,
      });

      setSuccessMsg("Đã lưu thay đổi hồ sơ vào MongoDB Atlas và cập nhật thanh điều hướng!");
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi lưu hồ sơ.");
    } finally {
      setIsSaving(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <div className="astra-card p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-[#6457E8] mx-auto" />
          <h1 className="text-xl font-bold text-[#F7F5FF]">Vui lòng đăng nhập</h1>
          <p className="text-xs text-[#A6A0BF]">
            Bạn cần đăng nhập để xem và chỉnh sửa thông tin hồ sơ cá nhân.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl gradient-btn-primary text-xs font-semibold"
          >
            Đi tới trang đăng nhập
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#302848] pb-4 gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF]">Hồ Sơ Cá Nhân</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Quản lý thông tin định danh, ảnh đại diện, ngày sinh và địa chỉ cá nhân của bạn
          </p>
        </div>
        <Link
          href="/vip"
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all self-start sm:self-auto ${
            profile?.is_vip || user?.isVip
              ? "bg-[#FFCB24]/15 border-[#FFCB24]/50 text-[#FFCB24]"
              : "bg-[#211B38] border-[#302848] text-[#F7F5FF] hover:border-[#FFCB24]"
          }`}
        >
          <Crown className="w-4 h-4 text-[#FFCB24]" />
          <span>{profile?.is_vip || user?.isVip ? "Thành viên VIP đang hoạt động" : "Nâng cấp gói VIP"}</span>
        </Link>
      </div>

      {/* Privacy Notice */}
      <div className="p-4 rounded-2xl bg-[#6457E8]/10 border border-[#6457E8]/30 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#49C8DC] flex-shrink-0 mt-0.5" />
        <div className="text-xs text-[#A6A0BF] leading-relaxed">
          <p className="font-semibold text-[#F7F5FF] mb-0.5">Quyền riêng tư dữ liệu hồ sơ:</p>
          <strong>Ngày sinh</strong> và <strong>địa chỉ</strong> chỉ hiển thị riêng tư cho tài khoản của bạn và{" "}
          <strong>không bao giờ</strong> được trả ra trong API công khai hay bài đăng cộng đồng. Bạn có thể chọn dùng
          ngày sinh này trong mục Thần số học bất cứ lúc nào.
        </div>
      </div>

      {isLoadingProfile ? (
        <div className="astra-card p-10 text-center space-y-3">
          <Loader2 className="w-7 h-7 text-[#6457E8] animate-spin mx-auto" />
          <p className="text-xs text-[#A6A0BF]">Đang tải hồ sơ cá nhân từ MongoDB Atlas...</p>
        </div>
      ) : (
        <div className="astra-card p-6 md:p-8 space-y-6">
          {/* Avatar Section */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-6 border-b border-[#302848]">
            <div className="relative group">
              <div className="w-20 h-20 rounded-full overflow-hidden bg-[#211B38] border-2 border-[#6457E8] flex items-center justify-center text-2xl font-bold text-[#6457E8] shadow-glow">
                {avatarPreview ? (
                  <img src={avatarPreview} alt={fullName || "Avatar"} className="w-full h-full object-cover" />
                ) : (
                  (fullName || user?.fullName || "U").charAt(0).toUpperCase()
                )}
              </div>
              {avatarChanged && (
                <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-md bg-[#FFCB24] text-black text-[9px] font-bold">
                  Xem trước
                </span>
              )}
            </div>

            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#F7F5FF]">
                  {fullName || profile?.full_name || "Người dùng"}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#6457E8]/20 text-[#6457E8] border border-[#6457E8]/40">
                  {profile?.role || user?.role || "USER"}
                </span>
                {(profile?.is_vip || user?.isVip) && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FFCB24]/20 text-[#FFCB24] border border-[#FFCB24]/40 flex items-center gap-1">
                    <Crown className="w-3 h-3" /> VIP
                    {profile?.vip_expires_at ? ` · đến ${formatDateOnlyVi(profile.vip_expires_at)}` : ""}
                  </span>
                )}
              </div>

              <p className="text-[11px] text-[#716A8E]">
                Chấp nhận ảnh JPEG, PNG hoặc WEBP, dung lượng tối đa 2MB. Ảnh mới sẽ hiển thị xem trước trước khi lưu.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleSelectAvatar}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-1.5 rounded-lg bg-[#211B38] border border-[#6457E8]/50 text-xs font-medium text-[#F7F5FF] hover:border-[#6457E8] flex items-center gap-1.5 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 text-[#49C8DC]" />
                  <span>{avatarPreview ? "Thay ảnh đại diện" : "Tải ảnh đại diện"}</span>
                </button>

                {avatarPreview && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="px-3.5 py-1.5 rounded-lg bg-[#FF4D8D]/10 border border-[#FF4D8D]/30 text-xs font-medium text-[#FF4D8D] hover:bg-[#FF4D8D]/20 flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa ảnh</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Alerts */}
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 text-xs text-[#10B981] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Profile Form */}
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-[#A6A0BF] font-semibold block mb-1.5">
                  Họ và tên <span className="text-[#FF4D8D]">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setSuccessMsg(null);
                    }}
                    placeholder="Nhập họ và tên của bạn"
                    maxLength={100}
                    required
                    className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-[#A6A0BF] font-semibold block mb-1.5">Email đăng nhập</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={profile?.email || user?.email || ""}
                    disabled
                    className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2.5 text-xs text-[#716A8E] cursor-not-allowed"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-[#A6A0BF] font-semibold block mb-1.5">
                  Ngày tháng năm sinh (Riêng tư)
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="date"
                    value={birthDate}
                    max={todayStr}
                    min="1900-01-01"
                    onChange={(e) => {
                      setBirthDate(e.target.value);
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2 text-xs text-[#F7F5FF] focus:outline-none focus:border-[#6457E8]"
                  />
                </div>
                <p className="text-[10px] text-[#716A8E] mt-1">
                  {birthDate ? "Không thể chọn ngày ở tương lai." : "Tài khoản chưa cập nhật ngày sinh."}
                </p>
              </div>

              <div>
                <label className="text-xs text-[#A6A0BF] font-semibold block mb-1.5">
                  Tuổi hiện tại (Tự động tính từ ngày sinh)
                </label>
                <div className="w-full bg-[#171329]/70 border border-[#302848] rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between">
                  <span className={computedAge !== null ? "text-[#49C8DC] font-bold" : "text-[#716A8E] italic"}>
                    {computedAge !== null ? `${computedAge} tuổi` : "Chưa có ngày sinh để tính tuổi"}
                  </span>
                  <span className="text-[10px] text-[#716A8E]">Chỉ hiển thị · Không lưu riêng</span>
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs text-[#A6A0BF] font-semibold block mb-1.5">
                Địa chỉ (Riêng tư · Dạng văn bản)
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-[#716A8E] absolute left-3 top-3" />
                <textarea
                  rows={3}
                  maxLength={300}
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    setSuccessMsg(null);
                  }}
                  placeholder="Ví dụ: Quận 1, TP. Hồ Chí Minh (bỏ trống nếu chưa muốn cung cấp)"
                  className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8] resize-none"
                />
              </div>
              <p className="text-[10px] text-[#716A8E] text-right mt-0.5">{address.length}/300 ký tự</p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#302848]">
              <p className="text-[11px] text-[#716A8E]">
                Lưu hồ sơ không ảnh hưởng tới trạng thái gói VIP hiện có của bạn.
              </p>
              <button
                type="submit"
                disabled={isSaving}
                className="gradient-btn-primary px-6 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang lưu lên MongoDB Atlas...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Lưu thay đổi hồ sơ</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
