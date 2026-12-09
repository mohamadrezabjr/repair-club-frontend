/**
 * تشخیص پلاک ایرانی — کاملاً آفلاین و داخل مرورگر (بدون دانلود مدل/زبان از اینترنت).
 *
 * مراحل:
 *  ۱) مکان‌یابی پلاک با «نوار آبی» سمت چپ (I.R. IRAN): ارتفاع نوار = ارتفاع پلاک و
 *     عرض پلاک ≈ ۴.۷۳ برابر ارتفاع. اگر نوار پیدا نشد، کل ناحیه‌ی کادر راهنما پلاک فرض می‌شود.
 *  ۲) نرمال‌سازی به ارتفاع ثابت + آستانه‌گذاری تطبیقی (Bradley) — مقاوم به سایه و نور ناهمگون.
 *  ۳) قطعه‌بندی با مؤلفه‌های همبند و ساختار ثابت پلاک: ۲ رقم، حرف، ۳ رقم، ۲ رقم کد شهر.
 *  ۴) تشخیص هر کاراکتر با تطبیق الگو (NCC) روی الگوهایی که از فونت‌های فارسی ساخته می‌شوند
 *     (با نسخه‌های ضخیم‌شده برای شبیه‌سازی فونت پلاک) + قواعد پلاک (مثلاً رقم اول صفر نیست).
 *
 * خروجی هر فریم ممکن است اشتباه باشد؛ اسکنر زنده چند فریم را رأی‌گیری می‌کند (consensus.ts).
 */
import { PLATE_LETTERS, type Plate } from "@/lib/types"

// ─── ثابت‌ها ────────────────────────────────────────────────────────────────

const PLATE_ASPECT = 4.73 // ۵۲ × ۱۱ سانتی‌متر
const NORM_H = 120 // ارتفاع نرمال‌شده‌ی پلاک
const GW = 24 // ابعاد شبکه‌ی ویژگی کاراکتر (کافی برای «دندانه‌»های ۲ و ۳ و ۴)
const GH = 36

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹"
export const DIGIT_CLASSES = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]
export const LETTER_CLASSES = PLATE_LETTERS.filter((l) => l !== "معلولین")

// ─── انواع ─────────────────────────────────────────────────────────────────

export interface CharRead {
  value: string
  /** شباهت به بهترین الگو (۰ تا ۱) */
  score: number
  /** فاصله با دومین کلاس — هرچه بیشتر، مطمئن‌تر */
  margin: number
}

export interface PlateRead {
  /** ویژگی‌های هر کاراکتر — برای یادگیری از تأیید کاربر */
  features: (Feature | null)[]
  plate: Plate
  chars: CharRead[] // ۸ کاراکتر به ترتیب: d1 d2 L d3 d4 d5 r1 r2
  /** همه‌ی ارقام اصلی پیدا و معتبر شدند */
  complete: boolean
  /** میانگین اطمینان */
  confidence: number
  /** آیا پلاک با نوار آبی مکان‌یابی شد */
  localized: boolean
  /** نوع پلاک از روی رنگ زمینه */
  kind: PlateKind
}

interface Box { x0: number; y0: number; x1: number; y1: number; n: number }

// ─── ابزار تصویر ───────────────────────────────────────────────────────────

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

function ctx2d(c: HTMLCanvasElement) {
  return c.getContext("2d", { willReadFrequently: true })!
}

/** مؤلفه‌های همبند (۸-همسایگی) روی ماسک باینری */
function components(mask: Uint8Array, w: number, h: number, minPixels = 4): { boxes: Box[]; labels: Int32Array } {
  const labels = new Int32Array(w * h).fill(-1)
  const boxes: Box[] = []
  const stack = new Int32Array(w * h)
  for (let start = 0; start < w * h; start++) {
    if (!mask[start] || labels[start] !== -1) continue
    const id = boxes.length
    let sp = 0
    stack[sp++] = start
    labels[start] = id
    let x0 = w, y0 = h, x1 = 0, y1 = 0, n = 0
    while (sp > 0) {
      const p = stack[--sp]
      const x = p % w
      const y = (p - x) / w
      n++
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy
        if (yy < 0 || yy >= h) continue
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          if (xx < 0 || xx >= w) continue
          const q = yy * w + xx
          if (mask[q] && labels[q] === -1) {
            labels[q] = id
            stack[sp++] = q
          }
        }
      }
    }
    boxes.push({ x0, y0, x1, y1, n })
  }
  // مؤلفه‌های خیلی کوچک (نویز) را حذف می‌کنیم اما شماره‌ها ثابت می‌مانند
  return { boxes: boxes.map((b) => (b.n >= minPixels ? b : { ...b, n: 0 })), labels }
}

const bw = (b: Box) => b.x1 - b.x0 + 1
const bh = (b: Box) => b.y1 - b.y0 + 1

function median(xs: number[]): number {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

/** آستانه‌گذاری تطبیقی Bradley-Roth: پیکسل تیره‌تر از میانگین محلی ⇒ متن */
function adaptiveThreshold(gray: Float32Array, w: number, h: number, win: number, t: number): Uint8Array {
  const integral = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x]
      integral[(y + 1) * (w + 1) + (x + 1)] = integral[y * (w + 1) + (x + 1)] + row
    }
  }
  const out = new Uint8Array(w * h)
  const r = Math.max(2, Math.floor(win / 2))
  for (let y = 0; y < h; y++) {
    const ya = Math.max(0, y - r), yb = Math.min(h - 1, y + r)
    for (let x = 0; x < w; x++) {
      const xa = Math.max(0, x - r), xb = Math.min(w - 1, x + r)
      const count = (xb - xa + 1) * (yb - ya + 1)
      const sum =
        integral[(yb + 1) * (w + 1) + (xb + 1)] - integral[ya * (w + 1) + (xb + 1)] -
        integral[(yb + 1) * (w + 1) + xa] + integral[ya * (w + 1) + xa]
      out[y * w + x] = gray[y * w + x] * count <= sum * (1 - t) ? 1 : 0
    }
  }
  return out
}

