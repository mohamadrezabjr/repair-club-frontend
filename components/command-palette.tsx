"use client"

/**
 * دسترسی سریع (Ctrl+K / ⌘K): جست‌وجو بین کارهای پرکاربرد و صفحه‌ها.
 * اگر شماره‌ی موبایل یا پلاک تایپ شود، جست‌وجوی مستقیم ویزیت‌ها پیشنهاد می‌شود.
 */
import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  Banknote,
  Car,
  ClipboardList,
  CornerDownLeft,
  Contact,
  FileClock,
  KanbanSquare,
  Tags,
  HandCoins,
  History,
  LineChart,
  Package,
  PackagePlus,
  Phone,
  Plus,
  ReceiptText,
  Search,
  Vault,
  Wallet,
  type LucideIcon,
  UserRound,
  ShoppingCart,
  Wrench,
  MessageSquareText,
} from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { useAuth } from "@/components/auth-provider"
import { onlyDigits, toEn, toFa } from "@/lib/format"
import { hasRole, SECTION_ROLES } from "@/lib/roles"
import { cn } from "@/lib/utils"
import type { UserRole } from "@/lib/types"

interface Action {
  id: string
  label: string
  hint?: string
  keywords: string
  icon: LucideIcon
  href: string
  roles: UserRole[]
}

const ACTIONS: Action[] = [
  { id: "new-car", label: "پذیرش خودروی جدید", hint: "ثبت پلاک و ورود به گاراژ", keywords: "پذیرش ثبت خودرو جدید پلاک ماشین new car", icon: Plus, href: "/garage?new=1", roles: ["admin", "reception"] },
  { id: "garage", label: "خودروهای داخل گاراژ", keywords: "داشبورد گاراژ ویزیت فعال", icon: Car, href: "/garage", roles: SECTION_ROLES.garage },
  { id: "history", label: "جستجوی ویزیت‌ها", hint: "بر اساس پلاک، موبایل و تاریخ", keywords: "جستجو تاریخچه سابقه ویزیت", icon: Search, href: "/garage/history", roles: SECTION_ROLES.garage },
  { id: "debtors", label: "بدهکاران و دریافت پول", keywords: "بدهکار طلب مانده پرداخت دریافت", icon: HandCoins, href: "/accounting?tab=debtors", roles: ["admin", "accountant"] },
  { id: "profile", label: "پروفایل من", hint: "نام، تغییر رمز، دستگاه‌ها", keywords: "پروفایل حساب کاربری نام رمز عبور پسورد تغییر رمز خروج دستگاه", icon: UserRound, href: "/profile", roles: ["admin", "reception", "accountant"] },
  { id: "counter-sale", label: "فروش مستقیم", hint: "فروش کالای انبار بدون خودرو (مثلاً یک ضدیخ)", keywords: "فروش مستقیم پیشخوان تک فروشی فروش کالا قطعه ضدیخ روغن انبار", icon: ShoppingCart, href: "/sales", roles: ["admin", "reception", "accountant"] },
  { id: "day-report", label: "گزارش روز", hint: "فروش، سرویس‌ها، قطعات و پولِ یک روز", keywords: "گزارش روز روزانه امروز فروش سرویس قطعه صندوق تقویم", icon: LineChart, href: "/accounting?tab=daily", roles: ["admin", "accountant"] },
  { id: "payables", label: "بدهی‌های ما (تأمین‌کننده، چک، حقوق)", keywords: "بدهی بستانکار تامین کننده چک صادره حقوق پرداختنی", icon: HandCoins, href: "/accounting?tab=payables", roles: ["admin", "accountant"] },
  { id: "daily", label: "صندوق روزانه", hint: "بستن صندوق امروز", keywords: "صندوق روزانه نقد بستن", icon: Vault, href: "/accounting?tab=daily", roles: ["admin", "accountant"] },
  { id: "reports", label: "گزارش‌ها و نمودار سود", keywords: "گزارش نمودار سود کمیسیون سرویس‌کار", icon: LineChart, href: "/accounting?tab=reports", roles: ["admin", "accountant"] },
  { id: "accounting", label: "حسابداری — خلاصه‌ی ماه", keywords: "حسابداری درآمد هزینه تراکنش چک", icon: Wallet, href: "/accounting", roles: SECTION_ROLES.accounting },
  { id: "cheques", label: "چک‌ها", keywords: "چک سررسید پاس", icon: Banknote, href: "/accounting", roles: SECTION_ROLES.accounting },
  { id: "transactions", label: "تراکنش‌ها و هزینه‌ها", keywords: "تراکنش هزینه درآمد خرج", icon: ReceiptText, href: "/accounting", roles: SECTION_ROLES.accounting },
  { id: "sms-settings", label: "تنظیمات پیامک", hint: "خودکار / با تأیید / خاموش برای هر مرحله", keywords: "پیامک اس ام اس sms تنظیمات ارسال خودکار تایید", icon: MessageSquareText, href: "/settings/sms", roles: ["admin"] },
  { id: "services-catalog", label: "فهرست سرویس‌ها", hint: "سرویس‌ها و دسته‌بندی آن‌ها", keywords: "سرویس فهرست دسته بندی اجرت تعویض روغن", icon: Wrench, href: "/garage/services", roles: SECTION_ROLES.garage },
  { id: "inventory", label: "انبار و موجودی", keywords: "انبار موجودی کالا قطعه", icon: Package, href: "/inventory", roles: SECTION_ROLES.inventory },
  { id: "restock", label: "ورود کالا به انبار", keywords: "ورود کالا خرید شارژ موجودی تامین", icon: PackagePlus, href: "/inventory", roles: ["admin"] },
  { id: "import-history", label: "ورود سوابق قبلی", hint: "سرویس‌های قدیمی با تاریخ خودشان (تکی یا از اکسل)", keywords: "ورود سوابق قبلی قدیمی اکسل دفتر import تاریخچه", icon: FileClock, href: "/garage/import", roles: ["admin", "reception", "accountant"] },
  { id: "buy-list", label: "لیست خرید انبار", hint: "کالاهای رو به اتمام", keywords: "لیست خرید سفارش کم موجودی تمام شده", icon: PackagePlus, href: "/inventory", roles: SECTION_ROLES.inventory },
  { id: "board", label: "تابلوی تعمیرگاه", hint: "کدام خودرو دست کیست", keywords: "تابلو کانبان تعمیرکار سرویس کار مرحله board", icon: KanbanSquare, href: "/garage/board", roles: SECTION_ROLES.garage },
  { id: "customers", label: "مشتریان", hint: "خرید، بدهی، آخرین مراجعه، پیامک", keywords: "مشتری مشتریان crm بدهکار پیامک وفادار", icon: Contact, href: "/customers", roles: SECTION_ROLES.garage },
  { id: "payroll", label: "حقوق و دستمزد", hint: "فیش ماهانه، مساعده، وام", keywords: "حقوق دستمزد فیش مساعده وام کمیسیون اضافه کار", icon: Banknote, href: "/payroll", roles: SECTION_ROLES.accounting },
  { id: "advance", label: "ثبت مساعده / کارکرد", keywords: "مساعده کارکرد غیبت اضافه کار پاداش", icon: Banknote, href: "/payroll?tab=items", roles: SECTION_ROLES.accounting },
  { id: "labels", label: "چاپ برچسب کالا", keywords: "برچسب بارکد چاپ لیبل", icon: Tags, href: "/inventory/labels", roles: SECTION_ROLES.inventory },
  { id: "audit", label: "سابقه‌ی تغییرات", keywords: "سابقه لاگ تغییرات حذف", icon: History, href: "/audit", roles: ["admin"] },
]

