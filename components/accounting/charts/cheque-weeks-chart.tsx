"use client"

import { AlertTriangle } from "lucide-react"
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_TICK, axisScale, ChartCard, DataTable, EmptyChart, VIZ, VizTooltip } from "@/components/accounting/charts/viz"
import { formatToman, toFa } from "@/lib/format"
import type { ChartData } from "@/lib/types"

const short = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "short" })
const d = (iso: string) => new Date(`${iso}T12:00:00`)

export function ChequeWeeksChart({ cheques }: { cheques: ChartData["cheques"] }) {
  const data = cheques.weeks.map((w, i) => ({
    ...w,
    label: i === 0 ? "این هفته" : short.format(d(w.start)),
    range: `${short.format(d(w.start))} تا ${short.format(d(w.end))}`,
  }))
  const any = data.some((w) => w.received || w.issued)
  const scale = axisScale(Math.max(0, ...data.flatMap((w) => [w.received, w.issued])))
  const o = cheques.overdue
  return (
    <ChartCard
      title="چک‌های ۱۲ هفته‌ی آینده"
      subtitle={`مبلغ چک‌های در جریان بر اساس هفته‌ی سررسید · ارقام محور به ${scale.unit}`}
      legend={[{ label: "دریافتی (ورود پول)", color: VIZ.s1 }, { label: "پرداختی (خروج پول)", color: VIZ.s2 }]}
      table={<DataTable head={["هفته", "دریافتی", "پرداختی", "خالص"]}
        rows={data.map((w) => [w.range, `${formatToman(w.received)} (${toFa(w.received_count)})`, `${formatToman(w.issued)} (${toFa(w.issued_count)})`, formatToman(w.received - w.issued)])} />}
    >
      {(o.received_count > 0 || o.issued_count > 0) && (
        <p className="mb-2 flex items-center gap-1.5 rounded-lg bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
          <AlertTriangle className="size-3.5" />
          سررسید گذشته: {o.received_count > 0 && `${toFa(o.received_count)} دریافتی ${formatToman(o.received)}`}
          {o.received_count > 0 && o.issued_count > 0 && " · "}
          {o.issued_count > 0 && `${toFa(o.issued_count)} پرداختی ${formatToman(o.issued)}`}
        </p>
      )}
      {!any ? <EmptyChart text="در ۱۲ هفته‌ی آینده چک در جریانی نیست." /> : (
        <div dir="ltr" className="h-52 w-full">
          <ResponsiveContainer>
            <BarChart data={data} barGap={2} barCategoryGap="24%" margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={VIZ.grid} />
              <XAxis dataKey="label" reversed tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: VIZ.axis }} interval="preserveStartEnd" minTickGap={6} />
              <YAxis orientation="right" tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={scale.fmt} width={52} />
              <Tooltip cursor={{ fill: VIZ.hover, stroke: "none" }} content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined
                return p ? <VizTooltip active={active} title={p.range} rows={[
                  { label: `دریافتی (${toFa(p.received_count)} چک)`, value: formatToman(p.received), color: VIZ.s1 },
                  { label: `پرداختی (${toFa(p.issued_count)} چک)`, value: formatToman(p.issued), color: VIZ.s2 },
                  { label: "خالص", value: formatToman(p.received - p.issued) },
                ]} /> : null
              }} />
              <Bar dataKey="received" fill={VIZ.s1} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
              <Bar dataKey="issued" fill={VIZ.s2} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  )
}
