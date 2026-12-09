"use client"

/**
 * آزمایشگاه تشخیص پلاک (فقط محیط توسعه).
 * حالت «پلاک از حروف واقعی» به نمونه‌ی محلی Iranis در public/dev-iranis نیاز دارد (در پروژه نیست).
 * پلاک‌های مصنوعی با فونتی متفاوت از الگوها می‌سازد، اعوجاج واقعی (چرخش، تاری، نویز،
 * نور ناهمگون، فشرده‌سازی JPEG) اعمال می‌کند و دقت تشخیص را گزارش می‌دهد.
 */
import { notFound } from "next/navigation"
import { useRef, useState , useEffect } from "react"
import { Button } from "@/components/ui/button"
import { recognizePlate, learnFromRead, clearLearned, learnedCount, loadTemplates, classifyFeature } from "@/lib/plate/recognizer"
import { readPlate, recognizePhoto } from "@/lib/plate/photo"
import { LETTER_CLASSES } from "@/lib/plate/recognizer"
import { PlateScanner } from "@/components/plate-scanner"

/**
 * دوربین ساختگی برای آزمودن خودِ اسکنر: تصویر پلاک با لرزش کوچک (مثل دست) به‌جای دوربین.
 * window.__plateLab.fakeCamera(url) و بعد باز کردن اسکنر از دکمه‌ی «اسکنر با دوربین ساختگی».
 */
let fakeTimer: ReturnType<typeof setInterval> | null = null
/** move: دامنه‌ی حرکت دایره‌ای تصویر (پیکسل) برای آزمودن دنبال کردن کادر؛ مکان فعلی در window.__fakeCamPos */
function installFakeCamera(url: string, opts: { move?: number; scale?: number } = {}) {
  const img = new Image()
  img.src = url
  const c = document.createElement("canvas")
  c.width = 1280
  c.height = 720
  const g = c.getContext("2d")!
  const t0 = performance.now()
  const draw = () => {
    const t = (performance.now() - t0) / 1000
    g.fillStyle = "#333"
    g.fillRect(0, 0, c.width, c.height)
    if (img.complete && img.naturalWidth) {
      const s = Math.min(c.width / img.naturalWidth, c.height / img.naturalHeight) * (opts.scale ?? 1)
      const w = img.naturalWidth * s, h = img.naturalHeight * s
      const a = opts.move ?? 0
      // لرزش کوچک دست + حرکت دایره‌ای اختیاری
      const dx = Math.sin(t * 9) * 4 + Math.cos(t * Math.PI) * a
      const dy = Math.cos(t * 7) * 3 + Math.sin(t * Math.PI) * a * 0.5
      ;(window as unknown as { __fakeCamPos: unknown }).__fakeCamPos = { dx, dy, w, h, t }
      g.drawImage(img, (c.width - w) / 2 + dx, (c.height - h) / 2 + dy, w, h)
    }
  }
  draw()
  // setInterval به‌جای requestAnimationFrame تا در زبانه‌ی پنهان هم فریم تولید شود
  if (fakeTimer) clearInterval(fakeTimer)
  fakeTimer = setInterval(draw, 33)
  const stream = c.captureStream(30)
  navigator.mediaDevices.getUserMedia = async () => stream
}

const FA = "۰۱۲۳۴۵۶۷۸۹"
const TEST_FONTS = ["Noto Kufi Arabic", "Noto Sans Arabic", "DejaVu Sans"]

interface Sample {
  truth: string // d1 d2 L d3 d4 d5 r1 r2 (letter as-is)
  read: string
  ok: boolean
  charsOk: number
  font: string
  debug: string
  scene: string
}

