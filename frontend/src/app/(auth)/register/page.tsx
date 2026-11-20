"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, Lock, Mail, User, ArrowRight, ShieldCheck, AlertCircle } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";

export default function RegisterPage() {
  const router = useRouter();
  const { register, isLoading } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!fullName || !email || !password || !confirmPassword) {
      setError("Vui lòng điền đầy đủ các trường thông tin.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    if (password.length < 8) {
      setError("Mật khẩu phải có độ dài tối thiểu 8 ký tự.");
      return;
    }

    if (!acceptedTerms) {
      setError("Bạn cần đồng ý với Điều khoản và Cam kết bảo mật dữ liệu.");
      return;
    }

    const res = await register(email, fullName, password);
    if (res.success) {
      setSuccessMsg("Đăng ký tài khoản thành công trên MongoDB Atlas! Đang chuyển hướng...");
      setTimeout(() => {
        router.push("/dashboard");
      }, 1200);
    } else {
      setError(res.error || "Đăng ký không thành công. Vui lòng thử lại.");
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md astra-card p-8 relative overflow-hidden">
        {/* Glow accent */}
        <div className="absolute -top-12 -left-12 w-36 h-36 rounded-full bg-[#49C8DC]/20 blur-2xl pointer-events-none" />

        <div className="text-center mb-6">
          <div className="inline-flex w-12 h-12 rounded-2xl bg-gradient-to-br from-[#6457E8] to-[#49C8DC] p-[1px] mb-3">
            <div className="w-full h-full bg-[#090813] rounded-2xl flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-[#49C8DC]" />
            </div>
          </div>
          <h2 className="text-xl font-extrabold text-[#F7F5FF]">Tạo tài khoản Mind Trace AI</h2>
          <p className="text-xs text-[#A6A0BF] mt-1">Bắt đầu hành trình theo dõi và thấu hiểu sức khỏe tâm trí</p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 text-[#FF4D8D] text-xs">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="mb-4 p-3 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-xs font-semibold animate-in fade-in">
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="text-xs text-[#A6A0BF] font-medium block mb-1">Họ và tên</label>
            <div className="relative">
              <User className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                placeholder="Nguyễn Văn A"
                className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-[#A6A0BF] font-medium block mb-1">Địa chỉ Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="name@example.com"
                className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-[#A6A0BF] font-medium block mb-1">Mật khẩu (Tối thiểu 8 ký tự)</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-[#A6A0BF] font-medium block mb-1">Xác nhận mật khẩu</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                placeholder="••••••••"
                className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>
          </div>

          {/* Privacy & Terms checkbox */}
          <div className="flex items-start gap-2 pt-1">
            <input
              type="checkbox"
              id="terms"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-0.5 accent-[#6457E8] rounded cursor-pointer"
            />
            <label htmlFor="terms" className="text-[11px] text-[#A6A0BF] leading-snug cursor-pointer">
              Tôi đồng ý với <span className="text-[#49C8DC]">Điều khoản dịch vụ</span> và cam kết bảo vệ dữ liệu sức khỏe cá nhân theo tiêu chuẩn y tế.
            </label>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 rounded-xl gradient-btn-primary text-xs font-semibold flex items-center justify-center gap-2 mt-3"
          >
            <span>{isLoading ? "Đang khởi tạo tài khoản..." : "Hoàn tất đăng ký"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        <div className="mt-5 pt-3 border-t border-[#302848] text-center text-xs text-[#A6A0BF]">
          Đã có tài khoản?{" "}
          <Link href="/login" className="text-[#FFCB24] font-semibold hover:underline">
            Đăng nhập
          </Link>
        </div>

        {/* Professional onboarding notice */}
        <div className="mt-4 p-2.5 rounded-xl bg-[#211B38]/60 border border-[#302848] flex items-start gap-2 text-[10px] text-[#716A8E]">
          <AlertCircle className="w-3.5 h-3.5 text-[#FFCB24] flex-shrink-0 mt-0.5" />
          <span>
            Bạn là Chuyên gia Tâm lý? Tài khoản Chuyên gia cần được Ban quản trị thẩm định chứng chỉ trước khi được cấp quyền tư vấn.
          </span>
        </div>
      </div>
    </div>
  );
}

