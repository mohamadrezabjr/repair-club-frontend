/**
 * خواندن پلاک با مدل آموزش‌دیده (YOLO → ONNX، اجرا در مرورگر با onnxruntime-web، آفلاین).
 *
 *  ۱) آشکارساز پلاک: کادر پلاک را در هر جای تصویر پیدا می‌کند (سفید، آبیِ سیاسی، قرمز، کثیف، کج)
 *  ۲) آشکارساز کاراکتر: روی برش پلاک، هر کاراکتر را هم‌زمان پیدا و دسته‌بندی می‌کند
 *     (قطعه‌بندی جدا ندارد؛ کاراکترهای چسبیده یا پلاک ترک‌خورده خوانش را به هم نمی‌ریزد)
 *
 * داده‌ی آموزش: IR-LPR (GPL-3.0) — https://github.com/mut-deep/IR-LPR
 * فایل‌ها: public/models/plate/{plate.onnx, chars.onnx, classes.json} و موتور در public/ort/
 * خروجی همان قالب PlateRead است تا بقیه‌ی اسکنر (اجماع چندفریمی، تأیید، هایلایت) تغییری نکند.
 */
import type { Plate } from "@/lib/types"
import type { CharRead, PlateRead } from "@/lib/plate/recognizer"

type Ort = typeof import("onnxruntime-web/wasm")
type Session = import("onnxruntime-web/wasm").InferenceSession

const BASE = "/models/plate"
const PLATE_SIZE = 640
const CHAR_SIZE = 320
const DIGITS = new Set(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"])

interface Det { x0: number; y0: number; x1: number; y1: number; score: number; cls: number; second: number }
interface Loaded { ort: Ort; plate: Session | null; chars: Session; classes: string[] }

let loading: Promise<Loaded | null> | null = null

/** بارگذاری تنبل (فقط وقتی اسکنر باز می‌شود)؛ اگر مدل یا مرورگر پشتیبانی نکند null */
export function loadPlateModel(): Promise<Loaded | null> {
  loading ??= (async () => {
    try {
      const ort = await import("onnxruntime-web/wasm")
      ort.env.wasm.wasmPaths = "/ort/"
      ort.env.wasm.numThreads = typeof crossOriginIsolated !== "undefined" && crossOriginIsolated
        ? Math.min(4, navigator.hardwareConcurrency || 2)
        : 1
      const opts = { executionProviders: ["wasm"], graphOptimizationLevel: "all" as const }
      const [plate, chars, classes] = await Promise.all([
        // آشکارساز پلاک اختیاری است؛ بدونش ناحیه‌ی کادر راهنما خودِ پلاک فرض می‌شود
        ort.InferenceSession.create(`${BASE}/plate.onnx`, opts).catch(() => null),
        ort.InferenceSession.create(`${BASE}/chars.onnx`, opts),
        fetch(`${BASE}/classes.json`).then((r) => r.json() as Promise<string[]>),
      ])
      return { ort, plate, chars, classes }
    } catch (e) {
      console.warn("plate model unavailable, using template recognizer", e)
      return null
    }
  })()
  return loading
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas")
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

/** تصویر را با حفظ نسبت در مربع size×size قرار می‌دهد (حاشیه‌ی خاکستری مثل آموزش YOLO) */
function letterbox(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, size: number) {
  const r = Math.min(size / sw, size / sh)
  const w = Math.round(sw * r), h = Math.round(sh * r)
  const px = Math.floor((size - w) / 2), py = Math.floor((size - h) / 2)
  const c = canvas(size, size)
  const g = c.getContext("2d", { willReadFrequently: true })!
  g.fillStyle = "rgb(114,114,114)"
  g.fillRect(0, 0, size, size)
  g.imageSmoothingQuality = "high"
  g.drawImage(src, sx, sy, sw, sh, px, py, w, h)
  const d = g.getImageData(0, 0, size, size).data
  const n = size * size
  const t = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) {
    t[i] = d[i * 4] / 255
    t[n + i] = d[i * 4 + 1] / 255
    t[2 * n + i] = d[i * 4 + 2] / 255
  }
  return { tensor: t, r, px, py }
}

/** خروجی YOLO11: [1, 4+nc, N] → کادرها (مختصات ورودی مربعی) */
function decode(out: Float32Array, dims: readonly number[], minScore: number): Det[] {
  const nc = dims[1] - 4, N = dims[2]
  const dets: Det[] = []
  for (let i = 0; i < N; i++) {
    let best = -1, bi = 0, second = 0
    for (let c = 0; c < nc; c++) {
      const s = out[(4 + c) * N + i]
      if (s > best) { second = best; best = s; bi = c } else if (s > second) second = s
    }
    if (best < minScore) continue
    const cx = out[i], cy = out[N + i], w = out[2 * N + i], h = out[3 * N + i]
    dets.push({ x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2, score: best, cls: bi, second: Math.max(0, second) })
  }
  return dets
}

function iou(a: Det, b: Det) {
  const ix = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0))
  const iy = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0))
  const inter = ix * iy
  return inter / ((a.x1 - a.x0) * (a.y1 - a.y0) + (b.x1 - b.x0) * (b.y1 - b.y0) - inter || 1)
}