// تصادفیِ قابل تکرار (seed ثابت) تا مقایسه‌ی دو نسخه روی همان ۴۰ پلاک باشد
let seed = 1
function rng() {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
function rand(a: number, b: number) {
  return a + rng() * (b - a)
}
function pick<T>(xs: T[]): T {
  return xs[Math.floor(rng() * xs.length)]
}

const SCHEMES = [
  { bg: "#f8f8f4", fg: "#111", w: 6 }, // شخصی
  { bg: "#f5d000", fg: "#111", w: 2 }, // عمومی/تاکسی
  { bg: "#c8102e", fg: "#fff", w: 1 }, // دولتی
  { bg: "#0f5132", fg: "#fff", w: 1 }, // انتظامی
  { bg: "#1f4e9e", fg: "#fff", w: 1 }, // سیاسی
]

// ── پلاک از حروف واقعی (برش‌های آزمونی Iranis که در ساخت الگو استفاده نشده‌اند) ──
const REAL_LETTER_DIR: Record<string, string> = {
  "الف": "A", "ب": "B", "پ": "P", "ج": "J", "ه": "H", "د": "D", "س": "Sin", "ص": "Sad", "ط": "T",
  "ق": "Gh", "ل": "L", "م": "M", "ن": "N", "و": "V", "ی": "Y", "ع": "PuV", "ت": "Taxi",
}
let realIndex: Record<string, { test: string[] }> | null = null
async function realGlyph(dir: string): Promise<HTMLImageElement> {
  realIndex ??= await (await fetch("/dev-iranis/index.json")).json()
  const list = realIndex![dir].test
  const img = new Image()
  img.src = "/dev-iranis/" + list[Math.floor(rng() * list.length)]
  await img.decode()
  return img
}

async function drawRealPlate(digits: string, letter: string): Promise<HTMLCanvasElement> {
  const W = 1040, H = 220
  const c = document.createElement("canvas")
  c.width = W
  c.height = H
  const g = c.getContext("2d")!
  g.fillStyle = "#f4f4ee"
  g.beginPath()
  g.roundRect(0, 0, W, H, 18)
  g.fill()
  g.lineWidth = 8
  g.strokeStyle = "#111"
  g.stroke()
  g.fillStyle = "#0b3d91"
  g.fillRect(6, 6, W * 0.09, H - 12)
  g.fillStyle = "#111"
  g.fillRect(W * 0.775, 6, 6, H - 12)
  // فقط «شکل» کاراکتر واقعی (جدا شده با Otsu، مثل اسکنر) روی زمینه‌ی یکنواخت پلاک
  const put = async (dir: string, cx: number, cy: number, h: number) => {
    const img = await realGlyph(dir)
    const w = Math.max(4, Math.round((img.naturalWidth / img.naturalHeight) * h))
    const t = document.createElement("canvas")
    t.width = w
    t.height = Math.round(h)
    const tg = t.getContext("2d")!
    tg.imageSmoothingQuality = "high"
    tg.drawImage(img, 0, 0, t.width, t.height)
    const id = tg.getImageData(0, 0, t.width, t.height)
    const n = t.width * t.height
    const gray = new Float32Array(n)
    const hist = new Array(256).fill(0)
    for (let i = 0; i < n; i++) {
      const v = Math.round(0.299 * id.data[i * 4] + 0.587 * id.data[i * 4 + 1] + 0.114 * id.data[i * 4 + 2])
      gray[i] = v
      hist[v]++
    }
    let sumAll = 0
    for (let i = 0; i < 256; i++) sumAll += i * hist[i]
    let sumB = 0, wB = 0, best = -1, th = 127
    for (let k = 0; k < 256; k++) {
      wB += hist[k]
      if (!wB) continue
      const wF = n - wB
      if (!wF) break
      sumB += k * hist[k]
      const mB = sumB / wB, mF = (sumAll - sumB) / wF
      const bt = wB * wF * (mB - mF) ** 2
      if (bt > best) { best = bt; th = k }
    }
    let border = 0, bn = 0
    for (let x = 0; x < t.width; x++) { border += gray[x] + gray[(t.height - 1) * t.width + x]; bn += 2 }
    const dark = border / bn > th
    for (let i = 0; i < n; i++) {
      // لبه‌ی نرم: میزان «جوهر» از فاصله تا آستانه
      const ink = dark ? (th - gray[i]) / 25 : (gray[i] - th) / 25
      const a = Math.max(0, Math.min(1, 0.5 + ink))
      id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 20
      id.data[i * 4 + 3] = Math.round(a * 255)
    }
    tg.putImageData(id, 0, 0)
    g.drawImage(t, cx - w / 2, cy - h / 2)
  }
  const main = [digits[0], digits[1], "L", digits[2], digits[3], digits[4]]
  const xs = [0.15, 0.24, 0.37, 0.5, 0.59, 0.68]
  for (let i = 0; i < 6; i++) {
    const ch = main[i]
    if (i === 2) await put(REAL_LETTER_DIR[letter], W * xs[i], H * 0.54, H * 0.6)
    // صفرِ واقعی پلاک کوچک است
    else await put(ch, W * xs[i], H * 0.54, ch === "0" ? H * 0.22 : H * 0.66)
  }
  g.font = "bold 34px sans-serif"
  g.textAlign = "center"
  g.fillStyle = "#111"
  g.fillText("ایران", W * 0.885, H * 0.2)
  for (const [i, x] of [[5, 0.85], [6, 0.93]] as const) {
    const ch = digits[i]
    await put(ch, W * x, H * 0.64, ch === "0" ? H * 0.18 : H * 0.5)
  }
  return c
}

function drawPlate(digits: string, letter: string, font: string): HTMLCanvasElement {
  const pool = SCHEMES.flatMap((sc) => Array(sc.w).fill(sc))
  const scheme = letter === "D" || letter === "S" ? SCHEMES[4] : pick(pool)
  const W = 1040, H = 220
  const c = document.createElement("canvas")
  c.width = W
  c.height = H
  const g = c.getContext("2d")!
  g.fillStyle = scheme.bg
  g.beginPath()
  g.roundRect(0, 0, W, H, 18)
  g.fill()
  g.lineWidth = 8
  g.strokeStyle = scheme.fg
  g.stroke()
  // نوار آبی
  g.fillStyle = "#0b3d91"
  g.fillRect(6, 6, W * 0.09, H - 12)
  g.fillStyle = "#fff"
  g.font = "bold 22px sans-serif"
  g.textAlign = "center"
  g.fillText("I.R.", W * 0.045 + 6, H - 60)
  g.fillText("IRAN", W * 0.045 + 6, H - 28)
  // جداکننده‌ی کد شهر
  g.fillStyle = scheme.fg
  g.fillRect(W * 0.775, 6, 6, H - 12)
  g.fillStyle = scheme.fg
  g.textBaseline = "middle"
  const big = `bold 150px "${font}"`
  g.font = big
  const xs = [0.15, 0.24, 0.37, 0.5, 0.59, 0.68]
  const main = [digits[0], digits[1], letter, digits[2], digits[3], digits[4]]
  // مثل پلاک واقعی: هر کاراکتر در خانه‌ی ثابت خودش (با فاصله از همسایه) جا می‌شود
  const cell = (text: string, x: number, y: number, fontCss: string, maxW: number) => {
    g.font = fontCss
    const mw = g.measureText(text).width
    g.save()
    g.translate(x, y)
    if (mw > maxW) g.scale(maxW / mw, 1)
    g.fillText(text, 0, 0)
    g.restore()
  }
  main.forEach((ch, i) => {
    const isLetter = i === 2
    const css = isLetter ? `bold ${letter.length > 1 ? 96 : 130}px ${/[A-Z]/.test(letter) ? "sans-serif" : `"${font}"`}` : big
    cell(isLetter ? ch : FA[Number(ch)], W * xs[i], H * 0.54, css, W * (isLetter ? 0.11 : 0.075))
  })
  g.font = `bold 34px "${font}"`
  g.fillText("ایران", W * 0.885, H * 0.22)
  cell(FA[Number(digits[5])], W * 0.85, H * 0.64, `bold 110px "${font}"`, W * 0.06)
  cell(FA[Number(digits[6])], W * 0.93, H * 0.64, `bold 110px "${font}"`, W * 0.06)
  return c
}

async function makeScene(plate: HTMLCanvasElement, hard: boolean): Promise<HTMLCanvasElement> {
  const SW = 1280, SH = 720
  const s = document.createElement("canvas")
  s.width = SW
  s.height = SH
  const g = s.getContext("2d")!
  // پس‌زمینه‌ی خودرو با گرادیان و نویز
  const grad = g.createLinearGradient(0, 0, SW, SH)
  grad.addColorStop(0, `hsl(${rand(0, 360)},10%,${rand(20, 45)}%)`)
  grad.addColorStop(1, `hsl(${rand(0, 360)},10%,${rand(35, 65)}%)`)
  g.fillStyle = grad
  g.fillRect(0, 0, SW, SH)
  const pw = SW * rand(hard ? 0.45 : 0.6, hard ? 0.7 : 0.8)
  const ph = pw * (220 / 1040)
  g.save()
  g.translate(SW / 2 + rand(-40, 40), SH / 2 + rand(-25, 25))
  g.rotate(((hard ? rand(-5, 5) : rand(-2, 2)) * Math.PI) / 180)
  g.filter = `blur(${hard ? rand(0.6, 1.6) : rand(0, 0.8)}px) brightness(${rand(0.75, 1.15)})`
  g.drawImage(plate, -pw / 2, -ph / 2, pw, ph)
  g.restore()
  g.filter = "none"
  // سایه/نور ناهمگون
  const shade = g.createLinearGradient(0, 0, SW, 0)
  shade.addColorStop(0, `rgba(0,0,0,${rand(0, hard ? 0.35 : 0.15)})`)
  shade.addColorStop(1, `rgba(255,255,255,${rand(0, 0.1)})`)
  g.fillStyle = shade
  g.fillRect(0, 0, SW, SH)
  // نویز
  const img = g.getImageData(0, 0, SW, SH)
  const amp = hard ? 22 : 10
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rng() - 0.5) * amp
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n
  }
  g.putImageData(img, 0, 0)
  // فشرده‌سازی JPEG مثل دوربین
  const url = s.toDataURL("image/jpeg", hard ? 0.55 : 0.75)
  const im = new Image()
  im.src = url
  await im.decode()
  const out = document.createElement("canvas")
  out.width = SW
  out.height = SH
  out.getContext("2d")!.drawImage(im, 0, 0)
  return out
}

