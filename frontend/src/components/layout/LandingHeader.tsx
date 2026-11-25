"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Menu,
  X,
  LayoutDashboard,
  LogIn,
  ArrowRight,
  Brain,
  Sparkles,
  BookOpen,
  Compass,
  Users,
  UserCheck,
  ClipboardList,
  BotMessageSquare,
  Layers,
  Eye,
  Heart,
  Zap,
  Activity,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";
import { BrandLogo } from "@/components/ui/BrandLogo";

interface DropdownSubItem {
  label: string;
  href: string;
  description: string;
  badge?: string;
  icon: React.ElementType;
}

interface NavGroup {
  id: string;
  label: string;
  href?: string;
  children?: DropdownSubItem[];
}

const NAV_ITEMS: NavGroup[] = [
  {
    id: "home",
    label: "Trang chủ",
    href: "/",
  },
  {
    id: "knowledge",
    label: "Kiến thức tâm lý",
    children: [
      {
        label: "Hiệu ứng tâm lý",
        href: "/knowledge/hieu-ung-tam-ly",
        description: "Các thiên kiến nhận thức & quy luật tâm lý phổ biến",
        icon: Zap,
      },
      {
        label: "Khoa học thần kinh",
        href: "/knowledge/khoa-hoc-than-kinh",
        description: "Cơ chế não bộ, dopamine, cortisol và giấc ngủ",
        icon: Brain,
      },
      {
        label: "Nhận thức",
        href: "/knowledge/nhan-thuc",
        description: "Tư duy, sự chú ý, trí nhớ và cách diễn giải thế giới",
        icon: Eye,
      },
      {
        label: "Ngôn ngữ cơ thể",
        href: "/knowledge/ngon-ngu-co-the",
        description: "Đọc hiểu tín hiệu phi ngôn ngữ trong giao tiếp",
        icon: Activity,
      },
      {
        label: "Hành vi và cảm xúc",
        href: "/knowledge/hanh-vi-va-cam-xuc",
        description: "Điều hòa cảm xúc, thói quen và phản ứng stress",
        icon: Heart,
      },
    ],
  },
  {
    id: "tools",
    label: "Công cụ tâm lý",
    children: [
      {
        label: "Kiểm tra tâm lý",
        href: "/screening",
        description: "Đánh giá Trầm cảm – Lo âu – Stress chuẩn hóa DASS-21",
        badge: "DASS-21",
        icon: ClipboardList,
      },
      {
        label: "Phân tích cảm xúc AI",
        href: "/ai-analysis",
        description: "Nhận diện sắc thái cảm xúc từ văn bản tiếng Việt",
        icon: Sparkles,
      },
      {
        label: "Nhật ký cảm xúc",
        href: "/journal",
        description: "Ghi chép riêng tư & theo dõi biểu đồ tâm trạng",
        icon: BookOpen,
      },
      {
        label: "Trợ lý AI",
        href: "/companion",
        description: "Trò chuyện lắng nghe 24/7 cùng AI đồng cảm",
        badge: "AI",
        icon: BotMessageSquare,
      },
    ],
  },
  {
    id: "discovery",
    label: "Khám phá bản thân",
    children: [
      {
        label: "Tarot miễn phí",
        href: "/tarot/daily",
        description: "Rút 1 lá bài thông điệp hôm nay (3 lượt/ngày)",
        badge: "MỚI",
        icon: Sparkles,
      },
      {
        label: "Tarot chuyên sâu",
        href: "/tarot",
        description: "Trải bài 3 lá & trải bài 5 lá VIP chiêm nghiệm",
        badge: "VIP",
        icon: Layers,
      },
      {
        label: "Thần số học",
        href: "/numerology",
        description: "Khám phá chỉ số đường đời & năng lượng cá nhân",
        icon: Compass,
      },
    ],
  },
  {
    id: "experts",
    label: "Chuyên gia",
    href: "/experts",
  },
  {
    id: "community",
    label: "Cộng đồng",
    href: "/community",
  },
];

