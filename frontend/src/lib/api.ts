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

export async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = getAuthHeaders(options.headers);
  return fetch(url, {
    ...options,
    headers,
    credentials: "include", // send cookies alongside
  });
}
