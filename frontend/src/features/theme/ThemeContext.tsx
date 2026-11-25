"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

interface ThemeContextValue {
  /** Resolved active theme: "light" or "dark" */
  theme: ResolvedTheme;
  /** User preference: "light" | "dark" | "system" */
  preference: ThemePreference;
  isLight: boolean;
  setTheme: (next: ThemePreference) => void;
  toggleTheme: () => void;
  cycleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  preference: "light",
  isLight: true,
  setTheme: () => {},
  toggleTheme: () => {},
  cycleTheme: () => {},
});

const STORAGE_KEY = "mt_theme_mode";

function applyDomTheme(resolved: ResolvedTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  if (resolved === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function UserThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>("light");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>("light");

  // Hydrate saved preference on client mount
  useEffect(() => {
    try {
      const saved =
        window.localStorage.getItem(STORAGE_KEY) ||
        window.localStorage.getItem("mt_user_theme");
      if (saved === "light" || saved === "dark" || saved === "system") {
        setPreferenceState(saved);
        const resolved = saved === "system" ? getSystemTheme() : saved;
        setResolvedTheme(resolved);
        applyDomTheme(resolved);
        return;
      }
    } catch {
      // Ignore storage errors
    }
    applyDomTheme("light");
  }, []);

  // Listen for OS theme changes when preference === "system"
  useEffect(() => {
    const resolved = preference === "system" ? getSystemTheme() : preference;
    setResolvedTheme(resolved);
    applyDomTheme(resolved);

    if (preference !== "system" || typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = (e: MediaQueryListEvent) => {
      const next: ResolvedTheme = e.matches ? "dark" : "light";
      setResolvedTheme(next);
      applyDomTheme(next);
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [preference]);

  const setTheme = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      window.localStorage.setItem("mt_user_theme", next);
    } catch {
      // Ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setPreferenceState((prev) => {
      const currentResolved = prev === "system" ? getSystemTheme() : prev;
      const next: ThemePreference = currentResolved === "light" ? "dark" : "light";
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
        window.localStorage.setItem("mt_user_theme", next);
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const cycleTheme = useCallback(() => {
    setPreferenceState((prev) => {
      const order: ThemePreference[] = ["light", "dark", "system"];
      const next = order[(order.indexOf(prev) + 1) % order.length];
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
        window.localStorage.setItem("mt_user_theme", next);
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme: resolvedTheme,
        preference,
        isLight: resolvedTheme === "light",
        setTheme,
        toggleTheme,
        cycleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useUserTheme() {
  return useContext(ThemeContext);
}
