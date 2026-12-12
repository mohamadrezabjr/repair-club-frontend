"use client"

/**
 * ورودی مبلغ (تومان):
 * - هنگام تایپ جداکننده‌ی هزارگان می‌گیرد (۱,۲۵۰,۰۰۰) و مکان‌نما سر جایش می‌ماند؛
 * - مبلغ خوانا زیرش نوشته می‌شود: «۱ میلیون و ۲۵۰ هزار تومان» تا صفرِ کم/زیاد فوری دیده شود؛
 * - ارقام فارسی/عربی و متنِ چسبانده‌شده با ویرگول هم پذیرفته می‌شوند.
 *
 * PriceInput: مقدار رشته‌ی ارقام ("1250000" یا "") — برای فرم‌هایی که state رشته‌ای دارند.
 * MoneyInput: مقدار عددی (number | null).
 */
import { useLayoutEffect, useRef, type ComponentProps } from "react"
import { Input } from "@/components/ui/input"
import { onlyDigits, toEn, tomanWords } from "@/lib/format"
import { cn } from "@/lib/utils"

/** جای مبلغ خوانا: زیر ورودی (پیش‌فرض)، فقط هنگام تایپ به‌صورت حباب شناور (برای ستون‌های باریک)، یا هیچ */
type HintMode = "below" | "focus" | "none"

type PriceInputProps = Omit<ComponentProps<"input">, "value" | "onChange" | "type" | "dir" | "inputMode"> & {
  value: string | number | null | undefined
  onChange: (digits: string) => void
  hint?: HintMode
  /** برچسب «تومان» داخل ورودی */
  unit?: boolean
  /** کلاس قاب بیرونی (عرض، حاشیه)؛ className روی خود ورودی می‌نشیند */
  wrapperClassName?: string
}

const group = (digits: string) => (digits ? Number(digits).toLocaleString("en-US") : "")

export function PriceInput({ value, onChange, hint = "below", unit = false, wrapperClassName, className, ...rest }: PriceInputProps) {
  // «180000.00» (اعشار از سرور) ← «180000»
  const digits = value == null ? "" : onlyDigits(toEn(String(value)).replace(/\.\d*$/, "")).replace(/^0+(?=\d)/, "")
  const shown = group(digits)
  const words = tomanWords(Number(digits || 0))
  const ref = useRef<HTMLInputElement>(null)
  // تعداد رقم‌های سمت چپِ مکان‌نما؛ بعد از قالب‌بندی مکان‌نما بعد از همان رقم برمی‌گردد
  const caretDigits = useRef<number | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    const n = caretDigits.current
    if (!el || n == null || document.activeElement !== el) return
    caretDigits.current = null
    let pos = 0
    for (let seen = 0; pos < el.value.length && seen < n; pos++) if (/\d/.test(el.value[pos])) seen++
    el.setSelectionRange(pos, pos)
  }, [shown])

  return (
    <div className={cn("group/money relative", wrapperClassName)}>
      <div className="relative">
      <Input
        {...rest}
        ref={ref}
        dir="ltr"
        inputMode="numeric"
        autoComplete="off"
        value={shown}
        onChange={(e) => {
          const raw = e.target.value
          const caret = e.target.selectionStart ?? raw.length
          let before = onlyDigits(raw.slice(0, caret)).length
          let next = onlyDigits(raw)
          // فقط ویرگول پاک شد (Backspace/Delete روی جداکننده) ← رقمِ کنارش را پاک کن، وگرنه هیچ اتفاقی نمی‌افتد
          if (next === digits && raw.length < shown.length) {
            const forward = (e.nativeEvent as InputEvent).inputType === "deleteContentForward"
            if (forward) next = next.slice(0, before) + next.slice(before + 1)
            else if (before > 0) { next = next.slice(0, before - 1) + next.slice(before); before -= 1 }
          }
          caretDigits.current = before
          onChange(next.replace(/^0+(?=\d)/, ""))
        }}
        className={cn("tabular-nums", unit && "pl-12", className)}
      />
      {unit && (
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">تومان</span>
      )}
      </div>
      {hint === "below" && words && (
        <p className="mt-1 text-xs leading-5 text-muted-foreground" aria-live="polite">{words}</p>
      )}
      {hint === "focus" && words && (
        <p
          className="pointer-events-none absolute right-0 top-full z-30 mt-1 hidden whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md group-focus-within/money:block"
          aria-live="polite"
        >
          {words}
        </p>
      )}
    </div>
  )
}

export function MoneyInput({
  value,
  onChange,
  placeholder = "0",
  className,
  id,
  allowEmpty = false,
  disabled,
  hint = "below",
}: {
  value: number | null | undefined
  onChange: (v: number | null) => void
  placeholder?: string
  className?: string
  id?: string
  allowEmpty?: boolean
  disabled?: boolean
  hint?: HintMode
}) {
  return (
    <PriceInput
      id={id}
      disabled={disabled}
      placeholder={placeholder}
      unit
      hint={hint}
      wrapperClassName={className}
      value={value == null || (value === 0 && allowEmpty) ? "" : String(value)}
      onChange={(d) => onChange(d === "" ? (allowEmpty ? null : 0) : Number(d))}
    />
  )
}
