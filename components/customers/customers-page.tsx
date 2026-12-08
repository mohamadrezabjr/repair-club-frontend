"use client"

import { useEffect, useMemo, useState } from "react"
import useSWRInfinite from "swr/infinite"
import {
  AlertTriangle,
  BellOff,
  Contact,
  Crown,
  Download,
  Loader2,
  MessageSquareText,
  Search,
  StickyNote,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ShowMoreButton } from "@/components/show-more"
import { useAuth } from "@/components/auth-provider"
import { CustomerSheet, SEGMENT_STYLE } from "@/components/customers/customer-sheet"
import { SmsDialog } from "@/components/customers/sms-dialog"
import { exportCustomersCsv, fetchCustomers, type CustomerQuery } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, formatTomanShort, toFa } from "@/lib/format"
import type { CustomerListResponse, CustomerSegment } from "@/lib/types"
import { cn } from "@/lib/utils"

const PAGE = 30
const SEGMENTS: CustomerSegment[] = ["vip", "loyal", "regular", "new", "at_risk", "lost"]
const SORTS: [string, string][] = [
  ["-last_visit", "آخرین مراجعه"],
  ["-total_spent", "بیشترین خرید"],
  ["-balance", "بیشترین بدهی"],
  ["-visit_count", "بیشترین مراجعه"],
  ["-days_since_last", "طولانی‌ترین غیبت"],
  ["name", "نام"],
]

