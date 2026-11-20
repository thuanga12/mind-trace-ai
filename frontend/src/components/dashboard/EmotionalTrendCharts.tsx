"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { TrendingUp, PieChart as PieIcon, Info, RefreshCw, AlertCircle, Activity } from "lucide-react";
import { INITIAL_DASHBOARD_DATA } from "@/lib/mockData";
import { useAuth } from "@/features/auth/AuthContext";
import { fetchWithAuth } from "@/lib/api";

export function EmotionalTrendCharts() {
  const { isAuthenticated, isDemoMode } = useAuth();
  const [range, setRange] = useState<"7d" | "30d">("7d");
  const [overview, setOverview] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOverview = useCallback(async (selectedRange: "7d" | "30d") => {
    if (!isAuthenticated || isDemoMode) {
      setOverview(INITIAL_DASHBOARD_DATA);
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    const days = selectedRange === "7d" ? 7 : 30;

    try {
      const res = await fetchWithAuth(`/api/v1/dashboard/overview?days=${days}`);
      if (res.ok) {
        const data = await res.json();
        setOverview(data);
      } else {
        setErrorMsg("Không thể tải dữ liệu phân tích cảm xúc từ máy chủ.");
      }
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ MongoDB Atlas khi tải biểu đồ.");
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, isDemoMode]);

  useEffect(() => {
    loadOverview(range);
  }, [loadOverview, range]);

  // Listen for real-time checkin updates dispatched from EmotionalCheckinCard
  useEffect(() => {
    const handleCheckinUpdate = () => {
      loadOverview(range);
    };
    if (typeof window !== "undefined") {
      window.addEventListener("mindtrace_checkin_updated", handleCheckinUpdate);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("mindtrace_checkin_updated", handleCheckinUpdate);
      }
    };
  }, [loadOverview, range]);

  const trendsData = overview?.mood_trends || [];
  const pieData = overview?.emotion_distribution || [];
  const moodAvg = overview?.weekly_mood_average || 0;
  const energyAvg = overview?.energy_average || 0;
  const totalCheckins = overview?.checkins_count || 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* 2-column Area Chart: Emotional & Energy Trend */}
      <div className="astra-card p-6 lg:col-span-2 flex flex-col justify-between">
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#302848] mb-4 gap-2">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-[#6457E8]/20 text-[#6457E8]">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#F7F5FF]">Xu hướng Cảm xúc & Năng lượng</h3>
                <p className="text-[11px] text-[#A6A0BF]">Theo dõi sự biến thiên tâm trạng và thể lực người dùng tự ghi nhận</p>
              </div>
            </div>

            {/* Filter buttons */}
            <div className="flex items-center gap-1 bg-[#090813] p-1 rounded-lg border border-[#302848]">
              <button
                type="button"
                onClick={() => setRange("7d")}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  range === "7d" ? "bg-[#211B38] text-[#F7F5FF] border border-[#6457E8]/40" : "text-[#716A8E]"
                }`}
              >
                7 ngày
              </button>
              <button
                type="button"
                onClick={() => setRange("30d")}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  range === "30d" ? "bg-[#211B38] text-[#F7F5FF] border border-[#6457E8]/40" : "text-[#716A8E]"
                }`}
              >
                30 ngày
              </button>
            </div>
          </div>

          {/* Error notice */}
          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/40 text-xs text-[#FF4D8D] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => loadOverview(range)}
                className="underline text-[11px] hover:text-white"
              >
                Thử lại
              </button>
            </div>
          )}

          {/* Metric Highlights */}
          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="p-3 rounded-xl bg-[#090813] border border-[#302848]">
              <span className="text-[10px] text-[#716A8E]">Tâm trạng TB</span>
              <p className="text-lg font-bold text-[#6457E8] mt-0.5">
                {moodAvg > 0 ? `${moodAvg} / 5.0` : "--"}
              </p>
              <span className="text-[9px] text-[#A6A0BF]">
                {moodAvg >= 4 ? "Tích cực" : moodAvg >= 3 ? "Bình ổn" : moodAvg > 0 ? "Trầm lắng" : "Chưa có"}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#090813] border border-[#302848]">
              <span className="text-[10px] text-[#716A8E]">Năng lượng TB</span>
              <p className="text-lg font-bold text-[#FFCB24] mt-0.5">
                {energyAvg > 0 ? `${energyAvg} / 5.0` : "--"}
              </p>
              <span className="text-[9px] text-[#A6A0BF]">
                {energyAvg >= 4 ? "Tràn đầy" : energyAvg >= 3 ? "Ổn định" : energyAvg > 0 ? "Suy giảm" : "Chưa có"}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#090813] border border-[#302848]">
              <span className="text-[10px] text-[#716A8E]">Tổng điểm danh</span>
              <p className="text-lg font-bold text-[#49C8DC] mt-0.5">{totalCheckins}</p>
              <span className="text-[9px] text-[#10B981]">Lưu trên MongoDB</span>
            </div>
          </div>

          {/* Chart Container / Loading / Empty */}
          {isLoading ? (
            <div className="h-64 w-full flex items-center justify-center text-xs text-[#A6A0BF] gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-[#6457E8]" />
              <span>Đang tải biểu đồ cảm xúc từ MongoDB Atlas...</span>
            </div>
          ) : trendsData.length === 0 ? (
            <div className="h-64 w-full flex flex-col items-center justify-center text-center p-6 space-y-2 border border-dashed border-[#302848] rounded-xl">
              <Activity className="w-8 h-8 text-[#716A8E]" />
              <p className="text-xs font-semibold text-[#F7F5FF]">Chưa có dữ liệu điểm danh trong {range === "7d" ? "7 ngày" : "30 ngày"} qua</p>
              <p className="text-[11px] text-[#A6A0BF] max-w-xs">
                Hãy thực hiện điểm danh ở khung bên cạnh để bắt đầu xây dựng biểu đồ tiến trình cảm xúc của riêng bạn.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendsData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorMood" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6457E8" stopOpacity={0.6} />
                      <stop offset="95%" stopColor="#6457E8" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="colorEnergy" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FFCB24" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#FFCB24" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="day" stroke="#716A8E" fontSize={11} tickLine={false} />
                  <YAxis stroke="#716A8E" fontSize={11} domain={[0, 5]} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#171329",
                      borderColor: "#302848",
                      borderRadius: "12px",
                      color: "#F7F5FF",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="mood"
                    name="Tâm trạng (1-5)"
                    stroke="#6457E8"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#colorMood)"
                  />
                  <Area
                    type="monotone"
                    dataKey="energy"
                    name="Mức năng lượng (1-5)"
                    stroke="#FFCB24"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorEnergy)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <p className="text-[10px] text-[#716A8E] flex items-center gap-1.5 pt-3 border-t border-[#302848] mt-3">
          <Info className="w-3.5 h-3.5 text-[#49C8DC] flex-shrink-0" />
          <span>Biểu đồ phản ánh trung thực tâm trạng và mức năng lượng người dùng tự ghi nhận.</span>
        </p>
      </div>

      {/* 1-column Donut Chart: Emotion Breakdown */}
      <div className="astra-card p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-3 border-b border-[#302848] mb-4">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-[#FFCB24]/20 text-[#FFCB24]">
                <PieIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#F7F5FF]">Phân bổ Cảm xúc</h3>
                <p className="text-[11px] text-[#A6A0BF]">Tỷ lệ các trạng thái tâm trạng</p>
              </div>
            </div>
          </div>

          {isLoading ? (
            <div className="h-56 w-full flex items-center justify-center text-xs text-[#A6A0BF]">
              <RefreshCw className="w-4 h-4 animate-spin text-[#FFCB24]" />
            </div>
          ) : pieData.length === 0 ? (
            <div className="h-56 w-full flex flex-col items-center justify-center text-center p-4 text-[#A6A0BF] text-xs">
              <PieIcon className="w-6 h-6 text-[#716A8E] mb-2" />
              <span>Chưa có dữ liệu phân bổ</span>
            </div>
          ) : (
            <>
              <div className="h-56 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {pieData.map((entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={entry.color} stroke="#171329" strokeWidth={2} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any) => [`${val}%`, "Tỷ lệ"]}
                      contentStyle={{
                        backgroundColor: "#171329",
                        borderColor: "#302848",
                        borderRadius: "12px",
                        color: "#F7F5FF",
                        fontSize: "11px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Legend */}
              <div className="space-y-1.5 mt-2">
                {pieData.map((item: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="text-[#A6A0BF]">{item.name}</span>
                    </div>
                    <span className="font-semibold text-[#F7F5FF]">{item.value}%</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="pt-3 border-t border-[#302848] mt-3">
          <span className="text-[10px] text-[#716A8E]">Tổng hợp từ các điểm danh gần nhất của tài khoản.</span>
        </div>
      </div>
    </div>
  );
}
