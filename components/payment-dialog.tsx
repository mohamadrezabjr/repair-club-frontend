"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { JalaliDatePicker } from "@/components/jalali-date-picker"
import { createPayment } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, localIsoDate, onlyDigits, PAYMENT_METHOD_LABEL, toFa } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PaymentMethod } from "@/lib/types"

const METHODS: PaymentMethod[] = ["cash", "card", "transfer", "cheque"]

/**
 * ثبت دریافت از مشتری برای یک ویزیت. پرداخت با چک، چکِ دریافتی را هم خودکار ثبت می‌کند.
 */
export function PaymentDialog({
  visitId,
  balance,
  open,
  onOpenChange,
  onPaid,
}: {
  visitId: number
  balance: number
  open: boolean
  onOpenChange: (o: boolean) => void
  onPaid?: () => void
}) {
  const [amount, setAmount] = useState("")
  const [method, setMethod] = useState<PaymentMethod>("cash")
  const [paidAt, setPaidAt] = useState(localIsoDate())
  const [description, setDescription] = useState("")
  const [chequeNumber, setChequeNumber] = useState("")
  const [bankName, setBankName] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setAmount(balance > 0 ? String(balance) : "")
      setMethod("cash")
      setPaidAt(localIsoDate())
      setDescription("")
      setChequeNumber("")
      setBankName("")
      setDueDate("")
    }
  }, [open, balance])

  const amountNum = Number(amount || 0)

  async function submit() {
    if (!amountNum || amountNum <= 0) return toast.error("مبلغ معتبر وارد کنید")
    if (amountNum > balance) return toast.error(`مبلغ از مانده (${formatToman(balance)}) بیشتر است`)
    if (method === "cheque" && !dueDate) return toast.error("تاریخ سررسید چک را انتخاب کنید")
    setSaving(true)
    try {
      await createPayment({
        visit: visitId,
        amount: amountNum,
        method,
        paid_at: paidAt,
        description: description.trim() || null,
        ...(method === "cheque"
          ? { cheque_number: chequeNumber.trim() || null, bank_name: bankName.trim() || null, due_date: dueDate }
          : {}),
      })
      toast.success("پرداخت ثبت شد")
      onOpenChange(false)
      onPaid?.()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ثبت پرداخت"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>ثبت دریافت از مشتری</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg bg-muted/40 px-3 py-2 text-sm">
            مانده‌ی حساب: <span className="font-bold">{formatToman(balance)}</span>
          </div>

          <div className="space-y-1.5">
            <Label>مبلغ (تومان) <span className="text-destructive">*</span></Label>
            <Input dir="ltr" inputMode="numeric" value={amount} onChange={(e) => setAmount(onlyDigits(e.target.value))} />
            {amountNum > 0 && <p className="text-xs text-muted-foreground">{toFa(amountNum.toLocaleString("en-US"))} تومان</p>}
          </div>

          <div className="space-y-1.5">
            <Label>روش پرداخت</Label>
            <div className="grid grid-cols-4 gap-2">
              {METHODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={cn(
                    "rounded-lg border px-2 py-2 text-xs font-medium transition-colors",
                    method === m ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted",
                  )}
                >
                  {PAYMENT_METHOD_LABEL[m]}
                </button>
              ))}
            </div>
          </div>

          {method === "cheque" && (
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-dashed border-border p-3">
              <div className="space-y-1.5">
                <Label>شماره چک</Label>
                <Input dir="ltr" value={chequeNumber} onChange={(e) => setChequeNumber(onlyDigits(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label>بانک</Label>
                <Input value={bankName} onChange={(e) => setBankName(e.target.value)} />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label>تاریخ سررسید <span className="text-destructive">*</span></Label>
                <JalaliDatePicker value={dueDate} onChange={setDueDate} />
              </div>
              <p className="col-span-2 text-xs text-muted-foreground">
                چک به‌صورت خودکار در بخش «چک‌ها» ثبت می‌شود. اگر برگشت بخورد، مبلغ دوباره به بدهی مشتری اضافه می‌شود.
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>تاریخ پرداخت</Label>
            <JalaliDatePicker value={paidAt} onChange={(v) => setPaidAt(v || localIsoDate())} />
          </div>

          <div className="space-y-1.5">
            <Label>توضیحات</Label>
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>انصراف</Button>
            <Button onClick={submit} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              ثبت پرداخت
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
