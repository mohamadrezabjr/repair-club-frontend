"use client"

import { useMemo, useState } from "react"
import useSWR from "swr"
import { Loader2, Table2, BarChart3 } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { fetchStaffPerformance, fetchTopItems, fetchTrend } from "@/lib/api"
import { formatToman, formatTomanShort, toFa } from "@/lib/format"
import { jalaliMonthLabel, jalaliMonthRangeIso, JALALI_MONTHS } from "@/lib/jalali"
import { cn } from "@/lib/utils"
import type { TrendPoint } from "@/lib/types"

function shiftMonth(jy: number, jm: number, delta: number) {
  let m = jm + delta
  let y = jy
  while (m > 12) { m -= 12; y++ }
  while (m < 1) { m += 12; y-- }
  return { jy: y, jm: m }
}

export function ReportsPanel({
  month,
  range,
}: {
  month: { jy: number; jm: number }
  range: { from: string; to: string }
}) {
  // ۱۲ ماه شمسی منتهی به ماه انتخاب‌شده
  const months = useMemo(
    () => Array.from({ length: 12 }, (_, i) => shiftMonth(month.jy, month.jm, i - 11)),
    [month],
  )
  const ranges = useMemo(() => months.map((m) => jalaliMonthRangeIso(m.jy, m.jm)), [months])

  const { data: trend, isLoading: trendLoading } = useSWR(
    ["accounting-trend", ranges[0].from, ranges[11].to],
    () => fetchTrend(ranges),
    { revalidateOnFocus: false },
  )
  const { data: top } = useSWR(["accounting-top", range.from, range.to], () => fetchTopItems(range.from, range.to), {
    revalidateOnFocus: false,
  })
  const { data: staff } = useSWR(["accounting-staff", range.from, range.to], () => fetchStaffPerformance(range.from, range.to), {
    revalidateOnFocus: false,
  })

  return (
    <div className="space-y-6">
      <ProfitTrend points={trend} months={months} loading={trendLoading} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="gap-0 p-5">
          <h3 className="mb-3 text-sm font-semibold">پردرآمدترین سرویس‌ها — {jalaliMonthLabel(month.jy, month.jm)}</h3>
          {!top ? <Spinner /> : top.services.length === 0 ? <Empty /> : (
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr><th className="pb-2 text-right font-normal">سرویس</th><th className="pb-2 text-center font-normal">تعداد</th><th className="pb-2 text-left font-normal">درآمد</th></tr>
              </thead>
              <tbody>
                {top.services.map((s) => (
                  <tr key={s.title} className="border-t border-border">
                    <td className="py-1.5">{s.title}</td>
                    <td className="py-1.5 text-center">{toFa(s.count)}</td>
                    <td className="py-1.5 text-left">{formatToman(s.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card className="gap-0 p-5">
          <h3 className="mb-3 text-sm font-semibold">پرسودترین قطعات — {jalaliMonthLabel(month.jy, month.jm)}</h3>
          {!top ? <Spinner /> : top.products.length === 0 ? <Empty /> : (
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="pb-2 text-right font-normal">قطعه</th>
                  <th className="pb-2 text-center font-normal">تعداد</th>
                  <th className="pb-2 text-left font-normal">فروش</th>
                  <th className="pb-2 text-left font-normal">سود</th>
                </tr>
              </thead>
              <tbody>
                {top.products.map((p) => (
                  <tr key={`${p.product_id}-${p.name}`} className="border-t border-border">
                    <td className="py-1.5">{p.name}</td>
                    <td className="py-1.5 text-center">{toFa(p.quantity)}</td>
                    <td className="py-1.5 text-left">{formatTomanShort(p.revenue)}</td>
                    <td className={cn("py-1.5 text-left font-medium", p.profit < 0 && "text-destructive")}>
                      {p.cost === 0 ? <span className="text-xs text-muted-foreground">بهای خرید نامشخص</span> : formatTomanShort(p.profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <Card className="gap-0 p-5">
        <h3 className="mb-1 text-sm font-semibold">کارکرد و کمیسیون سرویس‌کاران — {jalaliMonthLabel(month.jy, month.jm)}</h3>
        <p className="mb-3 text-xs text-muted-foreground">
          مبلغ هر سرویس بین سرویس‌کارانِ آن به‌طور مساوی تقسیم می‌شود. درصد کمیسیون در «مدیریت سرویس‌کاران» تنظیم می‌شود.
        </p>
        {!staff ? <Spinner /> : staff.length === 0 ? <Empty /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="pb-2 text-right font-normal">سرویس‌کار</th>
                  <th className="pb-2 text-center font-normal">سرویس‌ها</th>
                  <th className="pb-2 text-center font-normal">انجام‌شده</th>
                  <th className="pb-2 text-left font-normal">سهم درآمد</th>
                  <th className="pb-2 text-left font-normal">کمیسیون</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.staff_id} className="border-t border-border">
                    <td className="py-1.5">{s.name}</td>
                    <td className="py-1.5 text-center">{toFa(s.orders)}</td>
                    <td className="py-1.5 text-center">{toFa(s.done)}</td>
                    <td className="py-1.5 text-left">{formatToman(s.revenue)}</td>
                    <td className="py-1.5 text-left">
                      {formatToman(s.commission)}
                      <span className="mr-1 text-xs text-muted-foreground">({toFa(s.commission_percent)}٪)</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

/** نمودار ستونی سود ماهانه (تک‌سری، با خط صفر و tooltip) + نمای جدول */
function ProfitTrend({
  points,
  months,
  loading,
}: {
  points: TrendPoint[] | undefined
  months: { jy: number; jm: number }[]
  loading: boolean
}) {
  const [asTable, setAsTable] = useState(false)
  const [hover, setHover] = useState<number | null>(null)

  const max = Math.max(1, ...(points ?? []).map((p) => Math.abs(p.profit)))
  const hasNegative = (points ?? []).some((p) => p.profit < 0)
  const hasPositive = (points ?? []).some((p) => p.profit > 0)
  // سهم ارتفاع بالا/پایین خط صفر
  const upShare = hasNegative && hasPositive ? 0.65 : hasNegative ? 0 : 1
  const H = 180

  return (
    <Card className="gap-0 p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold">سود خالص ماهانه</h3>
          <p className="text-xs text-muted-foreground">۱۲ ماه اخیر (شمسی)</p>
        </div>
        <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setAsTable((t) => !t)}>
          {asTable ? <BarChart3 className="size-4" /> : <Table2 className="size-4" />}
          {asTable ? "نمودار" : "جدول"}
        </Button>
      </div>

      {loading || !points ? (
        <Spinner />
      ) : asTable ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="pb-2 text-right font-normal">ماه</th>
                <th className="pb-2 text-left font-normal">فروش</th>
                <th className="pb-2 text-left font-normal">هزینه</th>
                <th className="pb-2 text-left font-normal">دریافتی</th>
                <th className="pb-2 text-left font-normal">سود خالص</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={p.date_from} className="border-t border-border">
                  <td className="py-1.5">{jalaliMonthLabel(months[i].jy, months[i].jm)}</td>
                  <td className="py-1.5 text-left">{formatToman(p.income)}</td>
                  <td className="py-1.5 text-left">{formatToman(p.expense)}</td>
                  <td className="py-1.5 text-left">{formatToman(p.received)}</td>
                  <td className={cn("py-1.5 text-left font-medium", p.profit < 0 && "text-destructive")}>{formatToman(p.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative" onMouseLeave={() => setHover(null)}>
          <div className="relative flex items-stretch gap-1 sm:gap-2" style={{ height: H }}>
            {/* خط صفر */}
            <div
              className="pointer-events-none absolute inset-x-0 border-t border-border"
              style={{ top: H * upShare }}
            />
            {points.map((p, i) => {
              const h = (Math.abs(p.profit) / max) * H * (p.profit >= 0 ? upShare : 1 - upShare)
              return (
                <div
                  key={p.date_from}
                  className="relative flex-1 cursor-default"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  tabIndex={0}
                  aria-label={`${jalaliMonthLabel(months[i].jy, months[i].jm)}: ${formatToman(p.profit)}`}
                >
                  <div
                    className={cn(
                      "absolute inset-x-[15%] transition-opacity",
                      p.profit >= 0 ? "rounded-t-[4px] bg-primary" : "rounded-b-[4px] bg-destructive",
                      hover !== null && hover !== i && "opacity-40",
                    )}
                    style={
                      p.profit >= 0
                        ? { bottom: H * (1 - upShare), height: Math.max(h, p.profit ? 2 : 0) }
                        : { top: H * upShare, height: Math.max(h, 2) }
                    }
                  />
                </div>
              )
            })}
          </div>
          {/* محور ماه‌ها */}
          <div className="mt-2 flex gap-1 sm:gap-2">
            {months.map((m) => (
              <span key={`${m.jy}-${m.jm}`} className="flex-1 truncate text-center text-[10px] text-muted-foreground sm:text-xs">
                {JALALI_MONTHS[m.jm - 1]}
              </span>
            ))}
          </div>
          {/* tooltip */}
          {hover !== null && points[hover] && (
            <div
              className="pointer-events-none absolute top-0 z-10 w-44 rounded-lg border border-border bg-popover p-2.5 text-xs shadow-md"
              style={{
                right: `clamp(0px, calc(${((hover + 0.5) / points.length) * 100}% - 88px), calc(100% - 176px))`,
              }}
            >
              <p className="mb-1 font-semibold">{jalaliMonthLabel(months[hover].jy, months[hover].jm)}</p>
              <TipRow label="فروش" value={points[hover].income} />
              <TipRow label="هزینه" value={points[hover].expense} />
              <TipRow label="سود خالص" value={points[hover].profit} strong />
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

function TipRow({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-2", strong ? "font-semibold" : "text-muted-foreground")}>
      <span>{label}</span>
      <span>{formatToman(value)}</span>
    </div>
  )
}

function Spinner() {
  return <div className="flex justify-center py-8"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
}

function Empty() {
  return <p className="py-6 text-center text-sm text-muted-foreground">موردی در این ماه ثبت نشده است.</p>
}
