"use client"

/**
 * ثبت پلاک برای خودروی «بدون پلاک» (سوابق قبلی).
 * با کامل شدن پلاک، پیش‌نمایش گرفته می‌شود: اگر خودرویی با همین پلاک ثبت شده باشد، سوابق این خودرو
 * به پرونده‌ی آن منتقل و خودروی موقت حذف می‌شود؛ وگرنه پلاک روی همین خودرو می‌نشیند.
 */
import { useEffect, useRef, useState } from "react"
import { ArrowLeftRight, Loader2, Save } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { LicensePlate } from "@/components/license-plate"
import { setCarPlate } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { toFa } from "@/lib/format"
import type { Plate, SetPlateResult } from "@/lib/types"

const EMPTY: Plate = { twoDigits: "", letter: "ب", threeDigits: "", region: "" }

export function SetPlateDialog({
  carId,
  summary,
  open,
  onOpenChange,
  onDone,
}: {
  carId: number
  /** توضیح کوتاه خودرو/سابقه برای اینکه معلوم باشد پلاکِ کدام را وارد می‌کنید */
  summary?: string
  open: boolean
  onOpenChange: (v: boolean) => void
  /** بعد از ثبت؛ carId نهایی (اگر ادغام شد، خودروی موجود) */
  onDone?: (carId: number, merged: boolean) => void
}) {
  const [plate, setPlate] = useState<Plate>(EMPTY)
  const [preview, setPreview] = useState<SetPlateResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [saving, setSaving] = useState(false)
  const plateKey = useRef(0)

  useEffect(() => {
    if (open) {
      setPlate(EMPTY)
      setPreview(null)
      plateKey.current++
    }
  }, [open])

  const complete = plate.twoDigits.length === 2 && plate.threeDigits.length === 3 && plate.region.length === 2 && !!plate.letter
  const body = { plate_first: plate.twoDigits, plate_letter: plate.letter, plate_second: plate.threeDigits, plate_region: plate.region }

  useEffect(() => {
    setPreview(null)
    if (!open || !complete) return
    let cancelled = false
    setChecking(true)
    setCarPlate(carId, body, true)
      .then((r) => !cancelled && setPreview(r))
      .catch((e) => !cancelled && toast.error(getApiErrorMessage(e)))
      .finally(() => !cancelled && setChecking(false))
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, complete, carId, plate.twoDigits, plate.letter, plate.threeDigits, plate.region])

  const target = preview?.merge_into ?? null

  async function save() {
    if (!complete) return toast.error("پلاک را کامل وارد کنید")
    setSaving(true)
    try {
      const r = await setCarPlate(carId, body)
      if (r.merged) {
        toast.success(`سوابق به پرونده‌ی خودروی ${toFa(r.car.plate)} منتقل شد`)
        if (r.owner_conflict) toast.info("مالکِ ثبت‌شده‌ی آن خودرو حفظ شد؛ اگر لازم است از پرونده‌ی خودرو اصلاحش کنید.")
      } else {
        toast.success("پلاک ثبت شد")
      }
      onOpenChange(false)
      onDone?.(r.car.id, !!r.merged)
    } catch (e) {
      toast.error(getApiErrorMessage(e, "ثبت پلاک انجام نشد"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>ثبت پلاک</DialogTitle>
          <DialogDescription>{summary || "پلاک این خودرو را وارد کنید."}</DialogDescription>
        </DialogHeader>

        <div className="flex justify-center py-2">
          <LicensePlate key={plateKey.current} plate={plate} editable size="md" onPlateChange={setPlate} />
        </div>

        <div className="min-h-14" aria-live="polite">
          {checking && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> بررسی پلاک…</p>
          )}
          {!checking && preview && target && (
            <div className="space-y-1 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm leading-6">
              <p className="flex items-center gap-1.5 font-semibold text-primary"><ArrowLeftRight className="size-4" /> این پلاک قبلاً ثبت شده</p>
              <p>
                {[target.model, target.year ? toFa(target.year) : null].filter(Boolean).join(" ") || "مدل نامشخص"}
                {target.owner && <> · <span dir="auto">{toFa(target.owner)}</span></>}
                {" · "}{toFa(target.visit_count)} سابقه
              </p>
              <p className="text-muted-foreground">
                با ثبت، {toFa(preview.car.visit_count)} سابقه‌ی این خودرو به همان پرونده منتقل می‌شود و دو خودرو یکی می‌شوند.
              </p>
            </div>
          )}
          {!checking && preview && !target && (
            <p className="text-sm text-muted-foreground">خودروی دیگری با این پلاک نیست؛ پلاک روی همین خودرو ثبت می‌شود.</p>
          )}
        </div>

        <div className="flex gap-2">
          <Button className="h-11 flex-1 gap-1.5" onClick={save} disabled={!complete || checking || saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            {target ? "ثبت و انتقال سوابق" : "ثبت پلاک"}
          </Button>
          <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)} disabled={saving}>انصراف</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
