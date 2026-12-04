"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Calendar,
  RefreshCw,
  AlertCircle,
  Clock,
  CheckCircle2,
  Video,
  Plus,
  Trash2,
  XCircle,
  Sparkles,
} from "lucide-react";
import { adminApi, AdminProviderSchedule } from "@/lib/adminApi";

const STATUS_META: Record<string, { label: string; cls: string }> = {
  confirmed: { label: "Đã xác nhận", cls: "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30" },
  pending: { label: "Chờ xử lý", cls: "bg-[#FFCB24]/15 text-[#FFCB24] border-[#FFCB24]/30" },
  completed: { label: "Hoàn tất", cls: "bg-[#49C8DC]/15 text-[#49C8DC] border-[#49C8DC]/30" },
  cancelled: { label: "Đã hủy", cls: "bg-rose-500/15 text-rose-400 border-rose-500/30" },
  rejected: { label: "Từ chối", cls: "bg-rose-500/15 text-rose-400 border-rose-500/30" },
};

export default function AdminAppointmentsPage() {
  const [activeTab, setActiveTab] = useState<"schedules" | "appointments">("schedules");
  const [schedules, setSchedules] = useState<AdminProviderSchedule[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [total, setTotal] = useState<number>(0);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [providerFilter, setProviderFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  // UI state
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [newSlotByPro, setNewSlotByPro] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [schedData, aptData] = await Promise.all([
        adminApi.getProviderSchedules(),
        adminApi.getAppointments(statusFilter, providerFilter, categoryFilter),
      ]);
      setSchedules(schedData || []);
      setAppointments(aptData.items || []);
      setTotal(aptData.total || 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Không thể tải dữ liệu quản lý lịch.");
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, providerFilter, categoryFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAddSlot = async (proId: string) => {
    const slot = (newSlotByPro[proId] || "").trim();
    if (!slot) return;
    try {
      setBusyId(`add:${proId}`);
      setError(null);
      setSuccessMsg(null);
      await adminApi.addProviderSlot(proId, slot);
      setNewSlotByPro((prev) => ({ ...prev, [proId]: "" }));
      setSuccessMsg(`Đã thêm khung giờ "${slot}" thành công.`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Không thể thêm khung giờ.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSlot = async (proId: string, slot: string) => {
    if (!window.confirm(`Xóa khung giờ "${slot}" khỏi lịch làm việc của Reader này?`)) return;
    try {
      setBusyId(`del:${proId}:${slot}`);
      setError(null);
      setSuccessMsg(null);
      await adminApi.deleteProviderSlot(proId, slot);
      setSuccessMsg(`Đã xóa khung giờ "${slot}".`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Không thể xóa khung giờ.");
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateAptStatus = async (
    aptId: string,
    nextStatus: "confirmed" | "completed" | "cancelled" | "rejected"
  ) => {
    try {
      setBusyId(`apt:${aptId}`);
      setError(null);
      setSuccessMsg(null);
      await adminApi.updateAppointmentStatus(aptId, nextStatus);
      setSuccessMsg(`Đã cập nhật lịch hẹn sang trạng thái "${STATUS_META[nextStatus]?.label || nextStatus}".`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Không thể cập nhật trạng thái lịch hẹn.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F7F5FF] tracking-tight flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#FFCB24]" />
            <span>Quản lý Lịch Đăng Ký & Lịch Hẹn Reader</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Quản lý khung giờ làm việc đã đăng ký của từng Reader (Tarot & Thần số học) và điều phối các phiên đặt lịch của khách.
          </p>
        </div>

        <button
          onClick={loadAll}
          disabled={isLoading}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-all disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#302848] pb-3">
        <button
          onClick={() => setActiveTab("schedules")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
            activeTab === "schedules"
              ? "bg-[#6457E8] text-white border-[#6457E8]"
              : "bg-[#171329] text-[#A6A0BF] border-[#302848] hover:text-[#F7F5FF]"
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Khung giờ đăng ký của Reader ({schedules.length})</span>
        </button>
        <button
          onClick={() => setActiveTab("appointments")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
            activeTab === "appointments"
              ? "bg-[#49C8DC] text-black border-[#49C8DC]"
              : "bg-[#171329] text-[#A6A0BF] border-[#302848] hover:text-[#F7F5FF]"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Lịch hẹn khách đã đặt ({total})</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center gap-2.5 text-xs text-[#10B981]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-2.5 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {activeTab === "schedules" ? (
        /* TAB 1: REGISTERED WORKING SLOTS PER READER */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {isLoading && schedules.length === 0 ? (
            <div className="col-span-full p-12 text-center text-xs text-[#716A8E] bg-[#171329] rounded-2xl border border-[#302848]">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
              Đang tải lịch đăng ký của các Reader...
            </div>
          ) : (
            schedules.map((pro) => {
              const bookedSet = new Set(pro.booked_slots || []);
              return (
                <div
                  key={pro.id}
                  className="p-5 rounded-2xl bg-[#171329] border border-[#302848] space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-[#F7F5FF]">{pro.full_name}</h3>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-[#6457E8]/20 text-[#A79BFF] border border-[#6457E8]/40 font-semibold">
                            {pro.provider_type}
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded border font-semibold ${
                              pro.moderation_status === "approved"
                                ? "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30"
                                : pro.moderation_status === "hidden"
                                ? "bg-slate-500/20 text-slate-300 border-slate-500/40"
                                : "bg-[#FFCB24]/15 text-[#FFCB24] border-[#FFCB24]/30"
                            }`}
                          >
                            {pro.moderation_status}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#A6A0BF] mt-0.5">
                          Còn trống <strong className="text-[#10B981]">{pro.free_slots.length}</strong> /{" "}
                          <strong>{pro.available_slots.length}</strong> khung giờ • Tổng{" "}
                          <strong>{pro.total_appointments}</strong> lượt đặt
                        </p>
                      </div>
                    </div>

                    {/* Registered Slots List */}
                    <div className="space-y-1.5">
                      <p className="text-[10px] uppercase tracking-wider font-bold text-[#716A8E]">
                        Các khung giờ đã đăng ký
                      </p>
                      {pro.available_slots.length === 0 ? (
                        <p className="text-xs text-[#716A8E] italic">Chưa đăng ký khung giờ nào.</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {pro.available_slots.map((slot) => {
                            const isBooked = bookedSet.has(slot);
                            return (
                              <div
                                key={slot}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] ${
                                  isBooked
                                    ? "bg-[#FFCB24]/10 border-[#FFCB24]/40 text-[#FFCB24]"
                                    : "bg-[#090813] border-[#302848] text-[#F7F5FF]"
                                }`}
                              >
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>{slot}</span>
                                {isBooked ? (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#FFCB24]/20">
                                    Đã đặt
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyId === `del:${pro.id}:${slot}`}
                                    onClick={() => handleDeleteSlot(pro.id, slot)}
                                    className="text-[#716A8E] hover:text-rose-400 transition-colors"
                                    title="Xóa khung giờ trống"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Admin Add New Slot */}
                  <div className="pt-3 border-t border-[#302848]/60 flex items-center gap-2">
                    <input
                      type="text"
                      value={newSlotByPro[pro.id] || ""}
                      onChange={(e) =>
                        setNewSlotByPro((prev) => ({ ...prev, [pro.id]: e.target.value }))
                      }
                      placeholder="VD: Thứ Bảy: 20:00 - 20:45 (GMT+7)"
                      className="flex-1 rounded-xl bg-[#090813] border border-[#302848] px-3 py-2 text-xs text-[#F7F5FF] focus:outline-none focus:border-[#6457E8]"
                    />
                    <button
                      type="button"
                      disabled={busyId === `add:${pro.id}` || !(newSlotByPro[pro.id] || "").trim()}
                      onClick={() => handleAddSlot(pro.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#6457E8] hover:bg-[#786DF0] text-white text-xs font-bold disabled:opacity-40 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm giờ</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* TAB 2: ALL BOOKED APPOINTMENTS WITH ADMIN CONTROLS */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
              className="bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs rounded-xl px-3 py-2"
            >
              <option value="ALL">Tất cả Reader</option>
              {schedules.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs rounded-xl px-3 py-2"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="confirmed">Đã xác nhận</option>
              <option value="pending">Chờ xử lý</option>
              <option value="completed">Hoàn tất</option>
              <option value="cancelled">Đã hủy</option>
              <option value="rejected">Từ chối</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs rounded-xl px-3 py-2"
            >
              <option value="ALL">Tất cả loại lịch</option>
              <option value="TAROT_NUMEROLOGY">Tarot & Thần số học</option>
              <option value="LEGACY_CONSULTATION">Lịch sử tư vấn cũ</option>
            </select>
          </div>

          <div className="rounded-2xl bg-[#171329] border border-[#302848] overflow-hidden shadow-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#090813] border-b border-[#302848] text-[#716A8E] uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Khách hàng</th>
                    <th className="px-4 py-3 font-semibold">Reader</th>
                    <th className="px-4 py-3 font-semibold">Dịch vụ</th>
                    <th className="px-4 py-3 font-semibold">Khung giờ</th>
                    <th className="px-4 py-3 font-semibold">Hình thức</th>
                    <th className="px-4 py-3 font-semibold">Trạng thái</th>
                    <th className="px-4 py-3 font-semibold text-right">Điều phối</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#302848]/60">
                  {appointments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-[#716A8E]">
                        Không có lịch hẹn nào khớp bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    appointments.map((apt) => {
                      const st = STATUS_META[apt.status] || {
                        label: apt.status,
                        cls: "bg-[#49C8DC]/15 text-[#49C8DC] border-[#49C8DC]/30",
                      };
                      const isBusy = busyId === `apt:${apt.id}`;
                      return (
                        <tr key={apt.id} className="hover:bg-[#211B38]/40 transition-colors">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#F7F5FF]">{apt.user_name}</p>
                            <p className="text-[10px] text-[#716A8E]">{apt.user_email}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#49C8DC]">{apt.professional_name}</p>
                            <p className="text-[10px] text-[#716A8E]">{apt.professional_id}</p>
                          </td>
                          <td className="px-4 py-3">
                            {apt.service_category === "LEGACY_CONSULTATION" ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-500/20 text-slate-300 border border-slate-500/40">
                                Lịch sử cũ
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#6457E8]/20 text-[#A79BFF] border border-[#6457E8]/40">
                                {apt.service_type}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#F7F5FF] whitespace-nowrap">
                            {apt.scheduled_time}
                          </td>
                          <td className="px-4 py-3">
                            <span className="flex items-center gap-1 text-[11px] text-[#A6A0BF]">
                              <Video className="w-3.5 h-3.5 text-[#6457E8]" />
                              <span>{apt.format || "online"}</span>
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${st.cls}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                            {apt.status !== "completed" && apt.status !== "cancelled" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateAptStatus(apt.id, "completed")}
                                className="px-2.5 py-1 rounded-lg bg-[#10B981]/20 hover:bg-[#10B981]/30 border border-[#10B981]/40 text-[#10B981] text-[11px] font-bold disabled:opacity-40"
                              >
                                Hoàn tất
                              </button>
                            )}
                            {apt.status !== "cancelled" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateAptStatus(apt.id, "cancelled")}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-400 text-[11px] font-bold disabled:opacity-40"
                              >
                                <XCircle className="w-3 h-3" />
                                <span>Hủy</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
