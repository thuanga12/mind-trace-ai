"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail, User, ArrowRight, ArrowLeft, ShieldCheck, AlertCircle, Eye, EyeOff, Sparkles } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useUserTheme } from "@/features/theme/ThemeContext";
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { AnimatedLogo3D } from "@/components/landing/AnimatedLogo3D";
import { cn } from "@/lib/utils";

export default function RegisterPage() {
  const router = useRouter();
  const { register, isLoading } = useAuth();
  const { isLight } = useUserTheme();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!fullName.trim() || !email.trim() || !password || !confirmPassword) {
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

    const res = await register(email.trim(), fullName.trim(), password);
    if (res.success) {
      setSuccessMsg("Đăng ký tài khoản thành công! Đang chuyển hướng...");
      setTimeout(() => {
        router.push("/dashboard");
      }, 1000);
    } else {
      setError(res.error || "Đăng ký không thành công. Vui lòng thử lại.");
    }
  };

  const inputCls = cn(
    "w-full rounded-xl border pl-10 pr-3.5 py-2.5 text-sm outline-none transition-colors",
    isLight
      ? "bg-[#FAFCFA] border-[#DCE7E1] text-[#2F3532] placeholder-[#7C8F88] focus:border-[#326F65] focus:bg-white"
      : "bg-[#111B27] border-[#36515A] text-[#EDF5F2] placeholder-[#7F989D] focus:border-[#75B8AC]"
  );

  const iconCls = cn(
    "w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2",
    isLight ? "text-[#586B64]" : "text-[#B5C8C5]"
  );

  return (
    <div
      className={cn(
        "min-h-screen flex flex-col transition-colors",
        isLight ? "bg-[#F7F4EC] text-[#2F3532]" : "bg-[#111B27] text-[#EDF5F2]"
      )}
    >
      {/* Top Navigation Bar back to Home */}
      <header
        className={cn(
          "sticky top-0 z-30 border-b backdrop-blur-md",
          isLight
            ? "bg-[#F7F4EC]/90 border-[#DCE7E1]"
            : "bg-[#111B27]/90 border-[#36515A]"
        )}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-colors",
                isLight
                  ? "bg-white border-[#DCE7E1] text-[#2F3532] hover:bg-[#DCEDE6] hover:text-[#28594F]"
                  : "bg-[#1A2933] border-[#36515A] text-[#EDF5F2] hover:bg-[#1E3634] hover:text-[#CBEAE2]"
              )}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Về trang chủ</span>
            </Link>

            <Link href="/" className="hidden sm:inline-flex items-center">
              <BrandLogo size="sm" />
            </Link>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeSwitcher variant="compact" />
            <Link
              href="/login"
              className={cn(
                "inline-flex items-center rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-colors",
                isLight
                  ? "bg-[#DCEDE6] text-[#28594F] hover:bg-[#cde4da]"
                  : "bg-[#1E3634] text-[#CBEAE2] hover:bg-[#264643]"
              )}
            >
              Đăng nhập
            </Link>
          </div>
        </div>
      </header>

      {/* Main 2-Column Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left: Animated 3D Logo & Calm Wellness Welcome */}
          <div className="lg:col-span-6 flex flex-col items-center text-center space-y-4 order-2 lg:order-1">
            <div className="w-full max-w-[360px] sm:max-w-[420px]">
              <AnimatedLogo3D />
            </div>
            <div className="max-w-md space-y-2">
              <div
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border",
                  isLight
                    ? "bg-[#DCEDE6] border-[#DCE7E1] text-[#28594F]"
                    : "bg-[#1E3634] border-[#36515A] text-[#CBEAE2]"
                )}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Bắt đầu hành trình chăm sóc tinh thần nhẹ nhàng</span>
              </div>
              <p className={cn("text-sm leading-relaxed", isLight ? "text-[#52645D]" : "text-[#B5C8C5]")}>
                Dữ liệu nhật ký và trò chuyện riêng tư của bạn được mã hóa bảo vệ, luôn tôn trọng quyền riêng tư và nhịp độ cá nhân.
              </p>
            </div>
          </div>

          {/* Right: Clean Register Card */}
          <div className="lg:col-span-6 flex justify-center order-1 lg:order-2">
            <div
              className={cn(
                "w-full max-w-md rounded-3xl border p-7 sm:p-8 shadow-sm",
                isLight
                  ? "bg-white border-[#DCE7E1]"
                  : "bg-[#1A2933] border-[#36515A]"
              )}
            >
              <div className="text-center mb-6">
                <h1 className="text-2xl font-bold tracking-tight">Tạo tài khoản Mind Trace AI</h1>
                <p className={cn("text-sm mt-1.5", isLight ? "text-[#52645D]" : "text-[#B5C8C5]")}>
                  Đồng hành thấu hiểu sức khỏe tâm trí mỗi ngày
                </p>
              </div>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-400/40 text-rose-600 dark:text-rose-300 text-xs font-medium">
                  {error}
                </div>
              )}

              {successMsg && (
                <div
                  className={cn(
                    "mb-4 p-3 rounded-xl text-xs font-semibold border",
                    isLight
                      ? "bg-[#DCEDE6] border-[#548F84]/40 text-[#28594F]"
                      : "bg-[#1E3634] border-[#75B8AC]/40 text-[#CBEAE2]"
                  )}
                >
                  {successMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label className={cn("text-xs font-semibold block mb-1.5", isLight ? "text-[#2F3532]" : "text-[#EDF5F2]")}>
                    Họ và tên
                  </label>
                  <div className="relative">
                    <User className={iconCls} />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      autoComplete="name"
                      placeholder="Nguyễn Văn A"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div>
                  <label className={cn("text-xs font-semibold block mb-1.5", isLight ? "text-[#2F3532]" : "text-[#EDF5F2]")}>
                    Địa chỉ Email
                  </label>
                  <div className="relative">
                    <Mail className={iconCls} />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoComplete="email"
                      placeholder="name@example.com"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div>
                  <label className={cn("text-xs font-semibold block mb-1.5", isLight ? "text-[#2F3532]" : "text-[#EDF5F2]")}>
                    Mật khẩu (tối thiểu 8 ký tự)
                  </label>
                  <div className="relative">
                    <Lock className={iconCls} />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete="new-password"
                      placeholder="Nhập mật khẩu"
                      className={cn(inputCls, "pr-10")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                      className={cn(
                        "absolute right-3 top-1/2 -translate-y-1/2 p-1",
                        isLight ? "text-[#586B64] hover:text-[#2F3532]" : "text-[#B5C8C5] hover:text-white"
                      )}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className={cn("text-xs font-semibold block mb-1.5", isLight ? "text-[#2F3532]" : "text-[#EDF5F2]")}>
                    Xác nhận mật khẩu
                  </label>
                  <div className="relative">
                    <Lock className={iconCls} />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      autoComplete="new-password"
                      placeholder="Nhập lại mật khẩu"
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Privacy & Terms checkbox */}
                <div className="flex items-start gap-2.5 pt-1">
                  <input
                    type="checkbox"
                    id="terms"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#326F65] rounded cursor-pointer"
                  />
                  <label
                    htmlFor="terms"
                    className={cn("text-xs leading-snug cursor-pointer", isLight ? "text-[#52645D]" : "text-[#B5C8C5]")}
                  >
                    Tôi đồng ý với{" "}
                    <span className={cn("font-semibold", isLight ? "text-[#244F68]" : "text-[#8DBDDC]")}>
                      Điều khoản dịch vụ
                    </span>{" "}
                    và cam kết bảo vệ dữ liệu sức khỏe cá nhân.
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className={cn(
                    "w-full h-11 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors mt-2",
                    isLight
                      ? "bg-[#326F65] hover:bg-[#285A52] text-white"
                      : "bg-[#75B8AC] hover:bg-[#62a599] text-[#111B27]"
                  )}
                >
                  <span>{isLoading ? "Đang khởi tạo tài khoản..." : "Hoàn tất đăng ký"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div
                className={cn(
                  "mt-5 pt-4 border-t text-center text-sm",
                  isLight ? "border-[#DCE7E1] text-[#52645D]" : "border-[#36515A] text-[#B5C8C5]"
                )}
              >
                Đã có tài khoản?{" "}
                <Link
                  href="/login"
                  className={cn(
                    "font-semibold hover:underline",
                    isLight ? "text-[#326F65]" : "text-[#75B8AC]"
                  )}
                >
                  Đăng nhập
                </Link>
              </div>

              <div
                className={cn(
                  "mt-4 p-3 rounded-xl border flex items-start gap-2 text-xs",
                  isLight
                    ? "bg-[#EAF4FA] border-[#D5E7F2] text-[#244F68]"
                    : "bg-[#1C3140] border-[#36515A] text-[#CBE4F5]"
                )}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Bạn là Chuyên gia Tâm lý? Tài khoản Chuyên gia cần được Ban quản trị thẩm định chứng chỉ trước khi cấp quyền tư vấn.
                </span>
              </div>

              <div
                className={cn(
                  "mt-3.5 flex items-center justify-center gap-1.5 text-xs",
                  isLight ? "text-[#586B64]" : "text-[#9AB2B0]"
                )}
              >
                <ShieldCheck className={cn("w-4 h-4 shrink-0", isLight ? "text-[#326F65]" : "text-[#75B8AC]")} />
                <span>Mã hóa bảo mật thông tin & cam kết quyền riêng tư</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
