"use client";

import React, { Suspense } from "react";
import { ConsultationChatView } from "@/components/chat/ConsultationChatView";

export default function ProfessionalConsultationChatPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-xs text-[#A6A0BF]">Đang tải khung trò chuyện...</div>}>
      <ConsultationChatView portal="PROFESSIONAL" />
    </Suspense>
  );
}
