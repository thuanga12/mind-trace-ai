"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  UserCheck,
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
  Sparkles,
  Info,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";
import { Professional } from "@/types";

export default function ExpertsPage() {
  const { user, isAuthenticated } = useAuth();

  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Booking Modal State
  const [selectedPro, setSelectedPro] = useState<Professional | null>(null);
  const [bookingTime, setBookingTime] = useState("");
  const [bookingFormat, setBookingFormat] = useState<"online_video" | "voice_call" | "chat">("online_video");
  const [notes, setNotes] = useState("");
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState(false);

  // Load professionals from backend API
  const loadProfessionals = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchWithAuth("/api/v1/professionals");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const mapped: Professional[] = data.map((p: any) => ({
            id: String(p.id),
            fullName: p.full_name || "Chuyên gia",
            title: p.title || "",
            avatarUrl: p.avatar_url || "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80",
            specializations: p.specializations || [],
            experienceYears: Number(p.experience_years || 5),
            rating: Number(p.rating || 5.0),
            reviewsCount: Number(p.reviews_count || 0),
            hourlyRate: p.hourly_rate || "",
            isVerified: false, // Strict requirement: Không gắn nhãn đã xác minh
            isDemonstrationData: Boolean(p.is_demonstration_data ?? true),
            bio: p.bio || "",
            credentials: p.credentials || [],
            availableSlots: p.available_slots || [],
          }));
          setProfessionals(mapped);
        }
      } else {
        setErrorMessage("Không thể tải danh sách chuyên gia từ máy chủ.");
      }
    } catch {
      setErrorMessage("Lỗi kết nối máy chủ MongoDB Atlas.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfessionals();
  }, [loadProfessionals]);

  const handleOpenBooking = (pro: Professional) => {
    setSelectedPro(pro);
    setBookingTime(pro.availableSlots[0] || "");
    setBookingFormat("online_video");
    setNotes("");
    setBookingError(null);
    setBookingSuccess(false);
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPro || !bookingTime) return;

    if (!isAuthenticated) {
      setBookingError("Vui lòng đăng nhập để hoàn tất đặt lịch tư vấn.");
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
          notes: notes.trim() || undefined,
        }),
      });

      if (res.status === 201) {
        // Successfully committed to MongoDB Atlas
        setBookingSuccess(true);
        // Refresh available slots in background
        loadProfessionals();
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

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#302848] gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#FFCB24] text-xs font-semibold mb-1">
            <UserCheck className="w-4 h-4" />
            <span>DANH BẠ CHUYÊN GIA TÂM LÝ & SỨC KHỎE TINH THẦN</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#F7F5FF]">Tìm Chuyên gia Tham vấn</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Kết nối cùng đội ngũ thạc sĩ tâm lý, bác sĩ tâm thần và chuyên gia khai vấn đồng hành bảo mật.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={loadProfessionals}
            disabled={isLoading}
            className="p-2.5 rounded-xl border border-[#302848] text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-colors"
            title="Làm mới danh sách"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#6457E8]" : ""}`} />
          </button>
          <Link
            href="/appointments"
            className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-[#302848] text-[#F7F5FF] hover:border-[#FFCB24] transition-colors"
          >
            Lịch hẹn của tôi
          </Link>
        </div>
      </div>

      {/* Demonstration / Illustration Notice */}
      <div className="p-4 rounded-2xl bg-[#FFCB24]/10 border border-[#FFCB24]/40 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#FFCB24] flex-shrink-0 mt-0.5" />
        <div className="text-xs text-[#A6A0BF] leading-relaxed">
          <p className="font-semibold text-[#FFCB24] mb-0.5">LƯU Ý DỮ LIỆU MINH HỌA (DEMONSTRATION):</p>
          Các hồ sơ chuyên gia hiển thị dưới đây là <strong>Hồ sơ minh họa</strong> phục vụ mục đích thử nghiệm tính năng kỹ thuật và giao diện đặt lịch. Nền tảng chưa cấp nhãn xác minh y tế chính thức cho các hồ sơ này.
        </div>
      </div>

      {/* Error message */}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Directory Grid */}
      {isLoading && professionals.length === 0 ? (
        <div className="astra-card p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 text-[#FFCB24] animate-spin mx-auto" />
          <p className="text-xs text-[#A6A0BF]">Đang tải danh sách chuyên gia từ máy chủ...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {professionals.map((pro) => (
            <div key={pro.id} className="astra-card p-6 flex flex-col justify-between space-y-4">
              <div>
                {/* Header with Avatar & Details */}
                <div className="flex items-start gap-3 mb-3">
                  <div className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-[#6457E8]/50 flex-shrink-0">
                    <img src={pro.avatarUrl} alt={pro.fullName} className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-sm font-bold text-[#F7F5FF] truncate">{pro.fullName}</h3>
                    </div>
                    {/* Demo Label - No Verified Badge as requested */}
                    <div className="mt-1">
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30 inline-block">
                        Hồ sơ minh họa
                      </span>
                    </div>

                    <p className="text-[11px] text-[#A6A0BF] line-clamp-1 mt-1">{pro.title}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="flex items-center text-xs text-[#FFCB24] font-bold">
                        <Star className="w-3.5 h-3.5 fill-[#FFCB24] mr-0.5" />
                        {pro.rating}
                      </span>
                      <span className="text-[10px] text-[#716A8E]">({pro.reviewsCount} phiên)</span>
                      <span className="text-[10px] text-[#49C8DC]">{pro.experienceYears} năm KN</span>
                    </div>
                  </div>
                </div>

                {/* Bio */}
                <p className="text-xs text-[#A6A0BF] line-clamp-3 leading-relaxed mb-3">
                  {pro.bio}
                </p>

                {/* Specializations */}
                <div className="space-y-1.5 mb-3">
                  <span className="text-[10px] text-[#716A8E] font-semibold block">Chuyên môn sâu:</span>
                  <div className="flex flex-wrap gap-1">
                    {pro.specializations.map((spec, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-[#211B38] text-[#F7F5FF] border border-[#302848]"
                      >
                        {spec}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Credentials preview */}
                {pro.credentials && pro.credentials.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-[#090813] border border-[#302848] text-[10px] text-[#716A8E] space-y-1 mb-3">
                    {pro.credentials.slice(0, 2).map((c, idx) => (
                      <p key={idx} className="truncate">• {c}</p>
                    ))}
                  </div>
                )}

                {/* Available Slots Count */}
                <div className="flex items-center justify-between text-xs font-semibold py-1 border-t border-[#302848]">
                  <span className="text-xs text-[#FFCB24]">{pro.hourlyRate}</span>
                  <span className="text-[11px] text-[#10B981] flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{pro.availableSlots.length} khung giờ trống</span>
                  </span>
                </div>
              </div>

              <button
                onClick={() => handleOpenBooking(pro)}
                disabled={pro.availableSlots.length === 0}
                className="w-full py-2.5 rounded-xl gradient-btn-gold text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  {pro.availableSlots.length > 0 ? "Đặt lịch hẹn tư vấn" : "Tạm hết khung giờ"}
                </span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Booking Modal */}
      {selectedPro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#171329] border border-[#6457E8]/50 rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setSelectedPro(null)}
              className="absolute top-4 right-4 text-[#A6A0BF] hover:text-[#F7F5FF]"
            >
              <X className="w-5 h-5" />
            </button>

            {bookingSuccess ? (
              <div className="text-center py-6 space-y-3">
                <CheckCircle2 className="w-12 h-12 text-[#10B981] mx-auto animate-bounce" />
                <h3 className="text-base font-bold text-[#F7F5FF]">Đặt lịch thành công!</h3>
                <p className="text-xs text-[#A6A0BF]">
                  Phiên tham vấn với <strong className="text-[#FFCB24]">{selectedPro.fullName}</strong> vào lúc{" "}
                  <strong className="text-[#F7F5FF]">{bookingTime}</strong> đã được ghi nhận trên hệ thống.
                </p>
                <div className="pt-2 flex justify-center gap-3">
                  <button
                    onClick={() => setSelectedPro(null)}
                    className="px-4 py-2 rounded-xl border border-[#302848] text-xs text-[#A6A0BF]"
                  >
                    Đóng
                  </button>
                  <Link
                    href="/appointments"
                    className="gradient-btn-primary px-4 py-2 rounded-xl text-xs font-semibold inline-block"
                  >
                    Xem lịch hẹn của tôi
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmBooking} className="space-y-4">
                <div className="pb-3 border-b border-[#302848]">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-[#FFCB24] font-semibold uppercase px-2 py-0.5 rounded bg-[#FFCB24]/15 border border-[#FFCB24]/30">
                      HỒ SƠ MINH HỌA
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#F7F5FF] mt-1.5">{selectedPro.fullName}</h3>
                  <p className="text-xs text-[#A6A0BF]">{selectedPro.title}</p>
                </div>

                {bookingError && (
                  <div className="p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{bookingError}</span>
                  </div>
                )}

                {/* Slot Selection (Vietnam Timezone) */}
                <div>
                  <label className="text-xs text-[#A6A0BF] font-semibold block mb-1.5">
                    Chọn khung giờ trống (Giờ Việt Nam): <span className="text-[#FF4D8D]">*</span>
                  </label>
                  {selectedPro.availableSlots.length > 0 ? (
                    <select
                      value={bookingTime}
                      onChange={(e) => setBookingTime(e.target.value)}
                      required
                      className="w-full bg-[#090813] border border-[#302848] rounded-xl px-3 py-2 text-xs text-[#F7F5FF] outline-none focus:border-[#6457E8]"
                    >
                      {selectedPro.availableSlots.map((slot, idx) => (
                        <option key={idx} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-xs text-[#FF4D8D] italic">
                      Chuyên gia này hiện đã kín lịch. Vui lòng quay lại sau!
                    </p>
                  )}
                </div>

                {/* Format Selection */}
                <div>
                  <label className="text-xs text-[#A6A0BF] font-semibold block mb-1.5">
                    Hình thức tham vấn:
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "online_video", label: "Video Call", icon: Video },
                      { id: "voice_call", label: "Gọi thoại", icon: Phone },
                      { id: "chat", label: "Nhắn tin", icon: MessageCircle },
                    ].map((fmt) => {
                      const Icon = fmt.icon;
                      const isSelected = bookingFormat === fmt.id;
                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => setBookingFormat(fmt.id as any)}
                          className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1 text-[11px] font-medium transition-all ${
                            isSelected
                              ? "bg-[#211B38] border-[#6457E8] text-[#F7F5FF]"
                              : "bg-[#090813] border-[#302848] text-[#716A8E]"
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
                <div>
                  <label className="text-xs text-[#A6A0BF] font-semibold block mb-1">
                    Ghi chú vấn đề cần chia sẻ (Tùy chọn):
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Mô tả ngắn gọn vấn đề bạn muốn trao đổi cùng chuyên gia..."
                    className="w-full bg-[#090813] border border-[#302848] rounded-xl p-3 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8] resize-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-[#302848]">
                  <button
                    type="button"
                    onClick={() => setSelectedPro(null)}
                    className="px-4 py-2 rounded-xl text-xs text-[#A6A0BF] hover:text-[#F7F5FF]"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingBooking || !bookingTime}
                    className="gradient-btn-gold px-5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
                  >
                    {isSubmittingBooking ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang lưu vào Atlas...</span>
                      </>
                    ) : (
                      <span>Xác nhận đặt lịch</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
