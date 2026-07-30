import type { Plate } from "./types"
import { PLATE_LETTERS } from "./types"

/**
 * تشخیص پلاک ایرانی از دوربین.
 *
 * راهبرد (مخصوص پلاک ایرانی):
 *  1) بریدن نوار افقیِ وسطِ تصویر (منطبق با کادر راهنما) — نه مرکزِ مربعی.
 *  2) بزرگ‌نمایی تا ~۱۱۰۰px تا ارتفاع کاراکترها برای OCR کافی شود.
 *  3) خاکستری‌سازی + کشش کنتراست + باینری‌سازی Otsu (ورودی تمیز سیاه‌روی‌سفید).
 *  4) دو پاس جداگانه با Tesseract:
 *       - پاس «فقط ارقام» با whitelist → استخراج مطمئنِ ۷ رقم پلاک.
 *       - پاس کامل (فارسی) → تشخیص حرف پلاک.
 *  5) پارس مبتنی بر دنباله‌ی ارقام؛ اگر حرف نامطمئن بود، ارقام برگردانده می‌شود
 *     تا کاربر فقط حرف را انتخاب کند (موفقیت جزئی).
 */

// ─── ابزار ارقام ─────────────────────────────────────────────────────────────

const digitMap: Record<string, string> = {
  "0": "۰", "1": "۱", "2": "۲", "3": "۳", "4": "۴",
  "5": "۵", "6": "۶", "7": "۷", "8": "۸", "9": "۹",
}

const faDigitMap: Record<string, string> = {
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
}

function normalizeDigit(ch: string): string {
  return faDigitMap[ch] ?? ch
}

/** استخراج فقط ارقام (فارسی/عربی/لاتین → لاتین) به همان ترتیب متن */
function extractDigits(text: string): string {
  return text
    .split("")
    .map(normalizeDigit)
    .filter((c) => /[0-9]/.test(c))
    .join("")
}

// ─── تشخیص حرف پلاک ──────────────────────────────────────────────────────────

/** برخی خطاهای رایجِ OCR که حرف پلاک را با کاراکتر دیگری جابه‌جا می‌کند */
const letterConfusion: Record<string, string> = {
  "أ": "الف", "إ": "الف", "ا": "الف", "آ": "الف",
  "ك": "ک", "ي": "ی", "ئ": "ی", "ى": "ی",
  "ة": "ه", "ۀ": "ه",
  "ڤ": "و", "ؤ": "و",
}

/** پیدا کردن حرف پلاک داخل متن OCR */
function detectPlateLetter(text: string): string | null {
  // واژه‌های ناحیه/پرچم را حذف کن؛ «ایران»/«IRAN» شامل حروف ن،ا،ی است که
  // با حروف پلاک اشتباه گرفته می‌شوند و باید قبل از تشخیص حذف شوند.
  const cleaned = text.replace(/ایران|iran|جمهوری|اسلامی|i\.?r\.?/gi, " ")

  // ۱) حروف مجاز پلاک را مستقیم بگرد (طولانی‌ترین اول: «معلولین»، «الف»)
  const sorted = [...PLATE_LETTERS].sort((a, b) => b.length - a.length)
  for (const letter of sorted) {
    if (cleaned.includes(letter)) return letter
  }
  // ۲) جایگزین‌های رایجِ اشتباهِ OCR
  for (const [variant, letter] of Object.entries(letterConfusion)) {
    if (cleaned.includes(variant) && PLATE_LETTERS.includes(letter)) return letter
  }
  return null
}

// ─── پیش‌پردازش تصویر (باینری‌سازی Otsu) ────────────────────────────────────

/** آستانه‌ی بهینه‌ی Otsu از روی هیستوگرام خاکستری */
function otsuThreshold(hist: number[], total: number): number {
  let sumAll = 0
  for (let i = 0; i < 256; i++) sumAll += i * hist[i]
  let sumB = 0
  let wB = 0
  let maxVar = -1
  let threshold = 127
  for (let t = 0; t < 256; t++) {
    wB += hist[t]
    if (wB === 0) continue
    const wF = total - wB
    if (wF === 0) break
    sumB += t * hist[t]
    const mB = sumB / wB
    const mF = (sumAll - sumB) / wF
    const between = wB * wF * (mB - mF) * (mB - mF)
    if (between > maxVar) {
      maxVar = between
      threshold = t
    }
  }
  return threshold
}

