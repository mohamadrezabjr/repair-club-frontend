"use client"

import { toFa } from "@/lib/format"
import { cn } from "@/lib/utils"

/** چیپ فیلتر دسته با تعداد (انبار و فهرست سرویس‌ها) */
export function CategoryChip({ active, onClick, label, count, muted }: {
  active: boolean
  onClick: () => void
  label: string
  count: number
  muted?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted",
        muted && !active && "text-muted-foreground",
      )}
    >
      {label}
      <span className={cn("rounded-full px-1.5 text-xs", active ? "bg-primary-foreground/20" : "bg-muted")}>{toFa(count)}</span>
    </button>
  )
}
