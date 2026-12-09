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

type ModelName = "plate" | "chars"
type RunOut = { data: Float32Array; dims: readonly number[] }
/** موتور اجرا (onnxruntime-web) */
interface Engine {
  has: Record<ModelName, boolean>
  run(name: ModelName, data: Float32Array, dims: number[]): Promise<RunOut>
}

const BASE = "/models/plate"
const PLATE_SIZE = 640
const CHAR_SIZE = 320
const DIGITS = new Set(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"])

type Box = { x: number; y: number; w: number; h: number }
interface Det { x0: number; y0: number; x1: number; y1: number; score: number; cls: number; second: number }
interface Loaded { engine: Engine; plate: boolean; classes: string[]; wide: boolean }

let loading: Promise<Loaded | null> | null = null

const MODELS: Record<ModelName, string> = { plate: `${BASE}/plate.onnx`, chars: `${BASE}/chars.onnx` }

/**
 * اجرا روی رشته‌ی اصلی با چند رشته‌ی WASM.
 * (اجرای چندرشته‌ای داخل Web Worker آزمایش شد ولی onnxruntime آنجا قفل می‌کرد؛ برای اینکه کادر
 * اسکنر هنگام خوانش نایستد، حرکتش با CSS روی رشته‌ی گرافیک مرورگر است — plate-scanner.tsx)
 */
async function mainEngine(threads: number): Promise<Engine> {
  const ort = await import("onnxruntime-web/wasm")
  ort.env.wasm.wasmPaths = "/ort/"
  ort.env.wasm.numThreads = threads
  const opts = { executionProviders: ["wasm"], graphOptimizationLevel: "all" as const }
  const [plate, chars] = await Promise.all([
    ort.InferenceSession.create(MODELS.plate, opts).catch(() => null),
    ort.InferenceSession.create(MODELS.chars, opts).catch(() => null),
  ])
  const sessions = { plate, chars }
  return {
    has: { plate: !!plate, chars: !!chars },
    async run(name, data, dims) {
      const s = sessions[name]!
      const res = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", data, dims) })
      const o = res[s.outputNames[0]]
      return { data: o.data as Float32Array, dims: o.dims }
    },
  }
}

/** بارگذاری تنبل (فقط وقتی اسکنر باز می‌شود)؛ اگر مدل یا مرورگر پشتیبانی نکند null */
export function loadPlateModel(): Promise<Loaded | null> {
  loading ??= (async () => {
    try {
      const threads = typeof crossOriginIsolated !== "undefined" && crossOriginIsolated
        ? Math.min(4, navigator.hardwareConcurrency || 2)
        : 1
      const [engine, classes] = await Promise.all([
        mainEngine(threads),
        fetch(`${BASE}/classes.json`).then((r) => r.json() as Promise<string[]>),
      ])
      if (!engine.has.chars) throw new Error("chars model failed to load")
      // آشکارساز پلاک اختیاری است؛ بدونش ناحیه‌ی کادر راهنما خودِ پلاک فرض می‌شود
      const m: Loaded = { engine, plate: engine.has.plate, classes, wide: engine.has.plate }
      // گرم کردن: اولین اجرای هر مدل (تخصیص حافظه و آماده‌سازی) چند برابر کندتر است؛
      // بهتر است این هزینه وقتی پرداخت شود که کاربر هنوز دارد دوربین را روی پلاک می‌گیرد
      await run(m, "chars", new Float32Array(3 * CHAR_SIZE * CHAR_SIZE).fill(0.45), CHAR_SIZE, CHAR_SIZE).catch(() => {})
      if (m.plate) {
        // آشکارساز پلاک ورودی با ابعاد متغیر دارد؛ اسکن زنده با ورودی پهن (۶۴۰×۲۵۶) ۲.۵ برابر سریع‌تر است.
        // اگر نسخه‌ی قدیمیِ مربعیِ مدل در حافظه‌ی مرورگر مانده باشد، همان ۶۴۰×۶۴۰ استفاده می‌شود
        m.wide = await run(m, "plate", new Float32Array(3 * PLATE_SIZE * 256).fill(0.45), PLATE_SIZE, 256).then(() => true, () => false)
      }
      return m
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

/** تصویر را با حفظ نسبت در قاب W×H قرار می‌دهد (حاشیه‌ی خاکستری مثل آموزش YOLO) */
function letterbox(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, W: number, H = W) {
  const r = Math.min(W / sw, H / sh)
  const w = Math.round(sw * r), h = Math.round(sh * r)
  const px = Math.floor((W - w) / 2), py = Math.floor((H - h) / 2)
  const c = canvas(W, H)
  const g = c.getContext("2d", { willReadFrequently: true })!
  g.fillStyle = "rgb(114,114,114)"
  g.fillRect(0, 0, W, H)
  g.imageSmoothingQuality = "high"
  g.drawImage(src, sx, sy, sw, sh, px, py, w, h)
  const d = g.getImageData(0, 0, W, H).data
  const n = W * H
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

function run(m: Pick<Loaded, "engine">, name: ModelName, tensor: Float32Array, W: number, H = W) {
  return m.engine.run(name, tensor, [1, 3, H, W])
}

export interface ModelRead extends PlateRead {
  /** کادر پلاک در مختصات منبع (برای برش/نمایش) */
  plateBox: { x: number; y: number; w: number; h: number }
  /** پلاک‌های دیگری که در همان تصویر پیدا شد (برای انتخاب کاربر وقتی چند خودرو در تصویر است) */
  others?: Box[]
}

/**
 * پلاک را در ناحیه‌ی roi از منبع پیدا و می‌خواند. اگر پلاکی نبود null.
 */
export async function recognizeWithModel(
  source: CanvasImageSource,
  roi: { x: number; y: number; w: number; h: number },
  opts: {
    /** مسیر سریع: اول فقط مدل کاراکتر روی خود ناحیه (کادر ثابت راهنما) */
    fast?: boolean
    /**
     * دنبال کردن پلاک در اسکن زنده: ناحیه کل تصویر دیده‌شده است و آشکارساز همیشه اجرا می‌شود
     * تا کادر روی پلاک بنشیند. prefer = کادر فریم قبل، تا با دو پلاک در تصویر کادر بین آن‌ها نپرد.
     */
    track?: { prefer?: Box | null }
  } = {},
): Promise<ModelRead | null> {
  const m = await loadPlateModel()
  if (!m) return null

  // مسیر سریع (اسکن زنده): پلاک معمولاً داخل کادر راهنماست؛ یک اجرای مدل کاراکتر روی خود کادر.
  // اگر هر ۸ جایگاه با اطمینان خوانده شد، آشکارساز پلاک لازم نیست.
  if (opts.fast && !opts.track) {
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
  let others: Box[] = []
  if (m.plate) {
    // ورودی پهن وقتی ناحیه پهن است (کادر راهنمای اسکن زنده)؛ ارتفاع مضرب ۳۲
    const H = m.wide ? Math.min(PLATE_SIZE, Math.max(64, Math.ceil((PLATE_SIZE * roi.h) / roi.w / 32) * 32)) : PLATE_SIZE
    const lb = letterbox(source, roi.x, roi.y, roi.w, roi.h, PLATE_SIZE, H)
    const po = await run(m, "plate", lb.tensor, PLATE_SIZE, H)
    const plates = nms(decode(po.data, po.dims, 0.3), 0.5)
    if (!plates.length) return null
    const toSrc = (d: Det): Det => ({
      ...d,
      x0: roi.x + (d.x0 - lb.px) / lb.r, y0: roi.y + (d.y0 - lb.py) / lb.r,
      x1: roi.x + (d.x1 - lb.px) / lb.r, y1: roi.y + (d.y1 - lb.py) / lb.r,
    })
    const prev = opts.track?.prefer
    const prevDet = prev ? ({ x0: prev.x, y0: prev.y, x1: prev.x + prev.w, y1: prev.y + prev.h } as Det) : null
    // پلاکِ مطمئن‌تر و بزرگ‌تر (پلاک مشتری معمولاً نزدیک دوربین است)؛ در دنبال کردن، همان پلاکِ فریم قبل
    const rankOf = (d: Det) => d.score * Math.sqrt((d.x1 - d.x0) * (d.y1 - d.y0)) * (prevDet ? 1 + 2 * iou(d, prevDet) : 1)
    const ranked = plates.map(toSrc).sort((a, b) => rankOf(b) - rankOf(a))
    const p = ranked[0]
    bx0 = p.x0; by0 = p.y0; bx1 = p.x1; by1 = p.y1
    // بقیه‌ی پلاک‌های مطمئن و نه خیلی کوچک (پلاکِ خیلی دور خواندنی نیست)
    others = ranked.slice(1)
      .filter((d) => d.score >= 0.45 && d.x1 - d.x0 >= 40)
      .map((d) => ({ x: d.x0, y: d.y0, w: d.x1 - d.x0, h: d.y1 - d.y0 }))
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
  if (opts.track) {
    // ناحیه کل تصویر است؛ به‌جایش کادر پلاک کمی بزرگ‌تر از دو طرف
    const x = Math.max(roi.x, bx0 - bw * 0.12), y = Math.max(roi.y, by0 - bh * 0.2)
    candidates.push({ x, y, w: Math.min(roi.x + roi.w - x, bw * 1.4), h: Math.min(roi.y + roi.h - y, bh * 1.4) })
  } else if (bw > roi.w * 0.45) candidates.push({ x: roi.x, y: roi.y, w: roi.w, h: roi.h })

  let best: ReturnType<typeof readCrop> | null = null
  for (const box of candidates) {
    const r = await readCharsIn(m, source, box)
    if (!best || r.rank > best.rank) best = r
    // اسکن زنده: اگر همین برش هر ۸ جایگاه را با اطمینان خواند، برش‌های دیگر لازم نیست
    if ((opts.fast || opts.track) && r.complete && r.list.every((c) => c.value && c.score >= 0.5)) break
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
    others,
  }
}

/**
 * رنگ زمینه‌ی پلاک (میانه‌ی روشن‌ترین پیکسل‌ها، یعنی زمینه نه حروف) → نوع پلاک.
 * سفید: شخصی · زرد: عمومی/تاکسی · قرمز: دولتی · سبز: انتظامی · آبی روشن: سیاسی
 * (قاعده‌ی مبتنی بر رنگ کل پلاک آزمایش شد ولی روی ۹٬۴۸۵ پلاک آزمون ۷–۱۰٪ پلاک‌های سفید را رنگی
 * می‌دید؛ پلاک‌های سبز کم‌رنگ هم با رنگ قابل تشخیص نبودند. حرف پ/ث با آموزش درست می‌شود.)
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
  const co = await run(m, "chars", cl.tensor, CHAR_SIZE)
  return readCrop(m, nms(decode(co.data, co.dims, 0.2), 0.45))
}

function readCrop(m: Loaded, found: Det[]) {
  // نوشته‌های ریزِ روی پلاک (مثل «13BB111-10» زیر ارقام) کاراکتر پلاک نیستند؛ کاراکترهای واقعی
  // تقریباً هم‌قدند. روی ۹٬۴۸۵ پلاک آزمون بی‌اثر بود (۹۵٫۷۴٪ در برابر ۹۵٫۷۵٪) ولی جای رقم کم‌رنگ را
  // در پلاک‌هایی که نوشته‌ی ریز دارند نمی‌گیرد
  if (found.length >= 3) {
    const hs = found.map((d) => d.y1 - d.y0).sort((a, b) => a - b)
    const mh = hs[hs.length >> 1]
    found = found.filter((d) => d.y1 - d.y0 >= 0.45 * mh)
  }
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