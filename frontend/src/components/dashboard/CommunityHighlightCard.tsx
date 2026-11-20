"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Users, Heart, MessageSquare, ArrowRight, ShieldCheck, Loader2 } from "lucide-react";
import { fetchWithAuth } from "@/lib/api";

interface HighlightPost {
  id: string;
  authorName: string;
  isAnonymous: boolean;
  title: string;
  content: string;
  likesCount: number;
  commentsCount: number;
}

export function CommunityHighlightCard() {
  const [topPost, setTopPost] = useState<HighlightPost | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function loadHighlight() {
      try {
        const res = await fetchWithAuth("/api/v1/community/posts?limit=1");
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0 && isMounted) {
            const p = data[0];
            setTopPost({
              id: String(p.id),
              authorName: p.author_name || (p.is_anonymous ? "Thành viên Ẩn danh" : "Thành viên"),
              isAnonymous: Boolean(p.is_anonymous),
              title: p.title || "",
              content: p.content || "",
              likesCount: Number(p.likes_count || 0),
              commentsCount: Number(p.comments_count || 0),
            });
          }
        }
      } catch {
        // Fallback or leave empty state
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadHighlight();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div className="astra-card p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-[#302848] mb-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-[#9D4EDD]/20 text-[#9D4EDD]">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F7F5FF]">Cộng đồng Chia sẻ</h3>
              <p className="text-[11px] text-[#A6A0BF]">Không gian đồng cảm, an toàn & ẩn danh</p>
            </div>
          </div>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#9D4EDD]/20 text-[#9D4EDD] border border-[#9D4EDD]/40">
            Supportive
          </span>
        </div>

        {/* Top Post Card */}
        {isLoading ? (
          <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] mb-4 flex items-center justify-center py-6">
            <Loader2 className="w-5 h-5 text-[#6457E8] animate-spin" />
          </div>
        ) : topPost ? (
          <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] mb-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#FFCB24] font-semibold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                {topPost.authorName} {topPost.isAnonymous && "(Ẩn danh)"}
              </span>
              <span className="text-[10px] text-[#716A8E]">Mới nhất</span>
            </div>

            <h4 className="text-xs font-bold text-[#F7F5FF] leading-snug line-clamp-1">
              {topPost.title}
            </h4>
            <p className="text-[11px] text-[#A6A0BF] line-clamp-2 leading-relaxed">
              {topPost.content}
            </p>

            <div className="flex items-center justify-between pt-2 border-t border-[#302848]/60 text-[11px] text-[#716A8E]">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1 text-[#FF4D8D]">
                  <Heart className="w-3.5 h-3.5 fill-[#FF4D8D]/30" />
                  {topPost.likesCount}
                </span>
                <span className="flex items-center gap-1 text-[#49C8DC]">
                  <MessageSquare className="w-3.5 h-3.5" />
                  {topPost.commentsCount}
                </span>
              </div>
              <Link href="/community" className="text-[10px] text-[#6457E8] hover:underline">
                Xem thảo luận
              </Link>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[#090813] border border-[#302848] mb-4 text-center py-5 space-y-1">
            <p className="text-xs text-[#A6A0BF] font-medium">Chưa có bài viết nào</p>
            <p className="text-[11px] text-[#716A8E]">Hãy là người đầu tiên chia sẻ cảm xúc</p>
          </div>
        )}

        <div className="p-2.5 rounded-lg bg-[#211B38]/60 border border-[#302848] flex items-center gap-2 text-[10px] text-[#A6A0BF] mb-4">
          <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] flex-shrink-0" />
          <span>Nhật ký riêng tư & kết quả sàng lọc KHÔNG BAO GIỜ bị công khai.</span>
        </div>
      </div>

      <Link
        href="/community"
        className="w-full py-2.5 rounded-xl text-xs font-semibold bg-[#211B38] text-[#F7F5FF] border border-[#302848] hover:border-[#6457E8] transition-colors flex items-center justify-center gap-2"
      >
        <span>Tham gia thảo luận cộng đồng</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}