/**
 * خاکستری‌سازی → کشش کنتراست (صدک ۲ تا ۹۸) → باینری‌سازی Otsu،
 * با تشخیصِ خودکارِ معکوس بودن (متن روشن روی زمینه‌ی تیره) تا خروجی همیشه
 * «متن تیره روی زمینه‌ی روشن» باشد که Tesseract بهترین نتیجه را می‌دهد.
 */
function preprocessToBinary(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
) {
  const imageData = ctx.getImageData(0, 0, width, height)
  const data = imageData.data
  const n = width * height
  const gray = new Uint8ClampedArray(n)

  const hist = new Array(256).fill(0)
  for (let i = 0; i < n; i++) {
    const idx = i * 4
    const g = Math.round(
      0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2],
    )
    gray[i] = g
    hist[g]++
  }

  // کشش کنتراست بر اساس صدک ۲ و ۹۸ (مقاوم به نقاط پرت)
  const lowCount = n * 0.02
  const highCount = n * 0.98
  let acc = 0
  let pLow = 0
  let pHigh = 255
  for (let v = 0; v < 256; v++) {
    acc += hist[v]
    if (acc >= lowCount) { pLow = v; break }
  }
  acc = 0
  for (let v = 0; v < 256; v++) {
    acc += hist[v]
    if (acc >= highCount) { pHigh = v; break }
  }
  const range = Math.max(1, pHigh - pLow)

  const stretched = new Uint8ClampedArray(n)
  const hist2 = new Array(256).fill(0)
  for (let i = 0; i < n; i++) {
    const v = Math.min(255, Math.max(0, Math.round(((gray[i] - pLow) / range) * 255)))
    stretched[i] = v
    hist2[v]++
  }

  // آستانه‌ی Otsu
  const th = otsuThreshold(hist2, n)

  // تعداد پیکسل‌های تیره‌تر از آستانه
  let darkCount = 0
  for (let i = 0; i < n; i++) if (stretched[i] < th) darkCount++
  // اگر تیره‌ها اکثریت باشند یعنی متن روشن روی زمینه‌ی تیره → معکوس کن
  const invert = darkCount > n / 2

  for (let i = 0; i < n; i++) {
    let bin = stretched[i] < th ? 0 : 255
    if (invert) bin = 255 - bin
    const idx = i * 4
    data[idx] = bin
    data[idx + 1] = bin
    data[idx + 2] = bin
    data[idx + 3] = 255
  }

  ctx.putImageData(imageData, 0, 0)
}

// ─── پارس متن OCR ────────────────────────────────────────────────────────────

export interface PlateParseResult {
  plate: Plate
  success: boolean
  /** آیا حرف پلاک با اطمینان خوانده شد؟ اگر false کاربر باید حرف را انتخاب کند */
  letterDetected: boolean
  message: string
}

