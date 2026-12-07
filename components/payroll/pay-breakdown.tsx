"use client"

import { formatToman } from "@/lib/format"
import type { PayLineEntry } from "@/lib/types"

/** جدول ریز حقوق: مزایا (+) و کسورات (−) */
export function PayBreakdown({
  earnings,
  deductions,
  gross,
  deductionsTotal,
  net,
}: {
  earnings: PayLineEntry[]
  deductions: PayLineEntry[]
  gross: number
  deductionsTotal: number
  net: number
}) {
  return (
    <div className="grid gap-3 text-sm sm:grid-cols-2">
      <div>
        <p className="mb-1 text-xs font-semibold text-chart-2">دریافتی‌ها</p>
        {earnings.length === 0 && <p className="text-xs text-muted-foreground">—</p>}
        {earnings.map((e, i) => (
          <Row key={i} title={e.title} detail={e.detail} amount={e.amount} />
        ))}
        <Row title="جمع دریافتی" amount={gross} strong />
      </div>
      <div>
        <p className="mb-1 text-xs font-semibold text-destructive">کسورات</p>
        {deductions.length === 0 && <p className="text-xs text-muted-foreground">—</p>}
        {deductions.map((d, i) => (
          <Row key={i} title={d.title} detail={d.detail} amount={d.amount} />
        ))}
        <Row title="جمع کسورات" amount={deductionsTotal} strong />
      </div>
      <div className="flex items-center justify-between rounded-lg bg-primary/10 px-3 py-2 font-bold sm:col-span-2">
        <span>خالص پرداختی</span>
        <span className={net < 0 ? "text-destructive" : ""}>{formatToman(net)}</span>
      </div>
    </div>
  )
}

function Row({ title, detail, amount, strong }: { title: string; detail?: string; amount: number; strong?: boolean }) {
  return (
    <div className={`flex items-start justify-between gap-2 border-b border-border/60 py-1 ${strong ? "font-semibold" : ""}`}>
      <span className="min-w-0">
        {title}
        {detail && <span className="block truncate text-[11px] font-normal text-muted-foreground">{detail}</span>}
      </span>
      <span className="shrink-0 tabular-nums">{formatToman(amount)}</span>
    </div>
  )
}
