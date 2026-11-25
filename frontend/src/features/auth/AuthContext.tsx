"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { User, UserRole } from "@/types";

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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);

  // Initialize and check current user from token on load
  useEffect(() => {
    let isMounted = true;

    async function checkAuth() {
      setIsLoading(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("mindtrace_token") : null;

      if (!token) {
        if (isMounted) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      // If demo token
      if (token === "demo-jwt-token-active") {
        const savedUser = typeof window !== "undefined" ? localStorage.getItem("mindtrace_user") : null;
        if (savedUser && isMounted) {
          try {
            setUser(JSON.parse(savedUser));
            setIsDemoMode(true);
          } catch {
            setUser(null);
          }
        }
        if (isMounted) setIsLoading(false);
        return;
      }

      try {
        const res = await fetch("/api/v1/auth/me", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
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
          if (isMounted) {
            setUser(mappedUser);
            localStorage.setItem("mindtrace_user", JSON.stringify(mappedUser));
          }
        } else {
          // Token expired or invalid
          if (isMounted) {
            setUser(null);
            localStorage.removeItem("mindtrace_token");
            localStorage.removeItem("mindtrace_user");
          }
        }
      } catch (err) {
        // Network error; check if cached token is still valid
        const savedUser = typeof window !== "undefined" ? localStorage.getItem("mindtrace_user") : null;
        if (savedUser && isMounted) {
          try {
            setUser(JSON.parse(savedUser));
          } catch {
            setUser(null);
          }
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    checkAuth();
    return () => {
      isMounted = false;
    };
  }, []);

  const login = async (email: string, password?: string): Promise<{ success: boolean; error?: string; user?: User }> => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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

      // Successful login from MongoDB Atlas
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
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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

      // MongoDB Atlas confirmed insert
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
      await fetch("/api/v1/auth/logout", { method: "POST" });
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
      const res = await fetch("/api/v1/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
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