/** NMS بدون توجه به کلاس: هر جایگاه فقط یک کاراکتر دارد */
function nms(dets: Det[], thr: number) {
  const sorted = [...dets].sort((a, b) => b.score - a.score)
  const keep: Det[] = []
  for (const d of sorted) if (keep.every((k) => iou(k, d) < thr)) keep.push(d)
  return keep
}

async function run(m: Loaded, sess: Session, tensor: Float32Array, size: number) {
  const input = new m.ort.Tensor("float32", tensor, [1, 3, size, size])
  const res = await sess.run({ [sess.inputNames[0]]: input })
  const o = res[sess.outputNames[0]]
  return { data: o.data as Float32Array, dims: o.dims }
}

export interface ModelRead extends PlateRead {
  /** کادر پلاک در مختصات منبع (برای برش/نمایش) */
  plateBox: { x: number; y: number; w: number; h: number }
}

/**
 * پلاک را در ناحیه‌ی roi از منبع پیدا و می‌خواند. اگر پلاکی نبود null.
 */
export async function recognizeWithModel(
  source: CanvasImageSource,
  roi: { x: number; y: number; w: number; h: number },
  opts: { fast?: boolean } = {},
): Promise<ModelRead | null> {
  const m = await loadPlateModel()
  if (!m) return null

  // مسیر سریع (اسکن زنده): پلاک معمولاً داخل کادر راهنماست؛ یک اجرای مدل کاراکتر روی خود کادر.
  // اگر هر ۸ جایگاه با اطمینان خوانده شد، آشکارساز پلاک لازم نیست.
  if (opts.fast) {
    const r = await readCharsIn(m, source, { x: roi.x + roi.w * 0.04, y: roi.y + roi.h * 0.12, w: roi.w * 0.92, h: roi.h * 0.76 })
    const filled = r.list.filter((c) => c.value).length
    if (r.complete && filled === 8 && Math.min(...r.list.map((c) => c.score)) >= 0.5) {
      return {
        plate: r.plate, chars: r.list, features: r.list.map(() => null), complete: true,
        confidence: r.confidence, localized: true,
        kind: plateKindFromColor(source, roi), plateBox: { ...roi },
      }
    }
  }

  // ۱) پیدا کردن پلاک
  let bx0 = roi.x, by0 = roi.y, bx1 = roi.x + roi.w, by1 = roi.y + roi.h
  if (m.plate) {
    const lb = letterbox(source, roi.x, roi.y, roi.w, roi.h, PLATE_SIZE)
    const po = await run(m, m.plate, lb.tensor, PLATE_SIZE)
    const plates = nms(decode(po.data, po.dims, 0.3), 0.5)
    if (!plates.length) return null
    // پلاکِ مطمئن‌تر و بزرگ‌تر (پلاک مشتری معمولاً نزدیک دوربین است)
    const p = plates.sort((a, b) => b.score * Math.sqrt((b.x1 - b.x0) * (b.y1 - b.y0)) - a.score * Math.sqrt((a.x1 - a.x0) * (a.y1 - a.y0)))[0]
    bx0 = roi.x + (p.x0 - lb.px) / lb.r; by0 = roi.y + (p.y0 - lb.py) / lb.r
    bx1 = roi.x + (p.x1 - lb.px) / lb.r; by1 = roi.y + (p.y1 - lb.py) / lb.r
  }
  const bw = bx1 - bx0, bh = by1 - by0
  if (bw < 24 || bh < 6) return null

  // ۲) خواندن کاراکترها روی چند برش و انتخاب بهترین:
  //    آشکارساز روی پلاک‌های نزدیک (پلاک تمام‌کادر) گاهی کادر را قبل از «کد شهر» تمام می‌کند؛
  //    پس برش کشیده به سمت کد شهر، و اگر پلاک بیشتر کادر را گرفته، خود ناحیه هم امتحان می‌شود.
  const candidates: { x: number; y: number; w: number; h: number }[] = [
    { x: bx0, y: by0, w: bw, h: bh },
    { x: bx0, y: by0, w: Math.min(roi.x + roi.w - bx0, bw * 1.3), h: bh },
  ]
  if (bw > roi.w * 0.45) candidates.push({ x: roi.x, y: roi.y, w: roi.w, h: roi.h })

  let best: ReturnType<typeof readCrop> | null = null
  for (const box of candidates) {
    const r = await readCharsIn(m, source, box)
    if (!best || r.rank > best.rank) best = r
  }
  const b = best!
  // نوع پلاک از رنگ زمینه؛ پلاک سیاسی (آبی روشن) حرف D/S دارد که در داده‌ی آموزش نبود
  const kind = plateKindFromColor(source, { x: bx0, y: by0, w: bw, h: bh })
  if (kind === "diplomatic" && b.plate.letter !== "D" && b.plate.letter !== "S") {
    b.plate = { ...b.plate, letter: "D" }
    // نامطمئن علامت بخورد تا کاربر در صورت لزوم «S» را انتخاب کند
    b.list[2] = { value: "D", score: 0.4, margin: 0 }
  }
  return {
    plate: b.plate,
    chars: b.list,
    features: b.list.map(() => null),
    complete: b.complete,
    confidence: b.confidence,
    localized: true,
    kind,
    plateBox: { x: bx0, y: by0, w: bw, h: bh },
  }
}

