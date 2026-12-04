/**
 * API client helper for Mind Trace AI frontend.
 * Automatically attaches Authorization Bearer token from localStorage.
 */

export function getAuthHeaders(extraHeaders?: HeadersInit): HeadersInit {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (typeof window !== "undefined") {
    const token = localStorage.getItem("mindtrace_token");
    if (token && token !== "demo-jwt-token-active") {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  if (extraHeaders) {
    Object.assign(headers, extraHeaders);
  }

  return headers;
}

const CONFIGURED_API_URL = (process.env.NEXT_PUBLIC_API_URL || "").trim().replace(/\/$/, "");
const IS_LOCAL_API =
  !CONFIGURED_API_URL ||
  CONFIGURED_API_URL.includes("://localhost") ||
  CONFIGURED_API_URL.includes("://127.0.0.1");

/**
 * Resolve API URL safely across local dev and Cloudflare production/staging:
 * - Local dev: keeps relative `/api/v1/...` (handled by Next.js rewrite proxy).
 * - Deployed (non-localhost NEXT_PUBLIC_API_URL): calls the real HTTPS backend directly.
 */
export function resolveApiUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  if (!IS_LOCAL_API && url.startsWith("/")) {
    return `${CONFIGURED_API_URL}${url}`;
  }
  return url;
}

const SLOW_REQUEST_THRESHOLD_MS = 3500;
let slowListeners = new Set<(isWakingUp: boolean) => void>();
let activeSlowCount = 0;

export function subscribeSlowBackend(listener: (isWakingUp: boolean) => void): () => void {
  slowListeners.add(listener);
  listener(activeSlowCount > 0);
  return () => {
    slowListeners.delete(listener);
  };
}

function notifySlowListeners() {
  const waking = activeSlowCount > 0;
  slowListeners.forEach((fn) => fn(waking));
}

export async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = getAuthHeaders(options.headers);
  let markedSlow = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  if (typeof window !== "undefined") {
    timer = setTimeout(() => {
      markedSlow = true;
      activeSlowCount += 1;
      notifySlowListeners();
    }, SLOW_REQUEST_THRESHOLD_MS);
  }

  try {
    return await fetch(resolveApiUrl(url), {
      ...options,
      headers,
      credentials: "include", // send cookies alongside
    });
  } finally {
    if (timer) clearTimeout(timer);
    if (markedSlow) {
      activeSlowCount = Math.max(0, activeSlowCount - 1);
      notifySlowListeners();
    }
  }
}

export const notificationApi = {
  async getNotifications(): Promise<{ items: any[]; unread_count: number; total: number }> {
    const res = await fetchWithAuth("/api/v1/notifications");
    if (!res.ok) {
      throw new Error("Không thể tải danh sách thông báo.");
    }
    return res.json();
  },

  async markAsRead(notificationId: string): Promise<void> {
    const res = await fetchWithAuth(`/api/v1/notifications/${notificationId}/read`, {
      method: "PATCH",
    });
    if (!res.ok) {
      throw new Error("Không thể đánh dấu thông báo là đã đọc.");
    }
  },

  async markAllAsRead(): Promise<void> {
    const res = await fetchWithAuth("/api/v1/notifications/read-all", {
      method: "POST",
    });
    if (!res.ok) {
      throw new Error("Không thể đánh dấu tất cả thông báo là đã đọc.");
    }
  },

  async deleteNotification(notificationId: string): Promise<void> {
    const res = await fetchWithAuth(`/api/v1/notifications/${notificationId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      throw new Error("Không thể xóa thông báo.");
    }
  },
};