function parsePlate(digitText: string, fullText: string): PlateParseResult {
  // ارقام را از پاسِ «فقط ارقام» می‌گیریم؛ اگر خالی بود از متن کامل
  const digits = extractDigits(digitText) || extractDigits(fullText)
  const letter = detectPlateLetter(fullText)

  let twoDigits = ""
  let threeDigits = ""
  let region = ""

  // پلاک شخصی ایران: ۲ رقم + حرف + ۳ رقم + ۲ رقمِ کد شهر = ۷ رقم
  if (digits.length >= 7) {
    twoDigits = digits.slice(0, 2)
    threeDigits = digits.slice(2, 5)
    region = digits.slice(5, 7)
  } else if (digits.length >= 5) {
    twoDigits = digits.slice(0, 2)
    threeDigits = digits.slice(2, 5)
  } else if (digits.length === 4) {
    twoDigits = digits.slice(0, 2)
    threeDigits = digits.slice(2)
  }

  // کد شهر را از خطی که کنارش «ایران/iran» هست هم امتحان کن
  if (!region) {
    const lines = fullText.split(/\n/)
    for (const line of lines) {
      if (/ایران|iran/i.test(line)) {
        const rd = extractDigits(line)
        if (rd.length >= 2) { region = rd.slice(0, 2); break }
      }
    }
  }

  const plate: Plate = { twoDigits, letter: letter ?? "", threeDigits, region }

  // اعتبارسنجی: هستهٔ پلاک ۲ رقم + ۳ رقم لازم است؛ حرف و کد شهر اختیاری‌اند
  const twoOk = /^\d{2}$/.test(twoDigits) && parseInt(twoDigits) >= 10
  const threeOk = /^\d{3}$/.test(threeDigits) && parseInt(threeDigits) >= 100
  if (region && !/^\d{2}$/.test(region)) region = ""

  if (!twoOk || !threeOk) {
    return {
      plate,
      success: false,
      letterDetected: !!letter,
      message: "نتوانستیم ارقام پلاک را کامل تشخیص دهیم. نور و زاویه را بهتر کنید یا دستی وارد کنید.",
    }
  }

  if (!letter) {
    return {
      plate,
      success: true,
      letterDetected: false,
      message: "ارقام خوانده شد؛ لطفاً حرف پلاک را انتخاب کنید.",
    }
  }

  return { plate, success: true, letterDetected: true, message: "" }
}

// ─── OCR اصلی ────────────────────────────────────────────────────────────────

export async function ocrLicensePlate(
  video: HTMLVideoElement,
): Promise<PlateParseResult> {
  const { createWorker, PSM } = await import("tesseract.js")

  const vw = video.videoWidth
  const vh = video.videoHeight

  // بریدن نوار افقیِ وسط (منطبق با کادر راهنمای دوربین):
  // تقریباً تمام عرض، و ~۵۰٪ ارتفاعِ مرکزی — تا ارقام و کد شهر بریده نشوند.
  const cropW = Math.floor(vw * 0.96)
  const cropH = Math.floor(vh * 0.5)
  const cropX = Math.floor((vw - cropW) / 2)
  const cropY = Math.floor((vh - cropH) / 2)

  // بزرگ‌نمایی تا عرض هدف ~۱۱۰۰px برای وضوح بهترِ کاراکترها
  const targetW = 1100
  const targetH = Math.max(1, Math.floor((cropH / cropW) * targetW))

  const canvas = document.createElement("canvas")
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(video, cropX, cropY, cropW, cropH, 0, 0, targetW, targetH)

  preprocessToBinary(ctx, targetW, targetH)

  const worker = await createWorker("fas+eng", undefined, {
    logger: (m) => {
      if (m.status === "recognizing text") {
        console.log(`[OCR] ${Math.round((m.progress ?? 0) * 100)}%`)
      }
    },
  })

  try {
    // پاس ۱: فقط ارقام (فارسی و لاتین) — یک خط
    await worker.setParameters({
      tessedit_char_whitelist: "0123456789۰۱۲۳۴۵۶۷۸۹",
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
    })
    const digitPass = await worker.recognize(canvas)
    const digitText = digitPass.data.text

    // پاس ۲: متن کامل (برای حرف پلاک) — بدون whitelist، بلوک یکپارچه
    await worker.setParameters({
      tessedit_char_whitelist: "",
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    })
    const fullPass = await worker.recognize(canvas)
    const fullText = fullPass.data.text

    console.log("[OCR] digit pass:", JSON.stringify(digitText))
    console.log("[OCR] full pass:", JSON.stringify(fullText))

    return parsePlate(digitText, fullText)
  } finally {
    await worker.terminate()
  }
}

/** گرفتن یک فریم از دوربین به‌صورت dataURL (برای نمایش پیش‌نمایش) */
export function captureFrame(video: HTMLVideoElement): string {
  const canvas = document.createElement("canvas")
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  const ctx = canvas.getContext("2d")!
  ctx.drawImage(video, 0, 0)
  return canvas.toDataURL("image/jpeg", 0.85)
}
