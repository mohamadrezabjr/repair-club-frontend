const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"]

export function toFa(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)])
}

/** ارقام فارسی (۰-۹) و عربی (٠-٩) را به ارقام لاتین تبدیل می‌کند. */
export function toEn(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
}

/**
 * یکسان‌سازی متن فارسی برای جستجو: «ي/ى» عربی ← «ی»، «ك» ← «ک»، «ة» ← «ه»، «أ/إ» ← «ا»،
 * حذف اعراب و کشیده، نیم‌فاصله و فاصله‌های پیاپی ← یک فاصله، ارقام فارسی/عربی ← لاتین، حروف کوچک.
 * بعضی صفحه‌کلیدها (عربیِ ویندوز، بعضی گوشی‌ها) «ي» و «ك» عربی تایپ می‌کنند که شبیه فارسی است
 * ولی نویسه‌ی دیگری است؛ بدون این، جستجوی «فیلتر» با «ي» هیچ نتیجه‌ای نمی‌داد.
 */
export function normalizeFa(input: string | null | undefined): string {
  return toEn(input ?? "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ه")
    .replace(/[أإ]/g, "ا")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "") // اعراب و کشیده
    .replace(/[\u200C\u200D\u200E\u200F\u00A0]/g, " ") // نیم‌فاصله و نویسه‌های نامرئی
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
}

/** آیا یکی از فیلدها شامل عبارت جستجو هست؟ (با یکسان‌سازی فارسی؛ هر کلمه جدا، به هر ترتیبی) */
export function matchesSearch(query: string, ...fields: (string | null | undefined)[]): boolean {
  const words = normalizeFa(query).split(" ").filter(Boolean)
  if (!words.length) return true
  const hay = normalizeFa(fields.filter(Boolean).join(" "))
  return words.every((w) => hay.includes(w))
}

/** فقط ارقام لاتین را نگه می‌دارد (ارقام فارسی/عربی اول تبدیل می‌شوند). */
export function onlyDigits(input: string): string {
  return toEn(input).replace(/\D/g, "")
}

/**
 * تاریخ «محلی» به‌صورت YYYY-MM-DD.
 * از toISOString() استفاده نکنید: آن تاریخ UTC است و بین ۰۰:۰۰ تا ۰۳:۳۰
 * به وقت تهران، روز قبل را برمی‌گرداند.
 */
