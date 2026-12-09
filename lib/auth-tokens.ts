/**
 * نگهداری توکن‌های ورود در کوکی.
 *
 * کوکی‌ها قبلاً تاریخ انقضا نداشتند و با بستن مرورگر (یا بستن مرورگر گوشی) پاک می‌شدند.
 * حالا با «مرا به خاطر بسپار» تاریخ انقضای هر کوکی همان تاریخ انقضای خود توکن است
 * (از ادعای exp داخل JWT)، پس ورود تا LOGIN_DAYS سرور می‌ماند و با هر تمدید جلوتر می‌رود.
 * بدون «مرا به خاطر بسپار» کوکی‌ها مثل قبل با بستن مرورگر پاک می‌شوند.
 */
import Cookies from "js-cookie"

export const ACCESS_COOKIE = "access_token"
export const REFRESH_COOKIE = "refresh_token"
const REMEMBER_COOKIE = "remember_login"

function expiryOf(jwt: string): Date | undefined {
  try {
    const payload = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")))
    return typeof payload.exp === "number" ? new Date(payload.exp * 1000) : undefined
  } catch {
    return undefined
  }
}

const secure = () => typeof window !== "undefined" && window.location.protocol === "https:"

export function isRemembered() {
  return Cookies.get(REMEMBER_COOKIE) === "1"
}

/** ذخیره‌ی توکن‌ها؛ remember پیش‌فرض: همان انتخاب قبلی کاربر */
export function saveTokens(t: { access: string; refresh?: string }, remember = isRemembered()) {
  const opts = (jwt: string) => ({
    sameSite: "Lax" as const,
    secure: secure(),
    ...(remember ? { expires: expiryOf(jwt) } : {}),
  })
  if (t.refresh) {
    Cookies.set(REFRESH_COOKIE, t.refresh, opts(t.refresh))
    // نشانه‌ی «مرا به خاطر بسپار» هم‌عمر refresh است تا تمدیدهای بعدی هم ماندگار بمانند
    if (remember) Cookies.set(REMEMBER_COOKIE, "1", opts(t.refresh))
    else Cookies.remove(REMEMBER_COOKIE)
  }
  // access کوتاه‌عمر است؛ اگر کوکی‌اش زودتر پاک شد، با refresh بی‌صدا تمدید می‌شود
  Cookies.set(ACCESS_COOKIE, t.access, opts(t.refresh ?? t.access))
}

export function clearTokens() {
  Cookies.remove(ACCESS_COOKIE)
  Cookies.remove(REFRESH_COOKIE)
  Cookies.remove(REMEMBER_COOKIE)
}
