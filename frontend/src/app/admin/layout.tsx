"use client";

import React, { useState } from "react";
import { AdminRoute } from "@/features/auth/AdminRoute";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminNavbar } from "@/components/admin/AdminNavbar";
import { X } from "lucide-react";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <AdminRoute>
      <div className="relative min-h-screen bg-[var(--bg)] text-[var(--text-primary)] flex transition-colors duration-200">
        {/* Desktop Fixed Admin Sidebar */}
        <div className="hidden lg:block w-64 flex-shrink-0 z-40">
          <AdminSidebar />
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
              >
                <X className="w-5 h-5" />
              </button>
              <AdminSidebar onCloseMobile={() => setMobileOpen(false)} />
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 z-10">
          <AdminNavbar onToggleMobileMenu={() => setMobileOpen(true)} />
          <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
    </AdminRoute>
  );
}
