"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Navbar } from "@/components/layout/Navbar";
import { MobileNav } from "@/components/layout/MobileNav";
import { AuthProvider } from "@/features/auth/AuthContext";
import { ProtectedRoute } from "@/features/auth/ProtectedRoute";

function ShellInner({ children }: { children: React.ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  // Landing page and Auth pages do not use the internal dashboard Shell
  const isLanding = pathname === "/";
  const isAuthPage = pathname === "/login" || pathname === "/register";

  if (isLanding) {
    return (
      <div className="relative min-h-screen bg-[#0B0B14] text-[#F7F5FF] overflow-x-hidden">
        {children}
      </div>
    );
  }

  if (isAuthPage) {
    return (
      <div className="relative min-h-screen bg-[#0B0B14] text-[#F7F5FF] flex flex-col justify-center overflow-x-hidden">
        <div className="cosmic-bg-glow pointer-events-none" />
        {children}
      </div>
    );
  }

  // All other pages are internal app routes protected by authentication
  return (
    <ProtectedRoute>
      <div className="relative min-h-screen bg-[#0B0916] text-[#F7F5FF] flex">
        {/* Ambient cosmic glowing background */}
        <div className="cosmic-bg-glow" />

        {/* Desktop Fixed Sidebar */}
        <div className="hidden lg:block w-64 flex-shrink-0">
          <Sidebar />
        </div>

        {/* Mobile Navigation Drawer */}
        <MobileNav isOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <Navbar onToggleMobileMenu={() => setMobileMenuOpen(true)} />
          <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto relative z-10">
            {children}
          </main>
        </div>
      </div>
    </ProtectedRoute>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <ShellInner>{children}</ShellInner>
    </AuthProvider>
  );
}
