"use client";

import React, { useState, useEffect } from "react";
import {
  Users,
  Search,
  Filter,
  Lock,
  Unlock,
  Shield,
  Eye,
  CheckCircle,
  XCircle,
  AlertCircle,
  X,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Crown,
} from "lucide-react";
import { adminApi, AdminUser } from "@/lib/adminApi";
import { useAuth } from "@/features/auth/AuthContext";

export default function AdminUsersPage() {
  const { user: currentAdmin } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [limit] = useState<number>(15);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [selectedRole, setSelectedRole] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");

  // Selected User Modal & Action Modals
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [actionModal, setActionModal] = useState<{
    type: "status" | "role";
    user: AdminUser;
    targetValue: any;
  } | null>(null);
  const [actionReason, setActionReason] = useState<string>("");
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchUsers = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await adminApi.getUsers({
        search: searchTerm,
        role: selectedRole !== "ALL" ? selectedRole : undefined,
        status: selectedStatus !== "ALL" ? selectedStatus : undefined,
        page,
        limit,
      });
      setUsers(res.items);
      setTotal(res.total);
    } catch (err: any) {
      setError(err.message || "Lỗi khi tải danh sách người dùng.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [page, selectedRole, selectedStatus]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchUsers();
  };

  const handleOpenUserDetails = async (user: AdminUser) => {
    try {
      const details = await adminApi.getUserDetails(user.id);
      setSelectedUser(details);
    } catch (err: any) {
      alert("Không thể tải thông tin chi tiết: " + err.message);
    }
  };

  const executeAction = async () => {
    if (!actionModal) return;
    if (!actionReason.trim()) {
      setActionError("Vui lòng nhập lý do thực hiện thao tác quản trị.");
      return;
    }

    try {
      setActionLoading(true);
      setActionError(null);

      if (actionModal.type === "status") {
        await adminApi.updateUserStatus(
          actionModal.user.id,
          actionModal.targetValue,
          actionReason.trim()
        );
      } else {
        await adminApi.updateUserRole(
          actionModal.user.id,
          actionModal.targetValue,
          actionReason.trim()
        );
      }

      setActionModal(null);
      setActionReason("");
      fetchUsers();
    } catch (err: any) {
      setActionError(err.message || "Thao tác thất bại.");
    } finally {
      setActionLoading(false);
    }
  };

  const totalPages = Math.ceil(total / limit) || 1;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F7F5FF] tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-[#6457E8]" />
            <span>Quản lý Người dùng & Phân quyền</span>
          </h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Tra cứu, kiểm tra trạng thái hoạt động, khóa/mở khóa tài khoản và phân quyền quản trị an toàn.
          </p>
        </div>

        <button
          onClick={fetchUsers}
          disabled={isLoading}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF] hover:border-[#6457E8] transition-all disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="p-4 rounded-2xl bg-[#171329] border border-[#302848] flex flex-col md:flex-row gap-3">
        <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo email hoặc họ và tên..."
              className="w-full bg-[#090813] border border-[#302848] text-[#F7F5FF] placeholder-[#716A8E] text-xs rounded-xl pl-9 pr-4 py-2.5 focus:outline-none focus:border-[#6457E8] transition-colors"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-[#6457E8] hover:bg-[#6457E8]/80 text-white font-semibold text-xs transition-colors shrink-0"
          >
            Tìm kiếm
          </button>
        </form>

        <div className="flex items-center gap-2">
          {/* Role Filter */}
          <select
            value={selectedRole}
            onChange={(e) => {
              setSelectedRole(e.target.value);
              setPage(1);
            }}
            className="bg-[#090813] border border-[#302848] text-[#F7F5FF] text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-[#6457E8]"
          >
            <option value="ALL">Tất cả vai trò</option>
            <option value="USER">USER (Người dùng)</option>
            <option value="PROFESSIONAL">PROFESSIONAL (Chuyên gia)</option>
            <option value="MODERATOR">MODERATOR (Kiểm duyệt viên)</option>
            <option value="ADMIN">ADMIN (Quản trị viên)</option>
          </select>

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value);
              setPage(1);
            }}
            className="bg-[#090813] border border-[#302848] text-[#F7F5FF] text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-[#6457E8]"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="locked">Bị khóa</option>
          </select>
        </div>
      </div>

      {/* Error alert */}
      {error && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-3 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Users Data Table */}
      <div className="rounded-2xl bg-[#171329] border border-[#302848] overflow-hidden shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#090813] border-b border-[#302848] text-[#716A8E] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3 font-semibold">Người dùng</th>
                <th className="px-4 py-3 font-semibold">Vai trò</th>
                <th className="px-4 py-3 font-semibold">VIP</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold">Ngày tạo</th>
                <th className="px-4 py-3 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#302848]/60">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#716A8E]">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#6457E8]" />
                    Đang tải danh sách tài khoản...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#716A8E]">
                    Không tìm thấy tài khoản nào phù hợp với bộ lọc.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentAdmin?.id;
                  return (
                    <tr key={u.id} className="hover:bg-[#211B38]/40 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-7 h-7 rounded-full bg-[#090813] border border-[#302848] flex items-center justify-center font-bold text-[11px] text-[#A6A0BF]">
                            {u.full_name?.charAt(0) || "U"}
                          </div>
                          <div>
                            <p className="font-semibold text-[#F7F5FF] leading-tight">
                              {u.full_name || "Chưa đặt tên"}
                              {isSelf && (
                                <span className="ml-1.5 text-[9px] px-1 py-0.2 rounded bg-[#6457E8]/20 text-[#6457E8] font-bold">
                                  Bạn
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#716A8E] mt-0.5">{u.email}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            u.role === "ADMIN"
                              ? "bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30"
                              : u.role === "PROFESSIONAL"
                              ? "bg-[#49C8DC]/15 text-[#49C8DC] border border-[#49C8DC]/30"
                              : u.role === "MODERATOR"
                              ? "bg-[#6457E8]/15 text-[#6457E8] border border-[#6457E8]/30"
                              : "bg-[#302848] text-[#A6A0BF]"
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        {u.is_vip ? (
                          <span className="flex items-center gap-1 text-[11px] font-semibold text-[#FFCB24]">
                            <Crown className="w-3.5 h-3.5" />
                            <span>VIP</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#716A8E]">Miễn phí</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {u.is_active ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#49C8DC]">
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Hoạt động</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FF4D8D]">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Bị khóa</span>
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-[#716A8E] text-[11px]">
                        {u.created_at ? new Date(u.created_at).toLocaleDateString("vi-VN") : "N/A"}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenUserDetails(u)}
                            title="Xem chi tiết tối thiểu"
                            className="p-1.5 rounded-lg text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#090813] transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Role edit dropdown trigger */}
                          <select
                            disabled={isSelf}
                            value={u.role}
                            onChange={(e) =>
                              setActionModal({
                                type: "role",
                                user: u,
                                targetValue: e.target.value,
                              })
                            }
                            className="bg-[#090813] border border-[#302848] text-[11px] text-[#A6A0BF] rounded-lg px-2 py-1 focus:outline-none focus:border-[#6457E8] disabled:opacity-40"
                          >
                            <option value="USER">Đổi: USER</option>
                            <option value="PROFESSIONAL">Đổi: PRO</option>
                            <option value="MODERATOR">Đổi: MOD</option>
                            <option value="ADMIN">Đổi: ADMIN</option>
                          </select>

                          {/* Lock / Unlock Toggle */}
                          <button
                            disabled={isSelf}
                            onClick={() =>
                              setActionModal({
                                type: "status",
                                user: u,
                                targetValue: !u.is_active,
                              })
                            }
                            title={u.is_active ? "Khóa tài khoản" : "Mở khóa tài khoản"}
                            className={`p-1.5 rounded-lg transition-colors disabled:opacity-40 ${
                              u.is_active
                                ? "text-[#A6A0BF] hover:text-[#FF4D8D] hover:bg-[#FF4D8D]/10"
                                : "text-[#49C8DC] hover:bg-[#49C8DC]/10"
                            }`}
                          >
                            {u.is_active ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-4 border-t border-[#302848] flex items-center justify-between text-xs text-[#A6A0BF]">
          <span>
            Hiển thị <span className="text-[#F7F5FF] font-semibold">{users.length}</span> trên tổng số{" "}
            <span className="text-[#F7F5FF] font-semibold">{total}</span> tài khoản
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg bg-[#090813] border border-[#302848] disabled:opacity-30 hover:border-[#6457E8] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-semibold text-[#F7F5FF]">
              Trang {page} / {totalPages}
            </span>
            <button
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage((p) => p + 1)}
              className="p-1.5 rounded-lg bg-[#090813] border border-[#302848] disabled:opacity-30 hover:border-[#6457E8] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation & Reason Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#171329] border border-[#302848] rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#302848]">
              <h3 className="text-sm font-bold text-[#F7F5FF] flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#FFCB24]" />
                <span>
                  {actionModal.type === "status"
                    ? actionModal.targetValue
                      ? "Xác nhận mở khóa tài khoản"
                      : "Xác nhận khóa tài khoản"
                    : `Thay đổi vai trò thành ${actionModal.targetValue}`}
                </span>
              </h3>
              <button
                onClick={() => {
                  setActionModal(null);
                  setActionError(null);
                }}
                className="text-[#716A8E] hover:text-[#F7F5FF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#A6A0BF] leading-relaxed">
              Bạn đang thực hiện thao tác trên tài khoản{" "}
              <span className="font-semibold text-[#F7F5FF]">{actionModal.user.email}</span>. Hành động này sẽ được ghi nhận vào Nhật ký kiểm toán bảo mật (Audit Log).
            </p>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-[#F7F5FF]">
                Lý do thực hiện <span className="text-[#FF4D8D]">*</span>
              </label>
              <textarea
                rows={3}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Nhập lý do chi tiết (ví dụ: vi phạm điều khoản, yêu cầu người dùng, phân quyền mới)..."
                className="w-full bg-[#090813] border border-[#302848] rounded-xl p-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>

            {actionError && (
              <p className="text-xs text-[#FF4D8D] bg-[#FF4D8D]/10 p-2.5 rounded-lg border border-[#FF4D8D]/20">
                {actionError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setActionModal(null)}
                className="px-3.5 py-2 rounded-xl bg-[#090813] border border-[#302848] text-xs font-semibold text-[#A6A0BF] hover:text-[#F7F5FF]"
              >
                Hủy bỏ
              </button>
              <button
                onClick={executeAction}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl bg-[#6457E8] hover:bg-[#6457E8]/80 text-white font-semibold text-xs transition-colors disabled:opacity-50"
              >
                {actionLoading ? "Đang xử lý..." : "Xác nhận & Lưu log"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* User Details Modal (Minimal Admin Profile) */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#171329] border border-[#302848] rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#302848]">
              <div>
                <h3 className="text-sm font-bold text-[#F7F5FF]">Hồ sơ Quản trị tối thiểu</h3>
                <p className="text-[11px] text-[#716A8E]">Chỉ hiển thị thông số tổng hợp - Không xem nhật ký riêng tư</p>
              </div>
              <button
                onClick={() => setSelectedUser(null)}
                className="text-[#716A8E] hover:text-[#F7F5FF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 bg-[#090813] p-3 rounded-xl border border-[#302848]/60">
                <div>
                  <span className="text-[#716A8E]">Họ và tên:</span>
                  <p className="font-semibold text-[#F7F5FF] mt-0.5">{selectedUser.user.full_name || "N/A"}</p>
                </div>
                <div>
                  <span className="text-[#716A8E]">Email:</span>
                  <p className="font-semibold text-[#F7F5FF] mt-0.5">{selectedUser.user.email}</p>
                </div>
                <div className="mt-2">
                  <span className="text-[#716A8E]">Vai trò:</span>
                  <p className="font-semibold text-[#FFCB24] mt-0.5">{selectedUser.user.role}</p>
                </div>
                <div className="mt-2">
                  <span className="text-[#716A8E]">Trạng thái:</span>
                  <p className="font-semibold mt-0.5">
                    {selectedUser.user.is_active ? (
                      <span className="text-[#49C8DC]">Đang hoạt động</span>
                    ) : (
                      <span className="text-[#FF4D8D]">Đã bị khóa</span>
                    )}
                  </p>
                </div>
              </div>

              {/* Activity Summary Counts */}
              <h4 className="font-bold text-[11px] text-[#A6A0BF] uppercase tracking-wider">
                Thống kê hoạt động
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-2.5 rounded-xl bg-[#090813] border border-[#302848] text-center">
                  <span className="text-[10px] text-[#716A8E]">Điểm danh</span>
                  <p className="text-base font-extrabold text-[#F7F5FF]">
                    {selectedUser.activity_summary.checkins_count}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-[#090813] border border-[#302848] text-center">
                  <span className="text-[10px] text-[#716A8E]">Bài sàng lọc</span>
                  <p className="text-base font-extrabold text-[#49C8DC]">
                    {selectedUser.activity_summary.screenings_count}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-[#090813] border border-[#302848] text-center">
                  <span className="text-[10px] text-[#716A8E]">Lịch tư vấn</span>
                  <p className="text-base font-extrabold text-[#FFCB24]">
                    {selectedUser.activity_summary.appointments_count}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-[#090813] border border-[#302848] text-center">
                  <span className="text-[10px] text-[#716A8E]">Số nhật ký</span>
                  <p className="text-base font-extrabold text-[#6457E8]">
                    {selectedUser.activity_summary.journals_count}
                  </p>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-[#FFCB24]/10 border border-[#FFCB24]/20 text-[11px] text-[#FFCB24] leading-relaxed">
                Theo quy định bảo mật quyền riêng tư của Mind Trace AI, Quản trị viên chỉ được phép xem số lượng bài viết/nhật ký, không có quyền truy cập nội dung tâm sự cá nhân của người dùng.
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedUser(null)}
                className="px-4 py-2 rounded-xl bg-[#6457E8] text-white text-xs font-semibold"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
