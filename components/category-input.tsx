"use client"

/**
 * انتخاب دسته (کالا یا سرویس) با نام: از دسته‌های موجود انتخاب کنید یا نام دسته‌ی جدید را بنویسید.
 * سرور دسته را با نام (یکسان‌سازی‌شده: ی/ک عربی، فاصله‌ها) پیدا یا می‌سازد، پس دسته‌ی تکراری ساخته نمی‌شود.
 */
import { useId, useMemo, useRef, useState } from "react"
import { Check, FolderPlus, Tags, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { matchesSearch, normalizeFa } from "@/lib/format"
import { cn } from "@/lib/utils"

export function CategoryInput({
  value,
  onChange,
  options,
  placeholder = "مثلاً فیلتر روغن",
  id,
  className,
}: {
  value: string
  onChange: (name: string) => void
  options: { id: number; name: string }[]
  placeholder?: string
  id?: string
  className?: string
}) {
  const autoId = useId()
  const inputId = id ?? autoId
  const [open, setOpen] = useState(false)
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const exact = useMemo(() => options.find((o) => normalizeFa(o.name) === normalizeFa(value)), [options, value])
  const shown = useMemo(() => {
    const list = value.trim() && !exact ? options.filter((o) => matchesSearch(value, o.name)) : options
    return list.slice(0, 30)
  }, [options, value, exact])

  return (
    <div className={cn("relative", className)}>
      <Tags className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        id={inputId}
        value={value}
        autoComplete="off"
        onChange={(e) => { onChange(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 150) }}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); if (e.key === "Enter") { e.preventDefault(); setOpen(false) } }}
        placeholder={placeholder}
        className={cn("pr-9", value && "pl-9")}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${inputId}-list`}
      />
      {value && (
        <button type="button" aria-label="بدون دسته" onClick={() => onChange("")}
          className="absolute left-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted">
          <X className="size-4" />
        </button>
      )}
      {open && (shown.length > 0 || (value.trim() && !exact)) && (
        <ul id={`${inputId}-list`} role="listbox"
          onMouseDown={(e) => { e.preventDefault(); if (blurTimer.current) clearTimeout(blurTimer.current) }}
          className="absolute inset-x-0 top-full z-50 mt-1 max-h-56 overflow-y-auto overscroll-contain rounded-xl border bg-popover p-1 shadow-lg">
          {value.trim() && !exact && (
            <li role="option" aria-selected={false}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-chart-2">
              <FolderPlus className="size-4" /> دسته‌ی جدید: «{value.trim()}»
            </li>
          )}
          {shown.map((o) => (
            <li key={o.id} role="option" aria-selected={exact?.id === o.id}>
              <button type="button" onClick={() => { onChange(o.name); setOpen(false) }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-right text-sm hover:bg-muted">
                <span className="truncate">{o.name}</span>
                {exact?.id === o.id && <Check className="size-4 text-primary" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
