"use client"

/**
 * دریافت یک‌جا از مشتری: مبلغ روی فاکتورهای تحویل‌شده پخش می‌شود، از قدیمی‌ترین.
 * قبل از ثبت دیده می‌شود هر فاکتور چقدر تسویه می‌شود. (چک به یک فاکتور وصل است؛ برای چک
 * از «دریافت این فاکتور» استفاده می‌شود.)
 */
import { useEffect, useMemo, useState } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { JalaliDatePicker } from "@/components/jalali-date-picker"
import { payDebtorCustomer } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, localIsoDate, onlyDigits, PAYMENT_METHOD_LABEL, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import { cn } from "@/lib/utils"
import type { DebtorCustomer } from "@/lib/types"

const METHODS = ["cash", "card", "transfer"] as const

export function PayAllDialog({
  customer,
  onOpenChange,
  onPaid,
}: {
  customer: DebtorCustomer | null
  onOpenChange: (o: boolean) => void
  onPaid?: () => void
}) {
  const [amount, setAmount] = useState("")
  const [method, setMethod] = useState<(typeof METHODS)[number]>("cash")
  const [paidAt, setPaidAt] = useState(localIsoDate())
  const [description, setDescription] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (customer) {
      setAmount(String(customer.balance))
      setMethod("cash")
      setPaidAt(localIsoDate())
      setDescription("")
    }
  }, [customer])

  const amountNum = Number(amount || 0)
  // پیش‌نمایش پخش مبلغ: همان قاعده‌ی سرور (قدیمی‌ترین فاکتور تحویل‌شده اول)
  const allocation = useMemo(() => {
    let left = amountNum
    return (customer?.visits ?? [])
      .filter((v) => v.delivered)
      .map((v) => {
        const part = Math.max(0, Math.min(left, v.balance))
        left -= part
        return { v, part }
      })
  }, [customer, amountNum])

  async function submit() {
    if (!customer) return
    if (!amountNum || amountNum <= 0) return toast.error("مبلغ معتبر وارد کنید")
    if (amountNum > customer.balance) return toast.error(`مبلغ از کل بدهی (${formatToman(customer.balance)}) بیشتر است`)
    setSaving(true)
    try {
      const r = await payDebtorCustomer(customer.owner_id, {
        amount: amountNum, method, paid_at: paidAt, description: description.trim() || undefined,
      })
      toast.success(
        r.remaining_debt > 0
          ? `${formatToman(r.paid)} ثبت شد؛ مانده‌ی بدهی ${formatToman(r.remaining_debt)}`
          : `${formatToman(r.paid)} ثبت شد؛ بدهی این مشتری تسویه شد`,
      )
      onOpenChange(false)
      onPaid?.()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!customer} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>دریافت از {customer?.name || "مشتری"}</DialogTitle>
        </DialogHeader>
        {customer && (
          <div className="space-y-4">
            <div className="rounded-lg bg-muted/40 px-3 py-2 text-sm">
              کل بدهی: <span className="font-bold">{formatToman(customer.balance)}</span>
              <span className="text-muted-foreground"> · {toFa(customer.visit_count)} فاکتور</span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pay-all-amount">مبلغ (تومان) <span className="text-destructive">*</span></Label>
              <Input id="pay-all-amount" dir="ltr" inputMode="numeric" value={amount} onChange={(e) => setAmount(onlyDigits(e.target.value))} />
              {amountNum > 0 && <p className="text-xs text-muted-foreground">{toFa(amountNum.toLocaleString("en-US"))} تومان</p>}
            </div>

            <div className="space-y-1.5">
              <Label>روش پرداخت</Label>
              <div className="grid grid-cols-3 gap-2">
                {METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    aria-pressed={method === m}
                    className={cn(
                      "rounded-lg border px-2 py-2 text-xs font-medium transition-colors",
                      method === m ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted",
                    )}
                  >
                    {PAYMENT_METHOD_LABEL[m]}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">برای پرداخت با چک، از «دریافت این فاکتور» در فهرست فاکتورها استفاده کنید.</p>
            </div>

            <div className="space-y-1.5">
              <Label>تاریخ</Label>
              <JalaliDatePicker value={paidAt} onChange={(v) => setPaidAt(v || localIsoDate())} />
            </div>

            <div className="space-y-1.5">
              <Label>تسویه‌ی فاکتورها (از قدیمی‌ترین)</Label>
              <ul className="space-y-1 rounded-lg border p-2 text-xs">
                {allocation.map(({ v, part }) => (
                  <li key={v.visit_id} className="flex justify-between gap-3">
                    <span>
                      {formatJalaliDate(v.created_at)}
                      {v.invoice_number ? ` · فاکتور ${toFa(v.invoice_number)}` : ""}
                    </span>
                    <span className={cn("tabular-nums", part >= v.balance ? "text-chart-2" : part > 0 ? "" : "text-muted-foreground")}>
                      {part >= v.balance ? `تسویه (${formatToman(part)})` : part > 0 ? `${formatToman(part)} از ${formatToman(v.balance)}` : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pay-all-note">توضیحات</Label>
              <Textarea id="pay-all-note" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>

            <Button className="h-11 w-full" onClick={submit} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />} ثبت دریافت
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
