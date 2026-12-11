"use client"

/**
 * اسکنر پلاک با دوربین — آفلاین، زنده و با رأی‌گیری بین فریم‌ها.
 *
 *  - پلاک در کل تصویر پیدا می‌شود و کادر روی آن می‌نشیند و با تکان گوشی همراهش جابه‌جا می‌شود.
 *    تا پلاکی پیدا نشده، کادر راهنمای ثابت (هم‌نسبت پلاک ایرانی ۴.۷:۱) وسط تصویر است.
 *  - فریم‌ها پشت‌سرهم خوانده می‌شوند؛ وقتی دو فریم روی همه‌ی ارقام توافق کنند نتیجه قفل می‌شود
 *    (لرزش دست/تاری یک فریم نتیجه را خراب نمی‌کند). خوانشِ بسیار مطمئن (همه‌ی ۸ کاراکتر ≥ ۰٫۸۴،
 *    روی داده‌ی آزمون ۹۹٫۸٪ درست) همان لحظه قفل می‌شود.
 *  - چراغ‌قوه و زوم (اگر گوشی پشتیبانی کند).
 *  - اگر دوربین زنده در دسترس نباشد (مثلاً سایت روی http باز شده)، از «عکس گرفتن با
 *    دوربین گوشی» استفاده می‌شود که روی http هم کار می‌کند و پلاک داخل عکس خودکار پیدا می‌شود.
 *  - در پایان کاربر نتیجه را می‌بیند و در صورت نیاز اصلاح می‌کند.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { Camera, Check, Flashlight, Pencil, FlashlightOff, ImagePlus, Loader2, RotateCcw, ScanLine, Server, X, ZoomIn } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { LicensePlate } from "@/components/license-plate"
import { http } from "@/lib/http"
import { PlateConsensus } from "@/lib/plate/consensus"
import { learnFromRead, loadTemplates, PLATE_KIND_LABEL, type CharRead, type PlateRead } from "@/lib/plate/recognizer"
import { readPlate, recognizePhoto } from "@/lib/plate/photo"
import { loadPlateModel, type ModelRead } from "@/lib/plate/model"
import { toFa } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Plate } from "@/lib/types"

const GUIDE_W = 0.86 // عرض کادر نسبت به عرض ویدیو
const PLATE_RATIO = 4.73
/**
 * ناحیه‌ی اسکن ثابت روی تصویر (نسبت به قاب). پلاک فقط داخل همین ناحیه جستجو و دنبال می‌شود، نه کل
 * تصویر دوربین؛ تا پلاک خودروهای کناری یا پشتی خوانده نشود. بیرونش تیره است.
 */
const ZONE_W = 0.94
const ZONE_H = 0.6
// فاصله‌ی بین فریم‌ها: مدل آموزش‌دیده سبک است؛ روش الگو (پشتیبان) سنگین‌تر است و فاصله‌ی بیشتری می‌خواهد
const SCAN_INTERVAL_MODEL = 40
const SCAN_INTERVAL_TEMPLATE = 220
/** حداقل اطمینان هر ۸ کاراکتر برای قفل با یک فریم */
const INSTANT_LOCK = 0.84
/** اگر حرف/کد شهر پایدار نشد، بعد از این مدت با علامت «نامطمئن» قفل شود */
const LOCK_AFTER_MS = 4000
/** اگر پلاک این مدت دیده نشد، کادر به جای ثابت وسط برمی‌گردد */
const TRACK_LOST_MS = 700

type Box = { x: number; y: number; w: number; h: number }

function boxIou(a: Box, b: Box) {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const inter = ix * iy
  return inter / (a.w * a.h + b.w * b.h - inter || 1)
}

type Phase = "starting" | "scanning" | "review" | "photo" | "choose" | "error"

/** یکی از چند پلاکِ پیدا شده در عکس، برای انتخاب کاربر */
interface PhotoChoice {
  read: PlateRead
  thumb: string
}

type PlateField = keyof Plate
type Uncertain = Partial<Record<PlateField, boolean>>
// جایگاه هر کاراکتر (۰..۷) در کدام بخش پلاک است
const POS_FIELD: PlateField[] = ["twoDigits", "twoDigits", "letter", "threeDigits", "threeDigits", "threeDigits", "region", "region"]
const FIELD_ORDER: PlateField[] = ["twoDigits", "letter", "threeDigits", "region"]

/** بخش‌هایی که با اطمینان کم خوانده شده‌اند (از توافق فریم‌ها یا امتیاز کاراکترها) */
function uncertainParts(plate: Plate, opts: { agreement?: number[]; chars?: CharRead[] }): Uncertain {
  const out: Uncertain = {}
  for (let i = 0; i < 8; i++) {
    const field = POS_FIELD[i]
    const value = plate[field]
    const missing = field === "letter" ? !value : value.length !== (field === "threeDigits" ? 3 : 2)
    let weak = false
    if (opts.agreement) weak = (opts.agreement[i] ?? 0) < 0.75
    else if (opts.chars) weak = !opts.chars[i] || opts.chars[i].score < 0.55 || opts.chars[i].margin < 0.04
    if (missing || weak) out[field] = true
  }
  return out
}

function isComplete(p: Plate) {
  return /^\d{2}$/.test(p.twoDigits) && /^\d{3}$/.test(p.threeDigits) && /^\d{2}$/.test(p.region) && !!p.letter
}

export interface ScanResult {
  plate: Plate
  /** آخرین خوانش (برای یادگیری بعد از تأیید نهایی) */
  read: PlateRead | null
}

