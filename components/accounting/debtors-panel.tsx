"use client"

/**
 * بدهکاران به تفکیک مشتری: هر مشتری یک ردیف با جمع بدهی؛ با باز کردنش فاکتورهای تسویه‌نشده
 * (تاریخ، پلاک، خدمات و قطعات، پرداخت‌شده و مانده) دیده می‌شود.
 * بدهی فقط از ویزیت‌های تحویل‌شده است؛ خودرویی که هنوز در تعمیرگاه است جدا نشان داده می‌شود.
 */
import { useMemo, useState } from "react"
import useSWR from "swr"
import { AlertCircle, ChevronDown, FileText, Loader2, Phone, RefreshCw, Search, UserRound, Wallet } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { CustomerSheet } from "@/components/customers/customer-sheet"
import { PaymentDialog } from "@/components/payment-dialog"
import { PayAllDialog } from "@/components/accounting/pay-all-dialog"
import { ShowMoreButton, useShowMore } from "@/components/show-more"
import { VisitDetailSheet } from "@/components/visit-detail-sheet"
import { fetchDebtorCustomers, fetchVisit } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, matchesSearch, toFa, VISIT_STATUS_LABEL } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import { cn } from "@/lib/utils"
import type { DebtorCustomer, DebtorCustomersResponse, DebtorVisit, Visit } from "@/lib/types"

type Sort = "amount" | "oldest" | "count"

const plateText = (c: DebtorVisit["car"]) =>
  c ? `${toFa(c.plate_first)} ${c.plate_letter} ${toFa(c.plate_second)} - ${toFa(c.plate_region)}` : ""

/** سن بدهی: هرچه قدیمی‌تر، رنگ هشدار پررنگ‌تر */
function AgeBadge({ days }: { days: number }) {
  const tone =
    days > 90 ? "bg-destructive/15 text-destructive" : days > 30 ? "bg-amber-500/15 text-amber-700 dark:text-amber-400" : "bg-muted text-muted-foreground"
  return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", tone)}>{days < 1 ? "امروز" : `${toFa(days)} روز`}</span>
}

