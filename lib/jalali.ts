// توجه: توابع دست‌ساز jalaliToIso / isoToJalali حذف شدند چون سال اشتباه برمی‌گرداندند.
// برای تبدیل از react-date-object استفاده کنید (jalaliMonthRangeIso را ببینید).

export function formatJalaliDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function toFaDigits(input: number): string {
  const fa = "۰۱۲۳۴۵۶۷۸۹"
  return String(input).replace(/[0-9]/g, (d) => fa[parseInt(d)])
}

// ─── ابزار ماه شمسی (برای بخش حسابداری) ──────────────────────────────────
// محاسبه‌ی بازه‌ی میلادی با react-date-object انجام می‌شود (همان کتابخانه‌ی
// تقویمِ date-picker پروژه) تا تبدیل شمسی↔میلادی دقیق و قابل‌اعتماد باشد.

import DateObject from "react-date-object"
import persian from "react-date-object/calendars/persian"
import gregorian from "react-date-object/calendars/gregorian"

export const JALALI_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
]

/** سال و ماه شمسی جاری */
export function currentJalaliYearMonth(): { jy: number; jm: number } {
  const d = new DateObject({ calendar: persian })
  return { jy: d.year, jm: d.month.number }
}

function toIso(d: DateObject): string {
  const g = d.convert(gregorian)
  const y = g.year
  const m = String(g.month.number).padStart(2, "0")
  const day = String(g.day).padStart(2, "0")
  return `${y}-${m}-${day}`
}

/**
 * بازه‌ی میلادی (ISO) متناظر با یک ماه شمسی — روز اول و آخر ماه.
 * خروجی برای ارسال به بک‌اند به‌عنوان date_from / date_to.
 */
export function jalaliMonthRangeIso(
  jy: number,
  jm: number
): { from: string; to: string } {
  const start = new DateObject({ calendar: persian, year: jy, month: jm, day: 1 })
  const end = new DateObject({
    calendar: persian,
    year: jy,
    month: jm,
    day: start.month.length,
  })
  return { from: toIso(start), to: toIso(end) }
}

/** برچسب فارسی «تیر ۱۴۰۳» */
export function jalaliMonthLabel(jy: number, jm: number): string {
  return `${JALALI_MONTHS[jm - 1]} ${toFaDigits(jy)}`
}

/**
 * تاریخ متنی (شمسی مثل «۱۴۰۲/۰۵/۱۲» یا «1402-5-12»، یا میلادی «2023-08-03») → ISO میلادی.
 * سال ≥ ۱۷۰۰ میلادی فرض می‌شود، کمتر شمسی. نامعتبر → null.
 */
export function parseDateToIso(input: string): string | null {
  const s = input
    .trim()
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  const m = s.match(/^(\d{2,4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/)
  if (!m) return null
  let y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null
  if (y >= 1700) {
    const dt = new Date(y, mo - 1, d)
    if (dt.getMonth() !== mo - 1) return null
    return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`
  }
  if (y < 100) y += y < 50 ? 1400 : 1300 // «02/05/12» → ۱۴۰۲ ، «98/1/1» → ۱۳۹۸
  const len = new DateObject({ calendar: persian, year: y, month: mo, day: 1 }).month.length
  if (d > len) return null
  return toIso(new DateObject({ calendar: persian, year: y, month: mo, day: d }))
}