// ─── ۱) مکان‌یابی با نوار آبی ────────────────────────────────────────────────

function isPlateBlue(r: number, g: number, b: number) {
  return b > 70 && b - r > 45 && b - g > 10
}

/** جست‌وجوی نوار آبی پلاک؛ مستطیل پلاک را (در مختصات ورودی) برمی‌گرداند */
function locateByBlueStrip(img: ImageData): { x: number; y: number; w: number; h: number } | null {
  const { width: w, height: h, data } = img
  const mask = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) {
    if (isPlateBlue(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])) mask[i] = 1
  }
  const { boxes } = components(mask, w, h, Math.max(20, (w * h) / 4000))
  let best: Box | null = null
  for (const b of boxes) {
    if (!b.n) continue
    const ratio = bh(b) / bw(b)
    const fill = b.n / (bw(b) * bh(b))
    if (ratio < 1.4 || ratio > 5 || fill < 0.45 || bh(b) < h * 0.12) continue
    if (!best || b.n > best.n) best = b
  }
  if (!best) return null
  const ph = bh(best)
  const pw = ph * PLATE_ASPECT
  return { x: best.x0, y: best.y0, w: Math.min(pw, w - best.x0), h: ph }
}

// ─── ۴) الگوها ─────────────────────────────────────────────────────────────

export interface Feature { vec: Float32Array; hog: Float32Array; aspect: number }
interface Template extends Feature { cls: string; weight?: number }
let templateCache: { digits: Template[]; letters: Template[] } | null = null

/** هیستوگرام جهت گرادیان (HOG ساده): به سبک فونت حساسیت کمتری از پیکسل خام دارد */
function hogFeatures(grid: Float32Array): Float32Array {
  const CX = 4, CY = 6, BINS = 8
  const cw = GW / CX, ch = GH / CY
  const out = new Float32Array(CX * CY * BINS)
  for (let y = 1; y < GH - 1; y++) for (let x = 1; x < GW - 1; x++) {
    const gx =
      grid[(y - 1) * GW + x + 1] + 2 * grid[y * GW + x + 1] + grid[(y + 1) * GW + x + 1] -
      grid[(y - 1) * GW + x - 1] - 2 * grid[y * GW + x - 1] - grid[(y + 1) * GW + x - 1]
    const gy =
      grid[(y + 1) * GW + x - 1] + 2 * grid[(y + 1) * GW + x] + grid[(y + 1) * GW + x + 1] -
      grid[(y - 1) * GW + x - 1] - 2 * grid[(y - 1) * GW + x] - grid[(y - 1) * GW + x + 1]
    const mag = Math.hypot(gx, gy)
    if (mag < 1e-3) continue
    const ang = (Math.atan2(gy, gx) + Math.PI) / (2 * Math.PI) // 0..1
    const bin = Math.min(BINS - 1, Math.floor(ang * BINS))
    const cell = Math.min(CY - 1, Math.floor(y / ch)) * CX + Math.min(CX - 1, Math.floor(x / cw))
    out[cell * BINS + bin] += mag
  }
  let norm = 0
  for (const v of out) norm += v * v
  norm = Math.sqrt(norm) || 1
  for (let i = 0; i < out.length; i++) out[i] /= norm
  return out
}

/** نرمال‌سازی یک کاراکتر (ماسک) به بردار ویژگی GW×GH با حفظ نسبت ابعاد */
function normalizeGlyph(mask: Uint8Array, w: number, box: Box): Feature {
  const gw = bw(box), gh = bh(box)
  const scale = Math.min(GW / gw, GH / gh)
  const tw = gw * scale, th = gh * scale
  const ox = (GW - tw) / 2, oy = (GH - th) / 2
  const vec = new Float32Array(GW * GH)
  const SS = 3 // ابرنمونه‌برداری
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      let acc = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const fx = (gx + (sx + 0.5) / SS - ox) / scale
          const fy = (gy + (sy + 0.5) / SS - oy) / scale
          if (fx < 0 || fy < 0 || fx >= gw || fy >= gh) continue
          const px = box.x0 + Math.floor(fx), py = box.y0 + Math.floor(fy)
          acc += mask[py * w + px]
        }
      }
      vec[gy * GW + gx] = acc / (SS * SS)
    }
  }
  // تاری خفیف ۳×۳ برای تحمل جابه‌جایی‌های کوچک
  const blurred = new Float32Array(GW * GH)
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    let s = 0, c = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy
      if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) continue
      const wgt = dx === 0 && dy === 0 ? 8 : dx === 0 || dy === 0 ? 2 : 1
      s += vec[yy * GW + xx] * wgt
      c += wgt
    }
    blurred[y * GW + x] = s / c
  }
  const hog = hogFeatures(blurred)
  // میانگین صفر + نرم واحد ⇒ ضرب داخلی = همبستگی نرمال‌شده (NCC)
  let mean = 0
  for (const v of blurred) mean += v
  mean /= blurred.length
  let norm = 0
  for (let i = 0; i < blurred.length; i++) {
    blurred[i] -= mean
    norm += blurred[i] * blurred[i]
  }
  norm = Math.sqrt(norm) || 1
  for (let i = 0; i < blurred.length; i++) blurred[i] /= norm
  return { vec: blurred, hog, aspect: gw / gh }
}

function dilate(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return mask
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!mask[y * w + x]) continue
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue
      const xx = x + dx, yy = y + dy
      if (xx >= 0 && yy >= 0 && xx < w && yy < h) out[yy * w + xx] = 1
    }
  }
  return out
}

