"use client";

import React, { useState } from "react";
import { ProfessionalRoute } from "@/features/auth/ProfessionalRoute";
import { ProfessionalSidebar } from "@/components/professional/ProfessionalSidebar";
import { ProfessionalNavbar } from "@/components/professional/ProfessionalNavbar";
import { X } from "lucide-react";

export default function ProfessionalLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <ProfessionalRoute>
      <div className="relative min-h-screen bg-[var(--bg)] text-[var(--text-primary)] flex transition-colors duration-200">
        {/* Desktop Fixed Professional Sidebar */}
        <div className="hidden lg:block w-64 flex-shrink-0 z-40 h-screen sticky top-0">
          <ProfessionalSidebar />
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative w-64 bg-[var(--surface)] z-50 h-full flex flex-col">
              <button
                onClick={() => setMobileOpen(false)}
                className="absolute top-4 right-4 p-1.5 text-[#A6A0BF] hover:text-[#F7F5FF]"
                aria-label="Đóng menu"
              >
                <X className="w-5 h-5" />
              </button>
              <ProfessionalSidebar onCloseMobile={() => setMobileOpen(false)} />
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 z-10">
          <ProfessionalNavbar onToggleMobileMenu={() => setMobileOpen(true)} />
          <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
    </ProfessionalRoute>
  );
}
