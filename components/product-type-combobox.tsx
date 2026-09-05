"use client"

import { useEffect, useRef, useState } from "react"
import { Check, ChevronDown, Loader2, Plus, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { searchProductTypes } from "@/lib/api"
import type { ProductType } from "@/lib/types"
import { cn } from "@/lib/utils"

interface ProductTypeComboboxProps {
  /** نوع کالای از پیش انتخاب‌شده (برای Edit) */
  initialType?: ProductType | null
  /** callback وقتی یک نوع موجود انتخاب شد */
  onSelectExisting: (type: ProductType) => void
  /** callback وقتی کاربر می‌خواهد نوع جدید بسازد */
  onNewTypeName: (name: string) => void
  /** callback وقتی انتخاب پاک شد */
  onClear: () => void
}

export function ProductTypeCombobox({
  initialType,
  onSelectExisting,
  onNewTypeName,
  onClear,
}: ProductTypeComboboxProps) {
  const [query, setQuery] = useState(initialType?.name ?? "")
  const [results, setResults] = useState<ProductType[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<ProductType | null>(initialType ?? null)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // sync وقتی initialType از پدر تغییر کرد (مثلاً open شدن دوباره Edit)
  useEffect(() => {
    setSelected(initialType ?? null)
    setQuery(initialType?.name ?? "")
  }, [initialType])

  // جستجو با debounce
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (!open) return

    debounceRef.current = setTimeout(() => {
      setLoading(true)
      searchProductTypes(query)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setLoading(false))
    }, 300)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query, open])

  // بستن dropdown با کلیک بیرون
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClick)
    return () => document.removeEventListener("mousedown", handleClick)
  }, [])

  function handleQueryChange(val: string) {
    setQuery(val)
    setSelected(null)
    onClear()
    if (!open) setOpen(true)
    // اگر کاربر تایپ می‌کند، نام نوع جدید را هم اعلام کن
    if (val.trim()) onNewTypeName(val.trim())
  }

  function handleSelect(type: ProductType) {
    setSelected(type)
    setQuery(type.name)
    setOpen(false)
    onSelectExisting(type)
  }

  function handleClear() {
    setSelected(null)
    setQuery("")
    setOpen(false)
    onClear()
  }

  const showCreateOption = query.trim() && !results.some(
    (r) => r.name.toLowerCase() === query.trim().toLowerCase()
  )

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Input
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          onFocus={() => setOpen(true)}
          placeholder="جستجوی نوع کالا…"
          className={cn("pl-8", selected && "border-primary/50 bg-primary/5")}
        />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        >
          {selected ? (
            <X
              className="size-4"
              onClick={(e) => { e.stopPropagation(); handleClear() }}
            />
          ) : (
            <ChevronDown className="size-4" />
          )}
        </button>
      </div>

      {selected && (
        <p className="mt-1 text-xs text-primary flex items-center gap-1">
          <Check className="size-3" />
          نوع انتخاب‌شده: {selected.name}
        </p>
      )}

      {open && (
        <div className="absolute right-0 left-0 top-full z-50 mt-1 rounded-lg border border-border bg-popover shadow-lg">
          {loading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ul className="max-h-48 overflow-y-auto py-1">
              {results.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(t)}
                    className={cn(
                      "flex w-full items-center gap-2 px-3 py-2 text-right text-sm transition-colors hover:bg-accent",
                      selected?.id === t.id && "text-primary"
                    )}
                  >
                    {selected?.id === t.id && <Check className="size-3.5 shrink-0" />}
                    {t.name}
                  </button>
                </li>
              ))}

              {showCreateOption && (
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(null)
                      onNewTypeName(query.trim())
                      setOpen(false)
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-right text-sm text-primary hover:bg-accent"
                  >
                    <Plus className="size-3.5 shrink-0" />
                    ساخت نوع جدید: «{query.trim()}»
                  </button>
                </li>
              )}

              {results.length === 0 && !showCreateOption && (
                <li className="px-3 py-3 text-center text-xs text-muted-foreground">
                  نوع کالایی یافت نشد
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