function renderTemplate(
  text: string,
  font: string,
  bold: number,
  aug: { sx?: number; rot?: number } = {},
): { mask: Uint8Array; box: Box; w: number } | null {
  const S = 160
  const c = makeCanvas(S * 2, S)
  const g = ctx2d(c)
  g.fillStyle = "#fff"
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = "#000"
  g.font = font
  g.textAlign = "center"
  g.textBaseline = "middle"
  g.direction = "rtl"
  g.translate(c.width / 2, S / 2)
  if (aug.rot) g.rotate(aug.rot)
  if (aug.sx) g.scale(aug.sx, 1)
  g.fillText(text, 0, 0)
  const d = g.getImageData(0, 0, c.width, c.height).data
  let mask: Uint8Array = new Uint8Array(c.width * c.height)
  for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4] < 128 ? 1 : 0
  mask = dilate(mask, c.width, c.height, bold)
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1, n = 0
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (!mask[y * c.width + x]) continue
    n++
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  if (x1 < 0) return null
  return { mask, box: { x0, y0, x1, y1, n }, w: c.width }
}

function appFontFamily(): string {
  if (typeof window === "undefined") return ""
  const v = getComputedStyle(document.documentElement).getPropertyValue("--font-vazirmatn").trim()
  return v || ""
}

/** ساخت الگوها از فونت‌های موجود (یک‌بار؛ حدود چند ده میلی‌ثانیه) */
let templateLoading: Promise<{ digits: Template[]; letters: Template[] }> | null = null

/**
 * الگوها یک‌بار ساخته می‌شوند؛ فراخوانی‌های هم‌زمان منتظر همان ساخت می‌مانند (نه چند ساختِ موازی).
 * ساخت تکه‌تکه است و بین هر فونت به مرورگر فرصت می‌دهد تا صفحه (و باز شدن دوربین) قفل نشود.
 */
export function loadTemplates(): Promise<{ digits: Template[]; letters: Template[] }> {
  if (templateCache) return Promise.resolve(templateCache)
  templateLoading ??= buildTemplates().finally(() => { templateLoading = null })
  return templateLoading
}

const yieldToBrowser = () => new Promise<void>((r) => setTimeout(r, 0))

async function buildTemplates(): Promise<{ digits: Template[]; letters: Template[] }> {
  if (templateCache) return templateCache
  try {
    await document.fonts?.ready
  } catch {
    /* ignore */
  }
  // فقط فونت‌هایی که روی دستگاه کاربر قطعاً/معمولاً هست: وزیرمتن (همراه برنامه) و Tahoma (ویندوز)
  const families = [appFontFamily(), "Vazirmatn", "Tahoma"].filter(Boolean)
  const fonts: string[] = []
  for (const fam of families) for (const weight of [700, 400]) fonts.push(`${weight} 110px ${fam}`)
  const bolds = [0, 4, 8] // نسخه‌های ضخیم‌تر برای شبیه‌سازی فونت درشت پلاک
  // تنوع هندسی: پهن/باریک و چرخش جزئی (مثل عکسِ کمی کج)
  const augs = [{}, { sx: 0.85 }, { sx: 1.18 }]

  const build = async (classes: string[], text: (c: string) => string): Promise<Template[]> => {
    const out: Template[] = []
    const seen = new Set<string>()
    for (const font of fonts) {
      await yieldToBrowser()
      // اگر فونت این حروف را ندارد (مربع خالی)، همه‌ی کاراکترها یکسان رندر می‌شوند → رد
      const probeA = renderTemplate(text(classes[1]), font, 0)
      const probeB = renderTemplate(text(classes[classes.length - 1]), font, 0)
      if (!probeA || !probeB) continue
      const fa = normalizeGlyph(probeA.mask, probeA.w, probeA.box).vec
      const fb = normalizeGlyph(probeB.mask, probeB.w, probeB.box).vec
      let dot = 0
      for (let i = 0; i < fa.length; i++) dot += fa[i] * fb[i]
      if (dot > 0.97) continue
      for (const cls of classes) for (const b of bolds) for (const aug of augs) {
        const r = renderTemplate(text(cls), font, b, aug)
        if (!r) continue
        const f = normalizeGlyph(r.mask, r.w, r.box)
        // حذف الگوهای تکراری (فونت‌هایی که به یک فونت fallback می‌شوند)
        const key = cls + ":" + Array.from(f.vec.slice(0, 60), (v) => v.toFixed(2)).join(",")
        if (seen.has(key)) continue
        seen.add(key)
        out.push({ cls, ...f })
      }
    }
    return out
  }

  const fontDigits = (await build(DIGIT_CLASSES, (d) => FA_DIGITS[Number(d)])).map((t) => ({ ...t, weight: 0.97 }))
  const fontLetters = (await build(LETTER_CLASSES, (l) => l)).map((t) => ({ ...t, weight: 0.97 }))

  // الگوهای واقعی از حروف پلاک‌های ایران (دیتاست Iranis) — با import پویا تا فقط
  // وقتی اسکنر باز می‌شود بارگذاری شود. حروفی که در دیتاست نیست از فونت می‌آیند.
  const real = await loadRealTemplates()
  templateCache = {
    digits: [...real.filter((t) => DIGIT_CLASSES.includes(t.cls)), ...fontDigits],
    letters: [...real.filter((t) => !DIGIT_CLASSES.includes(t.cls)), ...fontLetters],
  }
  return templateCache
}

