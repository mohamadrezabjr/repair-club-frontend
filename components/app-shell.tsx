"use client"

/**
 * پوسته‌ی مشترک همه‌ی صفحه‌های پنل:
 *  - دسکتاپ (lg به بالا): نوار کناری سمت راست با برچسب + آیکون، بخش مدیریت، کاربر و خروج
 *  - موبایل/تبلت: نوار پایین (حداکثر ۵ مورد، برچسب‌دار) + «بیشتر» برای بقیه
 *  - جست‌وجوی سریع / دسترسی سریع با Ctrl+K (یا دکمه‌ی جست‌وجو)
 * لینک‌ها بر اساس نقش کاربر فیلتر می‌شوند.
 */
import { useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  Car,
  Banknote,
  ChevronLeft,
  Contact,
  FileClock,
  KanbanSquare,
  History,
  LayoutGrid,
  LogOut,
  Package,
  Search,
  ShieldCheck,
  Wallet,
  Wrench,
  MessageSquareText,
  type LucideIcon,
  ShoppingCart,
} from "lucide-react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { ThemeToggle } from "@/components/theme-toggle"
import { useAuth } from "@/components/auth-provider"
import { StaffManagementDialog } from "@/components/staff-management-dialog"
import { StaffUsersDialog } from "@/components/staff-users-dialog"
import { PendingSmsCenter } from "@/components/pending-sms-center"
import { CommandPalette } from "@/components/command-palette"
import { hasRole, ROLE_LABEL, SECTION_ROLES } from "@/lib/roles"
import { cn } from "@/lib/utils"
import type { UserRole } from "@/lib/types"

interface NavItem {
  label: string
  short?: string
  href: string
  icon: LucideIcon
  roles: UserRole[]
  /** مسیرهایی که این آیتم را فعال نشان می‌دهند */
  match: (path: string) => boolean
}

