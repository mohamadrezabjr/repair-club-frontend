/**
 * Axios HTTP client with JWT silent-refresh interceptor.
 *
 * - access_token is stored in a cookie (key: "access_token").
 * - On every request the access_token is injected into the Authorization header.
 * - On 401 responses the client attempts ONE silent refresh via POST auth/refresh.
 *   If the refresh succeeds the original request is retried automatically.
 *   If it fails, the access_token cookie is cleared and the window redirects to /login.
 */

import axios, { type AxiosRequestConfig } from "axios"
import Cookies from "js-cookie"
import { mutate as revalidateSWR } from "swr"
import { ACCESS_COOKIE, REFRESH_COOKIE, clearTokens, saveTokens } from "@/lib/auth-tokens"

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000/"

export const http = axios.create({
  baseURL: BASE_URL,
  withCredentials: true, // sends the refresh_token httpOnly cookie automatically
  headers: { "Content-Type": "application/json" },
})

// ─── Request interceptor ─────────────────────────────────────────────────────
http.interceptors.request.use((config) => {
  const token = Cookies.get(ACCESS_COOKIE)
  if (token && config.headers) {
    config.headers["Authorization"] = `Bearer ${token}`
  }
  return config
})

// ─── Response interceptor (silent refresh) ───────────────────────────────────
let isRefreshing = false
let failedQueue: Array<{
  resolve: (value: string) => void
  reject: (reason?: unknown) => void
}> = []

function processQueue(error: unknown, token: string | null) {
  failedQueue.forEach((p) => {
    if (error) {
      p.reject(error)
    } else {
      p.resolve(token as string)
    }
  })
  failedQueue = []
}

/**
 * بعد از هر تغییر موفق (ثبت، ویرایش، حذف، پرداخت) همه‌ی داده‌های روی صفحه دوباره خوانده شوند؛
 * مثلاً پرداخت در «بدهکاران» فوراً خلاصه‌ی حسابداری، نمودارها و فهرست مشتریان را هم به‌روز می‌کند.
 * چند درخواست پشت‌سرهم (مثل ورود گروهی) یک بار به‌روزرسانی می‌دهند. صفحه‌هایی که الان باز نیستند
 * هنگام ورود دوباره خودشان تازه می‌شوند.
 */
const WRITE_METHODS = new Set(["post", "put", "patch", "delete"])
// پیش‌نمایش‌ها چیزی را تغییر نمی‌دهند
const NO_INVALIDATE = [/auth\/(login|refresh|logout)\//]
let refreshTimer: ReturnType<typeof setTimeout> | null = null

function scheduleRefreshAll(config: AxiosRequestConfig) {
  if (typeof window === "undefined") return
  const method = (config.method ?? "get").toLowerCase()
  if (!WRITE_METHODS.has(method)) return
  if (NO_INVALIDATE.some((re) => re.test(config.url ?? ""))) return
  try {
    const body = typeof config.data === "string" ? JSON.parse(config.data) : config.data
    if (body && typeof body === "object" && body.dry_run === true) return
  } catch {}
  if (refreshTimer) clearTimeout(refreshTimer)
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    // فقط matcher (بدون آرگومان دوم) → بازخوانی بدون پاک‌کردن داده‌ی فعلی
    revalidateSWR(() => true)
  }, 250)
}

http.interceptors.response.use(
  (response) => {
    scheduleRefreshAll(response.config)
    return response
  },
  async (error) => {
    const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean }

    // Only attempt refresh on 401/403 and only once per request
    if (![401, 403].includes(error.response?.status) || originalRequest._retry) {
      return Promise.reject(error)
    }

    // خطای ورود/ثبت‌نام (مثلاً رمز اشتباه) ربطی به منقضی شدن توکن ندارد:
    // نباید refresh و ریدایرکت انجام شود، وگرنه پیام خطا هیچ‌وقت دیده نمی‌شود.
    if (originalRequest.url?.includes("auth/login/")) {
      return Promise.reject(error)
    }

    // ۴۰۳ برای کاربری که توکن معتبر دارد یعنی «دسترسی ندارید»، نه «توکن منقضی شده»
    if (error.response?.status === 403 && Cookies.get(ACCESS_COOKIE) && !error.response?.data?.code) {
      return Promise.reject(error)
    }

    // بدون refresh token تلاش بی‌فایده است
    if (!Cookies.get(REFRESH_COOKIE) && !originalRequest.url?.includes("auth/refresh/")) {
      Cookies.remove(ACCESS_COOKIE)
      if (typeof window !== "undefined" && window.location.pathname !== "/login") {
        window.location.href = "/login"
      }
      return Promise.reject(error)
    }

    // If the 401 came from the refresh endpoint itself → logout
    if (originalRequest.url?.includes("auth/refresh/")) {
      clearTokens()
      if (typeof window !== "undefined") {
        window.location.href = "/login"
      }
      return Promise.reject(error)
    }

    if (isRefreshing) {
      // Queue this request until refresh completes
      return new Promise<string>((resolve, reject) => {
        failedQueue.push({ resolve, reject })
      })
        .then((token) => {
          if (originalRequest.headers) {
            originalRequest.headers["Authorization"] = `Bearer ${token}`
          }
          return http(originalRequest)
        })
        .catch(Promise.reject.bind(Promise))
    }

    originalRequest._retry = true
    isRefreshing = true

    const usedRefresh = Cookies.get(REFRESH_COOKIE)
    try {
      // سرور refresh را می‌چرخاند: refresh تازه با مهلت تازه برمی‌گردد و ورود تمدید می‌شود
      const { data } = await http.post<{ access: string; refresh?: string }>("auth/refresh/", { refresh: usedRefresh })
      const newToken = data.access
      saveTokens({ access: newToken, refresh: data.refresh })
      http.defaults.headers.common["Authorization"] = `Bearer ${newToken}`
      processQueue(null, newToken)
      if (originalRequest.headers) {
        originalRequest.headers["Authorization"] = `Bearer ${newToken}`
      }
      return http(originalRequest)
    } catch (refreshError) {
      // زبانه‌ی دیگری هم‌زمان تمدید کرده و refresh را عوض کرده: با توکن تازه‌ی آن دوباره امتحان کن
      const current = Cookies.get(REFRESH_COOKIE)
      if (current && current !== usedRefresh && Cookies.get(ACCESS_COOKIE)) {
        const fresh = Cookies.get(ACCESS_COOKIE)!
        processQueue(null, fresh)
        if (originalRequest.headers) originalRequest.headers["Authorization"] = `Bearer ${fresh}`
        return http(originalRequest)
      }
      processQueue(refreshError, null)
      clearTokens()
      if (typeof window !== "undefined") {
        window.location.href = "/login"
      }
      return Promise.reject(refreshError)
    } finally {
      isRefreshing = false
    }
  },
)