/**
 * الگوهای ساخته‌شده از دیتاست Iranis (GPL-3.0، https://github.com/alitourani/Iranis-dataset).
 * Tourani et al., "Iranis: A Large-scale Dataset of Iranian Vehicles License Plate Characters", IPRIA 2021.
 * هر الگو = مرکز یک خوشه از تصاویر واقعی همان کاراکتر (۱۶ خوشه برای هر کلاس).
 */
async function loadRealTemplates(): Promise<Template[]> {
  try {
    const data = (await import("./iranis-templates.json")).default as {
      templates: { c: string; a: number; v: string; vs: number; h: string; hs: number }[]
    }
    const decode = (b64: string, scale: number) => {
      const bin = atob(b64)
      const out = new Float32Array(bin.length)
      for (let i = 0; i < bin.length; i++) {
        const byte = bin.charCodeAt(i)
        out[i] = (byte > 127 ? byte - 256 : byte) / scale
      }
      return out
    }
    return data.templates.map((t) => ({
      cls: t.c,
      aspect: t.a,
      vec: decode(t.v, t.vs),
      hog: decode(t.h, t.hs),
    }))
  } catch {
    return []
  }
}


// ─── یادگیری از پلاک‌های تأییدشده ──────────────────────────────────────────
// همه‌ی پلاک‌های ایران یک فونت استاندارد دارند؛ با هر پلاکی که کاربر تأیید می‌کند،
// تصویر واقعی کاراکترها به‌عنوان الگو (روی همین دستگاه) ذخیره می‌شود و دقت بالا می‌رود.

// v2: داده‌های v1 ممکن است با برش‌های اشتباه آلوده شده باشند (یادگیری از اصلاحِ کاراکترهای جابه‌جا)؛
// با تغییر کلید، همه‌ی دستگاه‌ها از نو و تمیز شروع می‌کنند.
const LEARN_KEY = "plate-learned-v2"
const LEARN_PER_CLASS = 12
let learned: Template[] | null = null

function loadLearned(): Template[] {
  if (learned) return learned
  learned = []
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(LEARN_KEY) : null
    if (raw) {
      for (const t of JSON.parse(raw) as { cls: string; vec: number[]; hog: number[]; aspect: number }[]) {
        learned.push({ cls: t.cls, vec: Float32Array.from(t.vec), hog: Float32Array.from(t.hog), aspect: t.aspect, weight: 1.06 })
      }
    }
  } catch {
    /* ذخیره‌سازی در دسترس نیست — بدون یادگیری ادامه می‌دهیم */
  }
  return learned
}

function saveLearned() {
  try {
    const r = (a: Float32Array) => Array.from(a, (v) => Math.round(v * 1000) / 1000)
    localStorage.setItem(
      LEARN_KEY,
      JSON.stringify((learned ?? []).map((t) => ({ cls: t.cls, vec: r(t.vec), hog: r(t.hog), aspect: t.aspect }))),
    )
  } catch {
    /* ignore */
  }
}

/** پلاکِ تأییدشده توسط کاربر را به الگوهای یادگرفته اضافه می‌کند */
export function learnFromRead(read: PlateRead, confirmed: Plate) {
  const labels = [
    confirmed.twoDigits[0], confirmed.twoDigits[1], confirmed.letter,
    confirmed.threeDigits[0], confirmed.threeDigits[1], confirmed.threeDigits[2],
    confirmed.region[0], confirmed.region[1],
  ]
  const store = loadLearned()
  // اگر بیشتر کاراکترها درست خوانده شده‌اند، برش‌ها سالم است و اصلاحِ کاربر قابل‌اعتماد است.
  // وگرنه (مثلاً حرف و رقم کنارش یکی شده و بقیه جابه‌جا شده‌اند) اصلاح‌ها برچسب را روی تکه‌ی اشتباه
  // می‌گذارند؛ آن‌وقت فقط کاراکترهایی که درست خوانده شده بودند تقویت می‌شوند.
  const matched = labels.filter((cls, i) => cls && read.chars[i]?.value === cls).length
  const segmentationSound = matched >= 6
  labels.forEach((cls, i) => {
    const f = read.features[i]
    if (!cls || !f || cls === "0") return // صفر با قاعده‌ی اندازه تشخیص داده می‌شود
    if (!segmentationSound && read.chars[i]?.value !== cls) return
    // هم‌وزن الگوهای واقعی؛ وزن بیشتر باعث می‌شد یک یادگیری اشتباه بر الگوهای واقعی غلبه کند
    store.push({ cls, ...f, weight: 1.0 })
    const same = store.filter((t) => t.cls === cls)
    if (same.length > LEARN_PER_CLASS) store.splice(store.indexOf(same[0]), 1)
  })
  saveLearned()
}

export function learnedCount(): number {
  return loadLearned().length
}

export function clearLearned() {
  learned = []
  saveLearned()
}

function classify(
  feat: Feature,
  templates: Template[],
  exclude: string[] = [],
): CharRead {
  const bestPerClass = new Map<string, number>()
  const classes = new Set(templates.map((t) => t.cls))
  const pool = [...templates, ...loadLearned().filter((t) => classes.has(t.cls))]
  for (const t of pool) {
    if (exclude.includes(t.cls)) continue
    let dot = 0
    for (let i = 0; i < t.vec.length; i++) dot += t.vec[i] * feat.vec[i]
    let hdot = 0
    for (let i = 0; i < t.hog.length; i++) hdot += t.hog[i] * feat.hog[i]
    const aspectPenalty = Math.abs(Math.log((feat.aspect + 0.05) / (t.aspect + 0.05))) * 0.12
    // ترکیب شباهت پیکسلی و شکل گرادیان؛ الگوهای یادگرفته از پلاک‌های واقعی وزن بیشتری دارند
    const score = (0.45 * dot + 0.55 * hdot - aspectPenalty) * (t.weight ?? 1)
    if (score > (bestPerClass.get(t.cls) ?? -Infinity)) bestPerClass.set(t.cls, score)
  }
  const ranked = [...bestPerClass.entries()].sort((a, b) => b[1] - a[1])
  if (!ranked.length) return { value: "", score: 0, margin: 0 }
  return {
    value: ranked[0][0],
    score: Math.max(0, ranked[0][1]),
    margin: ranked.length > 1 ? ranked[0][1] - ranked[1][1] : ranked[0][1],
  }
}