/** اندازه‌ی گوشه‌های کادر (px) */
const CORNER = 26
const CORNER_CLASS = [
  "border-l-[3px] border-t-[3px] rounded-tl-lg",
  "border-r-[3px] border-t-[3px] rounded-tr-lg",
  "border-l-[3px] border-b-[3px] rounded-bl-lg",
  "border-r-[3px] border-b-[3px] rounded-br-lg",
]

export interface FrameApi {
  /** کادر را به box (پیکسل، مختصات قاب تصویر) ببر؛ ms=0 یعنی بی‌درنگ */
  place(box: Box, ms: number, easing?: string): void
}

/**
 * کادر روی تصویر: بیرونش تیره، چهار گوشه.
 *
 * حرکت فقط با transition روی transform است؛ مرورگر این را روی رشته‌ی گرافیک (compositor) اجرا
 * می‌کند، پس حتی وقتی رشته‌ی اصلی صفحه مشغول خواندن پلاک است (روی گوشی حدود ۰٫۲–۰٫۳ ثانیه)،
 * کادر بدون توقف حرکت می‌کند. مدت هر حرکت برابر فاصله‌ی بین دو تشخیص است، پس حرکت‌ها پشت‌سرهم
 * و پیوسته‌اند. سایه‌ی تیره یک مربع ۱۰۰px است که با scale هم‌اندازه‌ی کادر می‌شود؛
 * گوشه‌ها اندازه‌ی ثابت دارند و فقط جابه‌جا می‌شوند (ضخامتشان عوض نمی‌شود).
 */
function ScanFrame({
  apiRef,
  tracking,
  locked,
}: {
  apiRef: React.MutableRefObject<FrameApi | null>
  tracking: boolean
  locked: boolean
}) {
  const maskRef = useRef<HTMLDivElement>(null)
  const cornerRefs = useRef<(HTMLSpanElement | null)[]>([])

  useEffect(() => {
    const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches
    apiRef.current = {
      place(b, ms, easing = "linear") {
        const mask = maskRef.current
        if (!mask) return
        const d = reduce ? 0 : Math.round(ms)
        const tr = d ? `transform ${d}ms ${easing}` : "none"
        const w = Math.max(b.w, CORNER * 2 + 4), h = Math.max(b.h, CORNER * 2 + 4)
        const x = b.x - (w - b.w) / 2, y = b.y - (h - b.h) / 2
        const set = (el: HTMLElement, transform: string) => {
          el.style.transition = `${tr}, background-color 150ms, border-color 150ms, opacity 150ms`
          el.style.transform = transform
          el.style.opacity = "1"
        }
        set(mask, `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${(w / 100).toFixed(4)}, ${(h / 100).toFixed(4)})`)
        const pts = [[x, y], [x + w - CORNER, y], [x, y + h - CORNER], [x + w - CORNER, y + h - CORNER]]
        cornerRefs.current.forEach((el, i) => el && set(el, `translate3d(${pts[i][0].toFixed(1)}px, ${pts[i][1].toFixed(1)}px, 0)`))
      },
    }
    return () => {
      apiRef.current = null
    }
  }, [apiRef])

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* ناحیه‌ی اسکن ثابت: بیرونش تیره و خوانده نمی‌شود */}
      <div
        className="absolute rounded-xl border-2 border-dashed border-white/60 shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]"
        style={{ left: `${((1 - ZONE_W) / 2) * 100}%`, top: `${((1 - ZONE_H) / 2) * 100}%`, width: `${ZONE_W * 100}%`, height: `${ZONE_H * 100}%` }}
      />
      <div
        ref={maskRef}
        className={cn(
          "absolute left-0 top-0 size-[100px] origin-top-left opacity-0 will-change-transform",
          tracking ? "shadow-[0_0_0_9999px_rgba(0,0,0,0.2)]" : "shadow-[0_0_0_9999px_rgba(0,0,0,0.3)]",
          locked && "bg-emerald-400/20",
        )}
      />
      {CORNER_CLASS.map((c, i) => (
        <span
          key={c}
          ref={(el) => {
            cornerRefs.current[i] = el
          }}
          style={{ width: CORNER, height: CORNER }}
          className={cn("absolute left-0 top-0 opacity-0 will-change-transform", c, locked ? "border-emerald-400" : "border-white")}
        />
      ))}
    </div>
  )
}

