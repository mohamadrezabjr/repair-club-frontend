"use client"

/**
 * AuthProvider — React context that manages JWT authentication state.
 *
 * Responsibilities:
 *  - Bootstraps the session on mount by calling GET auth/auth_me (uses the
 *    access_token cookie injected by the Axios interceptor).
 *  - Exposes login() and logout() helpers (no public sign-up; the admin creates panel users).
 *  - Persists the access token in a cookie (key: "access_token").
 *  - Provides the current user object and a loading flag to the whole tree.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react"
import Cookies from "js-cookie"
import { mutate as globalMutate } from "swr"
import { PANEL_ROLES } from "@/lib/roles"
import { http } from "@/lib/http"
import type { AuthUser } from "@/lib/types"

// ─── Types ───────────────────────────────────────────────────────────────────

export interface LoginPayload {
  phone: string
  password: string
}

interface AuthContextValue {
  user: AuthUser | null
  isLoading: boolean
  login: (payload: LoginPayload) => Promise<AuthUser>
  logout: () => void
}

export class NotAdminError extends Error {
  constructor() {
    super("not-admin")
    this.name = "NotAdminError"
  }
}

// ─── Context ─────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null)

const ACCESS_COOKIE = "access_token"
const REFRESH_COOKIE = "refresh_token"

// ─── Provider ────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Attempt to restore the session from the existing access_token cookie
  useEffect(() => {
    const token = Cookies.get(ACCESS_COOKIE)
    if (!token) {
      setIsLoading(false)
      return
    }

    http
      .get<AuthUser>("auth/auth_me/")
      .then((res) => setUser(res.data))
      .catch(() => {
        // Token invalid / expired and refresh also failed → clear cookie
      })
      .finally(() => setIsLoading(false))
  }, [])

  const login = useCallback(async (payload: LoginPayload) => {
    const { data } = await http.post<{ refresh: string; access: string }>(
      "auth/login/",
      payload,
    )
    Cookies.set(ACCESS_COOKIE, data.access, { sameSite: "Lax" })
    Cookies.set(REFRESH_COOKIE, data.refresh, { sameSite: "Lax" })

    const me = await http.get<AuthUser>("auth/auth_me/")
    if (!PANEL_ROLES.includes(me.data.role)) {
      // این پنل فقط برای مدیر است؛ کاربر عادی را وارد نکن تا بین صفحات پاس‌کاری نشود
      Cookies.remove(ACCESS_COOKIE)
      Cookies.remove(REFRESH_COOKIE)
      throw new NotAdminError()
    }
    setUser(me.data)
    return me.data
  }, [])

  const logout = useCallback(() => {
    Cookies.remove(ACCESS_COOKIE)
    Cookies.remove(REFRESH_COOKIE)
    setUser(null)
    // کش SWR پاک شود تا کاربر بعدی داده‌های قبلی را نبیند
    globalMutate(() => true, undefined, { revalidate: false })
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ user, isLoading, login, logout }),
    [user, isLoading, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within AuthProvider")
  return ctx
}
