"use client"

/**
 * نمایش تدریجی فهرست‌های بلند («نمایش بیشتر»): فقط N مورد اول رندر می‌شود تا صفحه
 * سنگین نشود. با تغییر فهرست (مثلاً جستجوی جدید) دوباره از اول شروع می‌شود.
 */
import { useEffect, useState } from "react"
import { ChevronDown, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { toFa } from "@/lib/format"

export function useShowMore<T>(items: T[], step = 20, resetKey?: unknown) {
  const [limit, setLimit] = useState(step)
  useEffect(() => setLimit(step), [resetKey, step])
  return {
    visible: items.slice(0, limit),
    remaining: Math.max(0, items.length - limit),
    showMore: () => setLimit((l) => l + step),
  }
}

export function ShowMoreButton({
  remaining,
  onClick,
  loading,
  label = "نمایش بیشتر",
}: {
  remaining?: number
  onClick: () => void
  loading?: boolean
  label?: string
}) {
  return (
    <div className="flex justify-center pt-1">
      <Button variant="outline" size="sm" onClick={onClick} disabled={loading} className="gap-1.5">
        {loading ? <Loader2 className="size-4 animate-spin" /> : <ChevronDown className="size-4" />}
        {label}
        {remaining ? <span className="text-muted-foreground">({toFa(remaining)} مورد دیگر)</span> : null}
      </Button>
    </div>
  )
}
