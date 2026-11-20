"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, Lock, Mail, ArrowRight, ShieldCheck, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading } = useAuth();
  const [email, setEmail] = useState("demo@mindtrace.ai");
  const [password, setPassword] = useState("MindTrace@2026");
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email || !password) {
      setError("Vui lòng điền đầy đủ email và mật khẩu.");
      return;
    }

    const res = await login(email, password);
    if (res.success) {
      router.push("/dashboard");
    } else {
      setError(res.error || "Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.");
    }
  };

  const handleQuickDemo = async () => {
    setEmail("demo@mindtrace.ai");
    setPassword("MindTrace@2026");
    const res = await login("demo@mindtrace.ai", "MindTrace@2026");
    if (res.success) {
      router.push("/dashboard");
    } else {
      setError(res.error || "Không thể đăng nhập tài khoản demo.");
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md astra-card p-8 relative overflow-hidden">
        {/* Glow accent */}
        <div className="absolute -top-12 -right-12 w-36 h-36 rounded-full bg-[#6457E8]/30 blur-2xl pointer-events-none" />

        <div className="text-center mb-6">
          <div className="inline-flex w-12 h-12 rounded-2xl bg-gradient-to-br from-[#6457E8] to-[#FFCB24] p-[1px] mb-3">
            <div className="w-full h-full bg-[#090813] rounded-2xl flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-[#FFCB24]" />
            </div>
          </div>
          <h2 className="text-xl font-extrabold text-[#F7F5FF]">Đăng nhập Mind Trace AI</h2>
          <p className="text-xs text-[#A6A0BF] mt-1">Đồng hành cùng sức khỏe tâm trí và cảm xúc của bạn</p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 text-[#FF4D8D] text-xs">
            {error}
          </div>
        )}

        {/* Demo Fast Login Pill */}
        <div className="mb-5 p-3 rounded-xl bg-[#211B38]/80 border border-[#6457E8]/40 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
            <div>
              <p className="text-[11px] font-semibold text-[#F7F5FF]">Tài khoản Demo sẵn có</p>
              <p className="text-[10px] text-[#A6A0BF]">demo@mindtrace.ai</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleQuickDemo}
            className="px-2.5 py-1 rounded-lg bg-[#6457E8] text-white text-[11px] font-medium hover:bg-[#786DF0] transition-colors"
          >
            Đăng nhập ngay
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs text-[#A6A0BF] font-medium block mb-1.5">Địa chỉ Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="name@example.com"
                className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="text-xs text-[#A6A0BF] font-medium">Mật khẩu</label>
              <a href="#" className="text-[11px] text-[#49C8DC] hover:underline">
                Quên mật khẩu?
              </a>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                className="w-full bg-[#090813] border border-[#302848] rounded-xl pl-9 pr-3 py-2.5 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 rounded-xl gradient-btn-primary text-xs font-semibold flex items-center justify-center gap-2 mt-2"
          >
            <span>{isLoading ? "Đang xử lý..." : "Đăng nhập tài khoản"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-[#302848] text-center text-xs text-[#A6A0BF]">
          Chưa có tài khoản?{" "}
          <Link href="/register" className="text-[#FFCB24] font-semibold hover:underline">
            Đăng ký miễn phí
          </Link>
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-[#716A8E]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
          <span>Mã hóa bảo mật thông tin & cam kết quyền riêng tư</span>
        </div>
      </div>
    </div>
  );
}

