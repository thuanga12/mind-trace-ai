"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { UserCheck, Star, Calendar, ArrowRight, Loader2 } from "lucide-react";
import { fetchWithAuth } from "@/lib/api";
import { Professional } from "@/types";

export function ExpertConsultationCard() {
  const [expert, setExpert] = useState<Professional | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function loadFeaturedExpert() {
      try {
        const res = await fetchWithAuth("/api/v1/professionals");
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0 && isMounted) {
            const p = data[0];
            setExpert({
              id: String(p.id),
              fullName: p.full_name,
              title: p.title,
              avatarUrl: p.avatar_url,
              specializations: p.specializations || [],
              experienceYears: Number(p.experience_years || 5),
              rating: Number(p.rating || 5.0),
              reviewsCount: Number(p.reviews_count || 0),
              hourlyRate: p.hourly_rate,
              isVerified: false,
              isDemonstrationData: true,
              bio: p.bio,
              credentials: p.credentials || [],
              availableSlots: p.available_slots || [],
            });
          }
        }
      } catch {
        // Fallback or leave empty state
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadFeaturedExpert();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div className="astra-card p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-[#302848] mb-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-[#FFCB24]/20 text-[#FFCB24]">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F7F5FF]">Tư vấn Chuyên gia Tâm lý</h3>
              <p className="text-[11px] text-[#A6A0BF]">Đồng hành hỗ trợ cảm xúc & tinh thần</p>
            </div>
          </div>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FFCB24]/15 text-[#FFCB24] border border-[#FFCB24]/30">
            Hồ sơ minh họa
          </span>
        </div>

        {/* Featured expert */}
        {isLoading ? (
          <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] mb-4 flex items-center justify-center py-6">
            <Loader2 className="w-5 h-5 text-[#FFCB24] animate-spin" />
          </div>
        ) : expert ? (
          <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] mb-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#6457E8]/50 flex-shrink-0">
                <img src={expert.avatarUrl} alt={expert.fullName} className="w-full h-full object-cover" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h4 className="text-xs font-bold text-[#F7F5FF] truncate">{expert.fullName}</h4>
                </div>
                <p className="text-[10px] text-[#A6A0BF] truncate">{expert.title}</p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="flex items-center text-[10px] text-[#FFCB24] font-bold">
                    <Star className="w-3 h-3 fill-[#FFCB24] mr-0.5" />
                    {expert.rating}
                  </span>
                  <span className="text-[10px] text-[#716A8E]">({expert.reviewsCount} phiên)</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1">
              {expert.specializations.slice(0, 2).map((s, idx) => (
                <span
                  key={idx}
                  className="text-[9px] px-2 py-0.5 rounded bg-[#211B38] text-[#49C8DC] border border-[#302848]"
                >
                  {s}
                </span>
              ))}
            </div>

            <p className="text-[11px] text-[#A6A0BF] line-clamp-2 leading-relaxed">
              {expert.bio}
            </p>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] mb-4 text-center py-5 space-y-1">
            <p className="text-xs text-[#A6A0BF] font-medium">Chưa có hồ sơ chuyên gia</p>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Link
          href="/experts"
          className="w-full py-2.5 rounded-xl text-xs font-semibold gradient-btn-gold flex items-center justify-center gap-2"
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Đặt lịch tư vấn bảo mật</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
        <p className="text-[9px] text-[#716A8E] text-center">
          Dữ liệu minh họa phục vụ thử nghiệm giao diện đặt lịch hẹn.
        </p>
      </div>
    </div>
  );
}
