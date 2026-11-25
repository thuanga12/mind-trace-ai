import React from "react";
import Link from "next/link";
import { BookOpen, ArrowRight, Brain, Zap, Eye, Activity, Heart } from "lucide-react";
import { LandingHeader } from "@/components/layout/LandingHeader";

const TOPICS = [
  { slug: "hieu-ung-tam-ly", title: "Hiệu ứng tâm lý", desc: "Thiên kiến nhận thức & quy luật tâm lý phổ biến.", icon: Zap },
  { slug: "khoa-hoc-than-kinh", title: "Khoa học thần kinh", desc: "Não bộ, phản ứng stress và giấc ngủ.", icon: Brain },
  { slug: "nhan-thuc", title: "Nhận thức", desc: "Suy nghĩ tự động, sự chú ý và tái cấu trúc tư duy.", icon: Eye },
  { slug: "ngon-ngu-co-the", title: "Ngôn ngữ cơ thể", desc: "Đọc hiểu tín hiệu phi ngôn ngữ trong giao tiếp.", icon: Activity },
  { slug: "hanh-vi-va-cam-xuc", title: "Hành vi và cảm xúc", desc: "Điều hòa cảm xúc, thói quen và ranh giới lành mạnh.", icon: Heart },
];

export default function KnowledgeIndexPage() {
  return (
    <div className="min-h-screen bg-[#0B0B14] text-[#F7F5FF]">
      <LandingHeader />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#49C8DC]">
            <BookOpen className="w-4 h-4" />
            <span>Thư viện Kiến thức Tâm lý</span>
          </div>
          <h1 className="text-3xl font-extrabold text-[#F7F5FF]">Khám phá thế giới tâm trí</h1>
          <p className="text-xs sm:text-sm text-[#A6A0BF]">
            Chọn một chuyên mục bên dưới để tìm hiểu các kiến thức nền tảng dễ áp dụng trong đời sống.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {TOPICS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.slug}
                href={`/knowledge/${item.slug}`}
                className="p-5 rounded-2xl bg-[#110E22] border border-[#302848] hover:border-[#6457E8]/60 transition-all group space-y-3"
              >
                <div className="w-10 h-10 rounded-xl bg-[#171329] border border-[#302848] flex items-center justify-center">
                  <Icon className="w-5 h-5 text-[#49C8DC] group-hover:text-[#FFCB24] transition-colors" />
                </div>
                <h2 className="text-sm font-bold text-[#F7F5FF] group-hover:text-[#49C8DC] transition-colors">
                  {item.title}
                </h2>
                <p className="text-xs text-[#A6A0BF] leading-relaxed">{item.desc}</p>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#6457E8]">
                  <span>Đọc tổng quan</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}
