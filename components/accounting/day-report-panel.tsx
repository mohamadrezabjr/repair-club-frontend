"use client"

/**
 * گزارش کامل یک روز: روز را از تقویم انتخاب کنید (یا روز قبل/بعد) و همه‌چیزِ آن روز را ببینید:
 * فروش و سود، خودروهای پذیرش‌شده و تحویل‌شده، سرویس‌ها و سرویس‌کاران، قطعات فروخته‌شده،
 * دریافتی‌ها، هزینه‌ها، خرید انبار، چک‌ها، و در پایان صندوق روزانه.
 * اعداد اصلی همان قواعد خلاصه‌ی ماه را دارند؛ جمع روزها با ماه یکی است.
 */
import { useMemo, useState } from "react"
import useSWR from "swr"
import {
  AlertCircle, Car, ChevronLeft, ChevronRight, FileSpreadsheet, Loader2, Package, Printer, RefreshCw,
  Users, Wallet, Wrench,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { JalaliDatePicker } from "@/components/jalali-date-picker"
import { DailyCashPanel } from "@/components/accounting/daily-cash-panel"
import { VisitDetailSheet } from "@/components/visit-detail-sheet"
import { fetchDayReport, fetchVisit } from "@/lib/api"
import { downloadText, toCsv } from "@/lib/csv"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, localIsoDate, PAYMENT_METHOD_LABEL, toFa, VISIT_STATUS_LABEL } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import { cn } from "@/lib/utils"
import type { DayReport, DayVisitRow, PaymentMethod, Visit } from "@/lib/types"

function shiftDay(iso: string, delta: number) {
  const [y, m, d] = iso.split("-").map(Number)
  return localIsoDate(new Date(y, m - 1, d + delta))
}

function weekday(iso: string) {
  const [y, m, d] = iso.split("-").map(Number)
  try {
    return new Intl.DateTimeFormat("fa-IR", { weekday: "long" }).format(new Date(y, m - 1, d))
  } catch {
    return ""
  }
}

const methodLabel = (m: string | null) => (m && PAYMENT_METHOD_LABEL[m as PaymentMethod]) || m || ""

function Section({ title, icon: Icon, count, children }: { title: string; icon: typeof Car; count?: number; children: React.ReactNode }) {
  return (
    <Card className="gap-0 p-4 sm:p-5 print:break-inside-avoid print:border print:shadow-none">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <Icon className="size-4 text-muted-foreground" /> {title}
        {count != null && <span className="text-xs font-normal text-muted-foreground">({toFa(count)})</span>}
      </h3>
      {children}
    </Card>
  )
}

