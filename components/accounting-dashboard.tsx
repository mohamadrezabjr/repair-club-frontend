"use client"

import { useEffect, useMemo, useState } from "react"
import useSWR from "swr"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowUp,
  ArrowDown,
  Minus,
  Download,
  HandCoins,
  Banknote,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Home,
  Loader2,
  ReceiptText,
  TrendingUp,
  Trash2,
  Wallet,
  Warehouse,
  XCircle,
} from "lucide-react"
import { toast } from "sonner"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { MobileNav } from "@/components/mobile-nav"
import { ThemeToggle } from "@/components/theme-toggle"
import { AddTransactionDialog } from "@/components/add-transaction-dialog"
import { AddChequeDialog } from "@/components/add-cheque-dialog"
import { DebtorsPanel } from "@/components/accounting/debtors-panel"
import { PayablesPanel } from "@/components/accounting/payables-panel"
import { ShowMoreButton, useShowMore } from "@/components/show-more"
import { ReportsPanel } from "@/components/accounting/reports-panel"
import { DayReportPanel } from "@/components/accounting/day-report-panel"
import { cn } from "@/lib/utils"
import { DailySalesChart } from "@/components/accounting/charts/daily-sales-chart"
import { ChequeWeeksChart } from "@/components/accounting/charts/cheque-weeks-chart"
import { DebtAgingChart } from "@/components/accounting/charts/insight-charts"
import { SegmentedBar, SERIES } from "@/components/accounting/charts/viz"
import { fetchChartData, fetchTrend } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import {
  deleteCheque,
  deleteTransaction,
  downloadExport,
  fetchDueSoonCheques,
  fetchAccountingSummary,
  fetchCheques,
  fetchTransactions,
  updateCheque,
} from "@/lib/api"
import {
  CHEQUE_DIRECTION_LABEL,
  CHEQUE_STATUS_LABEL,
  formatToman,
  PAYMENT_METHOD_LABEL,
  toFa, localIsoDate } from "@/lib/format"
import {
  currentJalaliYearMonth,
  formatJalaliDate,
  jalaliMonthLabel,
  jalaliMonthRangeIso,
} from "@/lib/jalali"
import type { AccountingSummary, Cheque, ChequeStatus, Transaction } from "@/lib/types"

function shiftMonth(jy: number, jm: number, delta: number): { jy: number; jm: number } {
  let m = jm + delta
  let y = jy
  while (m > 12) { m -= 12; y++ }
  while (m < 1) { m += 12; y-- }
  return { jy: y, jm: m }
}

