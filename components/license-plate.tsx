import type { Plate } from "@/lib/types"
import { PLATE_LETTERS } from "@/lib/types"
import { toFa, onlyDigits } from "@/lib/format"
import { cn } from "@/lib/utils"

const sizeMap = {
  sm: { wrap: "h-8 text-xs", ir: "w-6 text-[7px]", gap: "gap-0.5 px-1", input: "w-6 h-full text-xs", select: "w-7 h-full text-xs" },
  md: { wrap: "h-12 text-lg", ir: "w-9 text-[10px]", gap: "gap-1.5 px-2", input: "w-9 h-full text-lg", select: "w-10 h-full text-lg" },
  lg: { wrap: "h-16 text-2xl", ir: "w-12 text-xs", gap: "gap-2 px-3", input: "w-12 h-full text-2xl", select: "w-14 h-full text-2xl" },
}

// ورودی‌های یکپارچه داخل پلاک
function PlateInput({
  value,
  onChange,
  maxLength,
  placeholder,
  className,
  autoFocus,
  label,
}: {
  value: string
  onChange: (v: string) => void
  maxLength?: number
  placeholder?: string
  className?: string
  autoFocus?: boolean
  label?: string
}) {
  return (
    <input
      dir="ltr"
      inputMode="numeric"
      autoFocus={autoFocus}
      onFocus={(e) => e.currentTarget.select()}
      aria-label={label}
      maxLength={maxLength}
      value={value}
      onChange={(e) => onChange(onlyDigits(e.target.value))}
      placeholder={placeholder}
      className={cn(
        "bg-transparent text-center font-mono tabular-nums outline-none placeholder:text-current placeholder:opacity-40",
        className,
      )}
    />
  )
}

function PlateSelect({
  value,
  onChange,
  className,
  allowEmpty = false,
  autoFocus,
}: {
  value: string
  onChange: (v: string) => void
  className?: string
  allowEmpty?: boolean
  autoFocus?: boolean
}) {
  return (
    <select
      dir="rtl"
      autoFocus={autoFocus}
      aria-label="حرف پلاک"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "bg-transparent font-sans text-center outline-none cursor-pointer appearance-none [&>option]:bg-white [&>option]:text-black",
        className,
      )}
    >
      {allowEmpty && <option value="">—</option>}
      {PLATE_LETTERS.map((l) => (
        <option key={l} value={l}>{l}</option>
      ))}
    </select>
  )
}

/**
 * رنگ پلاک از روی حرف (مطابق پلاک‌های واقعی ایران):
 * شخصی سفید، تاکسی/عمومی/کشاورزی زرد، دولتی قرمز، انتظامی سبز، ارتش خاکی،
 * وزارت دفاع/ستاد آبی روشن، سیاسی/کنسولی آبی.
 */
function plateScheme(letter: string): { bg: string; fg: string; border: string } {
  if (["ت", "ع", "ک"].includes(letter)) return { bg: "#f4d000", fg: "#111", border: "rgba(0,0,0,.55)" }
  if (letter === "الف") return { bg: "#c8102e", fg: "#fff", border: "rgba(0,0,0,.45)" }
  if (["پ", "ث"].includes(letter)) return { bg: "#0f5132", fg: "#fff", border: "rgba(0,0,0,.45)" }
  if (letter === "ش") return { bg: "#c8b48a", fg: "#111", border: "rgba(0,0,0,.45)" }
  if (["ز", "ف"].includes(letter)) return { bg: "#5aa0d8", fg: "#fff", border: "rgba(0,0,0,.45)" }
  if (["D", "S"].includes(letter)) return { bg: "#1f4e9e", fg: "#fff", border: "rgba(0,0,0,.45)" }
  return { bg: "#f7f7f3", fg: "#111", border: "rgba(0,0,0,.6)" }
}

