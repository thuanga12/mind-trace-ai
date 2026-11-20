"use client";

import React, { useState } from "react";
import { Shield, Lock, Download, Trash2, CheckCircle2, AlertTriangle, EyeOff } from "lucide-react";

export default function SettingsPage() {
  const [dataConsent, setDataConsent] = useState(true);
  const [analyticsConsent, setAnalyticsConsent] = useState(true);
  const [anonymizeCommunity, setAnonymizeCommunity] = useState(true);
  const [exportNotice, setExportNotice] = useState(false);

  const handleExportData = () => {
    setExportNotice(true);
    setTimeout(() => setExportNotice(false), 3000);
  };

  const handleDeleteAccount = () => {
    if (confirm("CẢNH BÁO: Toàn bộ nhật ký, kết quả sàng lọc và dữ liệu tài khoản sẽ bị xóa vĩnh viễn. Bạn có chắc chắn muốn tiếp tục?")) {
      alert("Yêu cầu xóa dữ liệu theo Nghị định 13/2023/NĐ-CP đã được tiếp nhận.");
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto pb-12">
      <div className="border-b border-[#302848] pb-4">
        <h1 className="text-2xl font-extrabold text-[#F7F5FF]">Cài Đặt & Quyền Riêng Tư</h1>
        <p className="text-xs text-[#A6A0BF] mt-1">
          Tuân thủ Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân tại Việt Nam
        </p>
      </div>

      {/* Privacy & Consent Section */}
      <div className="astra-card p-6 space-y-5">
        <h3 className="text-sm font-bold text-[#F7F5FF] flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#49C8DC]" />
          Quản lý Đồng thuận & Xử lý Dữ liệu Nhạy cảm
        </h3>

        <div className="space-y-4">
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#090813] border border-[#302848]">
            <div>
              <p className="text-xs font-semibold text-[#F7F5FF]">Bảo mật Nhật ký & Trắc nghiệm</p>
              <p className="text-[11px] text-[#A6A0BF]">Mã hóa đầu cuối và không bao giờ đưa vào tập huấn luyện công khai</p>
            </div>
            <input
              type="checkbox"
              checked={dataConsent}
              onChange={(e) => setDataConsent(e.target.checked)}
              className="accent-[#6457E8] w-4 h-4"
            />
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#090813] border border-[#302848]">
            <div>
              <p className="text-xs font-semibold text-[#F7F5FF]">Ẩn danh hóa tự động trên Cộng đồng</p>
              <p className="text-[11px] text-[#A6A0BF]">Mặc định chọn chế độ ẩn danh khi đăng bài chia sẻ</p>
            </div>
            <input
              type="checkbox"
              checked={anonymizeCommunity}
              onChange={(e) => setAnonymizeCommunity(e.target.checked)}
              className="accent-[#6457E8] w-4 h-4"
            />
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#090813] border border-[#302848]">
            <div>
              <p className="text-xs font-semibold text-[#F7F5FF]">Thống kê cảm xúc tổng hợp</p>
              <p className="text-[11px] text-[#A6A0BF]">Hiển thị biểu đồ xu hướng cảm xúc hàng tuần</p>
            </div>
            <input
              type="checkbox"
              checked={analyticsConsent}
              onChange={(e) => setAnalyticsConsent(e.target.checked)}
              className="accent-[#6457E8] w-4 h-4"
            />
          </div>
        </div>
      </div>

      {/* Data Export & Deletion Controls */}
      <div className="astra-card p-6 space-y-4">
        <h3 className="text-sm font-bold text-[#F7F5FF] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#FFCB24]" />
          Kiểm soát Dữ liệu Cá nhân
        </h3>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-xl bg-[#090813] border border-[#302848]">
          <div>
            <p className="text-xs font-semibold text-[#F7F5FF]">Xuất toàn bộ dữ liệu (Data Export)</p>
            <p className="text-[11px] text-[#A6A0BF]">Tải về bản sao JSON chứa toàn bộ nhật ký và kết quả trắc nghiệm</p>
          </div>
          <button
            onClick={handleExportData}
            className="px-4 py-2 rounded-xl bg-[#211B38] text-xs font-semibold text-[#49C8DC] border border-[#49C8DC]/40 hover:bg-[#49C8DC]/10 flex items-center gap-2 flex-shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất dữ liệu</span>
          </button>
        </div>

        {exportNotice && (
          <div className="p-3 rounded-xl bg-[#10B981]/20 border border-[#10B981]/40 text-xs text-[#10B981] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Dữ liệu cá nhân của bạn đã được đóng gói và sẵn sàng tải về.</span>
          </div>
        )}

        {/* Delete Account */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FF4D8D]/10 border border-[#FF4D8D]/30">
          <div>
            <p className="text-xs font-semibold text-[#FF4D8D]">Yêu cầu xóa toàn bộ dữ liệu & tài khoản</p>
            <p className="text-[11px] text-[#A6A0BF]">Hủy vĩnh viễn tài khoản và xóa mọi hồ sơ y tế theo yêu cầu</p>
          </div>
          <button
            onClick={handleDeleteAccount}
            className="px-4 py-2 rounded-xl bg-[#FF4D8D] text-xs font-semibold text-white hover:bg-[#FF4D8D]/90 flex items-center gap-2 flex-shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Xóa tài khoản</span>
          </button>
        </div>
      </div>
    </div>
  );
}

