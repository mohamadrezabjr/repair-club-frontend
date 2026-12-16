/**
 * تبدیل ردیف‌های اکسل/CSV «سوابق قبلی» به قرارداد garage/visits/import/.
 * قالب ستون‌ها انعطاف دارد تا دفترهای قدیمی با کمترین ویرایش وارد شوند.
 */
import { mapByHeader } from "@/lib/csv"
import { normalizeFa, toEn } from "@/lib/format"
import { parseDateToIso } from "@/lib/jalali"
import type { VisitImportRow } from "@/lib/types"

export const HISTORY_COLUMNS = {
  date: ["تاریخ", "تاریخ مراجعه", "date"],
  plate: ["پلاک", "plate"],
  plate_first: ["دو رقم پلاک", "plate_first"],
  plate_letter: ["حرف پلاک", "plate_letter"],
  plate_second: ["سه رقم پلاک", "plate_second"],
  plate_region: ["کد شهر", "ایران", "plate_region"],
  phone: ["موبایل", "موبایل مالک", "تلفن", "شماره", "phone"],
  owner: ["نام مالک", "مالک", "نام مشتری", "مشتری", "owner"],
  car_model: ["خودرو", "مدل", "مدل خودرو", "car_model"],
  year: ["سال ساخت", "مدل سال", "year"],
  mileage: ["کیلومتر", "کارکرد", "mileage"],
  next_mileage: ["کیلومتر بعدی", "سرویس بعدی", "next_mileage"],
  services: ["سرویس‌ها", "سرویس ها", "خدمات", "اجرت", "services"],
  parts: ["قطعات", "قطعه", "اقلام", "parts"],
  total: ["مبلغ کل", "جمع", "مبلغ", "total"],
  discount: ["تخفیف", "discount"],
  paid: ["پرداختی", "مبلغ پرداختی", "دریافتی", "paid"],
  method: ["روش پرداخت", "نوع پرداخت", "method"],
  description: ["توضیحات", "شرح", "description"],
}
export type HistoryKey = keyof typeof HISTORY_COLUMNS

export const HISTORY_TEMPLATE_HEADER = [
  "تاریخ", "پلاک", "موبایل مالک", "نام مالک", "خودرو", "سال ساخت", "کیلومتر",
  "سرویس‌ها", "قطعات", "مبلغ کل", "تخفیف", "پرداختی", "روش پرداخت", "توضیحات",
]
export const HISTORY_TEMPLATE_ROWS = [
  ["1402/08/15", "12 ب 345 67", "09121234567", "علی رضایی", "پژو 206", "1395", "120000",
    "تعویض روغن:150000 + بالانس:200000", "روغن موتور×4:250000 + فیلتر روغن:120000", "", "", "", "نقد", ""],
  ["1402/09/02", "45 ج 678 11", "", "", "پراید", "", "", "", "", "1800000", "", "1000000", "کارت", "فقط مبلغ کل در دفتر بود"],
]

/** «۱۲ ب ۳۴۵ - ۶۷»، «12ب34567»، «12 الف 345 ایران 67» → اجزای پلاک */
export function parsePlateText(input: string) {
  const s = toEn(input).replace(/ایران|iran/gi, " ").replace(/ي/g, "ی").replace(/ك/g, "ک")
  const m = s.match(/(\d{2})\s*[-_]?\s*(الف|معلولین|[آ-یD-Sd-s])\s*[-_]?\s*(\d{3})\s*[-_|/]?\s*(\d{2})/)
  if (!m) return null
  let letter = m[2]
  if (letter === "آ" || letter === "ا") letter = "الف"
  if (/^[a-z]$/i.test(letter)) letter = letter.toUpperCase()
  return { plate_first: m[1], plate_letter: letter, plate_second: m[3], plate_region: m[4] }
}

function money(s: string): string | null {
  const v = toEn(s).replace(/[,٬\s]|تومان|ت$/g, "")
  return v === "" ? null : v
}

const SPLIT = /\s*(?:\+|\||؛|;|\n)\s*/

/** «تعویض روغن:150000 + بالانس:200000» → سرویس‌ها؛ عدد تنها → «سرویس» */
export function parseServices(text: string): { title: string; price: string }[] {
  if (!text.trim()) return []
  return text.split(SPLIT).filter(Boolean).map((item) => {
    const m = item.match(/^(.*?)[\s:=]+([\d۰-۹,٬]+)\s*(?:تومان)?$/)
    if (m) return { title: m[1].trim() || "سرویس", price: money(m[2]) ?? "" }
    if (/^[\d۰-۹,٬]+$/.test(item.trim())) return { title: "سرویس", price: money(item) ?? "" }
    return { title: item.trim(), price: "" }
  })
}

