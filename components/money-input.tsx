"use client"

/** ورودی مبلغ (تومان) با جداکننده‌ی هزارگان؛ ارقام فارسی/عربی هم پذیرفته می‌شوند. */
import { Input } from "@/components/ui/input"
import { onlyDigits } from "@/lib/format"
import { cn } from "@/lib/utils"

export function MoneyInput({
  value,
  onChange,
  placeholder = "0",
  className,
  id,
  allowEmpty = false,
  disabled,
}: {
  value: number | null | undefined
  onChange: (v: number | null) => void
  placeholder?: string
  className?: string
  id?: string
  allowEmpty?: boolean
  disabled?: boolean
}) {
  return (
    <div className={cn("relative", className)}>
      <Input
        id={id}
        dir="ltr"
        inputMode="numeric"
        disabled={disabled}
        value={value == null || (value === 0 && allowEmpty) ? "" : value.toLocaleString("en-US")}
        onChange={(e) => {
          const d = onlyDigits(e.target.value)
          onChange(d === "" ? (allowEmpty ? null : 0) : Number(d))
        }}
        placeholder={placeholder}
        className="pl-12"
      />
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">تومان</span>
    </div>
  )
}