// ─── ۲ و ۳) نرمال‌سازی، باینری، قطعه‌بندی ──────────────────────────────────

export interface RecognizeOptions {
  /** ناحیه‌ی جست‌وجو در منبع (مثلاً کادر راهنما)؛ پیش‌فرض کل تصویر */
  roi?: { x: number; y: number; w: number; h: number }
  /** کانواس خروجی برای نمایش مراحل (صفحه‌ی آزمایش) */
  debugCanvas?: HTMLCanvasElement
}

export async function recognizePlate(
  source: CanvasImageSource & { width?: number; height?: number; videoWidth?: number; videoHeight?: number },
  opts: RecognizeOptions = {},
): Promise<PlateRead | null> {
  const templates = await loadTemplates()
  const srcW = (source as HTMLVideoElement).videoWidth || (source as HTMLCanvasElement).width || 0
  const srcH = (source as HTMLVideoElement).videoHeight || (source as HTMLCanvasElement).height || 0
  if (!srcW || !srcH) return null
  const roi = opts.roi ?? { x: 0, y: 0, w: srcW, h: srcH }

  // ناحیه‌ی جست‌وجو را با عرض حداکثر ۹۰۰ پیکسل برای سرعت می‌خوانیم
  const sScale = Math.min(1, 900 / roi.w)
  const sc = makeCanvas(roi.w * sScale, roi.h * sScale)
  const sg = ctx2d(sc)
  sg.drawImage(source, roi.x, roi.y, roi.w, roi.h, 0, 0, sc.width, sc.height)
  const searchImg = sg.getImageData(0, 0, sc.width, sc.height)

  const loc = locateByBlueStrip(searchImg)
  let plateRect = { x: 0, y: 0, w: sc.width, h: sc.height }
  if (loc) {
    // کمی حاشیه تا لبه‌ی کاراکترها بریده نشود
    const padY = loc.h * 0.06
    plateRect = {
      x: loc.x,
      y: Math.max(0, loc.y - padY),
      w: Math.min(sc.width - loc.x, loc.w * 1.02),
      h: Math.min(sc.height - Math.max(0, loc.y - padY), loc.h + padY * 2),
    }
  }

  // نرمال‌سازی پلاک به ارتفاع ثابت (از منبع اصلی برای کیفیت بهتر)
  const W = Math.max(60, Math.round((plateRect.w / plateRect.h) * NORM_H))
  const H = NORM_H
  const pc = makeCanvas(W, H)
  const pg = ctx2d(pc)
  pg.imageSmoothingQuality = "high"
  pg.drawImage(
    source,
    roi.x + plateRect.x / sScale, roi.y + plateRect.y / sScale,
    plateRect.w / sScale, plateRect.h / sScale,
    0, 0, W, H,
  )
  const pimg = pg.getImageData(0, 0, W, H)
  const pd = pimg.data

  // برش نوار آبی سمت چپ داخل پلاک
  let leftCut = 0
  for (let x = 0; x < Math.floor(W * 0.2); x++) {
    let blue = 0
    for (let y = 0; y < H; y++) {
      const i = (y * W + x) * 4
      if (isPlateBlue(pd[i], pd[i + 1], pd[i + 2])) blue++
    }
    if (blue > H * 0.35) leftCut = x + 2
  }

  // خاکستری (ترکیب کانال کمینه و روشنایی)
  const gray = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) {
    const r = pd[i * 4], g = pd[i * 4 + 1], b = pd[i * 4 + 2]
    gray[i] = 0.5 * Math.min(r, g, b) + 0.5 * (0.299 * r + 0.587 * g + 0.114 * b)
  }
  // دو قطبیت: متن تیره روی زمینه‌ی روشن (شخصی، تاکسی، ارتش) و متن روشن روی زمینه‌ی
  // تیره/رنگی (دولتی قرمز، انتظامی سبز، سیاسی آبی). هر کدام بهتر قطعه‌بندی شد برنده است.
  const invGray = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) {
    const r = pd[i * 4], g = pd[i * 4 + 1], b = pd[i * 4 + 2]
    invGray[i] = 255 - (0.5 * Math.max(r, g, b) + 0.5 * (0.299 * r + 0.587 * g + 0.114 * b))
  }
  const win = Math.round(H * 0.6)
  const candidates = [adaptiveThreshold(gray, W, H, win, 0.18), adaptiveThreshold(invGray, W, H, win, 0.18)].map((mask) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < leftCut; x++) mask[y * W + x] = 0
    return analyzeMask(mask, W, H, leftCut, templates, !!loc)
  })
  const quality = (c: Analysis) =>
    c.read ? (c.read.complete ? 10 : 0) + c.read.confidence * 5 + (c.read.plate.region.length === 2 ? 1 : 0) : -1
  const best = quality(candidates[0]) >= quality(candidates[1]) ? candidates[0] : candidates[1]
  if (best.read) best.read.kind = detectKind(pd, best.mask, W, H, leftCut)
  return debugOut(opts, pc, best.mask, W, H, best.boxes, best.read)
}

interface Analysis { read: PlateRead | null; boxes: Box[]; mask: Uint8Array }