export function DebtorsPanel({ onChanged }: { onChanged?: () => void }) {
  const { data, error, isLoading, mutate } = useSWR<DebtorCustomersResponse>("accounting-debtor-customers", fetchDebtorCustomers)
  const [q, setQ] = useState("")
  const [sort, setSort] = useState<Sort>("amount")
  const [openRows, setOpenRows] = useState<Set<string>>(new Set())
  const [payVisit, setPayVisit] = useState<DebtorVisit | null>(null)
  const [payAll, setPayAll] = useState<DebtorCustomer | null>(null)
  const [openVisit, setOpenVisit] = useState<Visit | null>(null)
  const [loadingId, setLoadingId] = useState<number | null>(null)
  const [customerId, setCustomerId] = useState<string | null>(null)

  const rows = useMemo(() => {
    const list = data?.customers ?? []
    const term = q.trim().replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    const filtered = term
      ? list.filter((c) =>
          matchesSearch(q, c.name, c.phone) ||
          c.visits.some((v) => v.car && `${v.car.plate_first}${v.car.plate_letter}${v.car.plate_second}${v.car.plate_region}`.includes(term.replace(/\s/g, ""))),
        )
      : list
    const by: Record<Sort, (a: DebtorCustomer, b: DebtorCustomer) => number> = {
      amount: (a, b) => b.balance - a.balance,
      oldest: (a, b) => b.oldest_days - a.oldest_days,
      count: (a, b) => b.visit_count - a.visit_count,
    }
    return [...filtered].sort(by[sort])
  }, [data, q, sort])
  const { visible, remaining, showMore } = useShowMore(rows, 20, `${q}|${sort}`)

  function toggle(id: string) {
    setOpenRows((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  async function showVisit(id: number) {
    setLoadingId(id)
    try {
      setOpenVisit(await fetchVisit(id))
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setLoadingId(null)
    }
  }

  function refresh() {
    mutate()
    onChanged?.()
  }

  if (isLoading) {
    return <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
  }
  if (error || !data) {
    return (
      <Card className="flex flex-col items-center gap-3 p-8 text-center">
        <AlertCircle className="size-6 text-destructive" />
        <p className="text-sm">{getApiErrorMessage(error, "خطا در دریافت فهرست بدهکاران")}</p>
        <Button variant="outline" size="sm" onClick={() => mutate()}><RefreshCw className="size-4" /> تلاش دوباره</Button>
      </Card>
    )
  }

  const s = data.summary
  return (
    <div className="space-y-4">
      <Card className="grid gap-4 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <p className="text-sm text-muted-foreground">مجموع طلب از مشتریان</p>
          <p className="mt-1 text-2xl font-bold text-destructive">{formatToman(s.amount)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {toFa(s.customers)} مشتری · {toFa(s.visits)} فاکتور تسویه‌نشده
          </p>
        </div>
        {s.in_garage_visits > 0 && (
          <p className="max-w-xs rounded-lg bg-muted/50 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            {toFa(s.in_garage_visits)} خودرو هنوز در تعمیرگاه است ({formatToman(s.in_garage_amount)} پرداخت‌نشده)؛ تا تحویل، در بدهی حساب نمی‌شود.
          </p>
        )}
      </Card>

      {data.customers.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجو با نام، موبایل یا پلاک" className="pr-9" />
          </div>
          <div className="flex gap-1 rounded-lg border p-1 text-xs" role="group" aria-label="مرتب‌سازی">
            {([["amount", "بیشترین بدهی"], ["oldest", "قدیمی‌ترین"], ["count", "بیشترین فاکتور"]] as [Sort, string][]).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSort(k)}
                aria-pressed={sort === k}
                className={cn("rounded-md px-2.5 py-1.5 transition-colors", sort === k ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {data.customers.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          بدهکاری وجود ندارد — همه‌ی فاکتورهای تحویل‌شده تسویه شده‌اند.
        </p>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">مشتری‌ای با این مشخصات بدهی ندارد.</p>
      ) : (
        <ul className="space-y-2">
          {visible.map((c) => {
            const open = openRows.has(c.owner_id)
            return (
              <li key={c.owner_id} className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-start gap-2 text-right"
                    onClick={() => toggle(c.owner_id)}
                    aria-expanded={open}
                  >
                    <ChevronDown className={cn("mt-1 size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2 font-medium">
                        {c.name || "مشتری"}
                        <AgeBadge days={c.oldest_days} />
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                        <span dir="ltr">{toFa(c.phone)}</span>
                        <span>{toFa(c.visit_count)} فاکتور تسویه‌نشده</span>
                        <span>از {formatJalaliDate(c.oldest_date)}</span>
                      </span>
                    </span>
                  </button>
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <p className="text-left text-base font-bold text-destructive">{formatToman(c.balance)}</p>
                    <div className="flex gap-1">
                      <Button asChild size="icon" variant="ghost" aria-label={`تماس با ${c.name || c.phone}`}>
                        <a href={`tel:${c.phone}`}><Phone className="size-4" /></a>
                      </Button>
                      <Button size="icon" variant="ghost" aria-label="پرونده‌ی مشتری" onClick={() => setCustomerId(c.owner_id)}>
                        <UserRound className="size-4" />
                      </Button>
                      <Button size="sm" className="gap-1" onClick={() => setPayAll(c)}>
                        <Wallet className="size-4" /> دریافت
                      </Button>
                    </div>
                  </div>
                </div>

                {open && (
                  <div className="space-y-2 border-t bg-muted/20 p-3">
                    {c.visits.map((v) => (
                      <div key={v.visit_id} className={cn("rounded-lg border bg-card p-3", !v.delivered && "opacity-70")}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                            <span className="font-medium">{formatJalaliDate(v.created_at)}</span>
                            {v.invoice_number && <span className="text-xs text-muted-foreground">فاکتور {toFa(v.invoice_number)}</span>}
                            {v.car && <span className="text-xs text-muted-foreground">پلاک {plateText(v.car)}{v.car.model ? ` · ${v.car.model}` : ""}</span>}
                            {v.kind === "counter" && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">فروش مستقیم</span>}
                            {!v.delivered && (
                              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{VISIT_STATUS_LABEL[v.status]} — در جمع بدهی نیست</span>
                            )}
                          </p>
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" className="h-8 gap-1" onClick={() => showVisit(v.visit_id)}>
                              {loadingId === v.visit_id ? <Loader2 className="size-3.5 animate-spin" /> : <FileText className="size-3.5" />} فاکتور
                            </Button>
                            <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => setPayVisit(v)}>
                              <Wallet className="size-3.5" /> دریافت این فاکتور
                            </Button>
                          </div>
                        </div>

                        <ul className="mt-2 space-y-1 text-xs">
                          {v.services.map((sv, i) => (
                            <li key={`s${i}`} className="flex justify-between gap-3">
                              <span>{sv.title}</span>
                              <span className="tabular-nums text-muted-foreground">{formatToman(sv.price)}</span>
                            </li>
                          ))}
                          {v.products.map((p, i) => (
                            <li key={`p${i}`} className="flex justify-between gap-3">
                              <span>{p.title}{p.quantity > 1 ? ` × ${toFa(p.quantity)}` : ""}</span>
                              <span className="tabular-nums text-muted-foreground">{formatToman(p.total)}</span>
                            </li>
                          ))}
                          {v.discount > 0 && (
                            <li className="flex justify-between gap-3 text-muted-foreground"><span>تخفیف</span><span className="tabular-nums">−{formatToman(v.discount)}</span></li>
                          )}
                          {v.tax_amount > 0 && (
                            <li className="flex justify-between gap-3 text-muted-foreground"><span>مالیات</span><span className="tabular-nums">{formatToman(v.tax_amount)}</span></li>
                          )}
                        </ul>
                        <div className="mt-2 flex flex-wrap justify-end gap-x-4 border-t pt-2 text-xs">
                          <span>کل {formatToman(v.total_amount)}</span>
                          <span className="text-muted-foreground">پرداخت‌شده {formatToman(v.paid_amount)}</span>
                          <span className="font-bold text-destructive">مانده {formatToman(v.balance)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {remaining > 0 && <ShowMoreButton remaining={remaining} onClick={showMore} />}

      {payVisit && (
        <PaymentDialog
          visitId={payVisit.visit_id}
          balance={payVisit.balance}
          open={!!payVisit}
          onOpenChange={(o) => !o && setPayVisit(null)}
          onPaid={refresh}
        />
      )}
      <PayAllDialog customer={payAll} onOpenChange={(o) => !o && setPayAll(null)} onPaid={refresh} />
      <VisitDetailSheet visit={openVisit} open={!!openVisit} onOpenChange={(o) => !o && setOpenVisit(null)} onUpdate={refresh} />
      <CustomerSheet customerId={customerId} onOpenChange={(o) => !o && setCustomerId(null)} onChanged={refresh} allTags={[]} />
    </div>
  )
}