/**
 * رنگ زمینه‌ی پلاک (میانه‌ی روشن‌ترین پیکسل‌ها، یعنی زمینه نه حروف) → نوع پلاک.
 * سفید: شخصی · زرد: عمومی/تاکسی · قرمز: دولتی · سبز: انتظامی · آبی روشن: سیاسی
 */
function plateKindFromColor(source: CanvasImageSource, box: { x: number; y: number; w: number; h: number }): PlateRead["kind"] {
  const W = 96, H = 20
  const c = canvas(W, H)
  const g = c.getContext("2d", { willReadFrequently: true })!
  // بدون نوار آبی سمت چپ (۱۲٪ اول) و بدون حاشیه‌ی قاب
  g.drawImage(source, box.x + box.w * 0.14, box.y + box.h * 0.12, box.w * 0.84, box.h * 0.76, 0, 0, W, H)
  const d = g.getImageData(0, 0, W, H).data
  const px: [number, number, number, number][] = []
  for (let i = 0; i < W * H; i++) {
    const r = d[i * 4], gg = d[i * 4 + 1], bb = d[i * 4 + 2]
    px.push([r, gg, bb, 0.299 * r + 0.587 * gg + 0.114 * bb])
  }
  px.sort((a, b) => b[3] - a[3])
  const bg = px.slice(0, Math.floor(px.length * 0.4)) // روشن‌ترین ۴۰٪ = زمینه
  const med = (k: 0 | 1 | 2) => bg.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(bg.length / 2)]
  const r = med(0), gr = med(1), bl = med(2)
  const max = Math.max(r, gr, bl), min = Math.min(r, gr, bl)
  // اشباع رنگ: سفیدِ زیر نور مایل به آبی/زرد (شب، تعادل رنگ گوشی) کم‌اشباع است و «رنگی» حساب نمی‌شود
  const sat = max > 0 ? (max - min) / max : 0
  if (sat < 0.4) return "personal"
  if (bl > r + 40 && bl >= gr - 25) return "diplomatic"
  if (r > 150 && gr > 120 && bl < gr - 50) return "public"
  if (r > gr + 50 && r > bl + 50) return "government"
  if (gr > r + 30 && gr > bl + 25) return "police"
  return "unknown"
}

