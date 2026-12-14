/**
 * Centralized API Client for enterprise backend requests.
 * Supports automatic JWT refresh on 401 using refreshToken.
 */

const BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "https://api.ourrealsuccess.com/api").replace(/\/+$/, "");

interface RequestOptions extends RequestInit {
  data?: unknown;
  _retried?: boolean;
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const refresh = localStorage.getItem("refreshToken");
  if (!refresh) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${BASE_URL}/auth/token/refresh/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh }),
        });
        if (!res.ok) return null;
        const json = await res.json().catch(() => ({}));
        const newAccess = json?.access || json?.data?.access;
        const newRefresh = json?.refresh || json?.data?.refresh;
        if (newAccess) {
          localStorage.setItem("token", newAccess);
          localStorage.setItem("accessToken", newAccess);
        }
        if (newRefresh) {
          localStorage.setItem("refreshToken", newRefresh);
        }
        return newAccess || null;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

export async function apiClient<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { data, headers, _retried, ...customConfig } = options;

  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("token") || localStorage.getItem("accessToken")
      : null;

  const isFormData = typeof FormData !== "undefined" && data instanceof FormData;

  const defaultHeaders: Record<string, string> = {};
  if (!isFormData) {
    defaultHeaders["Content-Type"] = "application/json";
  }
  if (token) {
    defaultHeaders["Authorization"] = `Bearer ${token}`;
  }

  const method = options.method || (data ? "POST" : "GET");
  const config: RequestInit = {
    method,
    headers: {
      ...defaultHeaders,
      ...headers,
    },
    ...(data ? { body: isFormData ? (data as FormData) : JSON.stringify(data) } : {}),
    ...customConfig,
  };

  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const response = await fetch(`${BASE_URL}${cleanEndpoint}`, config);

  if (
    response.status === 401 &&
    !_retried &&
    !cleanEndpoint.startsWith("/auth/login") &&
    !cleanEndpoint.startsWith("/auth/token/refresh")
  ) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return apiClient<T>(endpoint, { ...options, _retried: true });
    }
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `API error: ${response.status}`);
  }

  if (response.status === 204 || response.headers.get("content-length") === "0") {
    return {} as T;
  }

  const text = await response.text();
  if (!text) {
    return {} as T;
  }

  return JSON.parse(text) as T;
}
