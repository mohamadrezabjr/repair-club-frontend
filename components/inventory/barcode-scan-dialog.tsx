"use client"

/**
 * اسکن بارکد با دوربین — روی همه‌ی مرورگرها (کروم اندروید با خواننده‌ی داخلی، آیفون/کامپیوتر با ZXing؛
 * lib/barcode-detect.ts).
 *
 * - حالت عادی: با اولین بارکد بسته می‌شود (جستجوی انبار).
 * - continuous: باز می‌ماند و پشت‌سرهم اسکن می‌کند (فروش مستقیم)؛ همان بارکد تا جلوی دوربین است دوباره حساب نمی‌شود.
 *   onDetected می‌تواند پیامی برگرداند («… اضافه شد» / «کالایی پیدا نشد») که زیر تصویر نشان داده می‌شود.
 * اگر دوربین زنده در دسترس نباشد (اتصال ناامن یا اجازه داده نشده) از عکس یا ورود دستی استفاده می‌شود.
 * بارکدخوان USB هم مثل کیبورد کار می‌کند: کد را در کادر جستجو تایپ و Enter می‌زند.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { Flashlight, ImageUp, Keyboard, Loader2, ScanLine } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { getBarcodeDetector, type Detector } from "@/lib/barcode-detect"
import { cn } from "@/lib/utils"

export type ScanFeedback = { ok: boolean; text: string }

/**
 * ناحیه‌ی اسکن روی تصویر (نسبت به قاب ویدیو). فقط همین بخش خوانده می‌شود، نه کل تصویر دوربین؛
 * تا بارکد کالاهای کناری یا پشت سر اشتباهی خوانده نشود.
 */
const ZONE_W = 0.8
const ZONE_H = 0.5

/** بخشی از فریم ویدیو که زیر ناحیه‌ی اسکن روی صفحه است (ویدیو object-cover است: بزرگ‌نمایی و بریدن لبه‌ها) */
function zoneCrop(v: HTMLVideoElement) {
  const vw = v.videoWidth, vh = v.videoHeight, cw = v.clientWidth, ch = v.clientHeight
  if (!vw || !vh || !cw || !ch) return null
  const scale = Math.max(cw / vw, ch / vh)
  const offX = (cw - vw * scale) / 2, offY = (ch - vh * scale) / 2
  const x = Math.max(0, (cw * (1 - ZONE_W) / 2 - offX) / scale)
  const y = Math.max(0, (ch * (1 - ZONE_H) / 2 - offY) / scale)
  const w = Math.min(vw - x, (cw * ZONE_W) / scale)
  const h = Math.min(vh - y, (ch * ZONE_H) / scale)
  return { x, y, w, h }
}
type Status = "loading" | "starting" | "scanning" | "no-camera" | "error"

/** بوق کوتاه + لرزش، تا بدون نگاه کردن به صفحه معلوم باشد خوانده شد */
function beep(ok: boolean) {
  try {
    navigator.vibrate?.(ok ? 60 : [40, 60, 40])
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    const ctx = new AC()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = ok ? 1800 : 400
    gain.gain.setValueAtTime(0.15, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.12)
    osc.onended = () => ctx.close()
  } catch {
    /* صدا اختیاری است */
  }
}