function analyzeMask(
  mask: Uint8Array,
  W: number,
  H: number,
  leftCut: number,
  templates: { digits: Template[]; letters: Template[] },
  localized: boolean,
): Analysis {
  const { boxes } = components(mask, W, H, 6)
  const comps = boxes.filter((b) => b.n > 0)

  // ارتفاع غالب کاراکترهای اصلی
  const tall = comps.filter((b) => bh(b) > H * 0.32 && bh(b) < H * 0.97 && bw(b) < W * 0.2 && bw(b) > W * 0.008)
  const h0 = median(tall.map(bh))
  if (!h0) return { read: null, boxes: [], mask }
  const bandTop = median(tall.map((b) => b.y0))
  const bandBot = median(tall.map((b) => b.y1))
  const bandMid = (bandTop + bandBot) / 2

  // خط جداکننده‌ی کادر کد شهر (باریک و تقریباً به اندازه‌ی ارتفاع پلاک)
  const sep = comps
    .filter((b) => bw(b) <= W * 0.03 && bh(b) >= H * 0.75 && b.x0 > W * 0.6)
    .sort((a, b) => b.x0 - a.x0)[0]
  const sepX = sep ? sep.x0 : null

  const glyphs: Box[] = []
  for (const b of comps) {
    if (sep && b === sep) continue
    const fill = b.n / (bw(b) * bh(b))
    const isMain = bh(b) >= h0 * 0.5 && bh(b) <= h0 * 1.3 && bw(b) <= h0 * 1.25 && bw(b) >= h0 * 0.06 && fill < 0.92
    const cy = (b.y0 + b.y1) / 2
    // صفرِ فارسی روی پلاک یک لوزی/نقطه‌ی کوچک در وسط ارتفاع است
    const isZero =
      bh(b) >= h0 * 0.15 && bh(b) < h0 * 0.5 &&
      bw(b) / bh(b) > 0.5 && bw(b) / bh(b) < 1.9 &&
      Math.abs(cy - bandMid) < h0 * 0.3 && fill > 0.35
    if (isMain || isZero) glyphs.push(b)
  }
  // ادغام قطعه‌های عمودیِ یک کاراکتر (مثلاً نقطه‌ها)
  glyphs.sort((a, b) => a.x0 - b.x0)
  const merged: Box[] = []
  for (const g of glyphs) {
    const last = merged[merged.length - 1]
    if (last) {
      const overlap = Math.min(last.x1, g.x1) - Math.max(last.x0, g.x0)
      if (overlap > Math.min(bw(last), bw(g)) * 0.5) {
        merged[merged.length - 1] = {
          x0: Math.min(last.x0, g.x0), y0: Math.min(last.y0, g.y0),
          x1: Math.max(last.x1, g.x1), y1: Math.max(last.y1, g.y1), n: last.n + g.n,
        }
        continue
      }
    }
    merged.push({ ...g })
  }

  // جدا کردن کاراکترهای چسبیده (تاری/فاصله‌ی کم): بلوکِ پهن‌تر از یک کاراکتر
  // در ستون‌هایی با کمترین جوهر بریده می‌شود.
  const normalWidths = merged.filter((g) => bh(g) >= h0 * 0.5).map(bw)
  const medW = median(normalWidths) || h0 * 0.55
  const splitBoxes: Box[] = []
  for (const g of merged) {
    const parts = bw(g) > medW * 1.6 && bh(g) >= h0 * 0.5 ? Math.min(3, Math.round(bw(g) / medW)) : 1
    if (parts < 2) {
      splitBoxes.push(g)
      continue
    }
    const proj: number[] = []
    for (let x = g.x0; x <= g.x1; x++) {
      let c = 0
      for (let y = g.y0; y <= g.y1; y++) c += mask[y * W + x]
      proj.push(c)
    }
    const cuts: number[] = []
    for (let k = 1; k < parts; k++) {
      const center = Math.round((bw(g) * k) / parts)
      const r = Math.round(medW * 0.35)
      let bestX = center, bestV = Infinity
      for (let x = Math.max(1, center - r); x < Math.min(proj.length - 1, center + r); x++) {
        if (proj[x] < bestV) { bestV = proj[x]; bestX = x }
      }
      cuts.push(g.x0 + bestX)
    }
    let start = g.x0
    for (const cut of [...cuts, g.x1 + 1]) {
      const b = cropBox(mask, W, start, cut - 1, g.y0, g.y1)
      if (b.n) splitBoxes.push(b)
      start = cut + 1
    }
  }
  merged.length = 0
  merged.push(...splitBoxes)

  // تقسیم به بخش اصلی و کد شهر
  let main = sepX != null ? merged.filter((g) => (g.x0 + g.x1) / 2 < sepX) : merged.slice(0, -2)
  let region = sepX != null ? merged.filter((g) => (g.x0 + g.x1) / 2 > sepX) : merged.slice(-2)
  if (region.length > 2) region = [...region].sort((a, b) => bh(b) - bh(a)).slice(0, 2).sort((a, b) => a.x0 - b.x0)
  // نویزهای قبل از ارقام (لبه‌ی نوار آبی) را حذف کن: رقم‌ها پهنای معقول دارند
  main = main.filter((g) => !(g.x0 < leftCut + 2 && bw(g) < h0 * 0.08))

  if (main.length < 5) return { read: null, boxes: merged, mask }

  const d1 = main[0], d2 = main[1]
  const tail = main.slice(-3)
  let letterBox: Box
  if (main.length >= 6) {
    // همه‌ی پیکسل‌های بین رقم دوم و سوم = حرف (شامل نقطه‌ها و «الف» چندتکه)
    letterBox = cropBox(mask, W, d2.x1 + 1, tail[0].x0 - 1, Math.max(0, bandTop - h0 * 0.2), Math.min(H - 1, bandBot + h0 * 0.25))
  } else {
    // حرف پیدا نشد (مثلاً به قاب چسبیده) → فاصله‌ی بین رقم ۲ و ۳
    letterBox = cropBox(mask, W, main[1].x1 + 1, main[2].x0 - 1, Math.max(0, bandTop - h0 * 0.2), Math.min(H - 1, bandBot + h0 * 0.25))
  }
  const digitBoxes = [d1, d2, ...tail]

  const features: (Feature | null)[] = []
  const readDigit = (b: Box): CharRead => {
    if (bh(b) < h0 * 0.5) {
      features.push(null)
      return { value: "0", score: 0.85, margin: 0.5 }
    }
    const f = normalizeGlyph(mask, W, b)
    features.push(f)
    // صفرِ فارسی کوچک است و با قاعده‌ی اندازه تشخیص داده شده؛ اینجا حذفش می‌کنیم
    return classify(f, templates.digits, ["0"])
  }
  const chars: CharRead[] = []
  chars.push(readDigit(digitBoxes[0]))
  chars.push(readDigit(digitBoxes[1]))
  const letterClean = letterBox.n > 0 ? cleanRegion(mask, W, letterBox) : null
  if (letterClean) {
    // همان پاک‌سازی‌ای که هنگام ساخت الگوها انجام شده (حذف لکه‌های ریز) تا ورودی هم‌خوان باشد
    const f = normalizeGlyph(letterClean.mask, letterClean.w, letterClean.box)
    features.push(f)
    chars.push(classify(f, templates.letters))
  } else {
    features.push(null)
    chars.push({ value: "", score: 0, margin: 0 })
  }
  chars.push(readDigit(digitBoxes[2]))
  chars.push(readDigit(digitBoxes[3]))
  chars.push(readDigit(digitBoxes[4]))
  if (region.length === 2) {
    chars.push(readDigit(region[0]))
    chars.push(readDigit(region[1]))
  } else {
    features.push(null, null)
    chars.push({ value: "", score: 0, margin: 0 }, { value: "", score: 0, margin: 0 })
  }
  // قواعد پلاک: رقم اولِ هر بخش صفر نیست (صفر فقط از قاعده‌ی اندازه می‌آید)
  for (const i of [0, 3, 6]) if (chars[i].value === "0") chars[i] = { ...chars[i], score: chars[i].score * 0.3 }

  const v = (i: number) => chars[i].value
  const plate: Plate = {
    twoDigits: v(0) + v(1),
    letter: v(2),
    threeDigits: v(3) + v(4) + v(5),
    region: v(6) + v(7),
  }
  const mainOk = [0, 1, 3, 4, 5].every((i) => chars[i].value && chars[i].score > 0.25)
  const confidence = chars.reduce((s, c) => s + c.score, 0) / chars.length

  const read: PlateRead = { plate, chars, features, complete: mainOk, confidence, localized, kind: "unknown" }
  return { read, boxes: [...digitBoxes, letterBox, ...region], mask }
}