/** «روغن موتور×4:250000» (قیمت واحد) → قطعات */
export function parseParts(text: string): { title: string; quantity: string; unit_price: string }[] {
  if (!text.trim()) return []
  return text.split(SPLIT).filter(Boolean).map((item) => {
    let title = item
    let price = ""
    const pm = item.match(/^(.*?)[\s:=]+([\d۰-۹,٬]+)\s*(?:تومان)?$/)
    if (pm) {
      title = pm[1]
      price = money(pm[2]) ?? ""
    }
    let quantity = "1"
    const qm = title.match(/^(.*?)\s*[×xX*]\s*([\d۰-۹]+)\s*(?:عدد)?$/)
    if (qm) {
      title = qm[1]
      quantity = toEn(qm[2])
    }
    return { title: title.trim(), quantity, unit_price: price }
  })
}

export function parseMethod(text: string): "cash" | "card" | "transfer" | undefined {
  const t = text.trim().toLowerCase()
  if (!t) return undefined
  if (/کارت به کارت|انتقال|حواله|واریز|transfer|پایا|ساتنا/.test(t)) return "transfer"
  if (/کارت|پوز|card|pos/.test(t)) return "card"
  return "cash"
}

/** متنِ خانه‌ی پلاک که یعنی «نمی‌دانیم» (یکسان‌سازی‌شده با normalizeFa) */
const NO_PLATE_WORDS = new Set(["", "نامشخص", "نامعلوم", "ندارد", "بدون پلاک", "?", "؟", "-", "—", "_"])
/** عنوان ردیف وقتی فقط مبلغ کل سرویس/اجرت معلوم است (همان فرم تکی) */
export const LUMP_TITLE = "سرویس و اجرت (بدون ریز)"

export interface ParsedHistoryRow {
  row: VisitImportRow
  /** خطاهایی که قبل از ارسال به سرور پیدا شد */
  localErrors: string[]
  display: { date: string; plate: string; owner: string }
}

export function recordsToRows(rows: string[][]): { parsed: ParsedHistoryRow[]; missing: HistoryKey[] } {
  const { records, missing } = mapByHeader(rows, HISTORY_COLUMNS)
  const parsed = records.map((r) => {
    const localErrors: string[] = []
    const iso = parseDateToIso(r.date)
    if (!iso) localErrors.push(r.date ? `تاریخ «${r.date}» قابل خواندن نیست (مثال: ۱۴۰۲/۰۸/۱۵).` : "تاریخ خالی است.")

    // پلاک خالی (یا «نامشخص»، «؟»، «-») ← سابقه‌ی «بدون پلاک» که بعداً پلاکش ثبت می‌شود
    const plateUnknown = !r.plate_first?.trim() && NO_PLATE_WORDS.has(normalizeFa(r.plate ?? ""))
    let plate = !plateUnknown && r.plate ? parsePlateText(r.plate) : null
    if (!plate && r.plate_first) {
      plate = { plate_first: toEn(r.plate_first), plate_letter: r.plate_letter, plate_second: toEn(r.plate_second), plate_region: toEn(r.plate_region) }
    }
    if (!plate && !plateUnknown) localErrors.push(`پلاک «${r.plate}» قابل خواندن نیست (مثال: 12 ب 345 67؛ اگر نمی‌دانید خالی بگذارید).`)

    const [first, ...rest] = r.owner.trim().split(/\s+/)
    let services = parseServices(r.services)
    const parts = parseParts(r.parts)
    // دفترهایی که فقط «مبلغ کل» دارند
    if (!services.length && !parts.length && money(r.total)) {
      services = [{ title: r.description.trim().slice(0, 100) || LUMP_TITLE, price: money(r.total)! }]
    }

    const row: VisitImportRow = {
      date: iso ?? "",
      plate_first: plate?.plate_first ?? "",
      plate_letter: plate?.plate_letter ?? "",
      plate_second: plate?.plate_second ?? "",
      plate_region: plate?.plate_region ?? "",
      plate_unknown: plateUnknown,
      owner_phone: toEn(r.phone),
      owner_first_name: first ?? "",
      owner_last_name: rest.join(" "),
      car_model: r.car_model,
      manufacturing_year: toEn(r.year) || null,
      mileage: money(r.mileage),
      next_mileage: money(r.next_mileage),
      services,
      parts,
      discount: money(r.discount),
      paid_amount: money(r.paid),
      payment_method: parseMethod(r.method),
      description: r.description,
    }
    return {
      row,
      localErrors,
      display: {
        date: r.date,
        plate: plateUnknown ? "بدون پلاک" : plate ? `${plate.plate_first} ${plate.plate_letter} ${plate.plate_second} - ${plate.plate_region}` : r.plate,
        owner: r.owner || r.phone,
      },
    }
  })
  return { parsed, missing }
}
