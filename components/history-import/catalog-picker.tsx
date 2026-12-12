"use client"

/**
 * انتخاب سرویس/کالا از فهرست برای ردیف سابقه: جستجو (با دسته و قیمت فعلی)، یا نوشتن نام جدید.
 */
import { useId, useMemo, useRef, useState } from "react"
import { Check, Plus, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { formatToman, matchesSearch, normalizeFa, toFa } from "@/lib/format"
import { cn } from "@/lib/utils"

export interface CatalogItem {
  id: number
  title: string
  category?: string | null
  price?: number | null
  /** مثلاً «موجودی ۵» یا «فقط سوابق» */
  note?: string
}

export function CatalogPicker({
  items,
  title,
  selectedId,
  onPick,
  onText,
  placeholder,
  newLabel,
  className,
}: {
  items: CatalogItem[]
  title: string
  selectedId: number | null
  onPick: (item: CatalogItem) => void
  onText: (text: string) => void
  placeholder: string
  /** متن گزینه‌ی «جدید»؛ مثلاً «سرویس جدید» */
  newLabel: string
  className?: string
}) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const matches = useMemo(() => {
    const list = title.trim() && !selectedId ? items.filter((i) => matchesSearch(title, i.title, i.category)) : items
    return list.slice(0, 40)
  }, [items, title, selectedId])
  const exact = items.some((i) => normalizeFa(i.title) === normalizeFa(title))

  return (
    <div className={cn("relative min-w-0 flex-1", className)}>
      <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={title}
        autoComplete="off"
        onChange={(e) => { onText(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 150) }}
        onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") { if (e.key === "Enter") e.preventDefault(); setOpen(false) } }}
        placeholder={placeholder}
        className={cn("pr-9", selectedId && "border-primary/50 bg-primary/5")}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
      />
      {open && (matches.length > 0 || (title.trim() && !exact)) && (
        <ul id={listId} role="listbox"
          onMouseDown={(e) => { e.preventDefault(); if (blurTimer.current) clearTimeout(blurTimer.current) }}
          className="absolute inset-x-0 top-full z-50 mt-1 max-h-72 overflow-y-auto overscroll-contain rounded-xl border bg-popover p-1 shadow-lg">
          {title.trim() && !exact && !selectedId && (
            <li role="option" aria-selected={false}>
              <button type="button" onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right text-sm text-chart-2 hover:bg-muted">
                <Plus className="size-4 shrink-0" /> <span className="truncate">{newLabel}: «{title.trim()}»</span>
              </button>
            </li>
          )}
          {matches.map((i) => (
            <li key={i.id} role="option" aria-selected={selectedId === i.id}>
              <button type="button" onClick={() => { onPick(i); setOpen(false) }}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-right text-sm hover:bg-muted">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{i.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {i.category ?? "بدون دسته"}{i.note ? ` · ${i.note}` : ""}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  {i.price ? formatToman(i.price) : null}
                  {selectedId === i.id && <Check className="size-4 text-primary" />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export const stockNote = (stock: number, stocked?: boolean) =>
  stocked === false && stock <= 0 ? "فقط سوابق" : `موجودی ${toFa(stock)}`
