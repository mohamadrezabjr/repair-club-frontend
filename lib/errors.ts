import axios from "axios"

const KNOWN_MESSAGES: Record<string, string> = {
  "Car is in garage.": "این خودرو هم‌اکنون در تعمیرگاه است (ویزیت فعال دارد).",
  "Not enough stock": "موجودی انبار کافی نیست.",
  "Visit not found": "ویزیت پیدا نشد.",
}

function flatten(x: unknown): string[] {
  if (typeof x === "string") return [KNOWN_MESSAGES[x] ?? x]
  if (Array.isArray(x)) return x.flatMap(flatten)
  if (x && typeof x === "object") return Object.values(x).flatMap(flatten)
  return []
}

/**
 * پیام خطای قابل‌نمایش برای کاربر از خطای axios/DRF.
 * به‌جای «Request failed with status code 400» پیام واقعی سرور را برمی‌گرداند.
 */
export function getApiErrorMessage(err: unknown, fallback = "خطایی رخ داد"): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) return "ارتباط با سرور برقرار نشد."
    const status = err.response.status
    if (status >= 500) return "خطای سرور؛ لطفاً دوباره تلاش کنید."
    const msgs = flatten(err.response.data)
    if (msgs.length) return msgs.join(" — ")
    if (status === 403) return "شما دسترسی به این عملیات را ندارید."
    if (status === 404) return "مورد درخواستی پیدا نشد."
  }
  return fallback
}
