"use client";

import React, { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/features/auth/AuthContext";
import { Sparkles } from "lucide-react";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
  }, [isLoading, isAuthenticated, router, pathname]);

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#6457E8] via-[#7C3AED] to-[#FFCB24] p-[1px] animate-pulse shadow-glow">
          <div className="w-full h-full bg-[#0B0916] rounded-2xl flex items-center justify-center">
            <Sparkles className="w-6 h-6 text-[#FFCB24] animate-spin" />
          </div>
        </div>
        <p className="text-xs text-[#A6A0BF]">Đang kiểm tra quyền truy cập không gian tâm trí...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return <>{children}</>;
}
