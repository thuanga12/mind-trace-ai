"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  UserCheck,
  Star,
  Award,
  DollarSign,
  RefreshCw,
  AlertCircle,
  ShieldCheck,
  ShieldOff,
  CheckCircle2,
  Clock,
  EyeOff,
  Flag,
  Sparkles,
} from "lucide-react";
import { adminApi, AdminProfessional, AdminProviderReport } from "@/lib/adminApi";

const REASON_LABELS: Record<string, string> = {
  medical_claim: "Quảng cáo chữa trầm cảm / bệnh tâm lý",
  misleading_ads: "Thông tin sai lệch / phóng đại",
  inappropriate_behavior: "Hành vi thiếu tôn trọng",
  scam: "Dấu hiệu lừa đảo / thu phí bất thường",
  other: "Lý do khác",
};

const MOD_BADGE: Record<string, { label: string; cls: string }> = {
  approved: {
    label: "Đã duyệt (Công khai)",
    cls: "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30",
  },
  pending: {
    label: "Chờ duyệt",
    cls: "bg-[#FFCB24]/15 text-[#FFCB24] border-[#FFCB24]/30",
  },
  rejected: {
    label: "Từ chối",
    cls: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  },
  hidden: {
    label: "Đã ẩn",
    cls: "bg-slate-500/20 text-slate-300 border-slate-500/40",
  },
};

