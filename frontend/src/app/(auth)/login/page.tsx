"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail, ArrowRight, ArrowLeft, ShieldCheck, Eye, EyeOff, Sparkles } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useUserTheme } from "@/features/theme/ThemeContext";
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { AnimatedLogo3D } from "@/components/landing/AnimatedLogo3D";
import { cn } from "@/lib/utils";

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading } = useAuth();
  const { isLight } = useUserTheme();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Vui lòng điền đầy đủ email và mật khẩu.");
      return;
    }

    const res = await login(email.trim(), password);
    if (res.success) {
      if (res.user?.role === "ADMIN") {
        router.push("/admin");
      } else if (res.user?.role === "PROFESSIONAL") {
        router.push("/professional");
      } else {
        router.push("/dashboard");
      }
    } else {
      setError(res.error || "Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.");
    }
  };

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
              href="/register"
              className={cn(
                "inline-flex items-center rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-colors",
                isLight
                  ? "bg-[#DCEDE6] text-[#28594F] hover:bg-[#cde4da]"
                  : "bg-[#1E3634] text-[#CBEAE2] hover:bg-[#264643]"
              )}
            >
              Đăng ký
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
                <span>Không gian an toàn cho tâm trí của bạn</span>
              </div>
              <p className={cn("text-sm leading-relaxed", isLight ? "text-[#52645D]" : "text-[#B5C8C5]")}>
                Theo dõi cảm xúc mỗi ngày, sàng lọc DASS-21 chuẩn hóa, lộ trình tự chăm sóc thích ứng và trò chuyện cùng Trợ lý AI đồng cảm.
              </p>
            </div>
          </div>

          {/* Right: Clean Login Card */}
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
                <h1 className="text-2xl font-bold tracking-tight">Đăng nhập Mind Trace AI</h1>
                <p className={cn("text-sm mt-1.5", isLight ? "text-[#52645D]" : "text-[#B5C8C5]")}>
                  Chào mừng bạn quay lại với hành trình chăm sóc cảm xúc
                </p>
              </div>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-400/40 text-rose-600 dark:text-rose-300 text-xs font-medium">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className={cn("text-xs font-semibold block mb-1.5", isLight ? "text-[#2F3532]" : "text-[#EDF5F2]")}>
                    Địa chỉ Email
                  </label>
                  <div className="relative">
                    <Mail
                      className={cn(
                        "w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2",
                        isLight ? "text-[#586B64]" : "text-[#B5C8C5]"
                      )}
                    />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoComplete="email"
                      placeholder="name@example.com"
                      className={cn(
                        "w-full rounded-xl border pl-10 pr-3.5 py-2.5 text-sm outline-none transition-colors",
                        isLight
                          ? "bg-[#FAFCFA] border-[#DCE7E1] text-[#2F3532] placeholder-[#7C8F88] focus:border-[#326F65] focus:bg-white"
                          : "bg-[#111B27] border-[#36515A] text-[#EDF5F2] placeholder-[#7F989D] focus:border-[#75B8AC]"
                      )}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className={cn("text-xs font-semibold", isLight ? "text-[#2F3532]" : "text-[#EDF5F2]")}>
                      Mật khẩu
                    </label>
                  </div>
                  <div className="relative">
                    <Lock
                      className={cn(
                        "w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2",
                        isLight ? "text-[#586B64]" : "text-[#B5C8C5]"
                      )}
                    />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                      placeholder="Nhập mật khẩu của bạn"
                      className={cn(
                        "w-full rounded-xl border pl-10 pr-10 py-2.5 text-sm outline-none transition-colors",
                        isLight
                          ? "bg-[#FAFCFA] border-[#DCE7E1] text-[#2F3532] placeholder-[#7C8F88] focus:border-[#326F65] focus:bg-white"
                          : "bg-[#111B27] border-[#36515A] text-[#EDF5F2] placeholder-[#7F989D] focus:border-[#75B8AC]"
                      )}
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
                  <span>{isLoading ? "Đang đăng nhập..." : "Đăng nhập tài khoản"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div
                className={cn(
                  "mt-6 pt-5 border-t text-center text-sm",
                  isLight ? "border-[#DCE7E1] text-[#52645D]" : "border-[#36515A] text-[#B5C8C5]"
                )}
              >
                Chưa có tài khoản?{" "}
                <Link
                  href="/register"
                  className={cn(
                    "font-semibold hover:underline",
                    isLight ? "text-[#326F65]" : "text-[#75B8AC]"
                  )}
                >
                  Đăng ký miễn phí
                </Link>
              </div>

              <div
                className={cn(
                  "mt-4 flex items-center justify-center gap-1.5 text-xs",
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
