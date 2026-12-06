"use client"

/**
 * اصلاح موجودی با علت (انبارگردانی، خرابی، مفقودی…). به‌جای بازنویسی بی‌صدای عدد،
 * هر تغییر در کاردکس کالا ثبت می‌شود.
 */
import { useEffect, useState } from "react"
import { ClipboardCheck, Loader2, Minus, Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { adjustProductStock } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { onlyDigits, toFa } from "@/lib/format"
import { ADJUST_REASON_LABEL, type AdjustReason, type Product } from "@/lib/types"
import { cn } from "@/lib/utils"

type Mode = "count" | "decrease" | "increase"

export function StockAdjustDialog({
  product,
  open,
  onOpenChange,
  onDone,
}: {
  product: Product
  open: boolean
  onOpenChange: (o: boolean) => void
  onDone?: () => void
}) {
  const [mode, setMode] = useState<Mode>("count")
  const [value, setValue] = useState("")
  const [reason, setReason] = useState<AdjustReason>("count")
  const [note, setNote] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setMode("count")
      setValue("")
      setReason("count")
      setNote("")
    }
  }, [open])

  const n = value === "" ? null : Number(value)
  const after =
    n == null ? null : mode === "count" ? n : mode === "decrease" ? product.stock - n : product.stock + n
  const delta = after == null ? 0 : after - product.stock

  function pickMode(m: Mode) {
    setMode(m)
    setReason(m === "count" ? "count" : m === "decrease" ? "damaged" : "returned")
  }

  async function submit() {
    if (after == null || delta === 0) {
      toast.error("تغییری در موجودی وارد نشده است")
      return
    }
    if (after < 0) {
      toast.error("موجودی نمی‌تواند منفی شود")
      return
    }
    setSaving(true)
    try {
      await adjustProductStock(product.id, { delta, reason, note: note.trim() })
      toast.success(`موجودی «${product.name}» به ${toFa(after)} رسید`)
      onOpenChange(false)
      onDone?.()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در اصلاح موجودی"))
    } finally {
      setSaving(false)
    }
  }

  const modes: { key: Mode; label: string; icon: React.ReactNode }[] = [
    { key: "count", label: "شمارش انبار", icon: <ClipboardCheck className="size-4" /> },
    { key: "decrease", label: "کسر", icon: <Minus className="size-4" /> },
    { key: "increase", label: "افزایش", icon: <Plus className="size-4" /> },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>اصلاح موجودی</DialogTitle>
          <DialogDescription>
            {product.name} — موجودی فعلی سیستم: <b>{toFa(product.stock)}</b>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-muted p-1">
            {modes.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => pickMode(m.key)}
                className={cn(
                  "flex min-h-10 items-center justify-center gap-1.5 rounded-md text-sm transition-colors",
                  mode === m.key ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {m.icon}
                {m.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adj-value">
              {mode === "count" ? "تعداد شمارش‌شده در انبار" : mode === "decrease" ? "چند عدد کم شود؟" : "چند عدد اضافه شود؟"}
            </Label>
            <Input
              id="adj-value"
              dir="ltr"
              inputMode="numeric"
              autoFocus
              value={value}
              onChange={(e) => setValue(onlyDigits(e.target.value))}
              placeholder="0"
              className="h-11 text-lg"
            />
            {after != null && (
              <p className={cn("text-sm", after < 0 ? "text-destructive" : "text-muted-foreground")}>
                موجودی جدید: <b className="text-foreground">{toFa(after)}</b>
                {delta !== 0 && (
                  <span className={cn("ms-2 font-medium", delta < 0 ? "text-destructive" : "text-chart-2")}>
                    ({delta > 0 ? "+" : "−"}{toFa(Math.abs(delta))})
                  </span>
                )}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="adj-reason">علت</Label>
              <select
                id="adj-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value as AdjustReason)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                {(Object.keys(ADJUST_REASON_LABEL) as AdjustReason[]).map((r) => (
                  <option key={r} value={r}>{ADJUST_REASON_LABEL[r]}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-note">توضیح</Label>
              <Input id="adj-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="اختیاری" />
            </div>
          </div>

          <Button onClick={submit} disabled={saving || delta === 0 || (after ?? 0) < 0} className="h-11 w-full gap-1.5">
            {saving && <Loader2 className="size-4 animate-spin" />}
            ثبت اصلاح موجودی
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