export function LicensePlate({
  plate,
  size = "md",
  className,
  editable = false,
  onPlateChange,
  allowEmptyLetter = false,
  highlight,
  autoFocusField,
}: {
  plate: Plate
  size?: keyof typeof sizeMap
  className?: string
  editable?: boolean
  onPlateChange?: (plate: Plate) => void
  allowEmptyLetter?: boolean
  /** بخش‌هایی که با اطمینان کم خوانده شده‌اند (زرد نمایش داده می‌شوند) */
  highlight?: Partial<Record<keyof Plate, boolean>>
  /** در حالت ویرایش، این بخش خودکار فوکوس می‌گیرد */
  autoFocusField?: keyof Plate
}) {
  const s = sizeMap[size]
  const scheme = plateScheme(plate.letter)
  // بخش نامطمئن: زمینه‌ی زرد با متن تیره تا روی هر رنگ پلاکی دیده شود
  const hl = (k: keyof Plate) =>
    highlight?.[k] ? "rounded-md bg-amber-300 text-black ring-2 ring-amber-500 ring-offset-1" : ""

  const set = (key: keyof Plate, value: string) => {
    if (onPlateChange) {
      onPlateChange({ ...plate, [key]: value })
    }
  }

  return (
    <div
      dir="ltr"
      className={cn(
        "inline-flex items-stretch overflow-hidden rounded-md border-2 font-bold shadow-sm",
        s.wrap,
        className,
      )}
      style={{ backgroundColor: scheme.bg, color: scheme.fg, borderColor: scheme.border }}
      aria-label={`پلاک ${plate.twoDigits} ${plate.letter} ${plate.threeDigits} ایران ${plate.region}`}
    >
      {/* بخش آبی پرچم ایران */}
      <div
        className={cn(
          "flex flex-col items-center justify-center bg-[#1a3a8f] text-white",
          s.ir,
        )}
      >
        <span className="leading-none">I.R.</span>
        <span className="leading-none">IRAN</span>
        <span className="mt-0.5 h-1.5 w-full bg-gradient-to-b from-[#19a463] via-white to-[#e4002b]" />
      </div>
      {/* اعداد و حرف */}
      <div className={cn("flex items-center font-mono tabular-nums", s.gap)}>
        {editable ? (
          <>
            <PlateInput value={plate.twoDigits} onChange={(v) => set("twoDigits", v)} maxLength={2} placeholder="۱۲" className={cn(s.input, hl("twoDigits"))} autoFocus={autoFocusField === "twoDigits"} label="دو رقم اول پلاک" />
            <PlateSelect value={plate.letter} onChange={(v) => set("letter", v)} className={cn(s.select, hl("letter"))} allowEmpty={allowEmptyLetter} autoFocus={autoFocusField === "letter"} />
            <PlateInput value={plate.threeDigits} onChange={(v) => set("threeDigits", v)} maxLength={3} placeholder="۳۴۵" className={cn(s.input, hl("threeDigits"))} autoFocus={autoFocusField === "threeDigits"} label="سه رقم پلاک" />
          </>
        ) : (
          <>
            <span className={cn("px-0.5", hl("twoDigits"))}>{toFa(plate.twoDigits) || "—"}</span>
            <span className={cn("px-0.5 font-sans", hl("letter"))}>{plate.letter || "؟"}</span>
            <span className={cn("px-0.5", hl("threeDigits"))}>{toFa(plate.threeDigits) || "—"}</span>
          </>
        )}
      </div>
      {/* کد شهر */}
      <div className={cn("flex flex-col items-center justify-center border-r-2 font-mono", s.gap)} style={{ borderColor: scheme.border }}>
        <span className="leading-none text-[0.5em] font-sans font-normal">ایران</span>
        {editable ? (
          <PlateInput value={plate.region} onChange={(v) => set("region", v)} maxLength={2} placeholder="۱۱" className={cn(s.input, hl("region"))} autoFocus={autoFocusField === "region"} label="کد شهر" />
        ) : (
          <span className={cn("leading-none px-0.5", hl("region"))}>{toFa(plate.region) || "—"}</span>
        )}
      </div>
    </div>
  )
}
