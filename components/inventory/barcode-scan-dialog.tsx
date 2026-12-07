"use client"

/**
 * اسکن برچسب کالا با دوربین گوشی (BarcodeDetector مرورگر).
 * اگر مرورگر پشتیبانی نکند یا دوربین در دسترس نباشد (اتصال ناامن)، از عکس یا ورود دستی استفاده می‌شود.
 * بارکدخوان USB هم مثل کیبورد کار می‌کند: کد را در جستجوی انبار تایپ و Enter می‌زند.
 */
import { useEffect, useRef, useState } from "react"
import { Camera, ImageUp, Keyboard, Loader2, ScanLine } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> }
type DetectorCtor = new (opts?: { formats?: string[] }) => Detector

function getDetector(): Detector | null {
  const Ctor = (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector
  if (!Ctor) return null
  try {
    return new Ctor({ formats: ["code_128", "ean_13", "ean_8", "code_39", "qr_code", "upc_a"] })
  } catch {
    return null
  }
}

export function BarcodeScanDialog({
  open,
  onOpenChange,
  onDetected,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onDetected: (value: string) => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<"idle" | "starting" | "scanning" | "unsupported" | "no-camera">("idle")
  const [manual, setManual] = useState("")
  const [busy, setBusy] = useState(false)
  const detector = useRef<Detector | null>(null)

  useEffect(() => {
    if (!open) return
    detector.current = getDetector()
    if (!detector.current) {
      setStatus("unsupported")
      return
    }
    let stream: MediaStream | null = null
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    setStatus("starting")
    ;(async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera")
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
        if (stopped) return
        const v = videoRef.current!
        v.srcObject = stream
        await v.play()
        setStatus("scanning")
        const tick = async () => {
          if (stopped) return
          try {
            const found = await detector.current!.detect(v)
            if (found[0]?.rawValue) {
              onDetected(found[0].rawValue.trim())
              onOpenChange(false)
              return
            }
          } catch {}
          timer = setTimeout(tick, 250)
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
    }
  }, [open, onDetected, onOpenChange])

  async function fromPhoto(file: File) {
    if (!detector.current) return
    setBusy(true)
    try {
      const bmp = await createImageBitmap(file)
      const found = await detector.current.detect(bmp)
      if (found[0]?.rawValue) {
        onDetected(found[0].rawValue.trim())
        onOpenChange(false)
      } else {
        setStatus("no-camera")
        alert("بارکدی در عکس پیدا نشد؛ نزدیک‌تر و واضح‌تر عکس بگیرید یا کد را دستی وارد کنید.")
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2"><ScanLine className="size-5" /> اسکن برچسب کالا</DialogTitle>
          <DialogDescription>دوربین را روی بارکد برچسب بگیرید.</DialogDescription>
        </DialogHeader>

        {(status === "starting" || status === "scanning") && (
          <div className="relative overflow-hidden rounded-xl bg-black">
            <video ref={videoRef} playsInline muted className="aspect-video w-full object-cover" />
            <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/80" />
            {status === "starting" && <Loader2 className="absolute left-1/2 top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 animate-spin text-white" />}
          </div>
        )}
        {status === "unsupported" && (
          <p className="rounded-lg bg-muted p-3 text-sm">
            این مرورگر خواندن بارکد با دوربین را پشتیبانی نمی‌کند (کروم اندروید پشتیبانی می‌کند). کد را دستی وارد کنید یا با بارکدخوان USB در جستجوی انبار اسکن کنید.
          </p>
        )}
        {status === "no-camera" && (
          <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
            <p>دوربین زنده در دسترس نیست (روی اتصال ناامن مرورگر اجازه نمی‌دهد). از برچسب عکس بگیرید:</p>
            <Button variant="outline" className="w-full gap-1.5" onClick={() => fileRef.current?.click()} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ImageUp className="size-4" />} عکس از برچسب
            </Button>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
              onChange={(e) => e.target.files?.[0] && fromPhoto(e.target.files[0])} />
          </div>
        )}

        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) { onDetected(manual.trim()); onOpenChange(false) } }}>
          <div className="relative flex-1">
            <Keyboard className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input dir="ltr" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="کد برچسب" className="pr-9" />
          </div>
          <Button type="submit" variant="outline" className="gap-1"><Camera className="hidden size-4" />جستجو</Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
