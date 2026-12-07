"use client"

/**
 * ابزار مشترک نمودارهای حسابداری.
 * رنگ‌ها از متغیرهای --viz-* (پالت اعتبارسنجی‌شده برای کوررنگی، جدا برای روشن/تیره).
 * قواعد: ستون ≤۲۴px با سر گرد ۴px، خط ۲px، شبکه‌ی کم‌رنگ، یک محور، راهنما برای ≥۲ سری،
 * متن‌ها با رنگ متن (نه رنگ داده)، و همیشه «نمای جدول» به‌عنوان جایگزین.
 */
import { useState } from "react"
import { BarChart3, Table2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { formatToman, toFa } from "@/lib/format"
import { cn } from "@/lib/utils"

export const VIZ = {
  s1: "var(--viz-1)",
  s2: "var(--viz-2)",
  s3: "var(--viz-3)",
  s4: "var(--viz-4)",
  s5: "var(--viz-5)",
  s6: "var(--viz-6)",
  neg: "var(--viz-neg)",
  grid: "var(--viz-grid)",
  axis: "var(--viz-axis)",
  muted: "var(--viz-ink-muted)",
  hover: "var(--viz-hover)",
}
export const SERIES = [VIZ.s1, VIZ.s2, VIZ.s3, VIZ.s4, VIZ.s5, VIZ.s6]

/**
 * واحد محور برای کل نمودار (تا عدد و حرف داخل SVG قاطی نشوند):
 * axisScale(بیشینه) → { unit: "میلیون تومان", fmt(v) → "۷٫۵" }
 */
export function axisScale(maxAbs: number) {
  const [div, unit] =
    maxAbs >= 1_000_000_000 ? [1_000_000_000, "میلیارد تومان"]
    : maxAbs >= 1_000_000 ? [1_000_000, "میلیون تومان"]
    : maxAbs >= 1_000 ? [1_000, "هزار تومان"]
    : [1, "تومان"]
  const fmt = (val: number) => {
    const x = +(Math.abs(val) / (div as number)).toFixed(1)
    return (val < 0 ? "−" : "") + toFa(x).replace(".", "٫")
  }
  return { unit: unit as string, fmt }
}

export const AXIS_TICK = { fill: VIZ.muted, fontSize: 11, fontFamily: "inherit" }

export function ChartCard({
  title,
  subtitle,
  legend,
  table,
  children,
  className,
  action,
}: {
  title: string
  subtitle?: string
  legend?: { label: string; color: string; kind?: "rect" | "line" }[]
  /** نمای جدول: جایگزین قابل‌دسترس برای همه‌ی مقادیر */
  table?: React.ReactNode
  children: React.ReactNode
  className?: string
  action?: React.ReactNode
}) {
  const [asTable, setAsTable] = useState(false)
  return (
    <Card className={cn("gap-0 p-4 sm:p-5", className)}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {action}
          {table && (
            <Button variant="ghost" size="sm" className="h-8 gap-1 px-2 text-xs" onClick={() => setAsTable((t) => !t)}
              aria-pressed={asTable}>
              {asTable ? <BarChart3 className="size-4" /> : <Table2 className="size-4" />}
              {asTable ? "نمودار" : "جدول"}
            </Button>
          )}
        </div>
      </div>
      {legend && legend.length > 1 && !asTable && <Legend items={legend} />}
      {asTable ? <div className="overflow-x-auto">{table}</div> : children}
    </Card>
  )
}

export function Legend({ items }: { items: { label: string; color: string; kind?: "rect" | "line" }[] }) {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          {i.kind === "line" ? (
            <span className="h-0.5 w-3.5 rounded-full" style={{ background: i.color }} />
          ) : (
            <span className="size-2.5 rounded-[3px]" style={{ background: i.color }} />
          )}
          {i.label}
        </li>
      ))}
    </ul>
  )
}

/** محتوای راهنمای اشاره‌ای Recharts: مقدار پررنگ جلو، نام سری کم‌رنگ، کلید خطی */
export function VizTooltip({
  active,
  title,
  rows,
}: {
  active?: boolean
  title?: string
  rows: { label: string; value: string; color?: string }[]
}) {
  if (!active || !rows.length) return null
  return (
    <div dir="rtl" className="min-w-40 rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg">
      {title && <p className="mb-1 font-medium text-muted-foreground">{title}</p>}
      {rows.map((r, i) => (
        <p key={i} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            {r.color && <span className="h-0.5 w-3 rounded-full" style={{ background: r.color }} />}
            {r.label}
          </span>
          <b className="text-sm text-foreground tabular-nums">{r.value}</b>
        </p>
      ))}
    </div>
  )
}

export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full min-w-[420px] text-sm">
      <thead className="text-xs text-muted-foreground">
        <tr>{head.map((h, i) => <th key={i} className={cn("pb-2 font-normal", i === 0 ? "text-right" : "text-left")}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-border">
            {r.map((c, j) => <td key={j} className={cn("py-1.5 tabular-nums", j === 0 ? "text-right" : "text-left")}>{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function EmptyChart({ text = "داده‌ای برای نمایش نیست." }: { text?: string }) {
  return <p className="flex h-40 items-center justify-center text-sm text-muted-foreground">{text}</p>
}

/** نوار بخش‌بندی‌شده‌ی «یک کل، چند بخش» (۲۸px، گوشه‌ی ۴px، فاصله‌ی ۲px) */
export function SegmentedBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((s, p) => s + Math.max(p.value, 0), 0)
  if (total <= 0) return null
  return (
    <div className="flex h-7 w-full gap-[2px]" role="img"
      aria-label={parts.map((p) => `${p.label}: ${formatToman(p.value)} (${toFa(Math.round((p.value / total) * 100))}٪)`).join("، ")}>
      {parts.filter((p) => p.value > 0).map((p) => {
        const pct = (p.value / total) * 100
        const dark = p.color === VIZ.s4 // روی زرد، متن تیره خواناتر است
        return (
          <div key={p.label} className="flex min-w-[2px] items-center overflow-hidden rounded px-1.5 text-[11px] font-medium"
            style={{ width: `${pct}%`, background: p.color, color: dark ? "#0b0b0b" : "#fff" }}
            title={`${p.label}: ${formatToman(p.value)} (${toFa(Math.round(pct))}٪)`}>
            {pct >= 12 && <span className="truncate">{toFa(Math.round(pct))}٪</span>}
          </div>
        )
      })}
    </div>
  )
}

/** میله‌های رتبه‌ای افقی (HTML، راست‌به‌چپ): پایه سمت راست، سرِ گرد سمت چپ */
export function RankedBars({
  rows,
  color = VIZ.s1,
  format = formatToman,
}: {
  rows: { label: string; value: number; hint?: string; color?: string }[]
  color?: string
  format?: (v: number) => string
}) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} tabIndex={0} className="group outline-none" title={r.hint ? `${r.label} — ${r.hint}` : r.label}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate">{r.label}</span>
            <span className="shrink-0 font-medium tabular-nums">{format(r.value)}</span>
          </div>
          <div className="h-3 w-full">
            <div className="h-full rounded-l-[4px] transition-opacity group-hover:opacity-80 group-focus-visible:opacity-80"
              style={{ width: `${Math.max((r.value / max) * 100, r.value > 0 ? 1 : 0)}%`, background: r.color ?? color }} />
          </div>
          {r.hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{r.hint}</p>}
        </li>
      ))}
    </ul>
  )
}
