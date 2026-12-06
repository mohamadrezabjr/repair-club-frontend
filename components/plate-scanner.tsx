"use client"

/**
 * اسکنر پلاک با دوربین — آفلاین، زنده و با رأی‌گیری بین فریم‌ها.
 *
 *  - کادر راهنما هم‌نسبت پلاک ایرانی (۴.۷:۱)؛ پلاک را کافی است داخل کادر بگیرید.
 *  - هر ~۲۵۰ms یک فریم خوانده می‌شود؛ وقتی چند فریم متوالی روی همه‌ی ارقام توافق کنند،
 *    نتیجه قفل می‌شود (لرزش دست/تاری یک فریم نتیجه را خراب نمی‌کند).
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
import { learnFromRead, loadTemplates, PLATE_KIND_LABEL, recognizePlate, type CharRead, type PlateRead } from "@/lib/plate/recognizer"
import { toFa } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Plate } from "@/lib/types"

const GUIDE_W = 0.86 // عرض کادر نسبت به عرض ویدیو
const PLATE_RATIO = 4.73
const SCAN_INTERVAL = 220

type Phase = "starting" | "scanning" | "review" | "photo" | "error"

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
  const consensusRef = useRef(new PlateConsensus(10, 3, 0.6))
  const lastReadRef = useRef<PlateRead | null>(null)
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
    // ساخت الگوها همزمان با روشن شدن دوربین
    loadTemplates().catch(() => {})
    http.get<{ enabled: boolean }>("garage/plate-recognize/").then((r) => setServerEnabled(r.data.enabled)).catch(() => {})
    startCamera()
    return stopCamera
  }, [open, startCamera, stopCamera])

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
      const roi = guideRoi()
      if (video && roi && !busyRef.current && video.readyState >= 2) {
        busyRef.current = true
        try {
          const read = await recognizePlate(video, { roi })
          if (read?.complete) {
            lastReadRef.current = read
            setKind(PLATE_KIND_LABEL[read.kind] ?? "")
          }
          consensusRef.current.push(read)
          const cur = consensusRef.current.current()
          if (cur) {
            setGuess(cur.plate)
            setAgreement(cur.agreement)
          }
          if (!read) setHint("پلاک را داخل کادر قرار دهید")
          else if (!read.complete) setHint("کمی نزدیک‌تر بیایید و دوربین را ثابت نگه دارید")
          else setHint("در حال خواندن… ثابت نگه دارید")

          const elapsed = Date.now() - startedAtRef.current
          if (elapsed > 7000) setSlow(true)
          // قفل: ارقام اصلی پایدار + (حرف و کد شهر پایدار، یا گذشت زمان کافی)
          if (cur?.stable && ((cur.letterStable && cur.regionStable) || elapsed > 6000)) {
            finish(cur.plate, uncertainParts(cur.plate, { agreement: cur.agreement }))
            return
          }
        } catch {
          /* فریم بعدی */
        } finally {
          busyRef.current = false
        }
      }
      timerRef.current = setTimeout(tick, SCAN_INTERVAL)
    }
    timerRef.current = setTimeout(tick, 300)
    return () => {
      cancelled = true
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [phase]) // eslint-disable-line react-hooks/exhaustive-deps

  function finish(plate: Plate, parts: Uncertain) {
    stopCamera() // صرفه‌جویی در باتری؛ «دوباره» دوربین را روشن می‌کند
    try {
      navigator.vibrate?.(60)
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
      // پلاک ممکن است هر جای عکس باشد: کل تصویر + چند نوار افقی را امتحان می‌کنیم
      const W = bmp.width, H = bmp.height
      const rois = [
        { x: 0, y: 0, w: W, h: H },
        { x: 0, y: H * 0.25, w: W, h: H * 0.5 },
        { x: 0, y: H * 0.45, w: W, h: H * 0.5 },
        { x: 0, y: H * 0.05, w: W, h: H * 0.5 },
        { x: W * 0.1, y: H * 0.35, w: W * 0.8, h: H * 0.3 },
      ]
      let best: PlateRead | null = null
      for (const roi of rois) {
        const r = await recognizePlate(bmp, { roi })
        if (r && (!best || (r.complete ? 1 : 0) + r.confidence > (best.complete ? 1 : 0) + best.confidence)) best = r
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

  // ── تشخیص سمت سرور (اختیاری) ─────────────────────────────────────────
  async function serverRecognize() {
    const video = videoRef.current
    const roi = guideRoi()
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

        {phase !== "review" && (
          <>
            <div ref={boxRef} className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-black sm:aspect-video">
              {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
              <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 size-full object-cover" />
              {/* کادر راهنما با تیره کردن بیرونش */}
              {phase !== "photo" && <div
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-lg border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                style={{ width: `${GUIDE_W * 100}%`, aspectRatio: `${PLATE_RATIO}` }}
              >
                <div className="absolute inset-y-0 left-0 w-[9%] rounded-l-md border-r border-dashed border-sky-300/80" />
                {phase === "scanning" && <div className="absolute inset-x-0 h-0.5 animate-[scan_1.6s_ease-in-out_infinite] bg-primary/80" />}
              </div>}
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
