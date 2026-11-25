"use client";

import React, { useState, useEffect } from "react";
import {
  UserCheck,
  Star,
  Award,
  Building,
  DollarSign,
  RefreshCw,
  AlertCircle,
  ShieldCheck,
  ShieldOff,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { adminApi, AdminProfessional } from "@/lib/adminApi";

export default function AdminProfessionalsPage() {
  const [professionals, setProfessionals] = useState<AdminProfessional[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchPros = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await adminApi.getProfessionals();
      setProfessionals(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Không thể tải danh sách chuyên gia.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchPros();
  }, []);

  const handleToggleVerify = async (pro: AdminProfessional, nextVerified: boolean) => {
    try {
      setUpdatingId(pro.id);
      setError(null);
      setSuccessMsg(null);
      const reason = nextVerified
        ? "Admin phê duyệt hồ sơ chuyên gia"
        : "Admin thu hồi trạng thái xác minh chuyên gia";
      await adminApi.verifyProfessional(pro.id, nextVerified, reason);
      setProfessionals((prev) =>
        prev.map((item) =>
          item.id === pro.id ? { ...item, is_verified: nextVerified } : item
        )
      );
      setSuccessMsg(
        nextVerified
          ? `Đã phê duyệt xác minh cho chuyên gia "${pro.full_name}".`
          : `Đã thu hồi trạng thái xác minh của "${pro.full_name}".`
      );
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Không thể cập nhật trạng thái xác minh.";
      setError(msg);
    } finally {
      setUpdatingId(null);
    }
  };

  const formatFee = (fee?: string | number | null): string => {
    if (fee === null || fee === undefined || fee === "") return "Chưa cập nhật";
    if (typeof fee === "number") return `${fee.toLocaleString("vi-VN")} VNĐ / phiên`;
    return fee;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F7F5FF] tracking-tight flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#49C8DC]" />
            <span>Danh bạ & Xét duyệt Chuyên gia Tâm lý</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Quản lý đội ngũ chuyên gia và phê duyệt xác minh để cấp quyền nhận lịch hẹn từ người dùng.
          </p>
        </div>

        <button
          onClick={fetchPros}
          disabled={isLoading}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-all disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-4 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center gap-3 text-xs text-[#10B981]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-3 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Grid of Professionals */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          <div className="col-span-full p-12 text-center text-xs text-[#716A8E] bg-[#171329] rounded-2xl border border-[#302848]">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
            Đang tải dữ liệu chuyên gia...
          </div>
        ) : professionals.length === 0 ? (
          <div className="col-span-full p-12 text-center text-xs text-[#716A8E] bg-[#171329] rounded-2xl border border-[#302848]">
            Chưa có chuyên gia nào được cấu hình trong hệ thống.
          </div>
        ) : (
          professionals.map((pro) => {
            const isUpdating = updatingId === pro.id;
            return (
              <div
                key={pro.id}
                className="p-5 rounded-2xl bg-[#171329] border border-[#302848] shadow-card space-y-3 relative hover:border-[#49C8DC]/50 transition-all flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#49C8DC]/15 text-[#49C8DC] border border-[#49C8DC]/30">
                          {pro.title || "Chuyên gia"}
                        </span>
                        {pro.is_verified ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                            <ShieldCheck className="w-3 h-3" />
                            Đã duyệt
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
                            <Clock className="w-3 h-3" />
                            Chờ duyệt
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-[#F7F5FF] mt-2 truncate">
                        {pro.full_name}
                      </h3>
                      <p className="text-xs text-[#A6A0BF] mt-0.5 truncate">
                        {pro.specialty || "Tham vấn tâm lý"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 text-xs font-bold text-[#FFCB24] bg-[#FFCB24]/10 px-2 py-1 rounded-lg shrink-0">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      <span>{pro.rating ?? "5.0"}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-[#716A8E] pt-2 border-t border-[#302848]/60">
                    <div className="flex items-center gap-2">
                      <Building className="w-3.5 h-3.5 text-[#A6A0BF]" />
                      <span className="truncate">{pro.hospital || "Phòng khám tư vấn tâm lý"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Award className="w-3.5 h-3.5 text-[#A6A0BF]" />
                      <span>{pro.experience_years ?? 0} năm kinh nghiệm lâm sàng</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <DollarSign className="w-3.5 h-3.5 text-[#49C8DC]" />
                      <span className="font-semibold text-[#49C8DC]">
                        {formatFee(pro.consultation_fee)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#302848]/60 space-y-2">
                  {pro.is_verified ? (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleToggleVerify(pro, false)}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#FF4D8D]/15 hover:bg-[#FF4D8D]/25 border border-[#FF4D8D]/40 text-[#FF4D8D] text-xs font-bold transition-colors disabled:opacity-50"
                    >
                      <ShieldOff className="w-3.5 h-3.5" />
                      <span>{isUpdating ? "Đang xử lý..." : "Thu hồi xác minh"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleToggleVerify(pro, true)}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-bold transition-colors shadow-glow disabled:opacity-50"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{isUpdating ? "Đang duyệt..." : "Phê duyệt xác minh"}</span>
                    </button>
                  )}

                  {pro.is_demonstration_data && (
                    <span className="text-[9px] px-2 py-0.5 rounded bg-[#FFCB24]/10 text-[#FFCB24] font-medium border border-[#FFCB24]/20 block text-center">
                      (Dữ liệu chuyên gia mẫu chuẩn hóa)
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