export function LandingHeader() {
  const { isAuthenticated, user } = useAuth();
  const pathname = usePathname();
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<string | null>("knowledge");
  const navRef = useRef<HTMLDivElement>(null);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeAll = useCallback(() => {
    setOpenDropdown(null);
  }, []);

  // Close dropdown on route change
  useEffect(() => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
  }, [pathname]);

  // Close dropdown on click outside or Escape key
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenDropdown(null);
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleMouseEnter = (id: string) => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    setOpenDropdown(id);
  };

  const handleMouseLeave = () => {
    closeTimeoutRef.current = setTimeout(() => {
      setOpenDropdown(null);
    }, 150);
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpenDropdown((prev) => (prev === id ? null : id));
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpenDropdown(id);
      setTimeout(() => {
        const firstItem = navRef.current?.querySelector<HTMLAnchorElement>(
          `[data-dropdown="${id}"] a[role="menuitem"]`
        );
        firstItem?.focus();
      }, 20);
    } else if (e.key === "Escape") {
      setOpenDropdown(null);
    }
  };

  const handleMenuItemKeyDown = (e: React.KeyboardEvent<HTMLAnchorElement>, groupId: string) => {
    const menuItems = Array.from(
      navRef.current?.querySelectorAll<HTMLAnchorElement>(
        `[data-dropdown="${groupId}"] a[role="menuitem"]`
      ) ?? []
    );
    const currentIndex = menuItems.indexOf(e.currentTarget);

    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = menuItems[(currentIndex + 1) % menuItems.length];
      next?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = menuItems[(currentIndex - 1 + menuItems.length) % menuItems.length];
      prev?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpenDropdown(null);
      const trigger = navRef.current?.querySelector<HTMLButtonElement>(
        `button[data-trigger="${groupId}"]`
      );
      trigger?.focus();
    }
  };

  const dashboardHref =
    user?.role === "ADMIN"
      ? "/admin"
      : user?.role === "PROFESSIONAL"
        ? "/professional"
        : "/dashboard";

  return (
    <header
      ref={navRef}
      className="sticky top-0 z-50 backdrop-blur-xl bg-[var(--surface)]/92 border-b border-[var(--border)] transition-colors duration-200"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-3 group flex-shrink-0">
          <BrandLogo size="md" />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-[15px] tracking-wide text-[var(--text-primary)] whitespace-nowrap">
                MIND TRACE
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[var(--soft-green)] text-[var(--primary)] border border-[var(--border)]">
                AI
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] tracking-tight whitespace-nowrap">
              Tâm Trí &amp; Sức Khỏe Tinh Thần
            </p>
          </div>
        </Link>

        {/* Center Navigation (Desktop) */}
        <nav className="hidden xl:flex items-center gap-1 text-[13px] font-medium text-[var(--text-secondary)]" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            if (!item.children && item.href) {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={`px-3 py-2 rounded-xl transition-colors whitespace-nowrap ${
                    isActive
                      ? "text-[var(--text-primary)] bg-[var(--soft-green)] font-semibold"
                      : "hover:text-[var(--text-primary)] hover:bg-[var(--surface-secondary)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            }

            const isOpen = openDropdown === item.id;
            return (
              <div
                key={item.id}
                className="relative"
                onMouseEnter={() => handleMouseEnter(item.id)}
                onMouseLeave={handleMouseLeave}
              >
                <button
                  type="button"
                  data-trigger={item.id}
                  aria-expanded={isOpen}
                  aria-haspopup="menu"
                  onClick={() => setOpenDropdown((prev) => (prev === item.id ? null : item.id))}
                  onKeyDown={(e) => handleTriggerKeyDown(e, item.id)}
                  className={`flex items-center gap-1 px-3 py-2 rounded-xl transition-colors whitespace-nowrap ${
                    isOpen
                      ? "text-[var(--text-primary)] bg-[var(--soft-green)] font-semibold"
                      : "hover:text-[var(--text-primary)] hover:bg-[var(--surface-secondary)]"
                  }`}
                >
                  <span>{item.label}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-[var(--primary)]" : "text-[var(--text-secondary)]"
                    }`}
                  />
                </button>

                {isOpen && item.children && (
                  <div
                    data-dropdown={item.id}
                    role="menu"
                    aria-label={item.label}
                    className="absolute left-0 top-full pt-2 w-80 z-50"
                  >
                    <div className="p-2 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-xl space-y-1">
                      {item.children.map((sub) => {
                        const SubIcon = sub.icon;
                        return (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            role="menuitem"
                            onClick={closeAll}
                            onKeyDown={(e) => handleMenuItemKeyDown(e, item.id)}
                            className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-[var(--soft-green)]/70 focus:bg-[var(--soft-green)]/70 focus:outline-none transition-colors group"
                          >
                            <div className="w-8 h-8 rounded-lg bg-[var(--soft-blue)]/60 border border-[var(--border)] flex items-center justify-center shrink-0 mt-0.5">
                              <SubIcon className="w-4 h-4 text-[var(--primary)] transition-colors" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-[var(--text-primary)]">
                                  {sub.label}
                                </span>
                                {sub.badge && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[var(--soft-green)] text-[var(--primary)] border border-[var(--border)]">
                                    {sub.badge}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">
                                {sub.description}
                              </p>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Right Action Buttons & Theme Switcher */}
        <div className="flex items-center gap-2.5 flex-shrink-0">
          <ThemeSwitcher variant="compact" />

          {isAuthenticated ? (
            <Link
              href={dashboardHref}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold whitespace-nowrap shadow-sm transition-colors"
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Vào Bảng điều khiển</span>
              <span className="sm:hidden">Dashboard</span>
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-full bg-[var(--surface)] hover:bg-[var(--surface-secondary)] border border-[var(--border)] text-sm font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors"
              >
                <LogIn className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <span>Đăng nhập</span>
              </Link>
              <Link
                href="/register"
                className="hidden sm:inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full bg-[#326F65] hover:bg-[#285A52] text-white text-sm font-semibold whitespace-nowrap shadow-sm transition-colors"
              >
                <span>Bắt đầu miễn phí</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
            </>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Đóng menu" : "Mở menu điều hướng"}
            aria-expanded={mobileMenuOpen}
            className="xl:hidden p-2 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="xl:hidden border-t border-[var(--border)] bg-[var(--surface)] px-4 py-4 space-y-2 max-h-[80vh] overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            if (!item.children && item.href) {
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#F7F5FF] hover:bg-[#171329] transition-colors"
                >
                  {item.label}
                </Link>
              );
            }

            const isExpanded = mobileExpanded === item.id;
            return (
              <div key={item.id} className="rounded-xl bg-[#110E22] border border-[#302848]/70 overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setMobileExpanded((prev) => (prev === item.id ? null : item.id))}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-semibold text-[#F7F5FF]"
                >
                  <span>{item.label}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#A6A0BF] transition-transform ${
                      isExpanded ? "rotate-180 text-[#49C8DC]" : ""
                    }`}
                  />
                </button>
                {isExpanded && item.children && (
                  <div className="px-2 pb-2 space-y-1 border-t border-[#302848]/50 pt-1.5">
                    {item.children.map((sub) => {
                      const SubIcon = sub.icon;
                      return (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#A6A0BF] hover:text-[#F7F5FF] hover:bg-[#171329]"
                        >
                          <SubIcon className="w-4 h-4 text-[#49C8DC] shrink-0" />
                          <span className="font-medium">{sub.label}</span>
                          {sub.badge && (
                            <span className="ml-auto text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#FFCB24]/15 text-[#FFCB24]">
                              {sub.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {!isAuthenticated && (
            <div className="pt-3 border-t border-[#302848] grid grid-cols-2 gap-2.5">
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="py-2.5 rounded-xl bg-[#171329] border border-[#302848] text-center text-xs font-semibold text-[#F7F5FF]"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                onClick={() => setMobileMenuOpen(false)}
                className="py-2.5 rounded-xl bg-gradient-to-r from-[#6457E8] to-[#8B5CF6] text-center text-xs font-semibold text-white"
              >
                Bắt đầu miễn phí
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
