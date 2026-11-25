"use client";

import React, { useState, useEffect } from "react";
import {
  ScrollText,
  Search,
  Filter,
  RefreshCw,
  AlertCircle,
  Clock,
  Shield,
  User,
  Activity,
} from "lucide-react";
import { adminApi, AdminAuditLog } from "@/lib/adminApi";

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [actionFilter, setActionFilter] = useState<string>("ALL");
  const [adminEmailFilter, setAdminEmailFilter] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLogs = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await adminApi.getAuditLogs(
        actionFilter !== "ALL" ? actionFilter : undefined,
        adminEmailFilter.trim() || undefined
      );
      setLogs(data);
    } catch (err: any) {
      setError(err.message || "Không thể tải nhật ký kiểm toán.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [actionFilter]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLogs();
  };

  const getActionBadgeColor = (action: string) => {
    if (action.includes("LOCK") || action.includes("HIDE")) {
      return "bg-[#FF4D8D]/15 text-[#FF4D8D] border-[#FF4D8D]/30";
    }
    if (action.includes("ROLE") || action.includes("BOOTSTRAP")) {
      return "bg-[#FFCB24]/15 text-[#FFCB24] border-[#FFCB24]/30";
    }
    if (action.includes("UNLOCK") || action.includes("UNHIDE")) {
      return "bg-[#49C8DC]/15 text-[#49C8DC] border-[#49C8DC]/30";
    }
    return "bg-[#6457E8]/15 text-[#6457E8] border-[#6457E8]/30";
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F7F5FF] tracking-tight flex items-center gap-2">
            <ScrollText className="w-5 h-5 text-[#FFCB24]" />
            <span>Nhật ký Hệ thống (Audit Logs)</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Ghi nhận bất biến mọi thao tác quản trị, nâng quyền, khóa tài khoản, xử lý kiểm duyệt để bảo đảm an ninh hệ thống.
          </p>
        </div>

        <button
          onClick={fetchLogs}
          disabled={isLoading}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-all disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-2xl bg-[#171329] border border-[#302848] flex flex-col md:flex-row gap-3">
        <form onSubmit={handleSearch} className="flex-1 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={adminEmailFilter}
              onChange={(e) => setAdminEmailFilter(e.target.value)}
              placeholder="Lọc theo email Admin thực hiện..."
              className="w-full bg-[#090813] border border-[#302848] text-[#F7F5FF] placeholder-[#716A8E] text-xs rounded-xl pl-9 pr-4 py-2.5 focus:outline-none focus:border-[#6457E8]"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-[#6457E8] hover:bg-[#6457E8]/80 text-white font-semibold text-xs transition-colors shrink-0"
          >
            Lọc email
          </button>
        </form>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="bg-[#090813] border border-[#302848] text-[#F7F5FF] text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-[#6457E8]"
        >
          <option value="ALL">Tất cả hành động</option>
          <option value="LOCK_USER">LOCK_USER (Khóa người dùng)</option>
          <option value="UNLOCK_USER">UNLOCK_USER (Mở khóa người dùng)</option>
          <option value="CHANGE_USER_ROLE">CHANGE_USER_ROLE (Thay đổi quyền)</option>
          <option value="MODERATE_POST_HIDE">MODERATE_POST_HIDE (Ẩn bài viết)</option>
          <option value="MODERATE_POST_UNHIDE">MODERATE_POST_UNHIDE (Bỏ ẩn bài)</option>
          <option value="MODERATE_REPORT_DISMISS">MODERATE_REPORT_DISMISS (Bỏ qua báo cáo)</option>
          <option value="BOOTSTRAP_ADMIN_UPGRADE">BOOTSTRAP_ADMIN_UPGRADE (CLI Admin)</option>
          <option value="SYSTEM_NOTIFICATION_BROADCAST">BROADCAST (Phát thông báo)</option>
        </select>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-3 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Logs Table */}
      <div className="rounded-2xl bg-[#171329] border border-[#302848] overflow-hidden shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#090813] border-b border-[#302848] text-[#716A8E] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3 font-semibold">Thời gian</th>
                <th className="px-4 py-3 font-semibold">Admin thực hiện</th>
                <th className="px-4 py-3 font-semibold">Hành động</th>
                <th className="px-4 py-3 font-semibold">Mục tiêu</th>
                <th className="px-4 py-3 font-semibold">Lý do & Chi tiết</th>
                <th className="px-4 py-3 font-semibold text-right">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#302848]/60">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#716A8E]">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
                    Đang tải nhật ký kiểm toán...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#716A8E]">
                    Chưa có bản ghi nhật ký nào.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-[#211B38]/40 transition-colors">
                    <td className="px-4 py-3 text-[#A6A0BF] whitespace-nowrap">
                      {new Date(l.created_at).toLocaleString("vi-VN")}
                    </td>

                    <td className="px-4 py-3 font-semibold text-[#F7F5FF] whitespace-nowrap">
                      {l.admin_email}
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border uppercase whitespace-nowrap ${getActionBadgeColor(
                          l.action
                        )}`}
                      >
                        {l.action}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-[#A6A0BF]">
                      <span className="font-semibold text-[#49C8DC]">{l.target_type}</span>:{" "}
                      <span className="text-[11px] font-mono text-[#716A8E]">{l.target_id}</span>
                    </td>

                    <td className="px-4 py-3 max-w-xs">
                      <p className="text-xs text-[#F7F5FF] truncate">{l.reason || "(Không có lý do)"}</p>
                      {l.metadata && Object.keys(l.metadata).length > 0 && (
                        <p className="text-[10px] text-[#716A8E] font-mono truncate mt-0.5">
                          {JSON.stringify(l.metadata)}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right text-[11px] text-[#716A8E] font-mono">
                      {l.ip_address || "local"}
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
