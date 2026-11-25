"use client";

import React, { useState } from "react";
import { Bell, Send, CheckCircle2, AlertCircle, Sparkles, Megaphone, User } from "lucide-react";
import { adminApi } from "@/lib/adminApi";

export default function AdminNotificationsPage() {
  const [title, setTitle] = useState<string>("");
  const [message, setMessage] = useState<string>("");
  const [notificationType, setNotificationType] = useState<string>("system");
  const [link, setLink] = useState<string>("");
  const [targetUserId, setTargetUserId] = useState<string>("");

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      setErrorMsg("Vui lòng nhập đầy đủ tiêu đề và nội dung thông báo.");
      return;
    }

    try {
      setIsLoading(true);
      setErrorMsg(null);
      setSuccessMsg(null);

      const res = await adminApi.broadcastNotification({
        title: title.trim(),
        message: message.trim(),
        notification_type: notificationType,
        link: link.trim() || undefined,
        target_user_id: targetUserId.trim() || undefined,
      });

      setSuccessMsg(
        `Đã phát thông báo thành công tới ${res.recipients_count} tài khoản người dùng!`
      );
      setTitle("");
      setMessage("");
      setLink("");
      setTargetUserId("");
    } catch (err: any) {
      setErrorMsg(err.message || "Gặp sự cố khi phát thông báo.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold text-[#F7F5FF] tracking-tight flex items-center gap-2">
          <Bell className="w-5 h-5 text-[#FFCB24]" />
          <span>Quản lý & Phát Thông báo Hệ thống</span>
        </h1>
        <p className="text-xs text-[#A6A0BF] mt-1">
          Gửi thông báo broadcast toàn hệ thống hoặc thông báo riêng cho người dùng cụ thể.
        </p>
      </div>

      {successMsg && (
        <div className="p-4 rounded-xl bg-[#49C8DC]/15 border border-[#49C8DC]/30 flex items-center gap-3 text-xs text-[#49C8DC]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 flex items-center gap-3 text-xs text-[#FF4D8D]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Card */}
        <div className="lg:col-span-2 p-6 rounded-2xl bg-[#171329] border border-[#302848] shadow-card">
          <form onSubmit={handleBroadcast} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#F7F5FF]">
                Tiêu đề thông báo <span className="text-[#FF4D8D]">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Bản cập nhật tính năng mới / Thông điệp truyền cảm hứng..."
                className="w-full bg-[#090813] border border-[#302848] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#F7F5FF]">
                Nội dung chi tiết <span className="text-[#FF4D8D]">*</span>
              </label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Nhập nội dung thông báo gửi đến người dùng..."
                className="w-full bg-[#090813] border border-[#302848] rounded-xl p-3 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#F7F5FF]">Loại thông báo</label>
                <select
                  value={notificationType}
                  onChange={(e) => setNotificationType(e.target.value)}
                  className="w-full bg-[#090813] border border-[#302848] rounded-xl px-3 py-2.5 text-xs text-[#F7F5FF] focus:outline-none focus:border-[#6457E8]"
                >
                  <option value="system">Hệ thống (system)</option>
                  <option value="reminder">Nhắc nhở sức khỏe (reminder)</option>
                  <option value="positive_quote">Thông điệp tích cực (positive_quote)</option>
                  <option value="appointment">Lịch tư vấn (appointment)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#F7F5FF]">Đường dẫn liên kết (tùy chọn)</label>
                <input
                  type="text"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="VD: /journal, /appointments, /companion..."
                  className="w-full bg-[#090813] border border-[#302848] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#F7F5FF]">
                Người nhận cụ thể (Để trống để gửi TẤT CẢ người dùng hoạt động)
              </label>
              <input
                type="text"
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                placeholder="User ID (VD: 6b03c20d02b04ca214731b44) hoặc để trống để broadcast..."
                className="w-full bg-[#090813] border border-[#302848] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#6457E8] hover:bg-[#6457E8]/80 text-white font-semibold text-xs transition-colors shadow-glow disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isLoading ? "Đang phát thông báo..." : "Phát thông báo ngay"}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Live Preview Card */}
        <div className="p-6 rounded-2xl bg-[#171329] border border-[#302848] shadow-card space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold text-[#FFCB24]">
            <Megaphone className="w-4 h-4" />
            <span>Xem trước thông báo hiển thị</span>
          </div>

          <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] space-y-2">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#6457E8]/20 text-[#6457E8]">
              {notificationType}
            </span>
            <h4 className="text-xs font-bold text-[#F7F5FF]">{title || "Tiêu đề thông báo mẫu"}</h4>
            <p className="text-[11px] text-[#A6A0BF] leading-relaxed">
              {message || "Nội dung thông báo sẽ xuất hiện trực tiếp tại chuông thông báo trên thanh điều hướng của người dùng."}
            </p>
            {link && (
              <span className="text-[10px] text-[#49C8DC] block pt-1">
                Liên kết: {link}
              </span>
            )}
            <span className="text-[9px] text-[#716A8E] block">Vừa xong</span>
          </div>

          <div className="text-[11px] text-[#716A8E] leading-relaxed">
            Hành động phát thông báo sẽ được lưu vào <span className="text-[#FFCB24]">Nhật ký hệ thống</span> để đối soát.
          </div>
        </div>
      </div>
    </div>
  );
}
