"use client"

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_TICK, axisScale, ChartCard, DataTable, EmptyChart, VIZ, VizTooltip } from "@/components/accounting/charts/viz"
import { formatToman, toFa } from "@/lib/format"
import type { ChartData } from "@/lib/types"

const dayFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric" })
const fullFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long", day: "numeric", month: "long" })
const toDate = (iso: string) => new Date(`${iso}T12:00:00`)

export function DailySalesChart({ daily, monthLabel }: { daily: ChartData["daily"]; monthLabel: string }) {
  const data = daily.map((d) => ({ ...d, day: dayFmt.format(toDate(d.date)), full: fullFmt.format(toDate(d.date)) }))
  const total = daily.reduce((s, d) => s + d.sales, 0)
  const best = daily.reduce((b, d) => (d.sales > (b?.sales ?? -1) ? d : b), daily[0])
  const active = daily.filter((d) => d.sales > 0).length
  const scale = axisScale(Math.max(0, ...daily.map((x) => x.sales)))
  return (
    <ChartCard
      title={`فروش روزانه — ${monthLabel}`}
      subtitle={total ? `ارقام محور به ${scale.unit} · میانگین روزهای کاری ${formatToman(Math.round(total / Math.max(active, 1)))} · بهترین روز ${fullFmt.format(toDate(best.date))}` : undefined}
      table={<DataTable head={["روز", "فروش", "پذیرش", "دریافتی"]}
        rows={data.filter((d) => d.sales || d.visits || d.received).map((d) => [d.full, formatToman(d.sales), toFa(d.visits), formatToman(d.received)])} />}
    >
      {!total ? <EmptyChart text="در این ماه فروشی ثبت نشده است." /> : (
        <div dir="ltr" className="h-52 w-full">
          <ResponsiveContainer>
            <BarChart data={data} barCategoryGap="18%" margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={VIZ.grid} />
              <XAxis dataKey="day" reversed tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: VIZ.axis }} interval="preserveStartEnd" minTickGap={4} />
              <YAxis orientation="right" tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={scale.fmt} width={52} />
              <Tooltip cursor={{ fill: VIZ.hover, stroke: "none" }} content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined
                return p ? <VizTooltip active={active} title={p.full} rows={[
                  { label: "فروش", value: formatToman(p.sales), color: VIZ.s1 },
                  { label: "پذیرش", value: `${toFa(p.visits)} خودرو` },
                  { label: "دریافتی", value: formatToman(p.received) },
                ]} /> : null
              }} />
              <Bar dataKey="sales" fill={VIZ.s1} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  )
}