// ─── نوع پلاک از رنگ زمینه ──────────────────────────────────────────────────

export type PlateKind = "personal" | "public" | "government" | "police" | "diplomatic" | "military" | "unknown"

export const PLATE_KIND_LABEL: Record<PlateKind, string> = {
  personal: "شخصی",
  public: "عمومی / تاکسی",
  government: "دولتی",
  police: "انتظامی / سپاه",
  diplomatic: "سیاسی / وزارت دفاع",
  military: "ارتش",
  unknown: "",
}

function detectKind(pd: Uint8ClampedArray, mask: Uint8Array, W: number, H: number, leftCut: number): PlateKind {
  let r = 0, g = 0, b = 0, n = 0
  for (let y = Math.floor(H * 0.15); y < H * 0.85; y++) for (let x = Math.max(leftCut, Math.floor(W * 0.1)); x < W * 0.75; x++) {
    if (mask[y * W + x]) continue
    const i = (y * W + x) * 4
    r += pd[i]; g += pd[i + 1]; b += pd[i + 2]; n++
  }
  if (!n) return "unknown"
  r /= n * 255; g /= n * 255; b /= n * 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const v = max, sat = max ? (max - min) / max : 0
  let hue = 0
  if (max !== min) {
    if (max === r) hue = 60 * (((g - b) / (max - min)) % 6)
    else if (max === g) hue = 60 * ((b - r) / (max - min) + 2)
    else hue = 60 * ((r - g) / (max - min) + 4)
  }
  if (hue < 0) hue += 360
  if (sat < 0.22) return "personal"
  if (hue >= 38 && hue < 70 && v > 0.45) return "public"
  if (hue >= 18 && hue < 45) return "military"
  if (hue < 18 || hue >= 330) return "government"
  if (hue >= 75 && hue < 175) return "police"
  if (hue >= 175 && hue < 260) return "diplomatic"
  return "unknown"
}

/**
 * ناحیه‌ی یک کاراکتر را جدا و پاک‌سازی می‌کند: فقط مؤلفه‌هایی که دست‌کم ۸٪ بزرگ‌ترین
 * مؤلفه هستند می‌مانند (همان قاعده‌ی featureFromGlyphImage)، و کادر دوباره محاسبه می‌شود.
 */