export function AccountingDashboard() {
  const current = useMemo(() => currentJalaliYearMonth(), [])
  const [month, setMonth] = useState(current)
  const range = useMemo(() => jalaliMonthRangeIso(month.jy, month.jm), [month])
  const isCurrentMonth = month.jy === current.jy && month.jm === current.jm

  const { data: summary, isLoading: summaryLoading, mutate: mutateSummary } =
    useSWR<AccountingSummary | null>(
      ["accounting-summary", range.from, range.to],
      () => fetchAccountingSummary(range.from, range.to),
      { revalidateOnFocus: false },
    )

  const { data: transactions = [], mutate: mutateTx } = useSWR<Transaction[]>(
    ["accounting-transactions", range.from, range.to],
    () => fetchTransactions({ date_from: range.from, date_to: range.to }),
    { revalidateOnFocus: false },
  )

  // فقط چک‌های در جریان (تعدادشان محدود است) + چک‌های پاس‌شده‌ی همین ماه — نه همه‌ی چک‌های تاریخ
  const { data: cheques = [], mutate: mutateCheques } = useSWR<Cheque[]>(
    ["accounting-cheques", range.from, range.to],
    async () => {
      const [pending, cleared] = await Promise.all([
        fetchCheques({ status: "pending" }),
        fetchCheques({ status: "cleared", cleared_from: range.from, cleared_to: range.to }),
      ])
      return [...pending, ...cleared]
    },
    { revalidateOnFocus: false },
  )

  const { data: dueSoon = [], mutate: mutateDueSoon } = useSWR<Cheque[]>(
    "accounting-cheques-due-soon",
    () => fetchDueSoonCheques(7),
    { revalidateOnFocus: false },
  )
  // مقایسه با ماه قبل و همین ماه در سال گذشته
  const compareRanges = useMemo(() => {
    const prev = shiftMonth(month.jy, month.jm, -1)
    return [jalaliMonthRangeIso(prev.jy, prev.jm), jalaliMonthRangeIso(month.jy - 1, month.jm)]
  }, [month])
  const { data: compare } = useSWR(["accounting-compare", range.from], () => fetchTrend(compareRanges), { revalidateOnFocus: false })
  const { data: charts, mutate: mutateCharts } = useSWR(["accounting-charts", range.from, range.to], () => fetchChartData(range.from, range.to), {
    revalidateOnFocus: false,
  })
  const salesNow = (summary?.income.total ?? 0) - (summary?.income.tax ?? 0)
  const prevPoint = compare?.[0]
  const lastYearPoint = compare?.[1]
  const [tab, setTab] = useState("overview")
  // ‎?tab=daily&date=YYYY-MM-DD: گزارش همان روز (پیوند قابل فرستادن)
  const [dayFromUrl, setDayFromUrl] = useState<string | undefined>()
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const t = q.get("tab")
    if (t && ["overview", "debtors", "payables", "reports", "daily"].includes(t)) {
      const d = q.get("date")
      if (t === "daily" && d && /^\d{4}-\d{2}-\d{2}$/.test(d)) setDayFromUrl(d)
      setTab(t)
      window.history.replaceState(null, "", "/accounting")
    }
  }, [])
  const [exporting, setExporting] = useState<string | null>(null)

  async function exportCsv(kind: "transactions" | "payments" | "sales") {
    setExporting(kind)
    try {
      await downloadExport(kind, range.from, range.to)
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در دریافت فایل"))
    } finally {
      setExporting(null)
    }
  }

  function refreshAll() {
    mutateSummary()
    mutateTx()
    mutateCheques()
    mutateDueSoon()
  }

  // دسته‌بندی چک‌ها
  const today = localIsoDate()
  const dueThisMonth = cheques.filter(
    (c) => c.status === "pending" && c.due_date >= range.from && c.due_date <= range.to,
  )
  const clearedCheques = cheques.filter((c) => c.status === "cleared") // فقط همین ماه (فیلتر سرور)
  const overdueCheques = cheques.filter((c) => c.status === "pending" && c.due_date < today)

  return (
    <div className="min-h-screen bg-background">
      {/* هدر */}
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground sm:size-11 lg:hidden">
              <Wallet className="size-5 sm:size-6" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight sm:text-xl">حسابداری</h1>
              <p className="hidden text-sm text-muted-foreground sm:block">
                خرج، سود، و چک‌های تعمیرگاه
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <div className="hidden items-center gap-1 sm:flex">
              <AddTransactionDialog onSuccess={refreshAll} />
              <AddChequeDialog onSuccess={refreshAll} />
            </div>

          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {/* نوار انتخاب ماه + دکمه‌های موبایل (گزارش روز تقویم خودش را دارد) */}
        <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden", tab === "daily" && "hidden")}>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setMonth((m) => shiftMonth(m.jy, m.jm, -1))}
              title="ماه قبل"
            >
              <ChevronRight className="size-4" />
            </Button>
            <div className="min-w-[9rem] rounded-lg border border-border bg-card px-4 py-2 text-center">
              <p className="text-xs text-muted-foreground">گزارش ماه</p>
              <p className="font-bold">{jalaliMonthLabel(month.jy, month.jm)}</p>
            </div>
            <Button
              variant="outline"
              size="icon"
              disabled={isCurrentMonth}
              onClick={() => setMonth((m) => shiftMonth(m.jy, m.jm, 1))}
              title="ماه بعد"
            >
              <ChevronLeft className="size-4" />
            </Button>
            {!isCurrentMonth && (
              <Button variant="ghost" size="sm" onClick={() => setMonth(current)}>
                ماه جاری
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2 sm:hidden">
            <AddTransactionDialog onSuccess={refreshAll} />
            <AddChequeDialog onSuccess={refreshAll} />
          </div>
        </div>

        {/* یادآوری چک‌های نزدیک سررسید */}
        {dueSoon.length > 0 && (
          <button
            onClick={() => setTab("overview")}
            className="flex w-full items-center gap-3 rounded-xl border border-chart-3/40 bg-chart-3/10 px-4 py-3 text-right text-sm"
          >
            <AlertTriangle className="size-5 shrink-0 text-chart-3" />
            <span>
              {toFa(dueSoon.length)} چک در ۷ روز آینده سررسید می‌شود
              (مجموع {formatToman(dueSoon.reduce((s, c) => s + c.amount, 0))}) —
              نزدیک‌ترین: {formatJalaliDate(dueSoon[0].due_date)}
            </span>
          </button>
        )}

        <Tabs value={tab} onValueChange={(v) => v && setTab(v as string)}>
          <TabsList className="print:hidden grid w-full grid-cols-5 sm:inline-flex sm:w-auto [&>button]:px-1 [&>button]:text-xs sm:[&>button]:px-3 sm:[&>button]:text-sm">
            <TabsTrigger value="overview">خلاصه ماه</TabsTrigger>
            <TabsTrigger value="debtors">بدهکاران</TabsTrigger>
            <TabsTrigger value="payables">بدهی‌های ما</TabsTrigger>
            <TabsTrigger value="reports">گزارش‌ها</TabsTrigger>
            <TabsTrigger value="daily">گزارش روز</TabsTrigger>
          </TabsList>

          <TabsContent value="debtors" className="pt-4">
            {charts && <div className="mb-4"><DebtAgingChart aging={charts.aging} /></div>}
            <DebtorsPanel onChanged={() => { refreshAll(); mutateCharts() }} />
          </TabsContent>
          <TabsContent value="payables" className="pt-4">
            <PayablesPanel onChanged={refreshAll} />
          </TabsContent>
          <TabsContent value="reports" className="pt-4">
            <ReportsPanel month={month} range={range} />
          </TabsContent>
          <TabsContent value="daily" className="pt-4">
            <DayReportPanel key={dayFromUrl ?? "today"} initialDay={dayFromUrl} />
          </TabsContent>

          <TabsContent value="overview" className="space-y-6 pt-4">
        {summaryLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="size-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            {/* کارت‌های خلاصه */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <SummaryCard
                label="سود خالص"
                deltas={[
                  { vs: "ماه قبل", now: summary?.profit ?? 0, then: prevPoint?.profit },
                  { vs: "پارسال", now: summary?.profit ?? 0, then: lastYearPoint?.profit },
                ]}
                value={summary?.profit ?? 0}
                icon={<TrendingUp className="size-5" />}
                tone={(summary?.profit ?? 0) >= 0 ? "profit" : "loss"}
                emphasis
              />
              <SummaryCard
                label="فروش ماه (بدون مالیات)"
                deltas={[
                  { vs: "ماه قبل", now: salesNow, then: prevPoint?.income },
                  { vs: "پارسال", now: salesNow, then: lastYearPoint?.income },
                ]}
                value={salesNow}
                icon={<ArrowUpCircle className="size-5" />}
                tone="income"
              />
              <SummaryCard
                label="هزینه ماه"
                deltas={[{ vs: "ماه قبل", now: summary?.expense.total ?? 0, then: prevPoint?.expense, upIsBad: true }]}
                value={summary?.expense.total ?? 0}
                icon={<ArrowDownCircle className="size-5" />}
                tone="expense"
              />
              <button className="text-right" onClick={() => setTab("debtors")}>
                <SummaryCard
                  label={`طلب از مشتریان (${toFa(summary?.receivables.count ?? 0)})`}
                  value={summary?.receivables.amount ?? 0}
                  icon={<HandCoins className="size-5" />}
                  tone="expense"
                />
              </button>
            </div>

            {/* تفکیک درآمد و هزینه */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <BreakdownCard
                title="تفکیک درآمد"
                icon={<ArrowUpCircle className="size-4 text-chart-2" />}
                total={summary?.income.total ?? 0}
                rows={[
                  { label: "خدمات و سرویس‌ها", amount: summary?.income.services ?? 0 },
                  { label: "فروش کالا و قطعات", amount: summary?.income.products ?? 0 },
                  { label: "سایر درآمدها", amount: summary?.income.other ?? 0 },
                  { label: "مالیات دریافتی (بدهی مالیاتی، جزو سود نیست)", amount: summary?.income.tax ?? 0 },
                ]}
                note={
                  (summary?.income.discounts ?? 0) > 0
                    ? `تخفیف‌های داده‌شده: ${formatToman(summary!.income.discounts)} (کسر شده)`
                    : undefined
                }
                tone="income"
              />
              <BreakdownCard
                title="تفکیک هزینه"
                icon={<ArrowDownCircle className="size-4 text-chart-5" />}
                total={summary?.expense.total ?? 0}
                rows={[
                  { label: "بهای تمام‌شده‌ی قطعات فروخته‌شده", amount: summary?.expense.cogs ?? 0 },
                  ...(summary?.expense.by_category ?? []).map((c) => ({
                    label: c.category,
                    amount: c.amount,
                  })),
                  ...(summary && summary.expense.by_category.length === 0
                    ? [{ label: "هزینه‌های دستی", amount: summary.expense.manual }]
                    : []),
                ]}
                note={
                  summary
                    ? `سود ناخالص: ${formatToman(summary.gross_profit)} · خرید انبار این ماه: ${formatToman(summary.expense.purchases)} (هزینه حساب نمی‌شود؛ هنگام فروش قطعه هزینه می‌شود)`
                    : undefined
                }
                tone="expense"
              />
            </div>

            {charts && <DailySalesChart daily={charts.daily} monthLabel={jalaliMonthLabel(month.jy, month.jm)} />}

            {/* جریان نقدی */}
            {summary && (
              <Card className="gap-0 p-5">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <Wallet className="size-4 text-primary" /> جریان نقدی ماه (پول واقعاً دریافت/پرداخت‌شده)
                </h3>
                <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  {(["cash", "card", "transfer", "cheque"] as const).map((m) => (
                    <div key={m}>
                      <p className="text-xs text-muted-foreground">دریافت {PAYMENT_METHOD_LABEL[m]}</p>
                      <p className="font-medium">{formatToman(summary.cash.received_by_method[m] ?? 0)}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-1 gap-1.5 border-t border-border pt-3 text-sm sm:grid-cols-2">
                  <CashRow label="ورودی (دریافت از مشتری + سایر درآمد)" value={summary.cash.cash_in} />
                  <CashRow label="خروجی (هزینه‌ها + پرداخت به تأمین‌کننده)" value={summary.cash.cash_out ? -summary.cash.cash_out : 0} />
                  <CashRow label="خالص نقدی" value={summary.cash.net} strong />
                </div>
              </Card>
            )}

            {/* چک‌ها */}
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
                <Banknote className="size-4 text-primary" />
                چک‌ها
              </h2>
              {charts && <div className="mb-4"><ChequeWeeksChart cheques={charts.cheques} /></div>}

              {/* آمار سریع چک */}
              <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <ChequeStatCard
                  label="سررسید این ماه"
                  count={summary?.cheques.due.count ?? 0}
                  amount={summary?.cheques.due.amount ?? 0}
                  icon={<CalendarClock className="size-4" />}
                  tone="warning"
                />
                <ChequeStatCard
                  label="پاس‌شده این ماه"
                  count={summary?.cheques.cleared.count ?? 0}
                  amount={summary?.cheques.cleared.amount ?? 0}
                  icon={<CheckCircle2 className="size-4" />}
                  tone="success"
                />
                <ChequeStatCard
                  label="معوق (سررسید گذشته)"
                  count={summary?.cheques.overdue.count ?? 0}
                  amount={summary?.cheques.overdue.amount ?? 0}
                  icon={<XCircle className="size-4" />}
                  tone="danger"
                />
                <ChequeStatCard
                  label="در جریان دریافتی"
                  count={summary?.cheques.received_pending.count ?? 0}
                  amount={summary?.cheques.received_pending.amount ?? 0}
                  icon={<Banknote className="size-4" />}
                  tone="neutral"
                />
              </div>

              <Tabs defaultValue="due">
                <TabsList className="w-full sm:w-auto">
                  <TabsTrigger value="due">
                    سررسید این ماه
                    <span className="mr-1 rounded-full bg-muted px-1.5 text-xs">{toFa(dueThisMonth.length)}</span>
                  </TabsTrigger>
                  <TabsTrigger value="overdue">
                    معوق
                    <span className="mr-1 rounded-full bg-muted px-1.5 text-xs">{toFa(overdueCheques.length)}</span>
                  </TabsTrigger>
                  <TabsTrigger value="cleared">
                    پاس‌شده این ماه
                    <span className="mr-1 rounded-full bg-muted px-1.5 text-xs">{toFa(clearedCheques.length)}</span>
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="due" className="pt-3">
                  <ChequeList cheques={dueThisMonth} onChanged={refreshAll} emptyText="چکی برای سررسید در این ماه ثبت نشده است." />
                </TabsContent>
                <TabsContent value="overdue" className="pt-3">
                  <ChequeList cheques={overdueCheques} onChanged={refreshAll} emptyText="چک معوقی وجود ندارد." />
                </TabsContent>
                <TabsContent value="cleared" className="pt-3">
                  <ChequeList cheques={clearedCheques} onChanged={refreshAll} emptyText="هنوز چکی پاس نشده است." />
                </TabsContent>
              </Tabs>
            </section>

            {/* تراکنش‌های ماه */}
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
                <ReceiptText className="size-4 text-primary" />
                تراکنش‌های {jalaliMonthLabel(month.jy, month.jm)}
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                  {toFa(transactions.length)}
                </span>
              </h2>
              <TransactionList transactions={transactions} onChanged={refreshAll} />
            </section>

            {/* خروجی اکسل */}
            <section className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border p-3">
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Download className="size-4" /> خروجی اکسل (CSV) این ماه:
              </span>
              {([
                ["sales", "فروش و فاکتورها"],
                ["payments", "دریافتی‌ها"],
                ["transactions", "تراکنش‌ها"],
              ] as const).map(([kind, label]) => (
                <Button key={kind} variant="outline" size="sm" onClick={() => exportCsv(kind)} disabled={exporting !== null}>
                  {exporting === kind && <Loader2 className="size-3.5 animate-spin" />}
                  {label}
                </Button>
              ))}
            </section>
          </>
        )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}

// ─── کارت خلاصه ──────────────────────────────────────────────────────────────

const TONE_STYLE: Record<string, string> = {
  profit: "border-primary/30 bg-primary/5 text-primary",
  loss: "border-destructive/30 bg-destructive/5 text-destructive",
  income: "border-chart-2/30 bg-chart-2/5 text-chart-2",
  expense: "border-chart-5/30 bg-chart-5/5 text-chart-5",
}

function SummaryCard({
  label,
  value,
  icon,
  tone,
  emphasis,
  deltas,
}: {
  label: string
  value: number
  icon: React.ReactNode
  tone: "profit" | "loss" | "income" | "expense"
  emphasis?: boolean
  deltas?: { vs: string; now: number; then?: number; upIsBad?: boolean }[]
}) {
  return (
    <Card className={`h-full gap-0 p-3.5 sm:p-5 ${emphasis ? TONE_STYLE[tone] : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <p className={`text-xs leading-snug sm:text-sm ${emphasis ? "font-medium" : "text-muted-foreground"}`}>{label}</p>
        <span className={`shrink-0 ${emphasis ? "" : TONE_STYLE[tone].split(" ").pop()}`}>{icon}</span>
      </div>
      <p className="mt-2 text-base font-bold tabular-nums tracking-tight sm:text-2xl">{value < 0 ? `− ${formatToman(-value)}` : formatToman(value)}</p>
      {deltas && deltas.length > 0 && (
        <div className="mt-1.5 space-y-0.5">{deltas.map((d) => <Delta key={d.vs} {...d} />)}</div>
      )}
    </Card>
  )
}

/** تغییر نسبت به یک دوره: فلش + درصد + متن (رنگ تنها معنا را نمی‌رساند) */
function Delta({ vs, now, then, upIsBad }: { vs: string; now: number; then?: number; upIsBad?: boolean }) {
  if (then == null) return null
  if (then === 0 && now === 0) return null
  const up = now >= then
  // وقتی علامت عوض می‌شود (سود → زیان) درصد گمراه‌کننده است
  const signFlip = (then > 0 && now < 0) || (then < 0 && now > 0)
  const pct = then !== 0 && !signFlip ? Math.round(((now - then) / Math.abs(then)) * 100) : null
  const good = up !== !!upIsBad
  return (
    <p className={`flex items-center gap-1 text-[11px] ${now === then ? "text-muted-foreground" : good ? "text-[var(--success-ink)]" : "text-destructive"}`}>
      {now === then ? <Minus className="size-3" /> : up ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
      {pct != null ? <span className="tabular-nums">{toFa(Math.abs(pct))}٪</span> : then === 0 ? <span>جدید</span> : null}
      <span className="text-muted-foreground">{up ? "بیشتر" : "کمتر"} از {vs}</span>
    </p>
  )
}

// ─── کارت تفکیک ──────────────────────────────────────────────────────────────

function BreakdownCard({
  title,
  icon,
  total,
  rows,
  tone,
  note,
}: {
  title: string
  icon: React.ReactNode
  total: number
  rows: { label: string; amount: number }[]
  tone: "income" | "expense"
  note?: string
}) {
  void tone
  // حداکثر ۶ بخش (پالت اعتبارسنجی‌شده)؛ بقیه در «سایر»
  const positive = rows.filter((r) => r.amount > 0).sort((a, b) => b.amount - a.amount)
  const shown = positive.length > 6
    ? [...positive.slice(0, 5), { label: "سایر", amount: positive.slice(5).reduce((s, r) => s + r.amount, 0) }]
    : positive
  const parts = shown.map((r, i) => ({ label: r.label, value: r.amount, color: SERIES[i] }))
  return (
    <Card className="gap-0 p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold">{icon}{title}</h3>
        <span className="text-sm font-bold">{formatToman(total)}</span>
      </div>
      {parts.length > 1 && <div className="mb-4"><SegmentedBar parts={parts} /></div>}
      <div className="space-y-3">
        {parts.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">موردی ثبت نشده است.</p>
        ) : (
          parts.map((part, i) => {
              const sum = parts.reduce((s, x) => s + x.value, 0)
              const pct = sum > 0 ? Math.round((part.value / sum) * 100) : 0
              return (
                <div key={i} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                      <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: part.color }} />
                      <span className="truncate">{part.label}</span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {formatToman(part.value)} <span className="text-xs font-normal text-muted-foreground">({toFa(pct)}٪)</span>
                    </span>
                  </div>
                </div>
              )
            })
        )}
      </div>
      {note && <p className="mt-3 border-t border-border pt-2 text-xs text-muted-foreground">{note}</p>}
    </Card>
  )
}

function CashRow({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${strong ? "font-semibold" : "text-muted-foreground"}`}>
      <span>{label}</span>
      <span className={value < 0 ? "text-chart-5" : ""}>{value < 0 ? `− ${formatToman(-value)}` : formatToman(value)}</span>
    </div>
  )
}

// ─── کارت آمار چک ────────────────────────────────────────────────────────────

const CHEQUE_TONE: Record<string, string> = {
  warning: "text-chart-3",
  success: "text-chart-2",
  danger: "text-destructive",
  neutral: "text-muted-foreground",
}

function ChequeStatCard({
  label,
  count,
  amount,
  icon,
  tone,
}: {
  label: string
  count: number
  amount: number
  icon: React.ReactNode
  tone: "warning" | "success" | "danger" | "neutral"
}) {
  return (
    <Card className="gap-0 p-3">
      <div className={`flex items-center gap-1.5 text-xs ${CHEQUE_TONE[tone]}`}>
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-1.5 text-lg font-bold">{toFa(count)} <span className="text-xs font-normal text-muted-foreground">فقره</span></p>
      <p className="text-xs text-muted-foreground">{formatToman(amount)}</p>
    </Card>
  )
}

// ─── فهرست چک ────────────────────────────────────────────────────────────────

function ChequeList({
  cheques,
  onChanged,
  emptyText,
}: {
  cheques: Cheque[]
  onChanged: () => void
  emptyText: string
}) {
  const { visible, remaining, showMore } = useShowMore(cheques, 15, cheques.length)
  if (cheques.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
        {emptyText}
      </div>
    )
  }
  return (
    <div className="space-y-2">
      {visible.map((c) => (
        <ChequeRow key={c.id} cheque={c} onChanged={onChanged} />
      ))}
      {remaining > 0 && <ShowMoreButton remaining={remaining} onClick={showMore} />}
    </div>
  )
}

const CHEQUE_STATUS_STYLE: Record<ChequeStatus, string> = {
  pending: "border-chart-3/40 bg-chart-3/10 text-chart-3",
  cleared: "border-chart-2/40 bg-chart-2/10 text-chart-2",
  bounced: "border-destructive/40 bg-destructive/10 text-destructive",
  cancelled: "border-border bg-muted/40 text-muted-foreground",
}

function ChequeRow({ cheque, onChanged }: { cheque: Cheque; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)

  async function setStatus(status: ChequeStatus) {
    setBusy(true)
    try {
      await updateCheque(cheque.id, {
        status,
        cleared_at: status === "cleared" ? localIsoDate() : null,
      })
      toast.success(status === "cleared" ? "چک پاس شد" : "وضعیت چک به‌روزرسانی شد")
      onChanged()
    } catch {
      toast.error("خطا در به‌روزرسانی چک")
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm("این چک برای همیشه حذف شود؟")) return
    setBusy(true)
    try {
      await deleteCheque(cheque.id)
      toast.success("چک حذف شد")
      onChanged()
    } catch {
      toast.error("خطا در حذف چک")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <Banknote className="size-4 text-muted-foreground" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold">{formatToman(cheque.amount)}</span>
            <Badge className={CHEQUE_STATUS_STYLE[cheque.status]}>{CHEQUE_STATUS_LABEL[cheque.status]}</Badge>
            <Badge variant="outline">{CHEQUE_DIRECTION_LABEL[cheque.direction]}</Badge>
            {cheque.is_overdue && <Badge className="border-destructive/40 bg-destructive/10 text-destructive">معوق</Badge>}
          </div>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            سررسید {formatJalaliDate(cheque.due_date)}
            {cheque.counterparty && ` — ${cheque.counterparty}`}
            {cheque.bank_name && ` — بانک ${cheque.bank_name}`}
            {cheque.cheque_number && ` — شماره ${toFa(cheque.cheque_number)}`}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {cheque.status === "pending" && (
          <>
            <Button size="sm" variant="outline" className="h-8 gap-1 border-chart-2/40 text-chart-2 hover:bg-chart-2/10" disabled={busy} onClick={() => setStatus("cleared")}>
              <CheckCircle2 className="size-3.5" />
              پاس شد
            </Button>
            <Button size="sm" variant="outline" className="h-8 gap-1 border-destructive/40 text-destructive hover:bg-destructive/10" disabled={busy} onClick={() => setStatus("bounced")}>
              <XCircle className="size-3.5" />
              برگشت
            </Button>
          </>
        )}
        <Button size="icon" variant="ghost" className="size-8 text-muted-foreground hover:text-destructive" disabled={busy} onClick={remove}>
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
        </Button>
      </div>
    </div>
  )
}

// ─── فهرست تراکنش ────────────────────────────────────────────────────────────

function TransactionList({
  transactions,
  onChanged,
}: {
  transactions: Transaction[]
  onChanged: () => void
}) {
  const { visible, remaining, showMore } = useShowMore(transactions, 20, transactions.length)
  if (transactions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
        در این ماه تراکنش دستی ثبت نشده است.
      </div>
    )
  }
  return (
    <div className="space-y-2">
      {visible.map((t) => (
        <TransactionRow key={t.id} tx={t} onChanged={onChanged} />
      ))}
      {remaining > 0 && <ShowMoreButton remaining={remaining} onClick={showMore} />}
    </div>
  )
}

function TransactionRow({ tx, onChanged }: { tx: Transaction; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const isIncome = tx.kind === "income"

  async function remove() {
    if (!window.confirm("این تراکنش برای همیشه حذف شود؟")) return
    setBusy(true)
    try {
      await deleteTransaction(tx.id)
      toast.success("تراکنش حذف شد")
      onChanged()
    } catch {
      toast.error("خطا در حذف تراکنش")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${isIncome ? "bg-chart-2/10 text-chart-2" : "bg-chart-5/10 text-chart-5"}`}>
          {isIncome ? <ArrowUpCircle className="size-4" /> : <ArrowDownCircle className="size-4" />}
        </div>
        <div className="min-w-0">
          <p className="truncate font-medium">{tx.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {formatJalaliDate(tx.occurred_at)}
            {tx.category && ` — ${tx.category.name}`}
            {` — ${PAYMENT_METHOD_LABEL[tx.payment_method]}`}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className={`font-bold ${isIncome ? "text-chart-2" : "text-chart-5"}`}>
          {isIncome ? "+" : "−"}{formatToman(tx.amount)}
        </span>
        <Button size="icon" variant="ghost" className="size-8 text-muted-foreground hover:text-destructive" disabled={busy} onClick={remove}>
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
        </Button>
      </div>
    </div>
  )
}
