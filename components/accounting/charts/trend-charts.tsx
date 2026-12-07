"use client"

/** نمودارهای ماهانه: فروش در برابر هزینه، و سود/زیان خالص با حاشیه‌ی سود */
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_TICK, axisScale, ChartCard, DataTable, VIZ, VizTooltip } from "@/components/accounting/charts/viz"
import { formatToman, toFa } from "@/lib/format"
import type { TrendPoint } from "@/lib/types"

export interface MonthPoint extends TrendPoint {
  label: string
  short: string
}

const margin = (p: TrendPoint) => (p.income > 0 ? Math.round((p.profit / p.income) * 100) : null)

export function IncomeExpenseChart({ points }: { points: MonthPoint[] }) {
  const scale = axisScale(Math.max(0, ...points.flatMap((p) => [p.income, p.expense])))
  return (
    <ChartCard
      title="فروش و هزینه‌ی ماهانه"
      subtitle={`۱۲ ماه اخیر · ارقام محور به ${scale.unit}`}
      legend={[{ label: "فروش", color: VIZ.s1 }, { label: "هزینه", color: VIZ.s2 }]}
      table={<DataTable head={["ماه", "فروش", "هزینه", "سود", "حاشیه‌ی سود"]}
        rows={points.map((p) => [p.label, formatToman(p.income), formatToman(p.expense), formatToman(p.profit), margin(p) == null ? "—" : `${toFa(margin(p)!)}٪`])} />}
    >
      <div dir="ltr" className="h-60 w-full">
        <ResponsiveContainer>
          <BarChart data={points} barGap={2} barCategoryGap="22%" margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={VIZ.grid} />
            <XAxis dataKey="short" reversed tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: VIZ.axis }} interval="preserveStartEnd" minTickGap={8} />
            <YAxis orientation="right" tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={scale.fmt} width={52} />
            <Tooltip cursor={{ fill: VIZ.hover, stroke: "none" }} content={({ active, payload }) => {
              const p = payload?.[0]?.payload as MonthPoint | undefined
              return p ? <VizTooltip active={active} title={p.label} rows={[
                { label: "فروش", value: formatToman(p.income), color: VIZ.s1 },
                { label: "هزینه", value: formatToman(p.expense), color: VIZ.s2 },
                { label: "سود", value: formatToman(p.profit) },
              ]} /> : null
            }} />
            <Bar dataKey="income" name="فروش" fill={VIZ.s1} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            <Bar dataKey="expense" name="هزینه" fill={VIZ.s2} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}

export function NetProfitChart({ points }: { points: MonthPoint[] }) {
  const hasLoss = points.some((p) => p.profit < 0)
  const scale = axisScale(Math.max(0, ...points.map((p) => Math.abs(p.profit))))
  return (
    <ChartCard
      title="سود خالص ماهانه"
      subtitle={`۱۲ ماه اخیر · ارقام محور به ${scale.unit} · حاشیه‌ی سود در راهنما و جدول`}
      legend={hasLoss ? [{ label: "سود", color: VIZ.s1 }, { label: "زیان", color: VIZ.neg }] : undefined}
      table={<DataTable head={["ماه", "سود خالص", "حاشیه‌ی سود", "دریافتی نقدی"]}
        rows={points.map((p) => [p.label, formatToman(p.profit), margin(p) == null ? "—" : `${toFa(margin(p)!)}٪`, formatToman(p.received)])} />}
    >
      <div dir="ltr" className="h-56 w-full">
        <ResponsiveContainer>
          <BarChart data={points} barCategoryGap="30%" margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={VIZ.grid} />
            <XAxis dataKey="short" reversed tick={AXIS_TICK} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={8} />
            <YAxis orientation="right" tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={scale.fmt} width={52} />
            <ReferenceLine y={0} stroke={VIZ.axis} />
            <Tooltip cursor={{ fill: VIZ.hover, stroke: "none" }} content={({ active, payload }) => {
              const p = payload?.[0]?.payload as MonthPoint | undefined
              const m = p ? margin(p) : null
              return p ? <VizTooltip active={active} title={p.label} rows={[
                { label: p.profit < 0 ? "زیان" : "سود خالص", value: formatToman(p.profit), color: p.profit < 0 ? VIZ.neg : VIZ.s1 },
                { label: "حاشیه‌ی سود", value: m == null ? "—" : `${toFa(m)}٪` },
                { label: "دریافتی نقدی", value: formatToman(p.received) },
              ]} /> : null
            }} />
            <Bar dataKey="profit" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
              {points.map((p, i) => <Cell key={i} fill={p.profit < 0 ? VIZ.neg : VIZ.s1} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}
