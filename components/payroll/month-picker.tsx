"use client"

import { JALALI_MONTHS, jalaliMonthLabel, jalaliMonthRangeIso } from "@/lib/jalali"
import { toFa } from "@/lib/format"

export interface JMonth {
  jy: number
  jm: number
}

export function monthInfo(m: JMonth) {
  return { ...jalaliMonthRangeIso(m.jy, m.jm), label: jalaliMonthLabel(m.jy, m.jm) }
}

export function MonthPicker({ value, onChange }: { value: JMonth; onChange: (m: JMonth) => void }) {
  const years = [value.jy - 2, value.jy - 1, value.jy, value.jy + 1]
  return (
    <div className="flex gap-2">
      <select
        value={value.jm}
        onChange={(e) => onChange({ ...value, jm: Number(e.target.value) })}
        className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
        aria-label="ماه"
      >
        {JALALI_MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
      </select>
      <select
        value={value.jy}
        onChange={(e) => onChange({ ...value, jy: Number(e.target.value) })}
        className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
        aria-label="سال"
      >
        {years.map((y) => <option key={y} value={y}>{toFa(y)}</option>)}
      </select>
    </div>
  )
}