export function BarcodeScanDialog({
  open,
  onOpenChange,
  onDetected,
  continuous = false,
  title = "اسکن برچسب کالا",
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  /** کد خوانده‌شده؛ در حالت continuous می‌تواند پیام نتیجه برگرداند */
  onDetected: (value: string) => ScanFeedback | void
  continuous?: boolean
  title?: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const detector = useRef<Detector | null>(null)
  const track = useRef<MediaStreamTrack | null>(null)
  const last = useRef<{ code: string; at: number }>({ code: "", at: 0 })
  const cropCanvas = useRef<HTMLCanvasElement | null>(null)
  const [status, setStatus] = useState<Status>("loading")
  const [manual, setManual] = useState("")
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null)
  const [torch, setTorch] = useState<boolean | null>(null) // null = چراغ پشتیبانی نمی‌شود

  // آخرین نسخه‌ی callback‌ها بدون راه‌اندازی دوباره‌ی دوربین
  const cb = useRef({ onDetected, onOpenChange, continuous })
  cb.current = { onDetected, onOpenChange, continuous }

  /** true یعنی پذیرفته شد (تکراری نبود) */
  const handle = useCallback((raw: string): boolean => {
    const code = raw.trim()
    if (!code) return false
    const now = Date.now()
    // همان بارکد تا وقتی جلوی دوربین مانده دوباره حساب نمی‌شود؛ باید ۱٫۵ ثانیه از کادر بیرون برود
    // (برای دو عدد از یک کالا: دوباره اسکن کنید یا «+» در فاکتور)
    if (code === last.current.code && now - last.current.at < 1500) {
      last.current.at = now
      return false
    }
    last.current = { code, at: now }
    const fb = cb.current.onDetected(code)
    beep(fb ? fb.ok : true)
    if (fb) setFeedback(fb)
    if (!cb.current.continuous) cb.current.onOpenChange(false)
    return true
  }, [])

  useEffect(() => {
    if (!open) return
    let stream: MediaStream | null = null
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    last.current = { code: "", at: 0 }
    setFeedback(null)
    setTorch(null)
    setStatus("loading")
    ;(async () => {
      try {
        detector.current = await getBarcodeDetector()
      } catch {
        if (!stopped) setStatus("error")
        return
      }
      if (stopped) return
      setStatus("starting")
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera")
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
        if (stopped) return
        const v = videoRef.current!
        v.srcObject = stream
        await v.play()
        track.current = stream.getVideoTracks()[0] ?? null
        const caps = track.current?.getCapabilities?.() as { torch?: boolean; focusMode?: string[] } | undefined
        if (caps?.torch) setTorch(false)
        if (caps?.focusMode?.includes("continuous")) {
          track.current?.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => {})
        }
        setStatus("scanning")
        const tick = async () => {
          if (stopped) return
          let accepted = false
          const crop = v.readyState >= 2 ? zoneCrop(v) : null
          if (crop) {
            try {
              // فقط داخل کادر: همان تکه از فریم روی بوم کشیده و خوانده می‌شود
              const c = (cropCanvas.current ??= document.createElement("canvas"))
              c.width = Math.round(crop.w)
              c.height = Math.round(crop.h)
              c.getContext("2d", { willReadFrequently: true })!.drawImage(v, crop.x, crop.y, crop.w, crop.h, 0, 0, c.width, c.height)
              const found = await detector.current!.detect(c)
              if (found[0]?.rawValue) accepted = handle(found[0].rawValue)
            } catch {
              /* فریم بعدی */
            }
          }
          if (stopped || (accepted && !cb.current.continuous)) return
          timer = setTimeout(tick, accepted ? 600 : 120)
        }
        tick()
      } catch {
        if (!stopped) setStatus("no-camera")
      }
    })()
    return () => {
      stopped = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
      track.current = null
    }
  }, [open, handle])

  async function toggleTorch() {
    if (!track.current || torch === null) return
    try {
      await track.current.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] })
      setTorch(!torch)
    } catch {
      setTorch(null)
    }
  }

  async function fromPhoto(file: File) {
    setBusy(true)
    try {
      const d = detector.current ?? (await getBarcodeDetector())
      const bmp = await createImageBitmap(file)
      const found = await d.detect(bmp)
      bmp.close()
      if (found[0]?.rawValue) {
        last.current = { code: "", at: 0 }
        handle(found[0].rawValue)
      } else {
        beep(false)
        setFeedback({ ok: false, text: "بارکدی در عکس پیدا نشد؛ نزدیک‌تر و واضح‌تر عکس بگیرید یا کد را دستی وارد کنید." })
      }
    } catch {
      setFeedback({ ok: false, text: "خواندن عکس ممکن نشد." })
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  const live = status === "starting" || status === "scanning"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2"><ScanLine className="size-5" /> {title}</DialogTitle>
          <DialogDescription>
            {continuous ? "بارکد هر کالا را داخل کادر بیاورید؛ پشت‌سرهم به فاکتور اضافه می‌شوند." : "بارکد را داخل کادر بیاورید."}
          </DialogDescription>
        </DialogHeader>

        {(live || status === "loading") && (
          <div className="relative overflow-hidden rounded-xl bg-black">
            <video ref={videoRef} playsInline muted className="aspect-video w-full object-cover" />
            {/* ناحیه‌ی اسکن: بیرونش تیره است و خوانده نمی‌شود */}
            <div
              className="pointer-events-none absolute rounded-lg border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]"
              style={{ left: `${((1 - ZONE_W) / 2) * 100}%`, top: `${((1 - ZONE_H) / 2) * 100}%`, width: `${ZONE_W * 100}%`, height: `${ZONE_H * 100}%` }}
            >
              <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/80 shadow-[0_0_8px_rgba(239,68,68,0.8)]" />
            </div>
            {status !== "scanning" && (
              <Loader2 className="absolute left-1/2 top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 animate-spin text-white" />
            )}
            {torch !== null && (
              <Button type="button" size="icon" variant="secondary" aria-label="چراغ قوه" onClick={toggleTorch}
                className={cn("absolute bottom-2 left-2 size-10 rounded-full opacity-90", torch && "bg-amber-400 text-black hover:bg-amber-300")}>
                <Flashlight className="size-5" />
              </Button>
            )}
          </div>
        )}
        {status === "error" && (
          <p className="rounded-lg bg-muted p-3 text-sm">
            بارگذاری خواننده‌ی بارکد ممکن نشد. کد را دستی وارد کنید یا با بارکدخوان USB در کادر جستجو اسکن کنید.
          </p>
        )}
        {status === "no-camera" && (
          <p className="rounded-lg bg-muted p-3 text-sm">
            دوربین زنده در دسترس نیست (اجازه داده نشده یا اتصال ناامن است). از بارکد عکس بگیرید یا کد را دستی وارد کنید.
          </p>
        )}

        {feedback && (
          <p role="status" aria-live="polite"
            className={cn("rounded-lg px-3 py-2 text-sm font-medium",
              feedback.ok ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-destructive/10 text-destructive")}>
            {feedback.text}
          </p>
        )}

        {status !== "loading" && (
          <>
            <Button type="button" variant="outline" className="w-full gap-1.5" onClick={() => fileRef.current?.click()} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ImageUp className="size-4" />} خواندن از عکس
            </Button>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
              onChange={(e) => e.target.files?.[0] && fromPhoto(e.target.files[0])} />
          </>
        )}

        <form className="flex gap-2" onSubmit={(e) => {
          e.preventDefault()
          if (!manual.trim()) return
          last.current = { code: "", at: 0 }
          handle(manual)
          setManual("")
        }}>
          <div className="relative flex-1">
            <Keyboard className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input dir="ltr" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="کد بارکد" className="pr-9" />
          </div>
          <Button type="submit" variant="outline">{continuous ? "افزودن" : "جستجو"}</Button>
        </form>

        {continuous && (
          <Button type="button" className="w-full" onClick={() => onOpenChange(false)}>تمام</Button>
        )}
      </DialogContent>
    </Dialog>
  )
}