export function CustomersPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === "admin"
  const [q, setQ] = useState("")
  const [debouncedQ, setDebouncedQ] = useState("")
  const [segment, setSegment] = useState<string>("")
  const [debt, setDebt] = useState(false)
  const [tag, setTag] = useState("")
  const [ordering, setOrdering] = useState("-last_visit")
  const [openId, setOpenId] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [smsOpen, setSmsOpen] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])

  const query: CustomerQuery = useMemo(
    () => ({ q: debouncedQ, segment, debt, tag, ordering, page_size: PAGE }),
    [debouncedQ, segment, debt, tag, ordering],
  )
  useEffect(() => setSelected(new Set()), [query])

  const { data, size, setSize, isLoading, isValidating, mutate } = useSWRInfinite<CustomerListResponse>(
    (i, prev) => (prev && prev.page * PAGE >= prev.count ? null : ["customers", JSON.stringify(query), i + 1]),
    ([, , page]) => fetchCustomers({ ...query, page: page as number }),
    // با هر ورود به صفحه یا تغییر داده، صفحه‌ی اول دوباره خوانده شود (بدهی و خرید تازه)
    { revalidateFirstPage: true },
  )
  const first = data?.[0]
  const rows = data?.flatMap((d) => d.results) ?? []
  const total = first?.count ?? 0
  const stats = first?.stats
  const remaining = Math.max(0, total - rows.length)

  const filters = { q: debouncedQ, segment, debt: debt ? "1" : "", tag, ordering }

  async function exportCsv() {
    try {
      await exportCustomersCsv(query)
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در دریافت فایل"))
    }
  }

  function toggle(id: string) {
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground lg:hidden">
              <Contact className="size-5" />
            </div>
            <div>
              <h1 className="text-base font-bold sm:text-xl">مشتریان</h1>
              <p className="hidden text-sm text-muted-foreground sm:block">چه کسی چقدر خرید کرده، چه کسی مدتی است نیامده</p>
            </div>
          </div>
          <div className="flex gap-1.5">
            <Button variant="outline" size="sm" className="gap-1" onClick={exportCsv}><Download className="size-4" /> <span className="hidden sm:inline">اکسل</span></Button>
            {isAdmin && (
              <Button size="sm" className="gap-1" onClick={() => setSmsOpen(true)} disabled={!total}>
                <MessageSquareText className="size-4" />
                {selected.size ? `پیامک به ${toFa(selected.size)} نفر` : <><span className="hidden sm:inline">پیامک به</span> همین فهرست</>}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-4 py-4">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stat icon={<Users className="size-4" />} label="کل مشتریان" value={toFa(stats?.total ?? 0)} hint={stats ? `${toFa(stats.new_30)} نفر جدید در ۳۰ روز` : undefined} />
          <Stat icon={<UserCheck className="size-4" />} label="فعال (۹۰ روز اخیر)" value={toFa(stats?.active_90 ?? 0)} />
          <Stat icon={<AlertTriangle className="size-4" />} label="در خطر ریزش / از دست رفته" tone="text-chart-3"
            value={`${toFa(stats?.segments.at_risk ?? 0)} / ${toFa(stats?.segments.lost ?? 0)}`}
            onClick={() => setSegment("at_risk,lost")} />
          <Stat icon={<Wallet className="size-4" />} label={`طلب از ${toFa(stats?.with_debt ?? 0)} مشتری`} tone="text-destructive"
            value={formatToman(stats?.receivables ?? 0)} onClick={() => setDebt(true)} />
        </div>

        {/* فیلترها */}
        <div className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="نام، موبایل، پلاک، برچسب…" className="h-10 pr-9" />
            </div>
            <div className="flex gap-2">
              <select value={ordering} onChange={(e) => setOrdering(e.target.value)} className="h-10 flex-1 rounded-lg border border-input bg-background px-3 text-sm sm:flex-none" aria-label="مرتب‌سازی">
                {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              {!!first?.tags.length && (
                <select value={tag} onChange={(e) => setTag(e.target.value)} className="h-10 flex-1 rounded-lg border border-input bg-background px-3 text-sm sm:flex-none" aria-label="برچسب">
                  <option value="">همه‌ی برچسب‌ها</option>
                  {first.tags.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Chip active={!segment && !debt} onClick={() => { setSegment(""); setDebt(false) }}>همه</Chip>
            {SEGMENTS.map((s) => (
              <Chip key={s} active={segment === s} onClick={() => setSegment(segment === s ? "" : s)}>
                {s === "vip" && <Crown className="size-3" />}
                {first?.segment_labels[s] ?? s}
                <span className="text-muted-foreground">{toFa(stats?.segments[s] ?? 0)}</span>
              </Chip>
            ))}
            <Chip active={debt} onClick={() => setDebt(!debt)}>بدهکار</Chip>
          </div>
        </div>

        {/* فهرست */}
        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
        ) : rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border py-14 text-center text-sm text-muted-foreground">مشتری‌ای با این مشخصات پیدا نشد.</p>
        ) : (
          <ul className="space-y-2">
            <li className="px-1 text-xs text-muted-foreground">{toFa(total)} مشتری</li>
            {rows.map((r) => (
              <li key={r.id} className="flex items-stretch gap-2">
                {isAdmin && (
                  <label className="flex items-center px-1">
                    <input type="checkbox" className="size-4 accent-primary" checked={selected.has(r.id)} onChange={() => toggle(r.id)} aria-label={`انتخاب ${r.name || r.phone}`} />
                  </label>
                )}
                <button onClick={() => setOpenId(r.id)}
                  className="flex min-w-0 flex-1 flex-col gap-2 rounded-xl border border-border bg-card p-3 text-right hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 font-medium">
                      {r.name || "بدون نام"}
                      <Badge variant="outline" className={cn("text-[10px]", SEGMENT_STYLE[r.segment])}>{r.segment_label}</Badge>
                      {r.sms_opt_out && <BellOff className="size-3.5 text-muted-foreground" aria-label="پیامک نمی‌خواهد" />}
                      {r.has_notes && <StickyNote className="size-3.5 text-muted-foreground" aria-label="یادداشت دارد" />}
                      {r.tags.map((t) => <span key={t} className="rounded-full bg-primary/10 px-2 text-[10px] text-primary">{t}</span>)}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {toFa(r.phone)}{r.cars.length > 0 && ` · ${r.cars.map((c) => toFa(c.plate) + (c.model ? ` (${c.model})` : "")).join("، ")}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4 text-xs sm:text-left">
                    <span><span className="block text-muted-foreground">مراجعه</span><b>{toFa(r.visit_count)}</b></span>
                    <span><span className="block text-muted-foreground">خرید</span><b>{formatTomanShort(r.total_spent)}</b></span>
                    <span>
                      <span className="block text-muted-foreground">آخرین بار</span>
                      <b>{r.days_since_last == null ? "—" : r.days_since_last === 0 ? "امروز" : `${toFa(r.days_since_last)} روز پیش`}</b>
                    </span>
                    {r.balance > 0 && <span className="text-destructive"><span className="block">بدهی</span><b>{formatTomanShort(r.balance)}</b></span>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
        {remaining > 0 && (
          <ShowMoreButton remaining={remaining} loading={isValidating && size > (data?.length ?? 0)} onClick={() => setSize(size + 1)} />
        )}
      </main>

      <CustomerSheet customerId={openId} onOpenChange={(o) => !o && setOpenId(null)} onChanged={() => mutate()} allTags={first?.tags ?? []} />
      {isAdmin && (
        <SmsDialog
          open={smsOpen}
          onOpenChange={setSmsOpen}
          userIds={selected.size ? [...selected] : undefined}
          filters={selected.size ? undefined : filters}
          title={selected.size ? `پیامک به ${toFa(selected.size)} مشتری انتخاب‌شده` : `پیامک به ${toFa(total)} مشتری این فهرست`}
        />
      )}
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick}
      className={cn("flex min-h-9 items-center gap-1 rounded-full border px-3 text-xs transition-colors",
        active ? "border-primary bg-primary/10 font-medium text-primary" : "border-border bg-card hover:bg-muted")}>
      {children}
    </button>
  )
}

function Stat({ icon, label, value, hint, tone, onClick }: { icon: React.ReactNode; label: string; value: string; hint?: string; tone?: string; onClick?: () => void }) {
  const C = onClick ? "button" : "div"
  return (
    <C onClick={onClick} className={cn("rounded-xl border border-border bg-card p-3 text-right", onClick && "hover:bg-muted/40")}>
      <p className={cn("flex items-center gap-1 text-xs text-muted-foreground", tone)}>{icon}{label}</p>
      <p className={cn("mt-1 font-bold", tone)}>{value}</p>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </C>
  )
}
