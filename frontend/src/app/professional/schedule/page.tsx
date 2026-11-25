"use client";

import React, { useState, useEffect } from "react";
import {
  Clock,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Info,
  CalendarOff,
} from "lucide-react";
import {
  professionalApi,
  ScheduleData,
  getErrorMessage,
} from "@/lib/professionalApi";

const DAYS_OF_WEEK = [
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
  "Chủ Nhật",
];

export default function ProfessionalSchedulePage() {
  const [schedule, setSchedule] = useState<ScheduleData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Add slot form (formatted as unified string slot matching backend schema)
  const [newDay, setNewDay] = useState("Thứ Hai");
  const [newStartTime, setNewStartTime] = useState("09:00");
  const [newEndTime, setNewEndTime] = useState("10:00");
  const [isAddingSlot, setIsAddingSlot] = useState(false);

  // Days off form
  const [newDayOff, setNewDayOff] = useState("");
  const [isUpdatingDaysOff, setIsUpdatingDaysOff] = useState(false);

  useEffect(() => {
    const loadSchedule = async () => {
      setIsLoading(true);
      try {
        const data = await professionalApi.getSchedule();
        setSchedule(data);
      } catch (err: unknown) {
        setErrorMsg(getErrorMessage(err, "Không thể tải lịch làm việc."));
      } finally {
        setIsLoading(false);
      }
    };

    void loadSchedule();
  }, []);

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    if (newStartTime >= newEndTime) {
      setErrorMsg("Giờ kết thúc phải lớn hơn giờ bắt đầu.");
      return;
    }

    const formattedSlot = `${newDay}: ${newStartTime} - ${newEndTime} (GMT+7)`;

    if (schedule?.available_slots.includes(formattedSlot)) {
      setErrorMsg("Khung giờ này đã tồn tại trong lịch của bạn.");
      return;
    }

    setIsAddingSlot(true);
    try {
      const updated = await professionalApi.addSlot(formattedSlot);
      setSchedule((prev) => ({
        available_slots: updated.available_slots,
        days_off: prev?.days_off ?? [],
      }));
      setSuccessMsg("Thêm khung giờ làm việc thành công!");
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err, "Không thể thêm khung giờ."));
    } finally {
      setIsAddingSlot(false);
    }
  };

  const handleDeleteSlot = async (slot: string) => {
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const updated = await professionalApi.deleteSlot(slot);
      setSchedule((prev) => ({
        available_slots: updated.available_slots,
        days_off: prev?.days_off ?? [],
      }));
      setSuccessMsg("Đã xóa khung giờ làm việc.");
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (err: unknown) {
      setErrorMsg(
        getErrorMessage(err, "Không thể xóa khung giờ. Có thể đã có lịch hẹn được xác nhận.")
      );
    }
  };

  const handleAddDayOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDayOff) return;
    setErrorMsg("");
    setSuccessMsg("");

    const current = schedule?.days_off || [];
    if (current.includes(newDayOff)) {
      setErrorMsg("Ngày nghỉ này đã có trong danh sách.");
      return;
    }

    const nextDays = [...current, newDayOff].sort();
    setIsUpdatingDaysOff(true);
    try {
      const updated = await professionalApi.updateDaysOff(nextDays);
      setSchedule((prev) => ({
        available_slots: prev?.available_slots ?? [],
        days_off: updated.days_off,
      }));
      setNewDayOff("");
      setSuccessMsg("Đã thêm ngày nghỉ thành công.");
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err, "Không thể cập nhật ngày nghỉ."));
    } finally {
      setIsUpdatingDaysOff(false);
    }
  };

  const handleRemoveDayOff = async (dayStr: string) => {
    setErrorMsg("");
    setSuccessMsg("");
    const nextDays = (schedule?.days_off || []).filter((d) => d !== dayStr);
    try {
      const updated = await professionalApi.updateDaysOff(nextDays);
      setSchedule((prev) => ({
        available_slots: prev?.available_slots ?? [],
        days_off: updated.days_off,
      }));
      setSuccessMsg("Đã xóa ngày nghỉ.");
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err, "Không thể cập nhật ngày nghỉ."));
    }
  };

  if (isLoading) {
    return (
      <div className="py-16 text-center text-xs text-[#A6A0BF]">
        Đang tải cấu hình lịch làm việc...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-[#F7F5FF]">Quản Lý Lịch Làm Việc & Giờ Rảnh</h1>
        <p className="text-xs text-[#A6A0BF] mt-1">
          Thiết lập các khung giờ rảnh hàng tuần và ngày nghỉ để người dùng có thể đặt lịch hẹn tư vấn
        </p>
      </div>

      {successMsg && (
        <div className="p-4 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 text-[#FF4D8D] text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Grid: Slots Management & Days Off */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Weekly Slots Display & Add */}
        <div className="lg:col-span-2 space-y-6">
          {/* Add Slot Form */}
          <div className="astra-card p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#F7F5FF] flex items-center gap-2 border-b border-[#302848] pb-3">
              <Plus className="w-4 h-4 text-[#49C8DC]" />
              <span>Thêm khung giờ rảnh hàng tuần</span>
            </h2>

            <form onSubmit={handleAddSlot} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-[#A6A0BF] mb-1">
                  Thứ trong tuần
                </label>
                <select
                  value={newDay}
                  onChange={(e) => setNewDay(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#49C8DC]"
                >
                  {DAYS_OF_WEEK.map((label) => (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#A6A0BF] mb-1">
                  Bắt đầu
                </label>
                <input
                  type="time"
                  value={newStartTime}
                  onChange={(e) => setNewStartTime(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#49C8DC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#A6A0BF] mb-1">
                  Kết thúc
                </label>
                <input
                  type="time"
                  value={newEndTime}
                  onChange={(e) => setNewEndTime(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#49C8DC]"
                />
              </div>

              <button
                type="submit"
                disabled={isAddingSlot}
                className="w-full px-4 py-2 rounded-xl bg-[#6457E8] hover:bg-[#786DF0] text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-glow disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>{isAddingSlot ? "Đang thêm..." : "Thêm giờ"}</span>
              </button>
            </form>
          </div>

          {/* Current Slots List */}
          <div className="astra-card p-5 space-y-5">
            <h2 className="text-sm font-bold text-[#F7F5FF] flex items-center gap-2 border-b border-[#302848] pb-3">
              <Clock className="w-4 h-4 text-[#FFCB24]" />
              <span>Khung giờ đang áp dụng ({schedule?.available_slots.length ?? 0})</span>
            </h2>

            {(schedule?.available_slots || []).length === 0 ? (
              <p className="text-xs text-[#716A8E] italic">Chưa có khung giờ làm việc nào được cấu hình.</p>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {(schedule?.available_slots || []).map((slot) => (
                  <div
                    key={slot}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#211B38] border border-[#6457E8]/40 text-xs text-[#F7F5FF]"
                  >
                    <Clock className="w-3.5 h-3.5 text-[#FFCB24]" />
                    <span className="font-mono font-medium">{slot}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteSlot(slot)}
                      className="p-1 text-[#A6A0BF] hover:text-[#FF4D8D] transition-colors"
                      title="Xóa khung giờ này"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Days Off Section */}
        <div className="space-y-6">
          <div className="astra-card p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#F7F5FF] flex items-center gap-2 border-b border-[#302848] pb-3">
              <CalendarOff className="w-4 h-4 text-[#FF4D8D]" />
              <span>Ngày nghỉ / Tạm ngưng tư vấn</span>
            </h2>

            <form onSubmit={handleAddDayOff} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#A6A0BF] mb-1">
                  Chọn ngày nghỉ
                </label>
                <input
                  type="date"
                  value={newDayOff}
                  onChange={(e) => setNewDayOff(e.target.value)}
                  required
                  min={new Date().toISOString().split("T")[0]}
                  className="w-full px-3 py-2 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#FF4D8D]"
                />
              </div>

              <button
                type="submit"
                disabled={isUpdatingDaysOff}
                className="w-full px-4 py-2 rounded-xl bg-[#FF4D8D]/20 hover:bg-[#FF4D8D]/30 border border-[#FF4D8D]/50 text-[#FF4D8D] font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>{isUpdatingDaysOff ? "Đang lưu..." : "Thêm ngày nghỉ"}</span>
              </button>
            </form>

            <div className="space-y-2 pt-2 border-t border-[#302848]">
              <p className="text-[11px] font-bold text-[#A6A0BF]">Danh sách ngày nghỉ đã chọn:</p>
              {(schedule?.days_off || []).length === 0 ? (
                <p className="text-xs text-[#716A8E] italic">Không có ngày nghỉ nào sắp tới.</p>
              ) : (
                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {(schedule?.days_off || []).map((dayStr) => (
                    <div
                      key={dayStr}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#171329] border border-[#302848] text-xs text-[#F7F5FF]"
                    >
                      <span className="font-mono">{dayStr}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDayOff(dayStr)}
                        className="p-1 text-[#A6A0BF] hover:text-[#FF4D8D] transition-colors"
                        title="Xóa ngày nghỉ"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Guidance note */}
          <div className="p-4 rounded-2xl bg-[#171329] border border-[#302848] space-y-2 text-xs">
            <h4 className="font-bold text-[#49C8DC] flex items-center gap-1.5">
              <Info className="w-4 h-4" />
              <span>Nguyên tắc bảo vệ lịch hẹn</span>
            </h4>
            <p className="text-[#A6A0BF] text-[11px] leading-relaxed">
              Hệ thống sẽ không cho phép xóa khung giờ nếu có lịch hẹn đã được xác nhận với khách hàng trong khung giờ đó nhằm bảo vệ trải nghiệm của người dùng.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