function cleanRegion(mask: Uint8Array, W: number, region: Box): { mask: Uint8Array; w: number; box: Box } | null {
  const w = bw(region), h = bh(region)
  const sub = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sub[y * w + x] = mask[(region.y0 + y) * W + region.x0 + x]
  const { boxes, labels } = components(sub, w, h, 1)
  // خط‌های قاب پلاک (بالا/پایین ناحیه، صاف و کم‌ارتفاع) جزو حرف نیستند؛ اگر بمانند حرفِ پهن
  // و کوتاهی مثل «ب» بلند و باریک دیده می‌شود (و چون بزرگ‌ترین مؤلفه‌اند، نقطه‌ها هم حذف می‌شوند).
  const isFrameLine = (b: Box) =>
    (b.y0 <= 1 || b.y1 >= h - 2) && bh(b) < h * 0.2 && bw(b) > Math.max(3, bh(b) * 2.5)
  const real = boxes.map((b, i) => ({ b, i })).filter(({ b }) => b.n > 0 && !isFrameLine(b))
  if (!real.length) return null
  const maxN = Math.max(...real.map(({ b }) => b.n))
  const keepIds = new Set(real.filter(({ b }) => b.n >= maxN * 0.08).map(({ i }) => i))
  const clean = new Uint8Array(w * h)
  let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0
  for (let i = 0; i < w * h; i++) {
    if (!sub[i] || !keepIds.has(labels[i])) continue
    clean[i] = 1
    n++
    const x = i % w, y = (i - x) / w
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  return n ? { mask: clean, w, box: { x0, y0, x1, y1, n } } : null
}

function cropBox(mask: Uint8Array, w: number, xa: number, xb: number, ya: number, yb: number): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1, n = 0
  for (let y = Math.floor(ya); y <= Math.floor(yb); y++) for (let x = Math.max(0, Math.floor(xa)); x <= Math.floor(xb); x++) {
    if (!mask[y * w + x]) continue
    n++
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  return n ? { x0, y0, x1, y1, n } : { x0: 0, y0: 0, x1: 0, y1: 0, n: 0 }
}

/** رسم مراحل روی کانواس دیباگ (فقط صفحه‌ی آزمایش) */
function debugOut(
  opts: RecognizeOptions,
  plateCanvas: HTMLCanvasElement,
  mask: Uint8Array,
  W: number,
  H: number,
  boxes: Box[],
  read: PlateRead | null,
): PlateRead | null {
  const dc = opts.debugCanvas
  if (dc) {
    dc.width = W
    dc.height = H * 2
    const g = ctx2d(dc)
    g.drawImage(plateCanvas, 0, 0)
    const img = g.createImageData(W, H)
    for (let i = 0; i < W * H; i++) {
      const v = mask[i] ? 0 : 255
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v
      img.data[i * 4 + 3] = 255
    }
    g.putImageData(img, 0, H)
    g.strokeStyle = "#e11d48"
    g.lineWidth = 1
    for (const b of boxes) if (b.n) g.strokeRect(b.x0 + 0.5, H + b.y0 + 0.5, bw(b), bh(b))
  }
  return read
}

// ─── ابزار ساخت/ارزیابی الگو از تصاویر تک‌کاراکتر (صفحه‌ی آزمایش) ──────────

export type { Template }

/**
 * ویژگیِ یک تصویر کوچکِ تک‌کاراکتر (مثلاً برش‌های دیتاست Iranis) — دقیقاً با همان
 * normalizeGlyph که اسکنر استفاده می‌کند، تا الگوها با ورودی واقعی هم‌خوان باشند.
 */
export function featureFromGlyphImage(img: CanvasImageSource, w: number, h: number): Feature | null {
  if (!w || !h) return null
  const H = 64
  const W = Math.max(8, Math.round((w / h) * H))
  const c = makeCanvas(W, H)
  const g = ctx2d(c)
  g.imageSmoothingQuality = "high"
  g.drawImage(img, 0, 0, W, H)
  const d = g.getImageData(0, 0, W, H).data
  const gray = new Float32Array(W * H)
  const hist = new Array(256).fill(0)
  for (let i = 0; i < W * H; i++) {
    const v = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2])
    gray[i] = v
    hist[v]++
  }
  // آستانه‌ی Otsu
  let sumAll = 0
  for (let i = 0; i < 256; i++) sumAll += i * hist[i]
  let sumB = 0, wB = 0, best = -1, th = 127
  for (let t = 0; t < 256; t++) {
    wB += hist[t]
    if (!wB) continue
    const wF = W * H - wB
    if (!wF) break
    sumB += t * hist[t]
    const mB = sumB / wB, mF = (sumAll - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > best) { best = between; th = t }
  }
  // قطبیت: کاراکتر آن طرفی است که با رنگ حاشیه فرق دارد
  let border = 0, bn = 0
  for (let x = 0; x < W; x++) { border += gray[x] + gray[(H - 1) * W + x]; bn += 2 }
  for (let y = 0; y < H; y++) { border += gray[y * W] + gray[y * W + W - 1]; bn += 2 }
  const darkText = border / bn > th
  const mask = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) mask[i] = (darkText ? gray[i] < th : gray[i] > th) ? 1 : 0
  const { boxes } = components(mask, W, H, 2)
  const real = boxes.filter((b) => b.n > 0)
  if (!real.length) return null
  const maxN = Math.max(...real.map((b) => b.n))
  const keep = real.filter((b) => b.n >= maxN * 0.08)
  const box: Box = {
    x0: Math.min(...keep.map((b) => b.x0)), y0: Math.min(...keep.map((b) => b.y0)),
    x1: Math.max(...keep.map((b) => b.x1)), y1: Math.max(...keep.map((b) => b.y1)),
    n: keep.reduce((s, b) => s + b.n, 0),
  }
  // پیکسل‌های خارج از مؤلفه‌های نگه‌داشته‌شده (نویز) حذف شوند
  const clean = new Uint8Array(W * H)
  for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) clean[y * W + x] = mask[y * W + x]
  return normalizeGlyph(clean, W, box)
}

/** طبقه‌بندی یک ویژگی با مجموعه‌ی الگوی دلخواه (برای ارزیابی) */
export function classifyFeature(feat: Feature, templates: Template[], exclude: string[] = []): CharRead {
  return classify(feat, templates, exclude)
}