function normalize(s: string) {
  return toEn(s).replace(/ي/g, "ی").replace(/ك/g, "ک").toLowerCase().trim()
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter()
  const { user } = useAuth()
  const [query, setQuery] = useState("")
  const [index, setIndex] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)

  // میان‌بر صفحه‌کلید
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K" || e.key === "ن")) {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange])

  useEffect(() => {
    if (open) {
      setQuery("")
      setIndex(0)
    }
  }, [open])

  const results = useMemo(() => {
    const q = normalize(query)
    const allowed = ACTIONS.filter((a) => hasRole(user?.role, a.roles))
    const out: (Action & { dynamic?: boolean })[] = []
    const digits = onlyDigits(query)
    if (hasRole(user?.role, SECTION_ROLES.garage) && digits.length >= 4) {
      const isPhone = digits.startsWith("09")
      out.push({
        id: "search-q",
        label: isPhone ? `جستجوی ویزیت‌های موبایل ${toFa(digits)}` : `جستجوی پلاک شامل «${toFa(digits)}»`,
        keywords: "",
        icon: isPhone ? Phone : ClipboardList,
        href: isPhone
          ? `/garage/history?phone=${digits}`
          : `/garage/history?plate=${digits}`,
        roles: SECTION_ROLES.garage,
        dynamic: true,
      })
    }
    const terms = q.split(/\s+/).filter(Boolean)
    for (const a of allowed) {
      const hay = normalize(a.label + " " + a.keywords + " " + (a.hint ?? ""))
      if (terms.every((t) => hay.includes(t))) out.push(a)
    }
    return out
  }, [query, user?.role])

  useEffect(() => setIndex(0), [query])

  function go(a: Action) {
    onOpenChange(false)
    router.push(a.href)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setIndex((i) => Math.min(results.length - 1, i + 1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setIndex((i) => Math.max(0, i - 1))
    } else if (e.key === "Enter" && results[index]) {
      e.preventDefault()
      go(results[index])
    }
  }

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${index}"]`)?.scrollIntoView({ block: "nearest" })
  }, [index])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[12dvh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-lg" dir="rtl" showCloseButton={false}>
        <DialogTitle className="sr-only">دسترسی سریع</DialogTitle>
        <div className="flex items-center gap-2 border-b border-border px-4">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="چه کاری می‌خواهید انجام دهید؟ یا پلاک/موبایل…"
            className="h-12 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            aria-label="جستجو در کارها"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-list"
          />
        </div>
        <ul id="command-list" ref={listRef} role="listbox" className="max-h-[50dvh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <li className="px-3 py-8 text-center text-sm text-muted-foreground">موردی پیدا نشد.</li>
          ) : (
            results.map((a, i) => (
              <li key={a.id} role="option" aria-selected={i === index} data-index={i}>
                <button
                  onClick={() => go(a)}
                  onMouseMove={() => setIndex(i)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-right text-sm",
                    i === index ? "bg-primary/10 text-foreground" : "text-foreground/80",
                  )}
                >
                  <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", i === index ? "bg-primary text-primary-foreground" : "bg-muted")}>
                    <a.icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.label}</span>
                    {a.hint && <span className="block truncate text-xs text-muted-foreground">{a.hint}</span>}
                  </span>
                  {i === index && <CornerDownLeft className="size-4 text-muted-foreground" />}
                </button>
              </li>
            ))
          )}
        </ul>
        <div className="hidden items-center justify-between border-t border-border px-4 py-2 text-xs text-muted-foreground sm:flex">
          <span>↑↓ انتخاب · Enter اجرا · Esc بستن</span>
          <span dir="ltr">Ctrl K</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
