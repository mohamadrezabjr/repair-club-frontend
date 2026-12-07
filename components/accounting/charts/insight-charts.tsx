"use client"

/** نقشه‌ی شلوغی، سن بدهی‌ها، درآمد بر اساس مدل خودرو و دسته‌ی مشتری */
import { useState } from "react"
import { ChartCard, DataTable, EmptyChart, RankedBars, VIZ } from "@/components/accounting/charts/viz"
import { formatToman, toFa } from "@/lib/format"
import type { ChartData } from "@/lib/types"
import { cn } from "@/lib/utils"

const SEQ = ["var(--viz-seq-0)", "var(--viz-seq-1)", "var(--viz-seq-2)", "var(--viz-seq-3)", "var(--viz-seq-4)", "var(--viz-seq-5)", "var(--viz-seq-6)"]

export function BusyHeatmap({ heatmap }: { heatmap: ChartData["heatmap"] }) {
  const max = Math.max(0, ...heatmap.grid.flat())
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null)
  const step = (v: number) => (v <= 0 || max === 0 ? 0 : Math.min(6, Math.ceil((v / max) * 6)))
  const busiestDay = heatmap.weekday_totals.indexOf(Math.max(...heatmap.weekday_totals))
  const hourTotals = heatmap.hours.map((_, i) => heatmap.grid.reduce((s, row) => s + row[i], 0))
  const busiestHour = heatmap.hours[hourTotals.indexOf(Math.max(...hourTotals))]
  const cell = hover ? heatmap.grid[hover.d][hover.h] : null

  return (
    <ChartCard
      title="شلوغی تعمیرگاه"
      subtitle={max ? `بر اساس ساعت پذیرش در ${toFa(heatmap.days)} روز اخیر — شلوغ‌ترین روز ${heatmap.weekdays[busiestDay]}، شلوغ‌ترین ساعت ${toFa(busiestHour)}` : `${toFa(heatmap.days)} روز اخیر`}
      table={<DataTable head={["روز", "تعداد پذیرش", "شلوغ‌ترین ساعت"]}
        rows={heatmap.weekdays.map((w, d) => {
          const row = heatmap.grid[d]
          const h = row.indexOf(Math.max(...row))
          return [w, toFa(heatmap.weekday_totals[d]), heatmap.weekday_totals[d] ? `${toFa(heatmap.hours[h])}:۰۰` : "—"]
        })} />}
    >
      {!max ? <EmptyChart text="هنوز پذیرشی برای تحلیل نیست." /> : (
        <>
          <div className="overflow-x-auto">
            <div className="grid min-w-[520px] gap-[2px]" style={{ gridTemplateColumns: `4.5rem repeat(${heatmap.hours.length}, minmax(0, 1fr)) 2.5rem` }}
              onMouseLeave={() => setHover(null)}>
              <span />
              {heatmap.hours.map((h) => <span key={h} className="text-center text-[10px] text-muted-foreground">{toFa(h)}</span>)}
              <span className="text-center text-[10px] text-muted-foreground">جمع</span>
              {heatmap.weekdays.map((w, d) => (
                <div key={w} className="contents">
                  <span className="flex items-center text-xs text-muted-foreground">{w}</span>
                  {heatmap.grid[d].map((v, h) => (
                    <button key={h} type="button"
                      className={cn("h-7 rounded-[3px] outline-none ring-offset-1 focus-visible:ring-2 focus-visible:ring-ring", hover?.d === d && hover?.h === h && "ring-2 ring-foreground/40")}
                      style={{ background: SEQ[step(v)] }}
                      onMouseEnter={() => setHover({ d, h })} onFocus={() => setHover({ d, h })}
                      aria-label={`${w} ساعت ${toFa(heatmap.hours[h])}: ${toFa(v)} پذیرش`} />
                  ))}
                  <span className="flex items-center justify-center text-xs font-medium tabular-nums">{toFa(heatmap.weekday_totals[d])}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="min-h-4" aria-live="polite">
              {hover && cell != null ? <><b className="text-foreground">{toFa(cell)}</b> پذیرش · {heatmap.weekdays[hover.d]} ساعت {toFa(heatmap.hours[hover.h])}</> : "روی خانه‌ها بروید تا تعداد را ببینید"}
            </span>
            <span className="flex items-center gap-1">
              کم {SEQ.slice(1).map((c, i) => <span key={i} className="size-3 rounded-[2px]" style={{ background: c }} />)} زیاد
            </span>
          </div>
        </>
      )}
    </ChartCard>
  )
}

const ORD = ["var(--viz-ord-1)", "var(--viz-ord-2)", "var(--viz-ord-3)", "var(--viz-ord-4)"]

export function DebtAgingChart({ aging }: { aging: ChartData["aging"] }) {
  const total = aging.reduce((s, b) => s + b.amount, 0)
  const old = aging.filter((b) => b.min > 60).reduce((s, b) => s + b.amount, 0)
  return (
    <ChartCard
      title="سن بدهی‌ها"
      subtitle={total ? `از تاریخ تحویل خودرو — ${toFa(Math.round((old / total) * 100))}٪ طلب‌ها بیش از ۶۰ روز مانده` : "فقط ویزیت‌های تحویل‌شده"}
      table={<DataTable head={["سن بدهی", "تعداد", "مبلغ"]} rows={aging.map((b) => [b.label, toFa(b.count), formatToman(b.amount)])} />}
    >
      {!total ? <EmptyChart text="بدهی معوقی وجود ندارد." /> : (
        <RankedBars rows={aging.map((b, i) => ({ label: b.label, value: b.amount, hint: `${toFa(b.count)} فاکتور`, color: ORD[i] }))} />
      )}
    </ChartCard>
  )
}

export function ByModelChart({ rows }: { rows: ChartData["by_model"] }) {
  return (
    <ChartCard
      title="درآمد بر اساس مدل خودرو"
      subtitle="سود = فروش منهای بهای قطعات"
      table={<DataTable head={["مدل", "پذیرش", "فروش", "سود ناخالص"]} rows={rows.map((r) => [r.name, toFa(r.visits), formatToman(r.revenue), formatToman(r.profit)])} />}
    >
      {!rows.length ? <EmptyChart /> : (
        <RankedBars color={VIZ.s1} rows={rows.map((r) => ({ label: r.name, value: r.revenue, hint: `${toFa(r.visits)} پذیرش · سود ${formatToman(r.profit)}` }))} />
      )}
    </ChartCard>
  )
}

export function BySegmentChart({ rows }: { rows: ChartData["by_segment"] }) {
  const total = rows.reduce((s, r) => s + r.revenue, 0)
  return (
    <ChartCard
      title="درآمد بر اساس دسته‌ی مشتری"
      subtitle="مشتری‌های ویژه و وفادار چه سهمی از فروش دارند"
      table={<DataTable head={["دسته", "پذیرش", "فروش", "سهم"]}
        rows={rows.map((r) => [r.label, toFa(r.visits), formatToman(r.revenue), total ? `${toFa(Math.round((r.revenue / total) * 100))}٪` : "—"])} />}
    >
      {!total ? <EmptyChart /> : (
        <RankedBars color={VIZ.s1} rows={rows.map((r) => ({ label: r.label, value: r.revenue, hint: `${toFa(r.visits)} پذیرش · ${toFa(Math.round((r.revenue / total) * 100))}٪ فروش` }))} />
      )}
    </ChartCard>
  )
}
