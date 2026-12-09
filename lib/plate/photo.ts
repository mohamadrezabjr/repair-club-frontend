/**
 * نقطه‌ی ورود مشترک خواندن پلاک (اسکنر زنده، عکس، و صفحه‌ی آزمایش).
 *
 * اول مدل آموزش‌دیده (lib/plate/model.ts)؛ اگر مدل در دسترس نبود یا خوانش ناقص بود،
 * روش قبلی (مقایسه با الگوها) اجرا می‌شود و بهترین نتیجه برمی‌گردد.
 * اگر مدل درباره‌ی «حرف» مطمئن نیست (حروف کم‌داده مثل D/S/ژ)، فقط حرف با الگو بازخوانی می‌شود.
 */
import { loadPlateModel, recognizeWithModel } from "@/lib/plate/model"
import { recognizePlate, type PlateRead, type RecognizeOptions } from "@/lib/plate/recognizer"

type Src = Parameters<typeof recognizePlate>[0]
type Roi = { x: number; y: number; w: number; h: number }

export function photoRois(W: number, H: number): Roi[] {
  return [
    { x: 0, y: 0, w: W, h: H },
    { x: 0, y: H * 0.25, w: W, h: H * 0.5 },
    { x: 0, y: H * 0.45, w: W, h: H * 0.5 },
    { x: 0, y: H * 0.05, w: W, h: H * 0.5 },
    { x: W * 0.1, y: H * 0.35, w: W * 0.8, h: H * 0.3 },
  ]
}

export function readScore(r: PlateRead) {
  return (r.complete ? 1 : 0) + r.confidence
}

const LETTER_SURE = 0.5

/** خواندن پلاک در یک ناحیه: مدل، با جایگزینِ الگو */
export async function readPlate(
  src: Src,
  roi: Roi,
  opts: Pick<RecognizeOptions, "debugCanvas"> & {
    /** اسکن زنده: سرعت مهم‌تر است؛ رأی‌گیری بین فریم‌ها جای بازخوانی با روش قبلی را می‌گیرد */
    live?: boolean
    /** دنبال کردن پلاک در کل تصویر (کادر روی پلاک می‌نشیند)؛ کادر فریم قبل */
    track?: { prefer?: Roi | null }
  } = {},
): Promise<PlateRead | null> {
  const modelReady = !!(await loadPlateModel())
  const m = modelReady ? await recognizeWithModel(src as CanvasImageSource, roi, { fast: opts.live, track: opts.track }).catch(() => null) : null
  if (opts.live && modelReady) return m
  if (m?.complete) {
    if (m.chars[2].score < LETTER_SURE) {
      // حرف را روی همان کادر پلاک با روش الگو هم بخوان و مطمئن‌تر را نگه دار
      const pad = { x: m.plateBox.w * 0.1, y: m.plateBox.h * 0.4 }
      const t = await recognizePlate(src, {
        roi: { x: Math.max(0, m.plateBox.x - pad.x), y: Math.max(0, m.plateBox.y - pad.y), w: m.plateBox.w + pad.x * 2, h: m.plateBox.h + pad.y * 2 },
      }).catch(() => null)
      const tl = t?.chars[2]
      if (tl?.value && tl.score > m.chars[2].score) {
        m.chars[2] = tl
        m.plate = { ...m.plate, letter: tl.value }
      }
    }
    return m
  }
  const t = await recognizePlate(src, { roi, debugCanvas: opts.debugCanvas })
  if (m && (!t || readScore(m) >= readScore(t))) return m
  return t
}

export async function recognizePhoto(
  src: Src & { width: number; height: number },
  opts: Pick<RecognizeOptions, "debugCanvas"> = {},
): Promise<{ read: PlateRead | null; roi: Roi | null }> {
  // مدل خودش پلاک را در کل عکس پیدا می‌کند
  const full = { x: 0, y: 0, w: src.width, h: src.height }
  const first = await readPlate(src, full, opts)
  if (first?.complete && first.confidence > 0.6) return { read: first, roi: full }
  // روش قبلی به نوارهای افقی نیاز دارد
  let best: PlateRead | null = first
  let bestRoi: Roi | null = first ? full : null
  for (const roi of photoRois(src.width, src.height).slice(1)) {
    const r = await readPlate(src, roi)
    if (r && (!best || readScore(r) > readScore(best))) {
      best = r
      bestRoi = roi
    }
  }
  if (best && bestRoi && opts.debugCanvas) await recognizePlate(src, { roi: bestRoi, debugCanvas: opts.debugCanvas })
  return { read: best, roi: bestRoi }
}