async function readCharsIn(m: Loaded, source: CanvasImageSource, box: { x: number; y: number; w: number; h: number }) {
  // همان حاشیه‌ی زمان آموزش: ۸٪ افقی، ۱۶٪ عمودی
  const cx0 = Math.max(0, box.x - box.w * 0.08), cy0 = Math.max(0, box.y - box.h * 0.16)
  const cl = letterbox(source, cx0, cy0, box.w * 1.16, box.h * 1.32, CHAR_SIZE)
  const co = await run(m, m.chars, cl.tensor, CHAR_SIZE)
  return readCrop(m, nms(decode(co.data, co.dims, 0.2), 0.45))
}

function readCrop(m: Loaded, found: Det[]) {
  let chars = found
  if (chars.length > 8) chars = chars.sort((a, b) => b.score - a.score).slice(0, 8)
  chars.sort((a, b) => (a.x0 + a.x1) - (b.x0 + b.x1))

  const label = (d: Det) => m.classes[d.cls] ?? ""
  const letterIdx = chars.reduce((best, d, i) => (!DIGITS.has(label(d)) && (best < 0 || d.score > chars[best].score) ? i : best), -1)

  const read = (d: Det | undefined): CharRead =>
    d ? { value: label(d), score: d.score, margin: d.score - d.second } : { value: "", score: 0, margin: 0 }

  let left: Det[], right: Det[], letter: Det | undefined
  if (letterIdx >= 0) {
    left = chars.slice(0, letterIdx)
    right = chars.slice(letterIdx + 1)
    letter = chars[letterIdx]
  } else {
    // حرف پیدا نشد: جایگاه سوم را حرف فرض کن (با الگو بازخوانی می‌شود)
    left = chars.slice(0, 2)
    right = chars.slice(2)
    letter = undefined
  }
  const two = left.slice(-2)
  const three = right.slice(0, 3)
  const region = right.slice(3, 5)

  const list: CharRead[] = [
    read(two[0]), read(two[1]), read(letter),
    read(three[0]), read(three[1]), read(three[2]),
    read(region[0]), read(region[1]),
  ]
  // ارقام فقط رقم‌اند
  for (const i of [0, 1, 3, 4, 5, 6, 7]) if (list[i].value && !DIGITS.has(list[i].value)) list[i] = { ...list[i], score: list[i].score * 0.3 }

  const v = (i: number) => list[i].value
  const plate: Plate = { twoDigits: v(0) + v(1), letter: v(2), threeDigits: v(3) + v(4) + v(5), region: v(6) + v(7) }
  const complete = [0, 1, 3, 4, 5].every((i) => DIGITS.has(list[i].value) && list[i].score > 0.35) && !!plate.letter
  const confidence = list.reduce((s, c) => s + c.score, 0) / list.length
  // رتبه: کامل بودن، هر ۸ جایگاه (با کد شهر)، سپس اطمینان
  const filled = list.filter((c) => c.value).length
  const rank = (complete ? 2 : 0) + (filled === 8 ? 1 : 0) + confidence
  return { plate, list, complete, confidence, rank }
}