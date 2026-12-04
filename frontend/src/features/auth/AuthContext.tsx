"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { User, UserRole } from "@/types";
import { resolveApiUrl } from "@/lib/api";

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password?: string) => Promise<{ success: boolean; error?: string; user?: User }>;
  register: (email: string, fullName: string, password?: string) => Promise<{ success: boolean; error?: string; user?: User }>;
  logout: () => Promise<void>;
  setRole: (role: UserRole) => void;
  updateUserProfile: (partial: Partial<User>) => void;
  refreshUser: () => Promise<void>;
  isDemoMode: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Module-level deduplication so React StrictMode double-mounts or fast navigations never spam /auth/me
let inFlightAuthMePromise: Promise<User | null> | null = null;
let lastAuthVerifiedToken: string | null = null;
let lastAuthVerifiedAt = 0;
const AUTH_VERIFY_TTL_MS = 60_000;

async function verifyTokenOnce(token: string): Promise<User | null> {
  if (inFlightAuthMePromise) {
    return inFlightAuthMePromise;
  }
  inFlightAuthMePromise = (async () => {
    const res = await fetch(resolveApiUrl("/api/v1/auth/me"), {
      headers: { Authorization: `Bearer ${token}` },
      credentials: "include",
    });
    if (!res.ok) {
      throw new Error(`AUTH_${res.status}`);
    }
    const remoteUser = await res.json();
    const mappedUser: User = {
      id: String(remoteUser.id),
      email: remoteUser.email,
      fullName: remoteUser.full_name,
      role: remoteUser.role || "USER",
      avatarUrl: remoteUser.avatar_url ?? null,
      isVerified: remoteUser.is_verified || false,
      isVip: Boolean(remoteUser.is_vip),
      vipStatus: remoteUser.vip_status || (remoteUser.is_vip ? "vip" : "free"),
      vipExpiresAt: remoteUser.vip_expires_at ?? null,
      createdAt: remoteUser.created_at,
    };
    lastAuthVerifiedToken = token;
    lastAuthVerifiedAt = Date.now();
    return mappedUser;
  })().finally(() => {
    inFlightAuthMePromise = null;
  });
  return inFlightAuthMePromise;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);

  // Initialize and check current user from token on load (optimistic hydration + deduplicated /auth/me)
  useEffect(() => {
    let isMounted = true;

    async function checkAuth() {
      const token = typeof window !== "undefined" ? localStorage.getItem("mindtrace_token") : null;

      if (!token) {
        if (isMounted) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      // Optimistic hydration from cached user so protected UI paints immediately without blocking
      const savedUserRaw = typeof window !== "undefined" ? localStorage.getItem("mindtrace_user") : null;
      let hydratedUser: User | null = null;
      if (savedUserRaw) {
        try {
          hydratedUser = JSON.parse(savedUserRaw) as User;
          if (isMounted && hydratedUser) {
            setUser(hydratedUser);
            setIsLoading(false);
          }
        } catch {
          hydratedUser = null;
        }
      }

      // If demo token
      if (token === "demo-jwt-token-active") {
        if (isMounted) {
          if (hydratedUser) setIsDemoMode(true);
          setIsLoading(false);
        }
        return;
      }

      // Skip redundant /auth/me if verified within last 60s for the same token
      if (
        hydratedUser &&
        lastAuthVerifiedToken === token &&
        Date.now() - lastAuthVerifiedAt < AUTH_VERIFY_TTL_MS
      ) {
        if (isMounted) setIsLoading(false);
        return;
      }

      try {
        const mappedUser = await verifyTokenOnce(token);
        if (isMounted && mappedUser) {
          setUser(mappedUser);
          localStorage.setItem("mindtrace_user", JSON.stringify(mappedUser));
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg === "AUTH_401" || msg === "AUTH_403") {
          // Token expired or invalid
          if (isMounted) {
            setUser(null);
            localStorage.removeItem("mindtrace_token");
            localStorage.removeItem("mindtrace_user");
          }
        } else if (hydratedUser && isMounted) {
          // Transient network error: preserve hydrated session
          setUser(hydratedUser);
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void checkAuth();
    return () => {
      isMounted = false;
    };
  }, []);

  const login = async (email: string, password?: string): Promise<{ success: boolean; error?: string; user?: User }> => {
    setIsLoading(true);
    try {
      const res = await fetch(resolveApiUrl("/api/v1/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password: password || "",
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        const errorMsg = data?.detail || `Đăng nhập không thành công (Mã lỗi ${res.status}).`;
        return { success: false, error: errorMsg };
      }

      // Successful login from hệ thống
      const token = data.access_token;
      const remoteUser = data.user;
      const mappedUser: User = {
        id: String(remoteUser.id),
        email: remoteUser.email,
        fullName: remoteUser.full_name,
        role: remoteUser.role || "USER",
        avatarUrl: remoteUser.avatar_url ?? null,
        isVerified: remoteUser.is_verified || false,
        isVip: Boolean(remoteUser.is_vip),
        vipStatus: remoteUser.vip_status || (remoteUser.is_vip ? "vip" : "free"),
        vipExpiresAt: remoteUser.vip_expires_at ?? null,
        createdAt: remoteUser.created_at,
      };

      setUser(mappedUser);
      localStorage.setItem("mindtrace_token", token);
      localStorage.setItem("mindtrace_user", JSON.stringify(mappedUser));
      setIsDemoMode(false);
      return { success: true, user: mappedUser };
    } catch (err: any) {
      if (email.trim().toLowerCase() === "demo@mindtrace.ai") {
        const demoUser: User = {
          id: "usr_demo",
          email: "demo@mindtrace.ai",
          fullName: "Người dùng Trải nghiệm (Demo)",
          role: "USER",
          isVerified: true,
          createdAt: new Date().toISOString(),
        };
        setUser(demoUser);
        localStorage.setItem("mindtrace_token", "demo-jwt-token-active");
        localStorage.setItem("mindtrace_user", JSON.stringify(demoUser));
        setIsDemoMode(true);
        return { success: true };
      }
      return {
        success: false,
        error: "Không thể kết nối đến máy chủ backend. Vui lòng kiểm tra dịch vụ FastAPI.",
      };
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (
    email: string,
    fullName: string,
    password?: string
  ): Promise<{ success: boolean; error?: string; user?: User }> => {
    setIsLoading(true);
    try {
      const res = await fetch(resolveApiUrl("/api/v1/auth/register"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          full_name: fullName.trim(),
          password: password || "",
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        const errorMsg = data?.detail || `Đăng ký không thành công (Mã lỗi ${res.status}).`;
        return { success: false, error: errorMsg };
      }

      // hệ thống confirmed insert
      const mappedUser: User = {
        id: String(data.id),
        email: data.email,
        fullName: data.full_name,
        role: data.role || "USER",
        isVerified: data.is_verified || false,
        createdAt: data.created_at,
      };

      // Automatically log in newly registered user
      if (password) {
        const loginRes = await login(email, password);
        if (!loginRes.success) {
          // In case auto-login fails, return created user
          return { success: true, user: mappedUser };
        }
      }

      return { success: true, user: mappedUser };
    } catch (err: any) {
      return {
        success: false,
        error: "Không thể kết nối đến máy chủ backend để đăng ký tài khoản.",
      };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await fetch(resolveApiUrl("/api/v1/auth/logout"), {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // ignore
    }
    setUser(null);
    localStorage.removeItem("mindtrace_token");
    localStorage.removeItem("mindtrace_user");
  };

  const setRole = (role: UserRole) => {
    if (user) {
      const updated = { ...user, role };
      setUser(updated);
      localStorage.setItem("mindtrace_user", JSON.stringify(updated));
    }
  };

  const updateUserProfile = (partial: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...partial };
      if (typeof window !== "undefined") {
        localStorage.setItem("mindtrace_user", JSON.stringify(updated));
      }
      return updated;
    });
  };

  const refreshUser = async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("mindtrace_token") : null;
    if (!token || token === "demo-jwt-token-active") return;
    try {
      const res = await fetch(resolveApiUrl("/api/v1/auth/me"), {
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
      });
      if (res.ok) {
        const remoteUser = await res.json();
        const mappedUser: User = {
          id: String(remoteUser.id),
          email: remoteUser.email,
          fullName: remoteUser.full_name,
          role: remoteUser.role || "USER",
          avatarUrl: remoteUser.avatar_url ?? null,
          isVerified: remoteUser.is_verified || false,
          isVip: Boolean(remoteUser.is_vip),
          vipStatus: remoteUser.vip_status || (remoteUser.is_vip ? "vip" : "free"),
          vipExpiresAt: remoteUser.vip_expires_at ?? null,
          createdAt: remoteUser.created_at,
        };
        setUser(mappedUser);
        localStorage.setItem("mindtrace_user", JSON.stringify(mappedUser));
      }
    } catch {
      // Ignore transient network errors
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        logout,
        setRole,
        updateUserProfile,
        refreshUser,
        isDemoMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