export default function AdminProfessionalsPage() {
  const [activeTab, setActiveTab] = useState<"providers" | "reports">("providers");
  const [professionals, setProfessionals] = useState<AdminProfessional[]>([]);
  const [reports, setReports] = useState<AdminProviderReport[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [prosData, reportsData] = await Promise.all([
        adminApi.getProfessionals(),
        adminApi.getProviderReports().catch(() => ({ items: [], total: 0 })),
      ]);
      setProfessionals(prosData);
      setReports(reportsData.items || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Không thể tải dữ liệu kiểm duyệt.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const handleModerate = async (
    pro: AdminProfessional,
    moderation_status: "approved" | "rejected" | "hidden" | "pending",
    provider_type?: "TAROT_READER" | "NUMEROLOGY_READER" | "BOTH"
  ) => {
    try {
      setUpdatingId(pro.id);
      setError(null);
      setSuccessMsg(null);
      const reasonMap: Record<string, string> = {
        approved: "Admin phê duyệt hồ sơ Reader hiển thị công khai",
        rejected: "Admin từ chối hồ sơ do chưa đạt yêu cầu",
        hidden: "Admin ẩn hồ sơ vi phạm / lưu trữ",
        pending: "Chuyển hồ sơ về trạng thái chờ duyệt",
      };
      const res = await adminApi.moderateProfessional(pro.id, {
        moderation_status,
        reason: reasonMap[moderation_status],
        provider_type,
      });
      setProfessionals((prev) =>
        prev.map((item) =>
          item.id === pro.id
            ? {
                ...item,
                is_verified: res.is_verified,
                is_hidden: res.is_hidden,
                moderation_status: res.moderation_status as AdminProfessional["moderation_status"],
                provider_type: res.provider_type as AdminProfessional["provider_type"],
              }
            : item
        )
      );
      setSuccessMsg(`Đã cập nhật hồ sơ "${pro.full_name}" → ${MOD_BADGE[moderation_status]?.label || moderation_status}.`);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Không thể cập nhật trạng thái kiểm duyệt.");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleResolveReport = async (
    rep: AdminProviderReport,
    status: "reviewed" | "action_taken" | "dismissed",
    hideProvider: boolean
  ) => {
    try {
      setUpdatingId(rep.id);
      setError(null);
      setSuccessMsg(null);
      await adminApi.resolveProviderReport(rep.id, {
        status,
        hide_provider: hideProvider,
        admin_note: hideProvider
          ? "Đã xác minh vi phạm và ẩn hồ sơ khỏi danh bạ công khai"
          : `Đã xử lý báo cáo (${status})`,
      });
      await fetchAll();
      setSuccessMsg(
        hideProvider
          ? `Đã xử lý báo cáo và ẩn hồ sơ "${rep.provider_name}" khỏi danh bạ công khai.`
          : `Đã cập nhật trạng thái báo cáo thành "${status}".`
      );
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Không thể xử lý báo cáo.");
    } finally {
      setUpdatingId(null);
    }
  };

  const visiblePros = professionals.filter((p) => {
    const ms = p.moderation_status || (p.is_verified ? "approved" : "pending");
    return statusFilter === "all" || ms === statusFilter;
  });

  const pendingReportsCount = reports.filter((r) => r.status === "pending").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F7F5FF] tracking-tight flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#49C8DC]" />
            <span>Kiểm duyệt Reader Tarot & Thần số học</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Duyệt hồ sơ công khai, từ chối, ẩn hồ sơ vi phạm, quản lý loại dịch vụ và xử lý báo cáo từ người dùng.
          </p>
        </div>

        <button
          onClick={fetchAll}
          disabled={isLoading}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-all disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Main Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#302848] pb-3">
        <button
          onClick={() => setActiveTab("providers")}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
            activeTab === "providers"
              ? "bg-[#6457E8] text-white border-[#6457E8]"
              : "bg-[#171329] text-[#A6A0BF] border-[#302848] hover:text-[#F7F5FF]"
          }`}
        >
          Hồ sơ Reader ({professionals.length})
        </button>
        <button
          onClick={() => setActiveTab("reports")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
            activeTab === "reports"
              ? "bg-[#FF4D8D] text-white border-[#FF4D8D]"
              : "bg-[#171329] text-[#A6A0BF] border-[#302848] hover:text-[#F7F5FF]"
          }`}
        >
          <Flag className="w-3.5 h-3.5" />
          <span>Báo cáo vi phạm ({reports.length})</span>
          {pendingReportsCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-white text-[#FF4D8D] text-[10px]">
              {pendingReportsCount} mới
            </span>
          )}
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

      {activeTab === "providers" ? (
        <>
          {/* Filter Pills */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: "all", label: "Tất cả" },
              { id: "pending", label: "Chờ duyệt" },
              { id: "approved", label: "Đã duyệt" },
              { id: "rejected", label: "Từ chối" },
              { id: "hidden", label: "Đã ẩn" },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  statusFilter === f.id
                    ? "bg-[#49C8DC]/20 border-[#49C8DC] text-[#49C8DC]"
                    : "bg-[#171329] border-[#302848] text-[#A6A0BF]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Grid of Providers */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {isLoading ? (
              <div className="col-span-full p-12 text-center text-xs text-[#716A8E] bg-[#171329] rounded-2xl border border-[#302848]">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
                Đang tải danh sách Reader...
              </div>
            ) : visiblePros.length === 0 ? (
              <div className="col-span-full p-12 text-center text-xs text-[#716A8E] bg-[#171329] rounded-2xl border border-[#302848]">
                Không có hồ sơ nào trong trạng thái này.
              </div>
            ) : (
              visiblePros.map((pro) => {
                const isUpdating = updatingId === pro.id;
                const modStatus = pro.moderation_status || (pro.is_verified ? "approved" : "pending");
                const badge = MOD_BADGE[modStatus] || MOD_BADGE.pending;
                const ptype = pro.provider_type || "BOTH";
                return (
                  <div
                    key={pro.id}
                    className="p-5 rounded-2xl bg-[#171329] border border-[#302848] shadow-card space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border ${badge.cls}`}
                            >
                              {modStatus === "approved" ? (
                                <ShieldCheck className="w-3 h-3" />
                              ) : modStatus === "hidden" ? (
                                <EyeOff className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              {badge.label}
                            </span>
                            {pro.is_demonstration_data && (
                              <span className="text-[10px] px-2 py-0.5 rounded bg-[#FFCB24]/10 text-[#FFCB24] border border-[#FFCB24]/30">
                                Mẫu / Lịch sử cũ
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-[#F7F5FF] mt-2 truncate">{pro.full_name}</h3>
                          <p className="text-xs text-[#A6A0BF] mt-0.5 line-clamp-2">{pro.title || "Reader Tarot & Thần số học"}</p>
                        </div>
                        <div className="flex items-center gap-1 text-xs font-bold text-[#FFCB24] bg-[#FFCB24]/10 px-2 py-1 rounded-lg shrink-0">
                          <Star className="w-3.5 h-3.5 fill-current" />
                          <span>{pro.rating ?? "5.0"}</span>
                        </div>
                      </div>

                      {/* Provider Type Selector */}
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase tracking-wider text-[#716A8E] font-bold">
                          Loại dịch vụ
                        </label>
                        <select
                          value={ptype}
                          disabled={isUpdating}
                          onChange={(e) =>
                            handleModerate(
                              pro,
                              modStatus as any,
                              e.target.value as "TAROT_READER" | "NUMEROLOGY_READER" | "BOTH"
                            )
                          }
                          className="w-full rounded-lg bg-[#090813] border border-[#302848] px-2.5 py-1.5 text-xs text-[#F7F5FF]"
                        >
                          <option value="TAROT_READER">TAROT_READER (Tarot)</option>
                          <option value="NUMEROLOGY_READER">NUMEROLOGY_READER (Thần số học)</option>
                          <option value="BOTH">BOTH (Tarot & Thần số học)</option>
                        </select>
                      </div>

                      <div className="space-y-1.5 text-xs text-[#A6A0BF] pt-2 border-t border-[#302848]/60">
                        <div className="flex items-center gap-2">
                          <Award className="w-3.5 h-3.5 text-[#716A8E]" />
                          <span>
                            {pro.experience_years ?? 0} năm kinh nghiệm • {pro.session_duration_minutes ?? 45} phút/phiên
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <DollarSign className="w-3.5 h-3.5 text-[#49C8DC]" />
                          <span className="font-semibold text-[#49C8DC]">
                            {pro.hourly_rate || pro.consultation_fee || "Chưa cập nhật"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Moderation Actions */}
                    <div className="pt-3 border-t border-[#302848]/60 grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        disabled={isUpdating || modStatus === "approved"}
                        onClick={() => handleModerate(pro, "approved")}
                        className="px-2 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-[11px] font-bold disabled:opacity-40"
                      >
                        Duyệt
                      </button>
                      <button
                        type="button"
                        disabled={isUpdating || modStatus === "rejected"}
                        onClick={() => handleModerate(pro, "rejected")}
                        className="px-2 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-[11px] font-bold disabled:opacity-40"
                      >
                        Từ chối
                      </button>
                      <button
                        type="button"
                        disabled={isUpdating || modStatus === "hidden"}
                        onClick={() => handleModerate(pro, "hidden")}
                        className="px-2 py-2 rounded-xl bg-slate-500/20 hover:bg-slate-500/30 border border-slate-500/40 text-slate-200 text-[11px] font-bold disabled:opacity-40"
                      >
                        Ẩn hồ sơ
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        /* Violation Reports Tab */
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#716A8E] bg-[#171329] rounded-2xl border border-[#302848]">
              Chưa có báo cáo vi phạm nào đối với Reader.
            </div>
          ) : (
            reports.map((rep) => {
              const isUpdating = updatingId === rep.id;
              return (
                <div
                  key={rep.id}
                  className="p-5 rounded-2xl bg-[#171329] border border-[#302848] flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-[#F7F5FF]">{rep.provider_name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 text-[#FF4D8D] font-semibold">
                        {REASON_LABELS[rep.reason_code] || rep.reason_code}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-[#211B38] border border-[#302848] text-[#A6A0BF] uppercase">
                        {rep.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#D7D2EC] leading-relaxed">{rep.description}</p>
                    {rep.admin_note && (
                      <p className="text-[11px] text-[#49C8DC]">Ghi chú xử lý: {rep.admin_note}</p>
                    )}
                  </div>

                  {rep.status === "pending" && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        disabled={isUpdating}
                        onClick={() => handleResolveReport(rep, "action_taken", true)}
                        className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                      >
                        Xử lý & Ẩn Reader
                      </button>
                      <button
                        disabled={isUpdating}
                        onClick={() => handleResolveReport(rep, "reviewed", false)}
                        className="px-3 py-2 rounded-xl bg-[#211B38] border border-[#302848] text-[#F7F5FF] text-xs font-semibold disabled:opacity-50"
                      >
                        Đánh dấu đã xem
                      </button>
                      <button
                        disabled={isUpdating}
                        onClick={() => handleResolveReport(rep, "dismissed", false)}
                        className="px-3 py-2 rounded-xl bg-[#090813] border border-[#302848] text-[#A6A0BF] text-xs font-semibold disabled:opacity-50"
                      >
                        Bỏ qua
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