export function PlateScanner({
  open,
  onOpenChange,
  onResult,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onResult: (r: ScanResult) => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const busyRef = useRef(false)
  // پنجره‌ی کوچک: خوانش‌های قدیمیِ دور/تار زود کنار می‌روند و جلوی قفل شدن را نمی‌گیرند
  const consensusRef = useRef(new PlateConsensus(6, 3, 0.6))
  const modelReadyRef = useRef(false)
  // کادر پلاکِ دنبال‌شده در مختصات ویدیو (هموارشده) و آخرین زمانی که پلاک دیده شد
  const trackRef = useRef<Box | null>(null)
  // سرعت کادر (پیکسل ویدیو بر میلی‌ثانیه) و زمان گرفتن فریمی که کادر از آن آمده؛ برای پیش‌بینی
  const trackVelRef = useRef<Box>({ x: 0, y: 0, w: 0, h: 0 })
  const trackAtRef = useRef(0)
  const lastSeenRef = useRef(0)
  const [tracking, setTracking] = useState(false)
  const [locked, setLocked] = useState(false)
  const sizeRef = useRef<{ cw: number; ch: number } | null>(null)
  const frameApi = useRef<FrameApi | null>(null)
  // مدت هر حرکت کادر = فاصله‌ی معمول بین دو تشخیص (میانگین‌گیری‌شده)، تا حرکت‌ها پیوسته باشند
  const moveMsRef = useRef(200)
  const lastPlaceRef = useRef(0)
  const lastReadRef = useRef<PlateRead | null>(null)
  // چند پلاک در تصویر: بقیه‌ی پلاک‌ها (مختصات ویدیو) و اینکه کاربر یکی را انتخاب کرده یا نه
  const othersRef = useRef<Box[]>([])
  const chosenRef = useRef(false)
  const [pickBoxes, setPickBoxes] = useState<{ box: Box; main: boolean }[]>([])
  const [photoChoices, setPhotoChoices] = useState<PhotoChoice[]>([])
  const startedAtRef = useRef(0)
  const fileRef = useRef<HTMLInputElement>(null)
  // شماره‌ی تلاش برای روشن کردن دوربین؛ با «عکس گرفتن» یا بستن، تلاش در جریان باطل می‌شود
  const attemptRef = useRef(0)

  const [phase, setPhase] = useState<Phase>("starting")
  const [error, setError] = useState("")
  const [hint, setHint] = useState("پلاک را داخل کادر قرار دهید")
  const [guess, setGuess] = useState<Plate | null>(null)
  const [agreement, setAgreement] = useState<number[]>([])
  const [result, setResult] = useState<Plate | null>(null)
  const [uncertain, setUncertain] = useState<Uncertain>({})
  const [editing, setEditing] = useState(false)
  const scannedRef = useRef<Plate | null>(null)
  const [kind, setKind] = useState("")
  const [torchOn, setTorchOn] = useState(false)
  const [caps, setCaps] = useState<{ torch: boolean; zoom: { min: number; max: number; step: number } | null }>({ torch: false, zoom: null })
  const [zoom, setZoom] = useState(1)
  const [serverEnabled, setServerEnabled] = useState(false)
  const [serverBusy, setServerBusy] = useState(false)
  const [slow, setSlow] = useState(false)

  // ── دوربین ────────────────────────────────────────────────────────────
  const stopCamera = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  const startCamera = useCallback(async () => {
    stopCamera()
    const attempt = ++attemptRef.current
    setPhase("starting")
    setError("")
    consensusRef.current.reset()
    setGuess(null)
    setResult(null)
    setSlow(false)
    trackRef.current = null
    setTracking(false)
    setLocked(false)
    othersRef.current = []
    chosenRef.current = false
    setPickBoxes([])
    setPhotoChoices([])
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setPhase("photo")
      setError("دوربین زنده فقط روی HTTPS یا localhost کار می‌کند. از «عکس گرفتن» استفاده کنید.")
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhase("photo")
      setError("این مرورگر از دوربین زنده پشتیبانی نمی‌کند. از «عکس گرفتن» استفاده کنید.")
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      })
      if (attempt !== attemptRef.current) {
        // در این فاصله کاربر «عکس گرفتن» را زده یا اسکنر بسته شده
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      streamRef.current = stream
      const track = stream.getVideoTracks()[0]
      try {
        // فوکوس خودکار پیوسته (اگر پشتیبانی شود)
        await track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] })
      } catch {
        /* اختیاری */
      }
      const c = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
        torch?: boolean
        zoom?: { min: number; max: number; step: number }
      }
      setCaps({ torch: !!c.torch, zoom: c.zoom && c.zoom.max > c.zoom.min ? c.zoom : null })
      setZoom(c.zoom?.min ?? 1)
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
      startedAtRef.current = Date.now()
      setPhase("scanning")
    } catch (e) {
      if (attempt !== attemptRef.current) return
      const name = (e as DOMException)?.name
      setPhase("photo")
      setError(
        name === "NotAllowedError"
          ? "اجازه‌ی دسترسی به دوربین داده نشد. از تنظیمات مرورگر اجازه دهید یا «عکس گرفتن» را بزنید."
          : name === "NotFoundError"
            ? "دوربینی پیدا نشد. از «عکس گرفتن» یا ورود دستی استفاده کنید."
            : "دوربین در دسترس نیست. از «عکس گرفتن» استفاده کنید.",
      )
    }
  }, [stopCamera])

  useEffect(() => {
    if (!open) {
      attemptRef.current++
      stopCamera()
      return
    }
    // اول دوربین (درخواست اجازه بی‌درنگ)؛ کارهای سنگین بعد از روشن شدن دوربین، تا باز شدنش کند نشود
    let warm: ReturnType<typeof setTimeout> | null = null
    startCamera().finally(() => {
      warm = setTimeout(() => {
        // مدل آموزش‌دیده؛ اگر در دسترس نبود، الگوهای روش قبلی (تکه‌تکه و بدون قفل کردن صفحه)
        loadPlateModel().then((m) => {
          modelReadyRef.current = !!m
          if (!m) loadTemplates().catch(() => {})
        }).catch(() => {})
      }, 150)
    })
    http.get<{ enabled: boolean }>("garage/plate-recognize/").then((r) => setServerEnabled(r.data.enabled)).catch(() => {})
    return () => {
      if (warm) clearTimeout(warm)
      stopCamera()
    }
  }, [open, startCamera, stopCamera])

  // اندازه‌ی قاب تصویر (برای جای کادر روی صفحه)
  useEffect(() => {
    const el = boxRef.current
    if (!el || typeof ResizeObserver === "undefined") return
    const sync = () => {
      sizeRef.current = { cw: el.clientWidth, ch: el.clientHeight }
      const t = frameTarget(performance.now())
      if (t) frameApi.current?.place(t, 0)
    }
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    sync()
    return () => ro.disconnect()
  }, [phase])

  /** نگاشت ویدیو ← قاب روی صفحه (object-cover: بزرگ‌نمایی و بریدن لبه‌ها) */
  function coverMap() {
    const video = videoRef.current
    const box = boxRef.current
    if (!video || !box || !video.videoWidth) return null
    const cw = box.clientWidth, ch = box.clientHeight
    const vw = video.videoWidth, vh = video.videoHeight
    const scale = Math.max(cw / vw, ch / vh)
    return { cw, ch, vw, vh, scale, offX: (cw - vw * scale) / 2, offY: (ch - vh * scale) / 2 }
  }

  /** کادر پلاک (مختصات ویدیو) ← جای آن روی صفحه، با کمی حاشیه */
  function toScreen(b: Box): Box | null {
    const m = coverMap()
    if (!m) return null
    const padX = b.w * 0.06, padY = b.h * 0.18
    return { x: (b.x - padX) * m.scale + m.offX, y: (b.y - padY) * m.scale + m.offY, w: (b.w + padX * 2) * m.scale, h: (b.h + padY * 2) * m.scale }
  }

  /**
   * چند پلاکِ هم‌اندازه در تصویر (مثلاً دو خودرو کنار هم) و کاربر هنوز انتخاب نکرده:
   * قفل خودکار صبر می‌کند تا کاربر روی پلاک موردنظر بزند. اگر یک پلاک خیلی بزرگ‌تر (نزدیک‌تر) باشد،
   * همان خوانده می‌شود و اسکن عادی کند نمی‌شود.
   */
  function needsChoice() {
    const t = trackRef.current
    if (!t || chosenRef.current) return false
    return othersRef.current.some((o) => o.w * o.h >= 0.5 * t.w * t.h)
  }

  function refreshPickBoxes() {
    const t = trackRef.current
    if (!t || !needsChoice()) return setPickBoxes([])
    const all = [{ b: t, main: true }, ...othersRef.current.map((b) => ({ b, main: false }))]
    setPickBoxes(all.map(({ b, main }) => ({ box: toScreen(b)!, main })).filter((p) => p.box))
  }

  /** کاربر روی یکی از پلاک‌ها زد: همان دنبال و خوانده شود */
  function pickPlate(i: number) {
    chosenRef.current = true
    if (i > 0) {
      const chosen = othersRef.current[i - 1]
      if (chosen) {
        const prev = trackRef.current
        othersRef.current = othersRef.current.filter((_, k) => k !== i - 1).concat(prev ? [prev] : [])
        trackRef.current = chosen
        trackVelRef.current = { x: 0, y: 0, w: 0, h: 0 }
        trackAtRef.current = performance.now()
        lastSeenRef.current = Date.now()
        // خوانش‌های پلاک قبلی به این پلاک ربطی ندارند
        consensusRef.current.reset()
        lastReadRef.current = null
        setGuess(null)
        const target = frameTarget(performance.now())
        if (target) frameApi.current?.place(target, 220, "cubic-bezier(.2,.8,.2,1)")
      }
    }
    setPickBoxes([])
    setHint("در حال خواندن… ثابت نگه دارید")
  }

  /** بخشی از ویدیو که زیر ناحیه‌ی اسکن روی صفحه است (پلاک فقط همین‌جا جستجو می‌شود) */
  function zoneRoi(): Box | null {
    const c = coverMap()
    if (!c) return null
    const x = Math.max(0, (c.cw * (1 - ZONE_W) / 2 - c.offX) / c.scale)
    const y = Math.max(0, (c.ch * (1 - ZONE_H) / 2 - c.offY) / c.scale)
    return { x, y, w: Math.min(c.vw - x, (c.cw * ZONE_W) / c.scale), h: Math.min(c.vh - y, (c.ch * ZONE_H) / c.scale) }
  }

  /** پلاکی که لبه‌ی ناحیه آن را بریده (نیمه داخل): خوانده نشود تا ارقام بریده اشتباه خوانده نشوند */
  function cutByZone(b: Box, roi: Box) {
    const mx = roi.w * 0.01, my = roi.h * 0.01
    return b.x <= roi.x + mx || b.y <= roi.y + my || b.x + b.w >= roi.x + roi.w - mx || b.y + b.h >= roi.y + roi.h - my
  }

  /** جای کادر روی صفحه در لحظه‌ی now: پلاکِ دنبال‌شده (با پیش‌بینی حرکت) یا کادر ثابت وسط */
  function frameTarget(now: number): Box | null {
    const t = trackRef.current
    const m = t ? coverMap() : null
    if (t && m) {
      // تشخیص هر فریم کمی طول می‌کشد؛ با سرعت فعلی، جای پلاک کمی جلوتر تخمین زده می‌شود.
      // پیش‌بینی کم (۸۰ms): در شبیه‌سازی حرکت دست، بیشتر از این وقتِ ایستادن دست کادر را از پلاک رد می‌کرد
      const lead = Math.min(80, Math.max(0, now - trackAtRef.current))
      const v = trackVelRef.current
      const x = t.x + v.x * lead, y = t.y + v.y * lead
      const w = t.w + v.w * lead * 0.5, h = t.h + v.h * lead * 0.5
      // کمی حاشیه دور پلاک تا گوشه‌ها روی نوشته نیفتند
      const padX = w * 0.06, padY = h * 0.18
      return { x: (x - padX) * m.scale + m.offX, y: (y - padY) * m.scale + m.offY, w: (w + padX * 2) * m.scale, h: (h + padY * 2) * m.scale }
    }
    const f = sizeRef.current
    if (!f || !f.cw) return null
    const w = f.cw * GUIDE_W, h = w / PLATE_RATIO
    return { x: (f.cw - w) / 2, y: (f.ch - h) / 2, w, h }
  }

  // ── ناحیه‌ی کادر راهنما در مختصات ویدیو (با در نظر گرفتن object-cover) ──
  function guideRoi() {
    const video = videoRef.current
    const box = boxRef.current
    if (!video || !box || !video.videoWidth) return null
    const cw = box.clientWidth, ch = box.clientHeight
    const vw = video.videoWidth, vh = video.videoHeight
    const scale = Math.max(cw / vw, ch / vh)
    const offX = (cw - vw * scale) / 2
    const offY = (ch - vh * scale) / 2
    const gw = cw * GUIDE_W
    const gh = gw / PLATE_RATIO
    // ناحیه‌ی پردازش کمی بزرگ‌تر از کادر تا پلاکِ کمی جابه‌جا هم پیدا شود
    const rx = (cw - gw * 1.08) / 2, ry = (ch - gh * 1.9) / 2
    const x = (rx - offX) / scale, y = (ry - offY) / scale
    const w = (gw * 1.08) / scale, h = (gh * 1.9) / scale
    return {
      x: Math.max(0, x), y: Math.max(0, y),
      w: Math.min(vw - Math.max(0, x), w), h: Math.min(vh - Math.max(0, y), h),
    }
  }

  // ── حلقه‌ی اسکن ───────────────────────────────────────────────────────
  useEffect(() => {
    if (phase !== "scanning") return
    let cancelled = false
    const tick = async () => {
      if (cancelled) return
      const video = videoRef.current
      if (video && !busyRef.current && video.readyState >= 2) {
        busyRef.current = true
        try {
          // با مدل: پلاک در کل تصویرِ دیده‌شده پیدا و دنبال می‌شود؛ بدون مدل (روش الگو): کادر ثابت
          const tracking = !!(await loadPlateModel())
          if (cancelled) return
          const roi = tracking ? zoneRoi() : guideRoi()
          if (!roi) throw new Error("no frame")
          const capturedAt = performance.now()
          let read = await readPlate(video, roi, tracking ? { live: true, track: { prefer: trackRef.current } } : { live: true })
          if (cancelled) return
          if (tracking && read && "plateBox" in read && cutByZone((read as ModelRead).plateBox, roi)) read = null
          if (tracking) {
            const pb = (read as ModelRead | null)?.plateBox
            if (pb) {
              const prev = trackRef.current
              const near = !!prev && boxIou(prev, pb) > 0.1
              // کمی هموارسازی لرزش تشخیص (نرمیِ حرکت با انیمیشن کادر است)؛ با جابه‌جایی بزرگ مستقیم
              const next = near
                ? { x: prev.x + (pb.x - prev.x) * 0.85, y: prev.y + (pb.y - prev.y) * 0.85, w: prev.w + (pb.w - prev.w) * 0.6, h: prev.h + (pb.h - prev.h) * 0.6 }
                : pb
              // سرعت حرکت پلاک بین دو تشخیص، برای پیش‌بینی جای کادر (میانگین نگرفتن: با ایستادن دست زود صفر شود)
              const dt = capturedAt - trackAtRef.current
              if (near && dt > 0 && dt < 1000) {
                trackVelRef.current = { x: (next.x - prev.x) / dt, y: (next.y - prev.y) / dt, w: (next.w - prev.w) / dt, h: (next.h - prev.h) / dt }
              } else {
                trackVelRef.current = { x: 0, y: 0, w: 0, h: 0 }
              }
              if (!near && prev) {
                // اگر واقعاً پلاک دیگری است، رأی‌های پلاک قبلی را کنار بگذار
                const cur = consensusRef.current.current()
                if (cur && read?.complete && cur.plate.threeDigits !== read.plate.threeDigits) consensusRef.current.reset()
              }
              trackRef.current = next
              trackAtRef.current = capturedAt
              lastSeenRef.current = Date.now()
              othersRef.current = (read as ModelRead).others ?? []
              setTracking(true)
              refreshPickBoxes()
              const now = performance.now()
              const target = frameTarget(now)
              if (target) {
                if (prev && near) {
                  // حرکت خطی به اندازه‌ی فاصله‌ی معمول دو تشخیص: کادر درست وقتی می‌رسد که هدف بعدی می‌آید
                  const gap = now - lastPlaceRef.current
                  if (gap > 0 && gap < 1000) moveMsRef.current = Math.min(350, Math.max(90, moveMsRef.current * 0.6 + gap * 0.4))
                  frameApi.current?.place(target, moveMsRef.current, "linear")
                } else {
                  // اولین بار (یا پرش به پلاک دیگر): از کادر ثابت روی پلاک بنشیند
                  frameApi.current?.place(target, 220, "cubic-bezier(.2,.8,.2,1)")
                }
                lastPlaceRef.current = now
              }
            } else if (trackRef.current && Date.now() - lastSeenRef.current > TRACK_LOST_MS) {
              trackRef.current = null
              othersRef.current = []
              setPickBoxes([])
              setTracking(false)
              const g = frameTarget(performance.now())
              if (g) frameApi.current?.place(g, 260, "cubic-bezier(.2,.8,.2,1)")
            } else if (trackRef.current) {
              // پلاک در این فریم دیده نشد: پیش‌بینی را متوقف کن تا کادر از پلاک دور نشود
              trackVelRef.current = { x: 0, y: 0, w: 0, h: 0 }
            }
          }
          const waiting = tracking && needsChoice()
          if (read?.complete) {
            lastReadRef.current = read
            setKind(PLATE_KIND_LABEL[read.kind] ?? "")
            // یک فریمِ بسیار مطمئن کافی است
            if (!waiting && "plateBox" in read && read.chars.length === 8 && read.chars.every((c) => c.value && c.score >= INSTANT_LOCK)) {
              lockThen(read.plate, uncertainParts(read.plate, { chars: read.chars }))
              return
            }
          }
          consensusRef.current.push(read)
          const cur = consensusRef.current.current()
          if (cur) {
            setGuess(cur.plate)
            setAgreement(cur.agreement)
          }
          if (waiting) setHint("چند پلاک دیده می‌شود؛ روی پلاک موردنظر بزنید")
          else if (!read) setHint("پلاک را داخل کادر قرار دهید")
          else if (!read.complete) setHint("کمی نزدیک‌تر بیایید و دوربین را ثابت نگه دارید")
          else setHint("در حال خواندن… ثابت نگه دارید")

          const elapsed = Date.now() - startedAtRef.current
          if (elapsed > 7000) setSlow(true)
          // قفل: ارقام اصلی پایدار + (حرف و کد شهر پایدار، یا گذشت زمان کافی)
          if (!waiting && cur?.stable && ((cur.letterStable && cur.regionStable) || elapsed > LOCK_AFTER_MS)) {
            lockThen(cur.plate, uncertainParts(cur.plate, { agreement: cur.agreement }))
            return
          }
        } catch {
          /* فریم بعدی */
        } finally {
          busyRef.current = false
        }
      }
      timerRef.current = setTimeout(tick, modelReadyRef.current ? SCAN_INTERVAL_MODEL : SCAN_INTERVAL_TEMPLATE)
    }
    timerRef.current = setTimeout(tick, 100)
    return () => {
      cancelled = true
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [phase]) // eslint-disable-line react-hooks/exhaustive-deps

  /** کادر سبز می‌شود (بازخورد «گرفتم») و بلافاصله صفحه‌ی تأیید می‌آید */
  function lockThen(plate: Plate, parts: Uncertain) {
    const attempt = attemptRef.current
    setLocked(true)
    try {
      navigator.vibrate?.(60)
    } catch {
      /* ignore */
    }
    setTimeout(() => {
      if (attempt === attemptRef.current) finish(plate, parts, false)
    }, 120)
  }

  function finish(plate: Plate, parts: Uncertain, vibrate = true) {
    stopCamera() // صرفه‌جویی در باتری؛ «دوباره» دوربین را روشن می‌کند
    try {
      if (vibrate) navigator.vibrate?.(60)
    } catch {
      /* ignore */
    }
    scannedRef.current = plate
    setResult(plate)
    setUncertain(parts)
    // اگر بخشی اصلاً خوانده نشده، مستقیم به حالت اصلاح برو
    setEditing(!isComplete(plate))
    setPhase("review")
  }

  /** «همین را بگیر»: بهترین تخمین فعلی حتی اگر هنوز کاملاً پایدار نشده */
  function takeNow() {
    const cur = consensusRef.current.current()
    if (cur) finish(cur.plate, uncertainParts(cur.plate, { agreement: cur.agreement }))
    else if (lastReadRef.current) finish(lastReadRef.current.plate, uncertainParts(lastReadRef.current.plate, { chars: lastReadRef.current.chars }))
    else toast.info("هنوز پلاکی خوانده نشده؛ پلاک را داخل کادر بگیرید")
  }

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track) return
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as MediaTrackConstraintSet] })
      setTorchOn((t) => !t)
    } catch {
      toast.error("چراغ‌قوه در دسترس نیست")
    }
  }

  async function applyZoom(z: number) {
    setZoom(z)
    const track = streamRef.current?.getVideoTracks()[0]
    try {
      await track?.applyConstraints({ advanced: [{ zoom: z } as MediaTrackConstraintSet] })
    } catch {
      /* ignore */
    }
  }

  // ── عکس (روی http هم کار می‌کند) ─────────────────────────────────────
  async function onPhoto(file: File | undefined) {
    if (!file) return
    attemptRef.current++ // روشن شدنِ دیرهنگام دوربین نتیجه‌ی عکس را خراب نکند
    stopCamera()
    setPhase("starting")
    try {
      const bmp = await createImageBitmap(file)
      // پلاک ممکن است هر جای عکس باشد: کل تصویر + چند نوار افقی (lib/plate/photo.ts)
      const { read: best } = await recognizePhoto(bmp)
      // چند پلاک در عکس: همه خوانده می‌شوند و کاربر انتخاب می‌کند
      const others = (best as ModelRead | null)?.others ?? []
      if (best && "plateBox" in best && others.length) {
        const choices: PhotoChoice[] = [{ read: best, thumb: plateThumb(bmp, (best as ModelRead).plateBox) }]
        for (const o of others.slice(0, 4)) {
          const pad = { x: o.w * 0.25, y: o.h * 0.8 }
          const roi = { x: Math.max(0, o.x - pad.x), y: Math.max(0, o.y - pad.y), w: o.w + pad.x * 2, h: o.h + pad.y * 2 }
          roi.w = Math.min(bmp.width - roi.x, roi.w)
          roi.h = Math.min(bmp.height - roi.y, roi.h)
          const r = await readPlate(bmp, roi).catch(() => null)
          if (r?.complete) choices.push({ read: r, thumb: plateThumb(bmp, "plateBox" in r ? (r as ModelRead).plateBox : o) })
        }
        if (choices.length > 1) {
          bmp.close?.()
          setPhotoChoices(choices)
          setPhase("choose")
          return
        }
      }
      bmp.close?.()
      if (best && best.plate.twoDigits.length === 2) {
        lastReadRef.current = best
        setKind(PLATE_KIND_LABEL[best.kind] ?? "")
        finish(best.plate, uncertainParts(best.plate, { chars: best.chars }))
      } else {
        setPhase("photo")
        setError("پلاک در عکس پیدا نشد. از نزدیک‌تر و روبه‌روی پلاک عکس بگیرید.")
      }
    } catch {
      setPhase("photo")
      setError("خواندن عکس ممکن نشد.")
    } finally {
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  /** تصویر کوچک یک پلاک از عکس، برای فهرست انتخاب */
  function plateThumb(src: CanvasImageSource, b: Box) {
    const c = document.createElement("canvas")
    const pad = { x: b.w * 0.08, y: b.h * 0.25 }
    c.width = 240
    c.height = Math.max(40, Math.round((240 * (b.h + pad.y * 2)) / (b.w + pad.x * 2)))
    c.getContext("2d")!.drawImage(src, b.x - pad.x, b.y - pad.y, b.w + pad.x * 2, b.h + pad.y * 2, 0, 0, c.width, c.height)
    return c.toDataURL("image/jpeg", 0.85)
  }

  function choosePhotoPlate(c: PhotoChoice) {
    lastReadRef.current = c.read
    setKind(PLATE_KIND_LABEL[c.read.kind] ?? "")
    setPhotoChoices([])
    finish(c.read.plate, uncertainParts(c.read.plate, { chars: c.read.chars }))
  }

  // ── تشخیص سمت سرور (اختیاری) ─────────────────────────────────────────
  async function serverRecognize() {
    const video = videoRef.current
    const t = trackRef.current
    const roi = t ? { x: Math.max(0, t.x - t.w * 0.1), y: Math.max(0, t.y - t.h * 0.4), w: t.w * 1.2, h: t.h * 1.8 } : guideRoi()
    if (!video || !roi) return
    setServerBusy(true)
    try {
      const c = document.createElement("canvas")
      c.width = Math.round(roi.w)
      c.height = Math.round(roi.h)
      c.getContext("2d")!.drawImage(video, roi.x, roi.y, roi.w, roi.h, 0, 0, c.width, c.height)
      const blob: Blob = await new Promise((res) => c.toBlob((b) => res(b!), "image/jpeg", 0.9))
      const form = new FormData()
      form.append("image", blob, "plate.jpg")
      const { data } = await http.post<{ candidates: (Plate & { letter_certain: boolean })[] }>(
        "garage/plate-recognize/", form, { headers: { "Content-Type": "multipart/form-data" } },
      )
      const top = data.candidates[0]
      if (!top) return toast.error("سرور هم پلاک را تشخیص نداد")
      const plate = { twoDigits: top.twoDigits, letter: top.letter, threeDigits: top.threeDigits, region: top.region }
      lastReadRef.current = null
      finish(plate, { ...uncertainParts(plate, {}), letter: !top.letter_certain || !top.letter })
    } catch {
      toast.error("تشخیص سمت سرور ناموفق بود")
    } finally {
      setServerBusy(false)
    }
  }

  function confirm() {
    if (!result) return
    if (!isComplete(result)) {
      setEditing(true)
      return toast.error("پلاک کامل نیست؛ ارقام و حرف را تکمیل کنید")
    }
    const scanned = scannedRef.current
    const corrected = !!scanned && FIELD_ORDER.some((f) => scanned[f] !== result[f])
    // تأیید کاربر = برچسب درست؛ از همین حالا برای پلاک‌های بعدی یاد گرفته می‌شود
    if (lastReadRef.current) learnFromRead(lastReadRef.current, result)
    if (corrected) toast.success("اصلاح ثبت شد؛ دفعه‌ی بعد این حروف دقیق‌تر خوانده می‌شوند")
    onResult({ plate: result, read: lastReadRef.current })
    onOpenChange(false)
  }

  /** با اصلاح یک بخش، زرد بودنِ همان بخش برداشته می‌شود (کاربر بررسی‌اش کرده) */
  function onEdit(next: Plate) {
    setUncertain((u) => {
      const copy = { ...u }
      for (const f of FIELD_ORDER) if (result && next[f] !== result[f]) delete copy[f]
      return copy
    })
    setResult(next)
  }

  const uncertainCount = FIELD_ORDER.filter((f) => uncertain[f]).length
  const firstUncertain = FIELD_ORDER.find((f) => uncertain[f])

  // جایگاه‌هایی که هنوز توافق کافی ندارند کم‌رنگ نشان داده می‌شوند
  const settled = (i: number) => (agreement[i] ?? 0) >= 0.6

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[100dvh] gap-3 overflow-y-auto p-4 sm:max-w-xl" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2">
            <ScanLine className="size-5 text-primary" /> اسکن پلاک
          </DialogTitle>
        </DialogHeader>

        {phase === "choose" && (
          <div className="space-y-3 py-1">
            <p className="text-center text-sm font-semibold">چند پلاک در عکس پیدا شد؛ کدام را می‌خواهید؟</p>
            <div className="grid gap-2">
              {photoChoices.map((c, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => choosePhotoPlate(c)}
                  className="flex items-center gap-3 rounded-xl border p-2 text-right transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.thumb} alt="" className="h-12 w-36 shrink-0 rounded-md bg-black object-contain" />
                  <LicensePlate plate={c.read.plate} size="sm" />
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1 gap-1.5" onClick={startCamera}>
                <RotateCcw className="size-4" /> اسکن دوباره
              </Button>
            </div>
          </div>
        )}

        {phase !== "review" && phase !== "choose" && (
          <>
            <div ref={boxRef} className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-black sm:aspect-video">
              {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
              <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 size-full object-cover" />
              {/* کادر: تا پلاکی پیدا نشده راهنمای ثابت وسط؛ بعد روی پلاک می‌نشیند و دنبالش می‌کند */}
              {phase !== "photo" && <ScanFrame apiRef={frameApi} tracking={phase === "scanning" && tracking} locked={locked} />}
              {/* چند پلاک: روی هر کدام بزنید تا همان خوانده شود */}
              {phase === "scanning" && pickBoxes.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={p.main ? "خواندن این پلاک" : `خواندن پلاک ${toFa(String(i + 1))}`}
                  onClick={() => pickPlate(i)}
                  className={cn(
                    "absolute rounded-lg border-2 border-dashed transition-[transform,width,height] duration-150 ease-out",
                    p.main ? "border-white bg-white/10" : "border-amber-300 bg-amber-300/15",
                  )}
                  style={{ left: 0, top: 0, transform: `translate3d(${p.box.x}px, ${p.box.y}px, 0)`, width: Math.max(p.box.w, 48), height: Math.max(p.box.h, 44) }}
                >
                  <span className="absolute -top-6 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] text-white">
                    {toFa(String(i + 1))}
                  </span>
                </button>
              ))}
              <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-sm font-medium text-white drop-shadow">
                {phase === "starting" ? "در حال آماده‌سازی…" : phase === "photo" ? "" : hint}
              </p>
              {phase === "starting" && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Loader2 className="size-8 animate-spin text-white" />
                </div>
              )}
              {phase === "scanning" && (
                <div className="absolute left-2 top-2 flex gap-1.5">
                  {caps.torch && (
                    <button onClick={toggleTorch} className="rounded-full bg-black/50 p-2 text-white" aria-label="چراغ‌قوه">
                      {torchOn ? <FlashlightOff className="size-5" /> : <Flashlight className="size-5" />}
                    </button>
                  )}
                </div>
              )}
              {phase === "photo" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-white">
                  <Camera className="size-10 opacity-60" />
                  <p>{error}</p>
                </div>
              )}
            </div>

            {caps.zoom && phase === "scanning" && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <ZoomIn className="size-4" />
                <input
                  type="range"
                  min={caps.zoom.min}
                  max={caps.zoom.max}
                  step={caps.zoom.step || 0.1}
                  value={zoom}
                  onChange={(e) => applyZoom(Number(e.target.value))}
                  className="flex-1 accent-[var(--primary)]"
                />
              </label>
            )}

            {/* تخمین زنده */}
            {phase === "scanning" && guess && (
              <div className="flex flex-col items-center gap-1">
                <div className="flex items-center gap-1 font-mono text-lg" dir="ltr">
                  {[guess.twoDigits[0], guess.twoDigits[1], guess.letter, guess.threeDigits[0], guess.threeDigits[1], guess.threeDigits[2], guess.region[0], guess.region[1]].map((ch, i) => (
                    <span
                      key={i}
                      className={cn(
                        "min-w-6 rounded px-1 text-center transition-colors",
                        i === 6 && "mr-2",
                        settled(i) ? "bg-primary/15 text-foreground" : "text-muted-foreground/60",
                      )}
                    >
                      {ch ? (i === 2 ? ch : toFa(ch)) : "·"}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">حروف پررنگ = تأیید شده در چند فریم</p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {phase === "scanning" && (
                <Button onClick={takeNow} variant="secondary" className="flex-1 gap-1.5">
                  <Check className="size-4" /> همین را بگیر
                </Button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => onPhoto(e.target.files?.[0])}
              />
              <Button variant="outline" className="flex-1 gap-1.5" onClick={() => fileRef.current?.click()}>
                <ImagePlus className="size-4" /> عکس گرفتن
              </Button>
              {serverEnabled && phase === "scanning" && slow && (
                <Button variant="outline" className="flex-1 gap-1.5" onClick={serverRecognize} disabled={serverBusy}>
                  {serverBusy ? <Loader2 className="size-4 animate-spin" /> : <Server className="size-4" />}
                  تشخیص دقیق (سرور)
                </Button>
              )}
            </div>
            {slow && phase === "scanning" && (
              <p className="text-center text-xs text-muted-foreground">
                نکته: پلاک را صاف و روبه‌رو بگیرید، کادر را با پلاک پر کنید و از انعکاس نور پرهیز کنید.
              </p>
            )}
          </>
        )}

        {phase === "review" && result && (
          <div className="space-y-4 py-2">
            <div className="flex flex-col items-center gap-3 text-center">
              <p className="text-base font-semibold">
                {editing ? "پلاک را اصلاح کنید" : "این پلاک درست است؟"}
              </p>
              <LicensePlate
                plate={result}
                size="lg"
                editable={editing}
                onPlateChange={onEdit}
                allowEmptyLetter
                highlight={uncertain}
                autoFocusField={editing ? firstUncertain ?? "twoDigits" : undefined}
              />
              <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                {editing
                  ? "روی هر بخش بزنید و مقدار درست را وارد کنید. بخش‌های زرد احتمال خطای بیشتری دارند."
                  : uncertainCount > 0
                    ? "بخش‌های زرد با اطمینان کمتری خوانده شده‌اند؛ آن‌ها را با پلاک واقعی مقایسه کنید."
                    : "همه‌ی بخش‌ها با اطمینان خوانده شدند؛ برای اطمینان یک بار با پلاک مقایسه کنید."}
              </p>
              {kind && <p className="text-xs text-muted-foreground">نوع پلاک (از رنگ): {kind}</p>}
            </div>

            {editing ? (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button className="h-11 flex-1 gap-1.5" onClick={confirm}>
                  <Check className="size-4" /> تأیید پلاک
                </Button>
                <Button variant="outline" className="h-11 gap-1.5" onClick={startCamera}>
                  <RotateCcw className="size-4" /> اسکن دوباره
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <Button className="h-11 gap-1.5" onClick={confirm}>
                    <Check className="size-4" /> بله، درست است
                  </Button>
                  <Button variant="outline" className="h-11 gap-1.5" onClick={() => setEditing(true)}>
                    <Pencil className="size-4" /> نه، اصلاح می‌کنم
                  </Button>
                </div>
                <div className="flex justify-between">
                  <Button variant="ghost" size="sm" className="gap-1.5" onClick={startCamera}>
                    <RotateCcw className="size-4" /> اسکن دوباره
                  </Button>
                  <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => onOpenChange(false)}>
                    <X className="size-4" /> انصراف
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
