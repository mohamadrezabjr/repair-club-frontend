"use client"

/**
 * جستجو در مشتری‌های قبلی (بخشی از شماره یا نام) و انتخاب یکی برای مالک خودرو.
 * با انتخاب، شماره و نام همان مشتری پر می‌شود.
 */
import { useEffect, useRef, useState } from "react"
import { Car as CarIcon, Loader2, Search, User as UserIcon } from "lucide-react"
import { Input } from "@/components/ui/input"
import { searchOwners, type OwnerSearchResult } from "@/lib/api"
import { toFa } from "@/lib/format"
import { cn } from "@/lib/utils"

export function CustomerSearch({
  onPick,
  className,
  placeholder = "جستجو در مشتری‌های قبلی: نام یا بخشی از شماره",
}: {
  onPick: (c: OwnerSearchResult) => void
  className?: string
  placeholder?: string
}) {
  const [q, setQ] = useState("")
  const [results, setResults] = useState<OwnerSearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) {
      setResults([])
      return
    }
    let cancelled = false
    setLoading(true)
    const t = setTimeout(() => {
      searchOwners(term)
        .then((r) => !cancelled && setResults(r))
        .catch(() => !cancelled && setResults([]))
        .finally(() => !cancelled && setLoading(false))
    }, 250)
    return () => { cancelled = true; clearTimeout(t) }
  }, [q])

  const name = (c: OwnerSearchResult) => [c.first_name, c.last_name].filter(Boolean).join(" ") || "بی‌نام"

  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 150) }}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false) }}
        placeholder={placeholder}
        autoComplete="off"
        aria-label="جستجو در مشتری‌های قبلی"
        className="h-11 pr-9 pl-9"
      />
      {loading && <Loader2 className="absolute left-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      {open && q.trim().length >= 2 && !loading && (
        <ul
          role="listbox"
          onMouseDown={(e) => { e.preventDefault(); if (blurTimer.current) clearTimeout(blurTimer.current) }}
          className="absolute inset-x-0 top-full z-50 mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-xl border bg-popover p-1 shadow-lg"
        >
          {results.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted-foreground">مشتری‌ای پیدا نشد؛ شماره را پایین وارد کنید.</li>
          ) : (
            results.map((c) => (
              <li key={c.id} role="option" aria-selected={false}>
                <button
                  type="button"
                  onClick={() => { onPick(c); setQ(""); setOpen(false) }}
                  className="flex w-full flex-col gap-0.5 rounded-lg px-3 py-2 text-right text-sm hover:bg-muted"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 font-medium">
                      <UserIcon className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate">{name(c)}</span>
                    </span>
                    <span dir="ltr" className="shrink-0 text-muted-foreground tabular-nums">{toFa(c.phone)}</span>
                  </span>
                  {c.cars.length > 0 && (
                    <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                      <CarIcon className="size-3 shrink-0" />
                      {c.cars.map((x) => [x.model, toFa(x.plate)].filter(Boolean).join(" ")).join("، ")}
                      {c.car_count > c.cars.length && ` و ${toFa(c.car_count - c.cars.length)} خودروی دیگر`}
                    </span>
                  )}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