export const NAV_ITEMS: NavItem[] = [
  { label: "پذیرش و خودروها", short: "گاراژ", href: "/garage", icon: Car, roles: SECTION_ROLES.garage, match: (p) => p === "/garage" || p.startsWith("/garage/cars") },
  { label: "تابلوی تعمیرگاه", short: "تابلو", href: "/garage/board", icon: KanbanSquare, roles: SECTION_ROLES.garage, match: (p) => p.startsWith("/garage/board") },
  { label: "جستجوی ویزیت‌ها", short: "جستجو", href: "/garage/history", icon: Search, roles: SECTION_ROLES.garage, match: (p) => p.startsWith("/garage/history") },
  { label: "حسابداری", short: "حساب", href: "/accounting", icon: Wallet, roles: SECTION_ROLES.accounting, match: (p) => p.startsWith("/accounting") },
  { label: "مشتریان", short: "مشتری", href: "/customers", icon: Contact, roles: SECTION_ROLES.garage, match: (p) => p.startsWith("/customers") },
  { label: "فهرست سرویس‌ها", short: "سرویس‌ها", href: "/garage/services", icon: Wrench, roles: SECTION_ROLES.garage, match: (p) => p.startsWith("/garage/services") },
  { label: "انبار و قطعات", short: "انبار", href: "/inventory", icon: Package, roles: SECTION_ROLES.inventory, match: (p) => p.startsWith("/inventory") },
  { label: "فروش مستقیم", short: "فروش", href: "/sales", icon: ShoppingCart, roles: ["admin", "reception", "accountant"], match: (p) => p.startsWith("/sales") },
  { label: "حقوق و دستمزد", short: "حقوق", href: "/payroll", icon: Banknote, roles: SECTION_ROLES.accounting, match: (p) => p.startsWith("/payroll") },
  { label: "ورود سوابق قبلی", short: "سوابق", href: "/garage/import", icon: FileClock, roles: ["admin", "reception", "accountant"], match: (p) => p.startsWith("/garage/import") },
  { label: "سابقه‌ی تغییرات", short: "سابقه", href: "/audit", icon: History, roles: SECTION_ROLES.admin, match: (p) => p.startsWith("/audit") },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? ""
  const { user } = useAuth()
  const items = NAV_ITEMS.filter((i) => hasRole(user?.role, i.roles))
  // نوار پایین موبایل: حداکثر ۴ آیتم + «بیشتر»
  const bottomItems = items.slice(0, 4)
  const [moreOpen, setMoreOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)

  return (
    <div className="min-h-dvh bg-background">
      {/* لینک پرش برای کاربران صفحه‌کلید */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:right-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        رفتن به محتوای اصلی
      </a>

      {/* ── نوار کناری دسکتاپ ── */}
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-64 flex-col border-l border-border bg-card/60 backdrop-blur lg:flex print:hidden">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Wrench className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-bold leading-tight">مدیریت تعمیرگاه</p>
            <p className="text-xs text-muted-foreground">پنل {user ? ROLE_LABEL[user.role] : ""}</p>
          </div>
        </div>

        <button
          onClick={() => setPaletteOpen(true)}
          className="mx-4 mb-3 flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
        >
          <Search className="size-4" />
          <span className="flex-1 text-right">جستجو و دسترسی سریع…</span>
          <kbd className="rounded border border-border px-1.5 font-mono text-[10px]" dir="ltr">Ctrl K</kbd>
        </button>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3" aria-label="منوی اصلی">
          {items.map((item) => {
            const active = item.match(pathname)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active ? "bg-primary/10 text-primary" : "text-foreground/80 hover:bg-muted hover:text-foreground",
                )}
              >
                <item.icon className="size-[18px] shrink-0" />
                {item.label}
              </Link>
            )
          })}

          {user?.role === "admin" && (
            <div className="pt-4">
              <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground">مدیریت</p>
              <StaffManagementDialog />
              <Link
                href="/settings/sms"
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted",
                  pathname.startsWith("/settings/sms") && "bg-primary/10 text-primary",
                )}
              >
                <MessageSquareText className="size-4" /> تنظیمات پیامک
              </Link>
              {user?.role === "admin" && (
                <StaffUsersDialog
                  trigger={
                    <button className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted">
                      <ShieldCheck className="size-4" /> کاربران و دسترسی‌ها
                    </button>
                  }
                />
              )}
            </div>
          )}
        </nav>

        <UserFooter />
      </aside>

      {/* ── محتوا ── */}
      <div id="main" className="pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0 lg:pr-64 print:p-0">
        {children}
      </div>

      {/* ── نوار پایین موبایل/تبلت ── */}
      <nav
        aria-label="منوی اصلی"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden print:hidden"
      >
        <ul className="mx-auto flex max-w-xl items-stretch justify-around">
          {bottomItems.map((item) => {
            const active = item.match(pathname)
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
                    active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-primary/12")}>
                    <item.icon className="size-5" />
                  </span>
                  {item.short ?? item.label}
                </Link>
              </li>
            )
          })}
          <li className="flex-1">
            <button
              onClick={() => setMoreOpen(true)}
              className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
            >
              <span className="flex h-7 w-12 items-center justify-center rounded-full">
                <LayoutGrid className="size-5" />
              </span>
              بیشتر
            </button>
          </li>
        </ul>
      </nav>

      {/* ── «بیشتر» در موبایل ── */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-2xl p-0 pb-[env(safe-area-inset-bottom)]">
          <SheetHeader className="border-b border-border px-4 py-3 text-right">
            <SheetTitle>منو</SheetTitle>
          </SheetHeader>
          <div className="space-y-1 overflow-y-auto p-3">
            <button
              onClick={() => {
                setMoreOpen(false)
                setPaletteOpen(true)
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium hover:bg-muted"
            >
              <Search className="size-5" /> جستجو و دسترسی سریع
            </button>
            {items.slice(4).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium hover:bg-muted"
              >
                <item.icon className="size-5" />
                <span className="flex-1">{item.label}</span>
                <ChevronLeft className="size-4 text-muted-foreground" />
              </Link>
            ))}
            {user?.role === "admin" && <StaffManagementDialog />}
            {user?.role === "admin" && (
              <Link href="/settings/sms" onClick={() => setMoreOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted">
                <MessageSquareText className="size-4" /> تنظیمات پیامک
              </Link>
            )}
            {user?.role === "admin" && (
              <StaffUsersDialog
                trigger={
                  <button className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted">
                    <ShieldCheck className="size-4" /> کاربران و دسترسی‌ها
                  </button>
                }
              />
            )}
          </div>
          <UserFooter onAction={() => setMoreOpen(false)} />
        </SheetContent>
      </Sheet>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      {/* پیامک‌های «با تأیید»: دکمه‌ی شناور فقط وقتی پیامکی منتظر است */}
      {hasRole(user?.role, SECTION_ROLES.garage) && <PendingSmsCenter isAdmin={user?.role === "admin"} />}
    </div>
  )
}

function UserFooter({ onAction }: { onAction?: () => void }) {
  const { user, logout } = useAuth()
  const router = useRouter()
  if (!user) return null
  const name =
    [user.profile?.first_name, user.profile?.last_name].filter(Boolean).join(" ") || user.phone
  return (
    <div className="flex items-center gap-2 border-t border-border px-4 py-3">
      <Link
        href="/profile"
        onClick={() => onAction?.()}
        className="-m-1 flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 transition-colors hover:bg-muted"
        aria-label="پروفایل من"
        title="پروفایل من"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
          {name.slice(0, 1)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className="block text-xs text-muted-foreground">{ROLE_LABEL[user.role]}</span>
        </span>
      </Link>
      <ThemeToggle />
      <button
        onClick={() => {
          onAction?.()
          logout()
          router.push("/login")
        }}
        className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        aria-label="خروج از حساب"
        title="خروج"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  )
}