export default function PlateLab() {
  const [scanOpen, setScanOpen] = useState(false)
  const [scanResult, setScanResult] = useState("")
  // آزمایش روی عکس‌های واقعی از کنسول/ابزار: window.__plateLab.run(url)
  useEffect(() => {
    ;(window as unknown as { __plateLab: unknown }).__plateLab = {
      async run(url: string) {
        const img = await new Promise<HTMLImageElement>((res, rej) => {
          const i = new Image()
          i.onload = () => res(i)
          i.onerror = rej
          i.src = url
        })
        const c = document.createElement("canvas")
        c.width = img.naturalWidth
        c.height = img.naturalHeight
        c.getContext("2d")!.drawImage(img, 0, 0)
        const dbg = document.createElement("canvas")
        const { read, roi } = await recognizePhoto(c, { debugCanvas: dbg })
        return {
          roi,
          engine: read && "plateBox" in read ? "model" : read ? "template" : null,
          plateBox: read && "plateBox" in read ? Object.values((read as unknown as { plateBox: Record<string, number> }).plateBox).map(Math.round).join(",") : null,
          size: `${img.naturalWidth}x${img.naturalHeight}`,
          plate: read?.plate,
          complete: read?.complete,
          kind: read?.kind,
          confidence: read && +read.confidence.toFixed(2),
          chars: read?.chars.map((ch) => `${ch.value}:${ch.score.toFixed(2)}/${ch.margin.toFixed(2)}`),
          debug: dbg.width ? dbg.toDataURL("image/png") : null,
        }
      },
      fakeCamera: installFakeCamera,
      /** مسیر دنبال کردن اسکن زنده (کل تصویر) روی یک عکس */
      async runTrack(url: string) {
        const img = await new Promise<HTMLImageElement>((res, rej) => {
          const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url
        })
        const c = document.createElement("canvas")
        c.width = img.naturalWidth; c.height = img.naturalHeight
        c.getContext("2d")!.drawImage(img, 0, 0)
        const t0 = performance.now()
        const r = await readPlate(c, { x: 0, y: 0, w: c.width, h: c.height }, { live: true, track: {} })
        return {
          ms: Math.round(performance.now() - t0),
          plateBox: r && "plateBox" in r ? Object.values((r as unknown as { plateBox: Record<string, number> }).plateBox).map(Math.round).join(",") : null,
          chars: r?.chars.map((ch) => `${ch.value}:${ch.score.toFixed(2)}`),
        }
      },
      /** همان مسیر اسکن زنده (مسیر سریع، بدون روش قبلی) روی کل عکس به‌عنوان کادر راهنما */
      async runLive(url: string) {
        const img = await new Promise<HTMLImageElement>((res, rej) => {
          const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url
        })
        const c = document.createElement("canvas")
        c.width = img.naturalWidth; c.height = img.naturalHeight
        c.getContext("2d")!.drawImage(img, 0, 0)
        const t0 = performance.now()
        const r = await readPlate(c, { x: 0, y: 0, w: c.width, h: c.height }, { live: true })
        return { plate: r?.plate, ms: Math.round(performance.now() - t0), complete: r?.complete, minScore: r ? +Math.min(...r.chars.map((ch) => ch.score)).toFixed(2) : 0 }
      },
      /** سرعت اجرای یک مدل ONNX در مرورگر (میانگین n اجرا، بعد از یک اجرای گرم‌کردن) */
      async bench(url: string, size: number, n = 5, threads = 1) {
        const ort = await import("onnxruntime-web/wasm")
        ort.env.wasm.wasmPaths = "/ort/"
        ort.env.wasm.numThreads = threads
        const t0 = performance.now()
        const sess = await ort.InferenceSession.create(url, { executionProviders: ["wasm"], graphOptimizationLevel: "all" })
        const load = performance.now() - t0
        const input = new ort.Tensor("float32", new Float32Array(3 * size * size).fill(0.5), [1, 3, size, size])
        await sess.run({ [sess.inputNames[0]]: input })
        const t1 = performance.now()
        for (let i = 0; i < n; i++) await sess.run({ [sess.inputNames[0]]: input })
        return { url, loadMs: Math.round(load), runMs: Math.round((performance.now() - t1) / n), threads: ort.env.wasm.numThreads }
      },
      /** رتبه‌بندی کلاس‌های حرف برای این عکس (جدا: الگوی واقعی / فونت / یادگرفته) */
      async letterRank(url: string) {
        const img = await new Promise<HTMLImageElement>((res, rej) => {
          const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url
        })
        const c = document.createElement("canvas")
        c.width = img.naturalWidth; c.height = img.naturalHeight
        c.getContext("2d")!.drawImage(img, 0, 0)
        const { read } = await recognizePhoto(c)
        const f = read?.features[2]
        if (!f) return null
        const t = await loadTemplates()
        const rank = (pool: typeof t.letters) => {
          const classes = [...new Set(pool.map((x) => x.cls))]
          return classes
            .map((cls) => [cls, +classifyFeature(f, pool.filter((x) => x.cls === cls)).score.toFixed(3)] as const)
            .sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x.join(":")).join("  ")
        }
        return {
          aspect: +f.aspect.toFixed(2),
          real: rank(t.letters.filter((x) => x.weight == null)),
          font: rank(t.letters.filter((x) => x.weight != null)),
          learned: learnedCount(),
        }
      },
    }
  }, [])
  if (process.env.NODE_ENV === "production") notFound()
  const [samples, setSamples] = useState<Sample[]>([])
  const [running, setRunning] = useState(false)
  const [hard, setHard] = useState(false)
  const [learnFont, setLearnFont] = useState(TEST_FONTS[0])
  const stats = useRef({ ms: 0 })

  async function run(n: number, learnFirst = 0, fixedFont = false, real = false) {
    setRunning(true)
    clearLearned()
    seed = 20261206
    await document.fonts.ready
    // اطمینان از بارگذاری فونت‌های آزمایش
    for (const f of TEST_FONTS) await document.fonts.load(`bold 40px "${f}"`, "۱۲۳ب")
    const out: Sample[] = []
    let totalMs = 0
    // مرحله‌ی یادگیری: شبیه‌سازی «تأیید کاربر» روی چند پلاک (همان فونتِ پلاک‌های آزمون)
    for (let k = 0; k < learnFirst; k++) {
      const digits = Array.from({ length: 7 }, (_, i) => String(Math.floor(rand(i === 0 || i === 2 || i === 5 ? 1 : 0, 10)))).join("")
      const letter = pick(LETTER_CLASSES)
      const scene = await makeScene(drawPlate(digits, letter, learnFont), false)
      const read = await recognizePlate(scene, { roi: { x: 64, y: 216, w: 1152, h: 288 } })
      if (read) learnFromRead(read, { twoDigits: digits.slice(0, 2), letter, threeDigits: digits.slice(2, 5), region: digits.slice(5, 7) })
    }
    for (let k = 0; k < n; k++) {
      const digits =
        String(Math.floor(rand(1, 10))) + String(Math.floor(rand(0, 10))) +
        String(Math.floor(rand(1, 10))) + String(Math.floor(rand(0, 10))) + String(Math.floor(rand(0, 10))) +
        String(Math.floor(rand(1, 10))) + String(Math.floor(rand(0, 10)))
      const letter = real ? pick(Object.keys(REAL_LETTER_DIR)) : pick(LETTER_CLASSES)
      const font = real ? "Iranis (واقعی)" : learnFirst || fixedFont ? learnFont : pick(TEST_FONTS)
      const scene = await makeScene(real ? await drawRealPlate(digits, letter) : drawPlate(digits, letter, font), hard)
      const dbg = document.createElement("canvas")
      // کادر راهنما مثل اسکنر: ۹۰٪ عرض، ۴۰٪ ارتفاع وسط
      const roi = { x: 1280 * 0.05, y: 720 * 0.3, w: 1280 * 0.9, h: 720 * 0.4 }
      const t0 = performance.now()
      const read = await recognizePlate(scene, { roi, debugCanvas: dbg })
      totalMs += performance.now() - t0
      const truthArr = [digits[0], digits[1], letter, digits[2], digits[3], digits[4], digits[5], digits[6]]
      const readArr = read ? read.chars.map((c) => c.value) : Array(8).fill("")
      const charsOk = truthArr.filter((t, i) => t === readArr[i]).length
      out.push({
        truth: truthArr.join(" "),
        read: readArr.map((x) => x || "∅").join(" "),
        ok: charsOk === 8,
        charsOk,
        font,
        debug: dbg.width > 1 ? dbg.toDataURL() : "",
        scene: scene.toDataURL("image/jpeg", 0.5),
      })
    }
    stats.current.ms = totalMs / n
    setSamples(out)
    setRunning(false)
  }

  const full = samples.filter((s) => s.ok).length
  const chars = samples.reduce((a, s) => a + s.charsOk, 0)
  const digitOnly = samples.filter((s) => {
    const t = s.truth.split(" "), r = s.read.split(" ")
    return [0, 1, 3, 4, 5].every((i) => t[i] === r[i])
  }).length

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6" dir="rtl">
      <h1 className="text-xl font-bold">آزمایشگاه تشخیص پلاک</h1>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => run(40)} disabled={running}>اجرای ۴۰ نمونه</Button>
        <Button onClick={() => run(40, 0, false, true)} disabled={running}>پلاک از حروف واقعی</Button>
        <Button variant="outline" onClick={() => run(40, 0, true)} disabled={running}>فقط این فونت، بدون یادگیری</Button>
        <Button variant="outline" onClick={() => run(40, 8)} disabled={running}>پس از ۸ تأیید (یادگیری)</Button>
        <select value={learnFont} onChange={(e) => setLearnFont(e.target.value)} className="h-9 rounded border px-2 text-sm">
          {TEST_FONTS.map((f) => <option key={f}>{f}</option>)}
        </select>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={hard} onChange={(e) => setHard(e.target.checked)} /> شرایط سخت
        </label>
        {running && <span className="text-sm text-muted-foreground">در حال اجرا…</span>}
        <Button variant="outline" onClick={() => { setScanResult(""); setScanOpen(true) }}>اسکنر با دوربین ساختگی</Button>
        {scanResult && <span id="scan-result" className="text-sm">{scanResult}</span>}
      </div>
      <PlateScanner
        open={scanOpen}
        onOpenChange={setScanOpen}
        onResult={(r) => setScanResult(`${r.plate.twoDigits} ${r.plate.letter} ${r.plate.threeDigits} / ${r.plate.region}`)}
      />
      {samples.length > 0 && (
        <div id="lab-summary" className="rounded-lg border p-3 text-sm">
          پلاک کامل درست: {full}/{samples.length} · ارقام اصلی درست: {digitOnly}/{samples.length} · کاراکترها:{" "}
          {chars}/{samples.length * 8} · خطای هر جایگاه [d1 d2 L d3 d4 d5 r1 r2]: {JSON.stringify(
            [0, 1, 2, 3, 4, 5, 6, 7].map((i) => samples.filter((x) => x.truth.split(" ")[i] !== x.read.split(" ")[i]).length),
          )} · نمونه‌ی خطاها: {JSON.stringify(
            samples.flatMap((x) => {
              const t = x.truth.split(" "), r = x.read.split(" ")
              return t.map((c, i) => (c !== r[i] ? `${i}:${c}>${r[i]}` : null)).filter(Boolean)
            }).slice(0, 40),
          )} · میانگین زمان هر فریم: {stats.current.ms.toFixed(0)}ms · الگوهای یادگرفته: {learnedCount()}
        </div>
      )}
      <ul className="space-y-3">
        {samples.filter((s) => !s.ok).slice(0, 12).map((s, i) => (
          <li key={i} className="space-y-1 rounded-lg border p-2 text-xs">
            <div>واقعی: {s.truth} — خوانده: {s.read} — فونت: {s.font}</div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {s.debug && <img src={s.debug} alt="" className="max-w-full border" />}
          </li>
        ))}
      </ul>
    </div>
  )
}
