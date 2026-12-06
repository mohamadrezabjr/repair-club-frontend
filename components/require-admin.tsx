"use client"

/**
 * RequireAdmin — Route guard that protects pages accessible only to admin users.
 *
 * Behaviour:
 *  - While the auth state is loading → renders a centered spinner (no flicker).
 *  - Unauthenticated users (no token / session expired) → redirected to /login.
 *  - Authenticated users whose role is NOT "admin" → redirected to /login and
 *    shown a Persian toast: "شما دسترسی به این صفحه را ندارید".
 *  - Admin users → children rendered normally.
 */

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/components/auth-provider"
import { PANEL_ROLES } from "@/lib/roles"
import { AppShell } from "@/components/app-shell"
import type { UserRole } from "@/lib/types"

/**
 * محافظ صفحه بر اساس نقش. پیش‌فرض: همه‌ی نقش‌های پنل (مدیر، پذیرش، حسابدار).
 * برای صفحه‌های محدودتر roles را بدهید، مثلاً roles={["admin", "accountant"]}.
 */
export function RequireAdmin({
  children,
  roles = PANEL_ROLES,
  bare = false,
}: {
  children: React.ReactNode
  roles?: UserRole[]
  /** بدون منو و نوار کناری (مثلاً صفحه‌ی چاپ فاکتور) */
  bare?: boolean
}) {
  const { user, isLoading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (isLoading) return

    if (!user) {
      router.replace("/login")
      return
    }

    if (!roles.includes(user.role)) {
      toast.error("شما دسترسی به این صفحه را ندارید")
      router.replace(PANEL_ROLES.includes(user.role) ? "/garage" : "/login")
    }
  }, [isLoading, user, router, roles])

  // Show spinner while loading auth state
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="size-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  // Do not flash children to non-admin users during redirect
  if (!user || !roles.includes(user.role)) {
    return null
  }

  return bare ? <>{children}</> : <AppShell>{children}</AppShell>
}
