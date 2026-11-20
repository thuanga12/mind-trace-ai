"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  PhoneCall,
  Heart,
  Brain,
  BookOpen,
  Layers,
  UserCheck,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  BotMessageSquare,
  Activity,
  Lock,
  ChevronRight,
  Smile,
  Frown,
  Zap,
  Wind,
  Flame,
  LayoutDashboard,
  LogIn
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { CRISIS_HOTLINE_VI } from "@/lib/utils";

export default function LandingPage() {
  const { user, isAuthenticated } = useAuth();

  // Interactive central widget states
  const [selectedMood, setSelectedMood] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<"mood" | "experience">("mood");
  const [selectedExp, setSelectedExp] = useState<string>("companion");

  const moods = [
    {
      id: 0,
      label: "Bình yên & Thư thái",
      icon: Wind,
      color: "from-[#49C8DC] to-[#6457E8]",
      textColor: "text-[#49C8DC]",
      borderColor: "border-[#49C8DC]/50",
      bgGlow: "rgba(73, 200, 220, 0.25)",
      aiMessage:
        "Tâm trí bạn đang ở trạng thái cân bằng tuyệt vời. Đây là thời điểm lý tưởng để ghi chép lại những điều biết ơn hoặc rút một lá bài Tarot chiêm nghiệm hướng đi mới.",
      recommendPath: "/dashboard",
      recommendAction: "Vào Bảng điều khiển",
    },
    {
      id: 1,
      label: "Căng thẳng & Áp lực",
      icon: Zap,
      color: "from-[#FFCB24] to-[#F59E0B]",
      textColor: "text-[#FFCB24]",
      borderColor: "border-[#FFCB24]/50",
      bgGlow: "rgba(255, 203, 36, 0.25)",
      aiMessage:
        "Bạn đang gánh vác nhiều kỳ vọng. Hãy thả lỏng bờ vai, hít sâu 3 nhịp và để Trợ lý AI lắng nghe những vướng bận trong công việc của bạn hôm nay.",
      recommendPath: "/companion",
      recommendAction: "Tâm sự cùng Trợ lý AI",
    },
    {
      id: 2,
      label: "Mệt mỏi & Buồn bã",
      icon: Frown,
      color: "from-[#FF4D8D] to-[#EC4899]",
      textColor: "text-[#FF4D8D]",
      borderColor: "border-[#FF4D8D]/50",
      bgGlow: "rgba(255, 77, 141, 0.25)",
      aiMessage:
        "Cảm xúc buồn bã cũng là một phần tự nhiên cần được tôn trọng. Đừng vội phán xét chính mình, hãy làm bài sàng lọc PHQ-9 hoặc chia sẻ vài dòng nhật ký bí mật.",
      recommendPath: "/screening",
      recommendAction: "Sàng lọc Tâm lý PHQ-9",
    },
    {
      id: 3,
      label: "Lo âu & Bồn chồn",
      icon: Flame,
      color: "from-[#A855F7] to-[#6457E8]",
      textColor: "text-[#A855F7]",
      borderColor: "border-[#A855F7]/50",
      bgGlow: "rgba(168, 85, 247, 0.25)",
      aiMessage:
        "Cảm giác bất an thường đến khi tâm trí cố kiểm soát những điều chưa xảy ra. Hãy làm bài kiểm tra GAD-7 để nhận diện rõ mức độ căng thẳng thần kinh.",
      recommendPath: "/screening",
      recommendAction: "Kiểm tra Lo âu GAD-7",
    },
    {
      id: 4,
      label: "Hân hoan & Hy vọng",
      icon: Smile,
      color: "from-[#10B981] to-[#49C8DC]",
      textColor: "text-[#10B981]",
      borderColor: "border-[#10B981]/50",
      bgGlow: "rgba(16, 185, 129, 0.25)",
      aiMessage:
        "Năng lượng tích cực lan tỏa! Hãy ghi lại khoảnh khắc rạng rỡ này vào Nhật ký cảm xúc để làm điểm tựa tinh thần cho những ngày mưa.",
      recommendPath: "/journal",
      recommendAction: "Ghi chép Nhật ký",
    },
  ];

  const experiences = [
    {
      id: "companion",
      title: "Trò chuyện cùng AI Tâm Sự",
      desc: "Trợ lý ảo lắng nghe 24/7 thấu cảm, không phán xét, bảo mật tuyệt đối.",
      icon: BotMessageSquare,
      badge: "AI 24/7",
      badgeColor: "bg-[#6457E8]/20 text-[#6457E8] border-[#6457E8]/40",
      href: "/companion",
    },
    {
      id: "screening",
      title: "Kiểm tra Sàng lọc PHQ-9 / GAD-7",
      desc: "Thang đo trắc nghiệm lâm sàng chuẩn hóa quốc tế chấm điểm cố định.",
      icon: Brain,
      badge: "Lâm sàng",
      badgeColor: "bg-[#49C8DC]/20 text-[#49C8DC] border-[#49C8DC]/40",
      href: "/screening",
    },
    {
      id: "analysis",
      title: "Phân tích Cảm xúc Văn bản",
      desc: "Nhận diện phổ cảm xúc, mức độ stress và chủ đề qua từng dòng chữ.",
      icon: Activity,
      badge: "NLP",
      badgeColor: "bg-[#FFCB24]/20 text-[#FFCB24] border-[#FFCB24]/40",
      href: "/ai-analysis",
    },
    {
      id: "tarot",
      title: "Rút Thẻ Tarot Chiêm Nghiệm",
      desc: "Phản chiếu nội tâm và lắng nghe trực giác qua thông điệp biểu tượng.",
      icon: Layers,
      badge: "Trực giác",
      badgeColor: "bg-[#EC4899]/20 text-[#EC4899] border-[#EC4899]/40",
      href: "/tarot",
    },
  ];

  const currentMood = moods[selectedMood];

  return (
    <div className="min-h-screen bg-[#0B0B14] text-[#F7F5FF] flex flex-col relative selection:bg-[#6457E8] selection:text-white">
      {/* Ambient Cosmic Lights */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[450px] bg-gradient-to-b from-[#6457E8]/20 via-[#7C3AED]/10 to-transparent blur-[120px] pointer-events-none" />
      <div className="absolute top-[400px] right-0 w-[500px] h-[500px] bg-[#49C8DC]/10 blur-[140px] pointer-events-none" />
      <div className="absolute top-[800px] left-0 w-[500px] h-[500px] bg-[#FFCB24]/8 blur-[140px] pointer-events-none" />

      {/* ========================================================= */}
      {/* 1. TOP HEADER / NAVBAR                                   */}
      {/* ========================================================= */}
      <header className="sticky top-0 z-50 backdrop-blur-xl bg-[#0B0B14]/85 border-b border-[#302848]/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-3 group flex-shrink-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#6457E8] via-[#8B5CF6] to-[#FFCB24] p-[1px] shadow-[0_0_20px_rgba(100,87,232,0.4)] group-hover:shadow-[0_0_25px_rgba(251,191,36,0.5)] transition-all">
              <div className="w-full h-full bg-[#0B0B14] rounded-2xl flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-[#FFCB24] animate-pulse" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-base tracking-wider text-[#F7F5FF] font-['Plus_Jakarta_Sans']">
                  MIND TRACE
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#6457E8]/25 text-[#A78BFA] border border-[#6457E8]/50">
                  AI
                </span>
              </div>
              <p className="text-[11px] text-[#A6A0BF] tracking-tight">Tâm Trí & Sức Khỏe Tinh Thần</p>
            </div>
          </Link>

          {/* Center Navigation Links (Desktop) */}
          <nav className="hidden lg:flex items-center gap-1.5 text-xs font-medium text-[#A6A0BF]">
            <Link
              href="/companion"
              className="px-3.5 py-2 rounded-xl hover:text-[#F7F5FF] hover:bg-[#171329] transition-colors"
            >
              Trợ Lý AI Tâm Sự
            </Link>
            <Link
              href="/screening"
              className="px-3.5 py-2 rounded-xl hover:text-[#F7F5FF] hover:bg-[#171329] transition-colors"
            >
              Kiểm Tra Tâm Lý
            </Link>
            <Link
              href="/ai-analysis"
              className="px-3.5 py-2 rounded-xl hover:text-[#F7F5FF] hover:bg-[#171329] transition-colors"
            >
              Phân Tích Cảm Xúc
            </Link>
            <Link
              href="/journal"
              className="px-3.5 py-2 rounded-xl hover:text-[#F7F5FF] hover:bg-[#171329] transition-colors"
            >
              Nhật Ký & Tarot
            </Link>
            <Link
              href="/experts"
              className="px-3.5 py-2 rounded-xl hover:text-[#F7F5FF] hover:bg-[#171329] transition-colors"
            >
              Chuyên Gia
            </Link>
          </nav>

          {/* Right Action Buttons */}
          <div className="flex items-center gap-3">
            {/* Emergency Hotline Button */}
            <a
              href={`tel:${CRISIS_HOTLINE_VI.phone}`}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#FF4D8D]/15 hover:bg-[#FF4D8D]/25 border border-[#FF4D8D]/40 text-[#FF4D8D] text-xs font-semibold transition-all shadow-[0_0_15px_rgba(255,77,141,0.15)]"
              title="Tổng đài Hỗ trợ Khẩn cấp 24/7"
            >
              <PhoneCall className="w-3.5 h-3.5 animate-bounce" />
              <span>Khẩn cấp: {CRISIS_HOTLINE_VI.phone}</span>
            </a>

            {/* Login or Dashboard Button */}
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className="gradient-btn-primary px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-lg"
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Bảng điều khiển</span>
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#211B38] hover:bg-[#2c244b] border border-[#6457E8]/50 text-[#F7F5FF] flex items-center gap-1.5 transition-all shadow-md"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#FFCB24]" />
                  <span>Đăng Nhập</span>
                </Link>
                <Link
                  href="/register"
                  className="hidden md:inline-flex gradient-btn-primary px-4 py-2.5 rounded-xl text-xs font-semibold items-center gap-1.5 shadow-lg"
                >
                  <span>Bắt đầu miễn phí</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ========================================================= */}
      {/* 2. HERO SECTION                                           */}
      {/* ========================================================= */}
      <section className="relative pt-12 pb-8 lg:pt-20 lg:pb-12 text-center px-4 max-w-5xl mx-auto">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#6457E8]/20 border border-[#6457E8]/40 text-[#49C8DC] text-xs font-semibold mb-6 shadow-[0_0_20px_rgba(100,87,232,0.25)] animate-in fade-in duration-500">
          <Sparkles className="w-4 h-4 text-[#FFCB24]" />
          <span>HỆ SINH THÁI TÂM TRÍ & CẢM XÚC TRÍ TUỆ NHÂN TẠO</span>
        </div>

        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#F7F5FF] leading-tight mb-5">
          Lắng Nghe Tâm Trí • Thấu Hiểu Cảm Xúc <br className="hidden sm:inline" />
          <span className="bg-gradient-to-r from-[#6457E8] via-[#49C8DC] to-[#FFCB24] bg-clip-text text-transparent">
            Chăm Sóc Sức Khỏe Tinh Thần Cùng AI
          </span>
        </h1>

        <p className="text-sm sm:text-base text-[#A6A0BF] max-w-2xl mx-auto leading-relaxed mb-8">
          Không gian an toàn tuyệt đối kết hợp giữa thang đo trắc nghiệm tâm lý chuẩn hóa quốc tế (PHQ-9 / GAD-7),
          phân tích phổ cảm xúc bằng NLP tiếng Việt và trợ lý AI đồng cảm 24/7.
        </p>

        {/* Quick Trust Highlights */}
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-6 text-xs text-[#A6A0BF] mb-10">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#10B981]" />
            <span>Bảo mật dữ liệu Nghị định 13/2023</span>
          </div>
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#49C8DC]" />
            <span>Thang đo PHQ-9 & GAD-7 chuẩn tắc</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-[#FFCB24]" />
            <span>Nhật ký riêng tư mã hóa</span>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 3. KHUNG TƯƠNG TÁC TRUNG TÂM (CENTRAL INTERACTIVE HUB)   */}
      {/* ========================================================= */}
      <section className="max-w-4xl w-full mx-auto px-4 mb-20 relative z-10">
        <div className="astra-card p-6 sm:p-10 relative overflow-hidden border border-[#6457E8]/40 shadow-[0_0_40px_rgba(100,87,232,0.18)]">
          {/* Card Ambient Glow Behind Widget */}
          <div
            className="absolute top-0 right-0 w-80 h-80 rounded-full blur-3xl pointer-events-none transition-all duration-700"
            style={{ backgroundColor: currentMood.bgGlow }}
          />

          {/* Widget Navigation Tabs */}
          <div className="flex items-center justify-center gap-2 mb-8">
            <button
              type="button"
              onClick={() => setActiveTab("mood")}
              className={`px-5 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeTab === "mood"
                  ? "bg-[#6457E8] text-white shadow-[0_0_15px_rgba(100,87,232,0.4)]"
                  : "bg-[#211B38]/60 text-[#A6A0BF] hover:text-[#F7F5FF] border border-[#302848]"
              }`}
            >
              1. Điểm Danh Cảm Xúc Hôm Nay
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("experience")}
              className={`px-5 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeTab === "experience"
                  ? "bg-[#6457E8] text-white shadow-[0_0_15px_rgba(100,87,232,0.4)]"
                  : "bg-[#211B38]/60 text-[#A6A0BF] hover:text-[#F7F5FF] border border-[#302848]"
              }`}
            >
              2. Chọn Nhanh Hình Thức Trải Nghiệm
            </button>
          </div>

          {/* MODE 1: MOOD CHECK-IN ORBS */}
          {activeTab === "mood" && (
            <div className="space-y-8 animate-in fade-in duration-300">
              <div className="text-center space-y-1.5">
                <h3 className="text-lg sm:text-xl font-bold text-[#F7F5FF]">
                  Ngay lúc này, tâm trí bạn cảm thấy như thế nào?
                </h3>
                <p className="text-xs text-[#A6A0BF]">
                  Chạm nhẹ vào một sắc thái cảm xúc bên dưới để lắng nghe phản hồi chữa lành từ AI
                </p>
              </div>

              {/* Mood Selector Orbs */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {moods.map((m) => {
                  const Icon = m.icon;
                  const isSelected = selectedMood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMood(m.id)}
                      className={`p-4 rounded-2xl border flex flex-col items-center justify-center gap-2.5 transition-all text-center group ${
                        isSelected
                          ? `bg-[#211B38] ${m.borderColor} shadow-[0_0_20px_rgba(100,87,232,0.3)] scale-[1.03]`
                          : "bg-[#090813] border-[#302848] hover:border-[#6457E8]/50 hover:bg-[#171329]"
                      }`}
                    >
                      <div
                        className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all ${
                          isSelected
                            ? `bg-gradient-to-br ${m.color} text-white shadow-lg`
                            : "bg-[#171329] text-[#716A8E] group-hover:text-[#F7F5FF]"
                        }`}
                      >
                        <Icon className="w-6 h-6" />
                      </div>
                      <span className={`text-xs font-semibold ${isSelected ? m.textColor : "text-[#A6A0BF]"}`}>
                        {m.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* AI Empathetic Message Box */}
              <div className="p-5 rounded-2xl bg-[#090813]/90 border border-[#302848] space-y-3 relative">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-[#6457E8]/20 flex items-center justify-center text-[#FFCB24]">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-bold text-[#F7F5FF]">Thông điệp từ Trợ lý Mind Trace AI:</span>
                  </div>
                  <span className={`text-[11px] font-bold ${currentMood.textColor}`}>
                    ● {currentMood.label}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-[#F7F5FF] leading-relaxed italic bg-[#211B38]/50 p-4 rounded-xl border border-[#302848]">
                  "{currentMood.aiMessage}"
                </p>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                  <span className="text-[11px] text-[#716A8E]">
                    Chăm sóc tâm trí là một thói quen tích lũy mỗi ngày
                  </span>
                  <Link
                    href={isAuthenticated ? currentMood.recommendPath : `/login?redirect=${encodeURIComponent(currentMood.recommendPath)}`}
                    className="w-full sm:w-auto gradient-btn-primary px-5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-md"
                  >
                    <span>{currentMood.recommendAction}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* MODE 2: QUICK EXPERIENCE CARDS */}
          {activeTab === "experience" && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="text-center space-y-1.5">
                <h3 className="text-lg sm:text-xl font-bold text-[#F7F5FF]">
                  Chọn trải nghiệm bạn muốn bắt đầu hôm nay:
                </h3>
                <p className="text-xs text-[#A6A0BF]">
                  Khám phá các công cụ hỗ trợ sức khỏe tinh thần được thiết kế chuyên biệt
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {experiences.map((exp) => {
                  const Icon = exp.icon;
                  const isSelected = selectedExp === exp.id;
                  return (
                    <div
                      key={exp.id}
                      onClick={() => setSelectedExp(exp.id)}
                      className={`p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? "bg-[#211B38] border-[#6457E8] shadow-[0_0_20px_rgba(100,87,232,0.3)]"
                          : "bg-[#090813] border-[#302848] hover:border-[#6457E8]/50"
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="w-10 h-10 rounded-xl bg-[#6457E8]/20 flex items-center justify-center text-[#49C8DC]">
                            <Icon className="w-5 h-5" />
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${exp.badgeColor}`}>
                            {exp.badge}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-[#F7F5FF]">{exp.title}</h4>
                        <p className="text-xs text-[#A6A0BF] leading-relaxed">{exp.desc}</p>
                      </div>

                      <div className="pt-4 mt-2 border-t border-[#302848]/60 flex items-center justify-between">
                        <span className="text-[11px] text-[#6457E8] font-semibold">Khám phá tính năng</span>
                        <Link
                          href={isAuthenticated ? exp.href : `/login?redirect=${encodeURIComponent(exp.href)}`}
                          className="px-3 py-1.5 rounded-lg gradient-btn-primary text-xs font-semibold flex items-center gap-1 shadow-sm"
                        >
                          <span>Bắt đầu</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ========================================================= */}
      {/* 4. KHỐI GIỚI THIỆU TÍNH NĂNG CỐT LÕI (4 PILLARS)          */}
      {/* ========================================================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-24 relative">
        <div className="text-center space-y-2 mb-12">
          <div className="inline-flex items-center gap-1.5 text-[#6457E8] text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-[#FFCB24]" />
            <span>NĂNG LỰC CỐT LÕI CỦA MIND TRACE AI</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F7F5FF]">
            Giải Pháp Toàn Diện Cho Tâm Trí Của Bạn
          </h2>
          <p className="text-xs sm:text-sm text-[#A6A0BF] max-w-xl mx-auto">
            Kết hợp sức mạnh trí tuệ nhân tạo hiện đại với các chuẩn tắc y tế và chiêm nghiệm trực giác sâu sắc.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Card 1: Companion */}
          <div className="astra-card p-6 flex flex-col justify-between hover:border-[#6457E8] transition-all group">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#6457E8]/20 border border-[#6457E8]/40 flex items-center justify-center text-[#6457E8] group-hover:scale-110 transition-transform">
                <BotMessageSquare className="w-6 h-6 text-[#A78BFA]" />
              </div>
              <h3 className="text-base font-bold text-[#F7F5FF]">Trợ Lý AI Tâm Sự 24/7</h3>
              <p className="text-xs text-[#A6A0BF] leading-relaxed">
                Người bạn đồng hành thấu cảm, luôn sẵn sàng lắng nghe mọi bộc bạch không phán xét. Tích hợp bộ lọc
                nhận diện khủng hoảng và hướng dẫn kết nối y tế khẩn cấp.
              </p>
            </div>
            <div className="pt-4 border-t border-[#302848] mt-6">
              <Link
                href="/companion"
                className="text-xs font-semibold text-[#49C8DC] flex items-center gap-1 group-hover:gap-2 transition-all"
              >
                <span>Trò chuyện ngay</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 2: Emotion Analysis */}
          <div className="astra-card p-6 flex flex-col justify-between hover:border-[#6457E8] transition-all group">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#49C8DC]/20 border border-[#49C8DC]/40 flex items-center justify-center text-[#49C8DC] group-hover:scale-110 transition-transform">
                <Activity className="w-6 h-6 text-[#49C8DC]" />
              </div>
              <h3 className="text-base font-bold text-[#F7F5FF]">Phân Tích Cảm Xúc AI</h3>
              <p className="text-xs text-[#A6A0BF] leading-relaxed">
                Nhập suy nghĩ tự do bằng tiếng Việt, AI sẽ nhận diện sắc thái, bóc tách phổ cảm xúc
                theo thanh tin cậy (*Confidence*), xác định nguồn cơn stress và tóm tắt cốt lõi.
              </p>
            </div>
            <div className="pt-4 border-t border-[#302848] mt-6">
              <Link
                href="/ai-analysis"
                className="text-xs font-semibold text-[#49C8DC] flex items-center gap-1 group-hover:gap-2 transition-all"
              >
                <span>Thử nghiệm phân tích</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 3: Screening & Journal */}
          <div className="astra-card p-6 flex flex-col justify-between hover:border-[#6457E8] transition-all group">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#FFCB24]/20 border border-[#FFCB24]/40 flex items-center justify-center text-[#FFCB24] group-hover:scale-110 transition-transform">
                <Brain className="w-6 h-6 text-[#FFCB24]" />
              </div>
              <h3 className="text-base font-bold text-[#F7F5FF]">Kiểm Tra Tâm Lý & Nhật Ký</h3>
              <p className="text-xs text-[#A6A0BF] leading-relaxed">
                Thang trắc nghiệm lâm sàng chuẩn hóa **PHQ-9** (Trầm cảm) và **GAD-7** (Lo âu) với quy tắc
                chấm điểm cố định, cùng không gian nhật ký cá nhân được mã hóa riêng tư.
              </p>
            </div>
            <div className="pt-4 border-t border-[#302848] mt-6">
              <Link
                href="/screening"
                className="text-xs font-semibold text-[#FFCB24] flex items-center gap-1 group-hover:gap-2 transition-all"
              >
                <span>Làm bài kiểm tra</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 4: Experts & Self Exploration */}
          <div className="astra-card p-6 flex flex-col justify-between hover:border-[#6457E8] transition-all group">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#EC4899]/20 border border-[#EC4899]/40 flex items-center justify-center text-[#EC4899] group-hover:scale-110 transition-transform">
                <UserCheck className="w-6 h-6 text-[#EC4899]" />
              </div>
              <h3 className="text-base font-bold text-[#F7F5FF]">Chuyên Gia & Chiêm Nghiệm</h3>
              <p className="text-xs text-[#A6A0BF] leading-relaxed">
                Mạng lưới chuyên gia tâm lý lâm sàng thẩm định sẵn sàng tư vấn trực tiếp, kết hợp các góc nhìn
                chiêm nghiệm tự khám phá độc đáo qua Tarot và Thần số học.
              </p>
            </div>
            <div className="pt-4 border-t border-[#302848] mt-6">
              <Link
                href="/experts"
                className="text-xs font-semibold text-[#EC4899] flex items-center gap-1 group-hover:gap-2 transition-all"
              >
                <span>Tìm chuyên gia</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 5. CALL TO ACTION BANNER                                  */}
      {/* ========================================================= */}
      <section className="max-w-5xl mx-auto px-4 mb-20">
        <div className="rounded-3xl p-8 sm:p-12 relative overflow-hidden bg-gradient-to-r from-[#171329] via-[#211B38] to-[#120E22] border border-[#6457E8]/50 shadow-2xl text-center space-y-6">
          <div className="absolute -top-16 -left-16 w-64 h-64 rounded-full bg-[#6457E8]/30 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -right-16 w-64 h-64 rounded-full bg-[#FFCB24]/20 blur-3xl pointer-events-none" />

          <div className="relative z-10 max-w-2xl mx-auto space-y-3">
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#6457E8]/30 text-[#A78BFA] border border-[#6457E8]/40">
              BẮT ĐẦU HÔM NAY
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F7F5FF]">
              Hãy Dành 5 Phút Để Lắng Nghe Bản Thân
            </h2>
            <p className="text-xs sm:text-sm text-[#A6A0BF] leading-relaxed">
              Bạn không cần phải chịu đựng áp lực một mình. Hãy đăng ký tài khoản miễn phí để theo dõi tiến trình
              tâm trí và lưu trữ nhật ký cảm xúc an toàn trên đám mây.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-center gap-4 pt-2">
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className="gradient-btn-primary px-8 py-3.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xl"
              >
                <span>Mở Bảng Điều Khiển</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className="gradient-btn-primary px-8 py-3.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xl"
                >
                  <span>Tạo tài khoản miễn phí</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/login"
                  className="px-6 py-3.5 rounded-xl text-xs font-bold bg-[#090813] hover:bg-[#171329] text-[#F7F5FF] border border-[#302848] transition-colors"
                >
                  Đăng nhập với tài khoản Demo
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 6. FOOTER SECTION                                        */}
      {/* ========================================================= */}
      <footer className="border-t border-[#302848]/80 bg-[#090813] text-[#A6A0BF] text-xs pt-12 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {/* Col 1: Brand Info */}
            <div className="space-y-3 md:col-span-1">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#FFCB24]" />
                <span className="font-bold text-sm tracking-wider text-[#F7F5FF]">MIND TRACE AI</span>
              </div>
              <p className="text-[11px] leading-relaxed text-[#716A8E]">
                Nền tảng trí tuệ nhân tạo chăm sóc sức khỏe tâm trí ưu tiên tiếng Việt, đồng hành cùng cảm xúc
                và sự phục hồi tinh thần của bạn.
              </p>
            </div>

            {/* Col 2: Navigation Links */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#F7F5FF] uppercase tracking-wider">Khám Phá Tính Năng</h4>
              <ul className="space-y-1.5 text-[11px]">
                <li><Link href="/companion" className="hover:text-[#F7F5FF] transition-colors">Trợ lý AI Tâm Sự</Link></li>
                <li><Link href="/screening" className="hover:text-[#F7F5FF] transition-colors">Sàng lọc PHQ-9 & GAD-7</Link></li>
                <li><Link href="/ai-analysis" className="hover:text-[#F7F5FF] transition-colors">Phân tích Cảm xúc NLP</Link></li>
                <li><Link href="/journal" className="hover:text-[#F7F5FF] transition-colors">Nhật ký Cảm xúc Bí mật</Link></li>
                <li><Link href="/tarot" className="hover:text-[#F7F5FF] transition-colors">Tarot Chiêm Nghiệm</Link></li>
              </ul>
            </div>

            {/* Col 3: Principles & Privacy */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#F7F5FF] uppercase tracking-wider">Cam Kết Bảo Mật</h4>
              <ul className="space-y-1.5 text-[11px]">
                <li>• Tuân thủ Nghị định 13/2023/NĐ-CP</li>
                <li>• Quyền riêng tư nhật ký mặc định Private</li>
                <li>• Không bán dữ liệu sức khỏe cho bên thứ 3</li>
                <li>• Thuật toán sàng lọc chấm điểm lâm sàng cố định</li>
              </ul>
            </div>

            {/* Col 4: Crisis Helplines */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-[#FF4D8D] uppercase tracking-wider flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Hỗ Trợ Khẩn Cấp (24/7)</span>
              </h4>
              <p className="text-[11px] leading-relaxed text-[#F7F5FF]">
                Nếu bạn hoặc người thân đang trong tình trạng nguy cấp hoặc có suy nghĩ tự hại:
              </p>
              <div className="space-y-1 text-[11px]">
                <p className="text-[#FFCB24] font-bold">
                  📞 Tổng đài Tâm lý Quốc gia: <span className="underline">1900 599 930</span>
                </p>
                <p className="text-[#49C8DC] font-bold">
                  🚑 Cấp cứu Y tế: <span className="underline">115</span>
                </p>
              </div>
            </div>
          </div>

          {/* Clinical Disclaimer & Copyright */}
          <div className="pt-6 border-t border-[#302848]/60 flex flex-col md:flex-row items-center justify-between gap-4 text-[10px] text-[#716A8E]">
            <p className="max-w-3xl leading-relaxed">
              <strong>Tuyên bố y tế:</strong> Mind Trace AI là công cụ hỗ trợ tự nhận thức và chăm sóc sức khỏe tinh thần,
              không thay thế chẩn đoán hoặc điều trị y khoa chính thức bởi bác sĩ chuyên khoa tâm thần hoặc chuyên gia tâm lý lâm sàng.
            </p>
            <p className="whitespace-nowrap">
              © 2026 MIND TRACE AI. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
