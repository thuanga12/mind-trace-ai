"use client";

import React, { useState, useEffect } from "react";
import { ClipboardCheck, RefreshCw, AlertCircle, BarChart3, ShieldCheck } from "lucide-react";
import { adminApi } from "@/lib/adminApi";

export default function AdminScreeningPage() {
  const [data, setData] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchScreening = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await adminApi.getScreeningSummary();
      setData(res);
    } catch (err: any) {
      setError(err.message || "Không thể tải dữ liệu sàng lọc.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchScreening();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F7F5FF] tracking-tight flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#49C8DC]" />
            <span>Thống kê Sàng lọc Tâm lý Chuẩn hóa</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Tổng hợp dữ liệu thang đo tâm lý PHQ-9, GAD-7 và ISI. Bảo đảm không để lộ dữ liệu nhạy cảm cá nhân.
          </p>
        </div>

        <button
          onClick={fetchScreening}
          disabled={isLoading}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-all disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-3 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] shadow-card">
          <span className="text-xs font-semibold text-[#A6A0BF]">Tổng số lượt kiểm tra</span>
          <p className="text-3xl font-extrabold text-[#F7F5FF] mt-2">
            {isLoading ? "..." : (data?.total ?? 0)}
          </p>
        </div>
        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] shadow-card">
          <span className="text-xs font-semibold text-[#A6A0BF]">Trầm cảm (PHQ-9)</span>
          <p className="text-3xl font-extrabold text-[#6457E8] mt-2">
            {isLoading ? "..." : (data?.scales?.["PHQ-9"] ?? 0)}
          </p>
        </div>
        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] shadow-card">
          <span className="text-xs font-semibold text-[#A6A0BF]">Lo âu (GAD-7)</span>
          <p className="text-3xl font-extrabold text-[#49C8DC] mt-2">
            {isLoading ? "..." : (data?.scales?.["GAD-7"] ?? 0)}
          </p>
        </div>
        <div className="p-5 rounded-2xl bg-[#171329] border border-[#302848] shadow-card">
          <span className="text-xs font-semibold text-[#A6A0BF]">Mất ngủ (ISI)</span>
          <p className="text-3xl font-extrabold text-[#FFCB24] mt-2">
            {isLoading ? "..." : (data?.scales?.["ISI"] ?? 0)}
          </p>
        </div>
      </div>

      {/* Recent Screenings Table */}
      <div className="rounded-2xl bg-[#171329] border border-[#302848] overflow-hidden shadow-card">
        <div className="p-4 border-b border-[#302848] flex items-center justify-between">
          <h2 className="text-xs font-bold text-[#F7F5FF] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#49C8DC]" />
            <span>Lượt sàng lọc gần đây (Dữ liệu tổng hợp tối thiểu)</span>
          </h2>
          <span className="text-[10px] text-[#716A8E] flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#49C8DC]" />
            <span>Bảo mật y tế tuân thủ</span>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#090813] border-b border-[#302848] text-[#716A8E] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3 font-semibold">Thang đo</th>
                <th className="px-4 py-3 font-semibold">Điểm số</th>
                <th className="px-4 py-3 font-semibold">Mức độ phân loại</th>
                <th className="px-4 py-3 font-semibold">Thời điểm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#302848]/60">
              {isLoading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-[#716A8E]">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : !data?.recent_screenings || data.recent_screenings.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-[#716A8E]">
                    Chưa có bài sàng lọc nào được ghi nhận.
                  </td>
                </tr>
              ) : (
                data.recent_screenings.map((s: any) => (
                  <tr key={s.id} className="hover:bg-[#211B38]/40 transition-colors">
                    <td className="px-4 py-3 font-bold text-[#F7F5FF]">{s.scale_code}</td>
                    <td className="px-4 py-3 font-semibold text-[#49C8DC]">{s.score}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#211B38] text-[#A6A0BF] border border-[#302848]">
                        {s.severity_level || "Chưa phân loại"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#716A8E]">
                      {s.created_at ? new Date(s.created_at).toLocaleString("vi-VN") : "N/A"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
