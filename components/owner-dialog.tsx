"use client"

/**
 * ثبت یا اصلاح مالک خودرو (موبایل + نام) — مثلاً سوابق قبلی که مالکشان معلوم نبود.
 * اگر شماره برای مشتری دیگری ثبت شده باشد، قبل از ذخیره گفته می‌شود و خودرو به همان مشتری وصل می‌شود.
 */
import { useEffect, useState } from "react"
import { Info, Loader2, Save } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CustomerSearch } from "@/components/customer-search"
import { setCarOwner, type CarOwnerPerson } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { onlyDigits, toFa } from "@/lib/format"

export function OwnerDialog({
  carId,
  current,
  open,
  onOpenChange,
  onDone,
}: {
  carId: number
  current?: { phone?: string | null; first_name?: string | null; last_name?: string | null } | null
  open: boolean
  onOpenChange: (v: boolean) => void
  onDone?: () => void
}) {
  const [phone, setPhone] = useState("")
  const [first, setFirst] = useState("")
  const [last, setLast] = useState("")
  const [existing, setExisting] = useState<CarOwnerPerson | null>(null)
  const [checking, setChecking] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setPhone(current?.phone ?? "")
    setFirst(current?.first_name ?? "")
    setLast(current?.last_name ?? "")
    setExisting(null)
  }, [open, current?.phone, current?.first_name, current?.last_name])

  const valid = /^09\d{9}$/.test(phone)
  const phoneChanged = phone !== (current?.phone ?? "")

  // شماره‌ی جدید مال کیست؟ (اگر مشتری دیگری است، نامش پیشنهاد می‌شود)
  useEffect(() => {
    setExisting(null)
    if (!open || !valid || !phoneChanged) return
    let cancelled = false
    setChecking(true)
    setCarOwner(carId, { phone }, true)
      .then((r) => {
        if (cancelled) return
        const e = r.existing ?? null
        setExisting(e)
        if (e) {
          setFirst((v) => v || e.first_name)
          setLast((v) => v || e.last_name)
        }
      })
      .catch(() => {})
      .finally(() => !cancelled && setChecking(false))
    return () => { cancelled = true }
  }, [open, valid, phoneChanged, phone, carId])

  async function save() {
    if (!valid) return toast.error("شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود")
    setSaving(true)
    try {
      const r = await setCarOwner(carId, { phone, first_name: first.trim(), last_name: last.trim() })
      toast.success(r.created ? "مالک ثبت شد" : "مالک خودرو به‌روز شد")
      if (r.names_kept) toast.info("این شماره مال یکی از کارکنان است؛ نامش از اینجا عوض نشد.")
      onOpenChange(false)
      onDone?.()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "ثبت مالک انجام نشد"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>{current?.phone ? "ویرایش مالک" : "ثبت مالک"}</DialogTitle>
          <DialogDescription>شماره و نام مالک این خودرو. بدهی‌ها و پرونده‌ی خودرو زیر نام همین مالک می‌آیند.</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <CustomerSearch
            onPick={(c) => {
              setPhone(c.phone)
              setFirst(c.first_name)
              setLast(c.last_name)
            }}
          />
          <div className="space-y-1.5">
            <Label htmlFor="owner-phone">موبایل مالک <span className="text-destructive">*</span></Label>
            <Input id="owner-phone" dir="ltr" inputMode="tel" autoComplete="off" value={phone}
              onChange={(e) => setPhone(onlyDigits(e.target.value).slice(0, 11))} placeholder="09…" className="h-11" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="owner-first">نام</Label>
              <Input id="owner-first" value={first} onChange={(e) => setFirst(e.target.value)} placeholder="اختیاری" className="h-11" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="owner-last">نام خانوادگی</Label>
              <Input id="owner-last" value={last} onChange={(e) => setLast(e.target.value)} placeholder="اختیاری" className="h-11" />
            </div>
          </div>
          <div className="min-h-6 text-sm" aria-live="polite">
            {checking && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> بررسی شماره…</p>}
            {!checking && existing && (
              <p className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-2.5 leading-6">
                <Info className="mt-1 size-4 shrink-0 text-primary" />
                <span>
                  این شماره برای «{existing.name || "مشتری بی‌نام"}» ثبت شده
                  {existing.car_count > 0 && <> ({toFa(existing.car_count)} خودرو)</>}؛ این خودرو هم به همان مشتری وصل می‌شود.
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="flex gap-2">
          <Button className="h-11 flex-1 gap-1.5" onClick={save} disabled={!valid || saving || checking}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} ذخیره
          </Button>
          <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)} disabled={saving}>انصراف</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
