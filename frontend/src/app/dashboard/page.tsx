"use client";

import dynamic from "next/dynamic";
import { WelcomeBanner } from "@/components/dashboard/WelcomeBanner";
import { EmotionalCheckinCard } from "@/components/dashboard/EmotionalCheckinCard";
import { AIAnalysisCard } from "@/components/dashboard/AIAnalysisCard";
import { ScreeningCard } from "@/components/dashboard/ScreeningCard";
import { CommunityHighlightCard } from "@/components/dashboard/CommunityHighlightCard";
import { ExpertConsultationCard } from "@/components/dashboard/ExpertConsultationCard";
import { SelfExplorationCard } from "@/components/dashboard/SelfExplorationCard";

// Lazy-load Recharts analytics bundle so /dashboard paints immediately
const EmotionalTrendCharts = dynamic(
  () => import("@/components/dashboard/EmotionalTrendCharts").then((m) => m.EmotionalTrendCharts),
  {
    ssr: false,
    loading: () => (
      <div className="astra-card p-6 space-y-4 animate-pulse">
        <div className="h-5 w-52 rounded-lg bg-[var(--surface-muted)]" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-56 rounded-xl bg-[var(--surface-muted)]" />
          <div className="h-56 rounded-xl bg-[var(--surface-muted)]" />
        </div>
      </div>
    ),
  }
);

export default function DashboardPage() {
  return (
    <div className="space-y-6 pb-12">
      {/* 1. Astral Welcome Banner */}
      <WelcomeBanner />

      {/* 2. Top Interactive Pair: Daily Mood Checkin & AI Emotion Analyzer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <EmotionalCheckinCard />
        <AIAnalysisCard />
      </div>

      {/* 3. Emotional Analytics & Trends (Recharts) */}
      <EmotionalTrendCharts />

      {/* 4. Core Features Trio: Screening, Professionals & Self-Exploration */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <ScreeningCard />
        <ExpertConsultationCard />
        <SelfExplorationCard />
      </div>

      {/* 5. Supportive Community Highlights */}
      <div className="grid grid-cols-1 lg:grid-cols-1 gap-6">
        <CommunityHighlightCard />
      </div>
    </div>
  );
}
