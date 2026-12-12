"use client"

import { useMemo } from "react"
import useSWR from "swr"
import { Loader2 } from "lucide-react"
import { Card } from "@/components/ui/card"
import { fetchChartData, fetchStaffPerformance, fetchTopItems, fetchTrend } from "@/lib/api"
import { IncomeExpenseChart, NetProfitChart, type MonthPoint } from "@/components/accounting/charts/trend-charts"
import { BusyHeatmap, ByModelChart, BySegmentChart } from "@/components/accounting/charts/insight-charts"
import { formatToman, formatTomanShort, toFa } from "@/lib/format"
import { jalaliMonthLabel, jalaliMonthRangeIso, JALALI_MONTHS } from "@/lib/jalali"
import { cn } from "@/lib/utils"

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
  const points: MonthPoint[] = useMemo(
    () => (trend ?? []).map((p, i) => ({
      ...p,
      label: jalaliMonthLabel(months[i].jy, months[i].jm),
      short: months[i].jm === 1 || i === 0 ? `${JALALI_MONTHS[months[i].jm - 1]} ${toFa(String(months[i].jy % 100).padStart(2, "0"))}` : JALALI_MONTHS[months[i].jm - 1],
    })),
    [trend, months],
  )
  const { data: charts } = useSWR(["accounting-charts", range.from, range.to], () => fetchChartData(range.from, range.to), {
    revalidateOnFocus: false,
  })
  const { data: top } = useSWR(["accounting-top", range.from, range.to], () => fetchTopItems(range.from, range.to), {
    revalidateOnFocus: false,
  })
  const { data: staff } = useSWR(["accounting-staff", range.from, range.to], () => fetchStaffPerformance(range.from, range.to), {
    revalidateOnFocus: false,
  })

  return (
    <div className="space-y-6">
      {trendLoading || !trend ? (
        <div className="flex justify-center py-12"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <IncomeExpenseChart points={points} />
          <NetProfitChart points={points} />
        </div>
      )}

      {charts && (
        <>
          <BusyHeatmap heatmap={charts.heatmap} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ByModelChart rows={charts.by_model} />
            <BySegmentChart rows={charts.by_segment} />
          </div>
        </>
      )}

      {/* فروش به تفکیک دسته (مثلاً همه‌ی فیلتر روغن‌ها با هم) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="gap-0 p-5">
          <h3 className="mb-1 text-sm font-semibold">فروش قطعات به تفکیک دسته — {jalaliMonthLabel(month.jy, month.jm)}</h3>
          <p className="mb-3 text-xs text-muted-foreground">جمع ردیف‌ها، قبل از تخفیف کل فاکتور؛ سوابق قبلی با قیمت همان موقع.</p>
          {!top ? <Spinner /> : !top.product_categories?.length ? <Empty /> : (
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="pb-2 text-right font-normal">دسته</th>
                  <th className="pb-2 text-center font-normal">تعداد</th>
                  <th className="pb-2 text-left font-normal">فروش</th>
                  <th className="pb-2 text-left font-normal">سود</th>
                </tr>
              </thead>
              <tbody>
                {top.product_categories.map((c) => (
                  <tr key={`${c.category_id}-${c.name}`} className="border-t border-border">
                    <td className={cn("py-1.5", c.category_id === null && "text-muted-foreground")}>{c.name}</td>
                    <td className="py-1.5 text-center">{toFa(c.quantity ?? 0)}</td>
                    <td className="py-1.5 text-left">{formatTomanShort(c.revenue)}</td>
                    <td className={cn("py-1.5 text-left font-medium", (c.profit ?? 0) < 0 && "text-destructive")}>
                      {c.cost === 0 ? <span className="text-xs text-muted-foreground">بهای خرید نامشخص</span> : formatTomanShort(c.profit ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card className="gap-0 p-5">
          <h3 className="mb-1 text-sm font-semibold">درآمد سرویس‌ها به تفکیک دسته — {jalaliMonthLabel(month.jy, month.jm)}</h3>
          <p className="mb-3 text-xs text-muted-foreground">دسته‌ی سرویس‌ها در «فهرست سرویس‌ها» تعیین می‌شود.</p>
          {!top ? <Spinner /> : !top.service_categories?.length ? <Empty /> : (
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr><th className="pb-2 text-right font-normal">دسته</th><th className="pb-2 text-center font-normal">تعداد</th><th className="pb-2 text-left font-normal">درآمد</th></tr>
              </thead>
              <tbody>
                {top.service_categories.map((c) => (
                  <tr key={`${c.category_id}-${c.name}`} className="border-t border-border">
                    <td className={cn("py-1.5", c.category_id === null && "text-muted-foreground")}>{c.name}</td>
                    <td className="py-1.5 text-center">{toFa(c.count ?? 0)}</td>
                    <td className="py-1.5 text-left">{formatToman(c.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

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
function Spinner() {
  return <div className="flex justify-center py-8"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
}

function Empty() {
  return <p className="py-6 text-center text-sm text-muted-foreground">موردی در این ماه ثبت نشده است.</p>
}