export function localIsoDate(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

/** نام کامل مدل خودرو بدون «null» */
export function carModelLabel(
  m: { make?: string | null; model?: string | null; model_year?: number | null } | null | undefined,
): string {
  if (!m) return "—"
  return [m.make, m.model, m.model_year].filter(Boolean).join(" ") || "—"
}

type PlateFields = {
  plate_first?: number | string | null
  plate_letter?: string | null
  plate_second?: number | string | null
  plate_region?: number | string | null
}

/** «۱۲ ب ۳۴۵ - ۶۷»؛ خودروی سوابق قبلی که پلاکش معلوم نیست ← «بدون پلاک» */
export function plateText(c: PlateFields | null | undefined): string {
  if (!c) return ""
  if (c.plate_first == null || c.plate_second == null || c.plate_region == null || !c.plate_letter) return "بدون پلاک"
  const pad = (v: number | string, n: number) => toFa(String(v).padStart(n, "0"))
  return `${pad(c.plate_first, 2)} ${c.plate_letter} ${pad(c.plate_second, 3)} - ${pad(c.plate_region, 2)}`
}

export function formatToman(value: number): string {
  const safeValue = value ?? 0;
  return toFa(safeValue.toLocaleString("en-US")) + " تومان"
}

export function timeAgo(ts: number): string {
  const diff = Date.now() - ts
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return "همین الان"
  if (minutes < 60) return `${toFa(minutes)} دقیقه پیش`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${toFa(hours)} ساعت پیش`
  const days = Math.floor(hours / 24)
  return `${toFa(days)} روز پیش`
}

// ---- برچسب‌های فارسی وضعیت‌ها ----
import type { VisitStatus, ServiceOrderStatus, TransmissionType } from "./types"

export const VISIT_STATUS_LABEL: Record<VisitStatus, string> = {
  queued: "در نوبت",
  repairing: "در حال تعمیر",
  ready: "آماده تحویل",
  delivered: "تحویل داده شده",
  cancelled: "لغو شده",
}

export const SERVICE_ORDER_STATUS_LABEL: Record<ServiceOrderStatus, string> = {
  pending: "در انتظار",
  "in-progress": "در حال انجام",
  done: "انجام شد",
}

export const TRANSMISSION_TYPE_LABEL: Record<TransmissionType, string> = {
  man: "دنده‌ای",
  auto: "اتوماتیک",
}

// ---- برچسب‌های بخش حسابداری ----
import type {
  ChequeDirection,
  ChequeStatus,
  PaymentMethod,
  TransactionKind,
} from "./types"

export const TRANSACTION_KIND_LABEL: Record<TransactionKind, string> = {
  income: "درآمد",
  expense: "هزینه",
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "نقدی",
  card: "کارت",
  transfer: "انتقال بانکی",
  cheque: "چک",
}

export const CHEQUE_DIRECTION_LABEL: Record<ChequeDirection, string> = {
  received: "دریافتی",
  issued: "پرداختی",
}

export const CHEQUE_STATUS_LABEL: Record<ChequeStatus, string> = {
  pending: "در جریان",
  cleared: "پاس شده",
  bounced: "برگشت خورده",
  cancelled: "باطل شده",
}

/**
 * مبلغ به «خوانا»: ۱۲۵۰۰۰۰ ← «۱ میلیون و ۲۵۰ هزار تومان»، ۳۰۰۰۰۰۰۰۰ ← «۳۰۰ میلیون تومان».
 * زیر ورودی‌های مبلغ نشان داده می‌شود تا صفرِ کم یا زیاد سریع دیده شود.
 */
export function tomanWords(value: number | null | undefined): string {
  const v = Math.floor(Math.abs(Number(value) || 0))
  if (!v) return ""
  const units: [number, string][] = [[1e12, "هزار میلیارد"], [1e9, "میلیارد"], [1e6, "میلیون"], [1e3, "هزار"]]
  let rest = v
  const parts: string[] = []
  for (const [u, name] of units) {
    const q = Math.floor(rest / u)
    if (q) { parts.push(`${toFa(q)} ${name}`); rest -= q * u }
  }
  if (rest) parts.push(toFa(rest))
  return (Number(value) < 0 ? "منفی " : "") + parts.join(" و ") + " تومان"
}

/** مبلغ فشرده به میلیون/هزار تومان — برای کارت‌های خلاصه */
export function formatTomanShort(value: number): string {
  const v = value ?? 0
  if (Math.abs(v) >= 1_000_000) {
    return toFa((v / 1_000_000).toFixed(1).replace(/\.0$/, "")) + " م.ت"
  }
  if (Math.abs(v) >= 1_000) {
    return toFa(Math.round(v / 1_000).toString()) + " هزار ت"
  }
  return toFa(v.toString()) + " ت"
}

/** «۴۵ دقیقه»، «۲ ساعت و ۱۵ دقیقه»، «۳ روز و ۴ ساعت» */
export function formatMinutes(min: number | null | undefined): string {
  if (min == null) return "—"
  const m = Math.max(0, Math.round(min))
  if (m < 60) return `${toFa(m)} دقیقه`
  const h = Math.floor(m / 60)
  const rm = m % 60
  if (h < 24) return rm ? `${toFa(h)} ساعت و ${toFa(rm)} دقیقه` : `${toFa(h)} ساعت`
  const d = Math.floor(h / 24)
  const rh = h % 24
  return rh ? `${toFa(d)} روز و ${toFa(rh)} ساعت` : `${toFa(d)} روز`
}
