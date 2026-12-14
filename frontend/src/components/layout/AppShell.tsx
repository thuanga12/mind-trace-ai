"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Navbar } from "@/components/layout/Navbar";
import { MobileNav } from "@/components/layout/MobileNav";
import { ColdStartNotice } from "@/components/layout/ColdStartNotice";
import { AuthProvider } from "@/features/auth/AuthContext";
import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { UserThemeProvider, useUserTheme } from "@/features/theme/ThemeContext";

function ShellInner({ children }: { children: React.ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const { isLight } = useUserTheme();

  // Landing page, public discovery pages, and Auth pages do not use the internal dashboard Shell
  const isPublicPage =
    pathname === "/" ||
    pathname === "/tarot/daily" ||
    pathname === "/knowledge" ||
    pathname.startsWith("/knowledge/") ||
    pathname === "/news" ||
    pathname.startsWith("/news/");
  const isAuthPage = pathname === "/login" || pathname === "/register";
  const isAdminPage = pathname.startsWith("/admin");
  const isProfessionalPage = pathname.startsWith("/professional");

  if (isPublicPage) {
    return (
      <div className="relative min-h-screen bg-[var(--bg)] text-[var(--text-primary)] overflow-x-hidden transition-colors duration-200">
        {children}
      </div>
    );
  }

  if (isAuthPage) {
    return (
      <div className="relative min-h-screen bg-[var(--bg)] text-[var(--text-primary)] flex flex-col justify-center overflow-x-hidden transition-colors duration-200">
        {children}
      </div>
    );
  }

  if (isAdminPage || isProfessionalPage) {
    return (
      <div className="relative min-h-screen bg-[var(--bg)] text-[var(--text-primary)] overflow-x-hidden transition-colors duration-200">
        {children}
      </div>
    );
  }

  // All other pages are internal app routes protected by authentication
  const isScreeningPage = pathname === "/screening";

  return (
    <ProtectedRoute>
      <div
        className={`relative min-h-screen flex transition-colors duration-200 motion-reduce:transition-none ${
          isLight
            ? "bg-[#F7F4EC] text-[#2F3532]"
            : isScreeningPage
              ? "bg-[#141918] text-[#EEF3F0]"
              : "bg-[#0B0916] text-[#F7F5FF]"
        }`}
      >
        {/* Ambient cosmic glowing background only in dark non-screening pages */}
        {!isLight && !isScreeningPage && <div className="cosmic-bg-glow" />}

        {/* Desktop Fixed Sidebar */}
        <div className="hidden lg:block w-64 flex-shrink-0">
          <Sidebar />
        </div>

        {/* Mobile Navigation Drawer */}
        <MobileNav isOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <Navbar onToggleMobileMenu={() => setMobileMenuOpen(true)} />
          <main
            className={`flex-1 w-full mx-auto relative z-10 ${
              isScreeningPage ? "px-4 py-6 sm:px-8 sm:py-10 max-w-5xl" : "p-4 lg:p-8 max-w-7xl"
            }`}
          >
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
      <UserThemeProvider>
        <ShellInner>{children}</ShellInner>
        <ColdStartNotice />
      </UserThemeProvider>
    </AuthProvider>
  );
}