/** جدول ساده و خوانا روی گوشی: روی صفحه‌ی کوچک افقی اسکرول می‌خورد، نه کل صفحه */
function Table({ head, rows, foot }: { head: string[]; rows: React.ReactNode[][]; foot?: React.ReactNode[] }) {
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full min-w-[28rem] text-sm">
        <thead>
          <tr className="border-b text-right text-xs text-muted-foreground">
            {head.map((h, i) => <th key={i} className={cn("px-1 py-1.5 font-medium", i > 0 && "text-left")}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-border/60 last:border-0">
              {r.map((c, j) => <td key={j} className={cn("px-1 py-1.5 align-top", j > 0 && "text-left tabular-nums")}>{c}</td>)}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot>
            <tr className="border-t font-semibold">
              {foot.map((c, j) => <td key={j} className={cn("px-1 py-1.5", j > 0 && "text-left tabular-nums")}>{c}</td>)}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

function StatCard({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "good" | "bad" }) {
  return (
    <Card className="gap-0 p-4 print:border print:shadow-none">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-lg font-bold tabular-nums", tone === "good" && "text-chart-2", tone === "bad" && "text-destructive")}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{hint}</p>}
    </Card>
  )
}

export function DayReportPanel({ initialDay }: { initialDay?: string } = {}) {
  const today = localIsoDate()
  const [day, setDay] = useState(() => (initialDay && initialDay <= today ? initialDay : today))
  const { data, error, isLoading, mutate } = useSWR<DayReport>(["accounting-day", day], () => fetchDayReport(day))
  const [carTab, setCarTab] = useState<"admitted" | "delivered">("delivered")
  const [openVisit, setOpenVisit] = useState<Visit | null>(null)
  const [loadingVisit, setLoadingVisit] = useState<number | null>(null)

  async function showVisit(id: number) {
    setLoadingVisit(id)
    try {
      setOpenVisit(await fetchVisit(id))
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setLoadingVisit(null)
    }
  }

  const empty = useMemo(() => {
    if (!data) return false
    const t = data.totals
    return !t.admitted && !t.delivered && !data.counter_sales.length && !data.services.length && !data.products.length && !data.payments.length &&
      !data.expenses.length && !data.other_income.length && !data.purchases.length && !data.supplier_payments.length &&
      !data.cheques_due.length && !data.cheques_cleared.length
  }, [data])

  function exportCsv() {
    if (!data) return
    const t = data.totals
    const rows: unknown[][] = [
      ["گزارش روز", formatJalaliDate(day)],
      [],
      ["خلاصه"],
      ["فروش روز", t.sales], ["سرویس", t.services], ["قطعه", t.products], ["تخفیف", t.discounts], ["مالیات", t.tax],
      ["بهای تمام‌شده‌ی قطعات", t.cogs], ["هزینه‌ها", t.expenses], ["سایر درآمدها", t.other_income], ["سود روز", t.profit],
      ["دریافتی از مشتریان", t.received], ["بدهی تازه (تحویل‌شده‌ها)", t.new_debt], ["خرید انبار", t.purchases],
      [],
      ["خودروهای تحویل‌شده"], ["پلاک", "مشتری", "موبایل", "کارها", "کل", "پرداخت", "مانده"],
      ...data.delivered.map((v) => [v.plate, v.customer, v.phone, v.items.join("، "), v.total, v.paid, v.balance]),
      [],
      ["خودروهای پذیرش‌شده"], ["پلاک", "مشتری", "موبایل", "کارها", "وضعیت", "کل"],
      ...data.admitted.map((v) => [v.plate, v.customer, v.phone, v.items.join("، "), VISIT_STATUS_LABEL[v.status], v.total]),
      [],
      ["سرویس‌ها"], ["سرویس", "تعداد", "مبلغ", "سرویس‌کار"],
      ...data.services.map((s) => [s.title, s.count, s.revenue, s.staff.join("، ")]),
      [],
      ["قطعات فروخته‌شده"], ["قطعه", "تعداد", "فروش", "بهای تمام‌شده", "سود"],
      ...data.products.map((p) => [p.title, p.quantity, p.revenue, p.cost, p.profit]),
      [],
      ["دریافتی‌ها"], ["پلاک", "مشتری", "روش", "مبلغ"],
      ...data.payments.map((p) => [p.plate, p.customer, methodLabel(p.method), p.amount]),
      [],
      ["هزینه‌ها"], ["عنوان", "دسته", "روش", "مبلغ"],
      ...data.expenses.map((e) => [e.title, e.category, methodLabel(e.method), e.amount]),
      [],
      ["خرید انبار"], ["کالا", "تعداد", "قیمت واحد", "جمع", "تأمین‌کننده"],
      ...data.purchases.map((p) => [p.product, p.quantity, p.unit_price, p.total, p.supplier]),
    ]
    downloadText(toCsv(rows), `گزارش-روز-${day}.csv`)
  }

  const t = data?.totals
  const cars: DayVisitRow[] = data ? data[carTab] : []

  return (
    <div className="space-y-4">
      {/* انتخاب روز */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Button variant="outline" size="icon" onClick={() => setDay((d) => shiftDay(d, -1))} aria-label="روز قبل" title="روز قبل">
          <ChevronRight className="size-4" />
        </Button>
        <div className="w-44">
          <JalaliDatePicker value={day} onChange={(v) => setDay(v || today)} />
        </div>
        <Button variant="outline" size="icon" onClick={() => setDay((d) => shiftDay(d, 1))} disabled={day >= today} aria-label="روز بعد" title="روز بعد">
          <ChevronLeft className="size-4" />
        </Button>
        {day !== today && <Button variant="ghost" size="sm" onClick={() => setDay(today)}>امروز</Button>}
        <div className="ms-auto flex gap-1.5">
          <Button variant="outline" size="sm" className="gap-1" onClick={exportCsv} disabled={!data}>
            <FileSpreadsheet className="size-4" /> اکسل
          </Button>
          <Button variant="outline" size="sm" className="gap-1" onClick={() => window.print()} disabled={!data}>
            <Printer className="size-4" /> چاپ
          </Button>
        </div>
      </div>

      <h2 className="text-lg font-bold">
        گزارش {weekday(day)} {formatJalaliDate(day)}
        {day === today && <span className="ms-2 text-sm font-normal text-muted-foreground">(امروز)</span>}
      </h2>

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
      ) : error || !data || !t ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <AlertCircle className="size-6 text-destructive" />
          <p className="text-sm">{getApiErrorMessage(error, "خطا در دریافت گزارش روز")}</p>
          <Button variant="outline" size="sm" onClick={() => mutate()}><RefreshCw className="size-4" /> تلاش دوباره</Button>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="فروش روز" value={formatToman(t.sales)}
              hint={`سرویس ${formatToman(t.services)} · قطعه ${formatToman(t.products)}${t.discounts ? ` · تخفیف ${formatToman(t.discounts)}` : ""}`} />
            <StatCard label="دریافتی از مشتریان" value={formatToman(t.received)}
              hint={(["cash", "card", "transfer", "cheque"] as PaymentMethod[]).filter((m) => t.received_by_method[m])
                .map((m) => `${PAYMENT_METHOD_LABEL[m]} ${formatToman(t.received_by_method[m]!)}`).join(" · ") || undefined} />
            <StatCard label="سود روز" value={formatToman(t.profit)} tone={t.profit > 0 ? "good" : t.profit < 0 ? "bad" : undefined}
              hint={`فروش − بهای قطعات (${formatToman(t.cogs)}) − هزینه‌ها${t.other_income ? " + سایر درآمدها" : ""}`} />
            <StatCard label="هزینه‌ها" value={formatToman(t.expenses)}
              hint={t.supplier_paid ? `پرداخت به تأمین‌کننده ${formatToman(t.supplier_paid)}` : undefined} />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="خودروی پذیرش‌شده" value={toFa(t.admitted)} />
            <StatCard label="خودروی تحویل‌شده" value={toFa(t.delivered)} />
            <StatCard label="بدهی تازه" value={formatToman(t.new_debt)} tone={t.new_debt > 0 ? "bad" : undefined}
              hint="مانده‌ی فاکتورهای تحویل‌شده‌ی امروز" />
            <StatCard label="خرید انبار" value={formatToman(t.purchases)} />
          </div>

          {empty ? (
            <p className="rounded-xl border border-dashed py-12 text-center text-sm text-muted-foreground">
              در این روز چیزی ثبت نشده است.
            </p>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {(t.admitted > 0 || t.delivered > 0) && (
                <Section title="خودروها" icon={Car}>
                  <div className="mb-3 flex gap-1 rounded-lg border p-1 text-xs print:hidden" role="tablist">
                    {([["delivered", `تحویل‌شده (${toFa(t.delivered)})`], ["admitted", `پذیرش‌شده (${toFa(t.admitted)})`]] as const).map(([k, label]) => (
                      <button key={k} type="button" role="tab" aria-selected={carTab === k} onClick={() => setCarTab(k)}
                        className={cn("flex-1 rounded-md px-2 py-1.5", carTab === k ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
                        {label}
                      </button>
                    ))}
                  </div>
                  {cars.length ? (
                    <ul className="space-y-2">
                      {cars.map((v) => (
                        <li key={v.visit_id}>
                          <button type="button" onClick={() => showVisit(v.visit_id)}
                            className="w-full rounded-lg border p-2.5 text-right text-sm transition-colors hover:bg-muted">
                            <span className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium">
                                {v.plate ? toFa(v.plate) : "بدون پلاک"}
                                {v.car_model && <span className="font-normal text-muted-foreground"> · {v.car_model}</span>}
                                {loadingVisit === v.visit_id && <Loader2 className="ms-1 inline size-3.5 animate-spin" />}
                              </span>
                              <span className="tabular-nums">{formatToman(v.total)}</span>
                            </span>
                            <span className="mt-1 flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                              <span>{[v.customer, v.phone && toFa(v.phone)].filter(Boolean).join(" · ") || "مشتری"}{v.invoice_number ? ` · فاکتور ${toFa(v.invoice_number)}` : ""}</span>
                              <span>
                                {carTab === "admitted" && <>{VISIT_STATUS_LABEL[v.status]} · </>}
                                پرداخت {formatToman(v.paid)}
                                {v.balance > 0 && <span className="text-destructive"> · مانده {formatToman(v.balance)}</span>}
                              </span>
                            </span>
                            {v.items.length > 0 && <span className="mt-1 block text-xs">{v.items.join("، ")}</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted-foreground">{carTab === "delivered" ? "خودرویی تحویل نشد." : "خودرویی پذیرش نشد."}</p>
                  )}
                </Section>
              )}

              {data.counter_sales.length > 0 && (
                <Section title="فروش مستقیم (بدون خودرو)" icon={Package} count={data.counter_sales.length}>
                  <Table head={["فاکتور", "اقلام", "مبلغ", "مانده"]}
                    rows={data.counter_sales.map((v) => [
                      <button key="i" type="button" className="text-right underline-offset-2 hover:underline" onClick={() => showVisit(v.visit_id)}>
                        {v.invoice_number ? toFa(v.invoice_number) : `#${toFa(v.visit_id)}`}
                        {v.customer && <span className="block text-xs text-muted-foreground">{v.customer}</span>}
                      </button>,
                      <span key="it" className="text-xs">{v.items.join("، ")}</span>,
                      formatToman(v.total),
                      <span key="b" className={v.balance > 0 ? "text-destructive" : "text-muted-foreground"}>{v.balance > 0 ? formatToman(v.balance) : "—"}</span>,
                    ])}
                    foot={["جمع", "", formatToman(t.counter_amount), ""]} />
                </Section>
              )}

              {data.services.length > 0 && (
                <Section title="سرویس‌های انجام‌شده" icon={Wrench} count={data.services.reduce((s, x) => s + x.count, 0)}>
                  <Table head={["سرویس", "تعداد", "مبلغ", "سرویس‌کار"]}
                    rows={data.services.map((s) => [s.title, toFa(s.count), formatToman(s.revenue), <span key="st" className="text-xs">{s.staff.join("، ") || "—"}</span>])}
                    foot={["جمع", toFa(data.services.reduce((s, x) => s + x.count, 0)), formatToman(t.services), ""]} />
                  {data.staff.length > 0 && (
                    <div className="mt-4">
                      <p className="mb-1 flex items-center gap-1.5 text-xs font-medium"><Users className="size-3.5" /> کار هر سرویس‌کار</p>
                      <Table head={["سرویس‌کار", "تعداد سرویس", "سهم از مبلغ"]}
                        rows={data.staff.map((s) => [s.name, toFa(s.services), formatToman(s.revenue)])} />
                    </div>
                  )}
                </Section>
              )}

              {data.products.length > 0 && (
                <Section title="قطعات فروخته‌شده" icon={Package} count={data.products.reduce((s, x) => s + x.quantity, 0)}>
                  <Table head={["قطعه", "تعداد", "فروش", "بهای تمام‌شده", "سود"]}
                    rows={data.products.map((p) => [p.title, toFa(p.quantity), formatToman(p.revenue), formatToman(p.cost),
                      <span key="pr" className={p.profit < 0 ? "text-destructive" : ""}>{formatToman(p.profit)}</span>])}
                    foot={["جمع", toFa(data.products.reduce((s, x) => s + x.quantity, 0)), formatToman(t.products), formatToman(t.cogs), formatToman(t.products - t.cogs)]} />
                </Section>
              )}

              {(data.payments.length > 0 || data.other_income.length > 0) && (
                <Section title="دریافتی‌ها" icon={Wallet} count={data.payments.length + data.other_income.length}>
                  <Table head={["از", "روش", "مبلغ"]}
                    rows={[
                      ...data.payments.map((p) => [
                        <span key="f">{[p.plate && toFa(p.plate), p.customer].filter(Boolean).join(" · ") || `ویزیت #${toFa(p.visit_id)}`}</span>,
                        methodLabel(p.method), formatToman(p.amount),
                      ]),
                      ...data.other_income.map((o) => [<span key="o">{o.title}{o.category ? ` · ${o.category}` : ""}</span>, methodLabel(o.method), formatToman(o.amount)]),
                    ]}
                    foot={["جمع", "", formatToman(t.received + t.other_income)]} />
                </Section>
              )}

              {(data.expenses.length > 0 || data.supplier_payments.length > 0 || data.purchases.length > 0) && (
                <Section title="هزینه‌ها و خرید" icon={Wallet} count={data.expenses.length + data.supplier_payments.length + data.purchases.length}>
                  {data.expenses.length > 0 && (
                    <Table head={["هزینه", "روش", "مبلغ"]}
                      rows={data.expenses.map((e) => [<span key="e">{e.title}{e.category ? <span className="text-xs text-muted-foreground"> · {e.category}</span> : null}</span>, methodLabel(e.method), formatToman(e.amount)])}
                      foot={["جمع هزینه‌ها", "", formatToman(t.expenses)]} />
                  )}
                  {data.supplier_payments.length > 0 && (
                    <div className="mt-4">
                      <p className="mb-1 text-xs font-medium">پرداخت به تأمین‌کنندگان</p>
                      <Table head={["تأمین‌کننده", "روش", "مبلغ"]}
                        rows={data.supplier_payments.map((s) => [s.supplier, methodLabel(s.method), formatToman(s.amount)])} />
                    </div>
                  )}
                  {data.purchases.length > 0 && (
                    <div className="mt-4">
                      <p className="mb-1 text-xs font-medium">ورود کالا به انبار (خرید)</p>
                      <Table head={["کالا", "تعداد", "قیمت واحد", "جمع"]}
                        rows={data.purchases.map((p) => [
                          <span key="p">{p.product ?? "کالا"}{p.supplier ? <span className="text-xs text-muted-foreground"> · {p.supplier}</span> : null}</span>,
                          toFa(p.quantity), formatToman(p.unit_price), formatToman(p.total),
                        ])}
                        foot={["جمع", "", "", formatToman(t.purchases)]} />
                    </div>
                  )}
                </Section>
              )}

              {(data.cheques_due.length > 0 || data.cheques_cleared.length > 0) && (
                <Section title="چک‌ها" icon={FileSpreadsheet} count={data.cheques_due.length + data.cheques_cleared.length}>
                  <Table head={["طرف حساب", "نوع", "وضعیت", "مبلغ"]}
                    rows={[
                      ...data.cheques_due.map((c) => [c.counterparty || "—", c.direction === "received" ? "دریافتی" : "پرداختی", <span key="s" className="text-amber-700 dark:text-amber-400">سررسید امروز</span>, formatToman(c.amount)]),
                      ...data.cheques_cleared.map((c) => [c.counterparty || "—", c.direction === "received" ? "دریافتی" : "پرداختی", <span key="s" className="text-chart-2">پاس شد</span>, formatToman(c.amount)]),
                    ]} />
                </Section>
              )}
            </div>
          )}

          <div className="print:hidden">
            <h3 className="mb-2 mt-6 text-sm font-semibold">صندوق و بستن صندوق این روز</h3>
            <DailyCashPanel day={day} />
          </div>
        </>
      )}

      <VisitDetailSheet visit={openVisit} open={!!openVisit} onOpenChange={(o) => !o && setOpenVisit(null)} onUpdate={() => mutate()} />
    </div>
  )
}
