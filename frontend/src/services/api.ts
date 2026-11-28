import axios from "axios";

const BASE_URL = import.meta.env.VITE_API_URL || "";

export const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("fnn_access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      const refresh = localStorage.getItem("fnn_refresh_token");
      if (refresh) {
        originalRequest._retry = true;
        try {
          const resp = await axios.post(`${BASE_URL}/api/auth/refresh`, {
            refresh_token: refresh,
          });
          localStorage.setItem("fnn_access_token", resp.data.access_token);
          localStorage.setItem("fnn_refresh_token", resp.data.refresh_token);
          originalRequest.headers.Authorization = `Bearer ${resp.data.access_token}`;
          return api(originalRequest);
        } catch {
          localStorage.removeItem("fnn_access_token");
          localStorage.removeItem("fnn_refresh_token");
        }
      }
    }
    return Promise.reject(error);
  }
);

export function resolveMediaUrl(path?: string | null): string {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${BASE_URL}${path}`;
}

export function extractApiError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (detail && typeof detail === "object" && "message" in detail) {
      return String((detail as { message: string }).message);
    }
    return err.message;
  }
  return err instanceof Error ? err.message : "Unexpected error";
}
