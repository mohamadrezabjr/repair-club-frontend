"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  Printer,
  Save,
  Trash2,
  XCircle,
  Clock,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PriceInput } from "@/components/money-input"
import { Separator } from "@/components/ui/separator"
import { PaymentDialog } from "@/components/payment-dialog"
import { deletePayment, patchVisit } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, onlyDigits, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import { cn } from "@/lib/utils"
import type { ApprovalStatus, Visit } from "@/lib/types"

const APPROVAL_LABEL: Record<ApprovalStatus, string> = {
  none: "بدون پیش‌فاکتور",
  pending: "در انتظار تأیید مشتری",
  approved: "تأیید شده توسط مشتری",
  rejected: "رد شده توسط مشتری",
}

/**
 * جمع فاکتور، تخفیف/مالیات، پرداخت‌ها، مانده، و پیش‌فاکتور.
 * مبالغ از سرور می‌آیند (total_amount/paid_amount/balance) تا با حسابداری یکی باشند.
 */
export function VisitInvoiceCard({
  visit,
  readOnly,
  onChanged,
}: {
  visit: Visit
  readOnly?: boolean
  onChanged: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [discount, setDiscount] = useState("")
  const [tax, setTax] = useState("")
  const [saving, setSaving] = useState(false)
  const [payOpen, setPayOpen] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  useEffect(() => {
    setDiscount(String(visit.discount || ""))
    setTax(String(visit.tax_percent || ""))
    setEditing(false)
  }, [visit.id, visit.discount, visit.tax_percent])

  const cancelled = visit.status === "cancelled"

  async function saveAdjustments() {
    const d = Number(discount || 0)
    const t = Number(tax || 0)
    if (d > visit.subtotal) return toast.error("تخفیف از جمع فاکتور بیشتر است")
    if (t > 100) return toast.error("درصد مالیات حداکثر ۱۰۰ است")
    setSaving(true)
    try {
      await patchVisit(visit.id, { discount: d, tax_percent: t })
      toast.success("تخفیف و مالیات ذخیره شد")
      setEditing(false)
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  async function setApproval(status: ApprovalStatus) {
    try {
      await patchVisit(visit.id, { approval_status: status })
      toast.success(APPROVAL_LABEL[status])
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  async function removePayment(id: number) {
    if (!window.confirm("این پرداخت حذف شود؟")) return
    setDeletingId(id)
    try {
      await deletePayment(id)
      toast.success("پرداخت حذف شد")
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-3">
      {/* ── پیش‌فاکتور ── */}
      {!cancelled && visit.status !== "delivered" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2">
          <span className="flex items-center gap-1.5 text-sm">
            {visit.approval_status === "approved" ? (
              <CheckCircle2 className="size-4 text-chart-2" />
            ) : visit.approval_status === "rejected" ? (
              <XCircle className="size-4 text-destructive" />
            ) : (
              <Clock className="size-4 text-muted-foreground" />
            )}
            {APPROVAL_LABEL[visit.approval_status]}
          </span>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" asChild>
              <Link href={`/invoice/${visit.id}?type=estimate`} target="_blank">
                <FileText className="size-3.5" /> پیش‌فاکتور
              </Link>
            </Button>
            {!readOnly && visit.approval_status !== "approved" && (
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setApproval("approved")}>
                تأیید مشتری
              </Button>
            )}
            {!readOnly && visit.approval_status === "none" && (
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setApproval("pending")}>
                ارسال شد
              </Button>
            )}
            {!readOnly && visit.approval_status === "pending" && (
              <Button size="sm" variant="ghost" className="h-7 text-xs text-destructive" onClick={() => setApproval("rejected")}>
                رد شد
              </Button>
            )}
          </div>
        </div>
      )}

      {/* ── جمع فاکتور ── */}
      <div className="space-y-1.5 text-sm">
        <Row label="هزینه سرویس‌ها" value={visit.services_total} />
        <Row label="هزینه قطعات" value={visit.products_total} />
        {visit.discount > 0 && <Row label="تخفیف" value={-visit.discount} />}
        {visit.tax_percent > 0 && <Row label={`مالیات (${toFa(visit.tax_percent)}٪)`} value={visit.tax_amount} />}

        {editing && !readOnly && (
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-dashed border-border p-2">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">تخفیف (تومان)</label>
              <PriceInput className="h-8" value={discount} onChange={setDiscount} aria-label="تخفیف (تومان)" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">مالیات (٪)</label>
              <Input dir="ltr" className="h-8" inputMode="numeric" value={tax} onChange={(e) => setTax(onlyDigits(e.target.value))} placeholder="۰ یا ۱۰" />
            </div>
            <div className="col-span-2 flex justify-end gap-1.5">
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(false)} disabled={saving}>انصراف</Button>
              <Button size="sm" className="h-7 gap-1 text-xs" onClick={saveAdjustments} disabled={saving}>
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />} ذخیره
              </Button>
            </div>
          </div>
        )}

        <Separator className="my-2" />
        <div className="flex items-center justify-between">
          <span className="font-semibold">مبلغ کل فاکتور</span>
          <span className="text-lg font-bold text-primary">{formatToman(visit.total_amount)}</span>
        </div>
        <Row label="پرداخت‌شده" value={visit.paid_amount} />
        <div className={cn("flex items-center justify-between font-semibold", visit.balance > 0 ? "text-destructive" : "text-chart-2")}>
          <span>{visit.balance > 0 ? "مانده (بدهی مشتری)" : "تسویه شده"}</span>
          <span>{formatToman(Math.max(visit.balance, 0))}</span>
        </div>
      </div>

      {/* ── پرداخت‌ها ── */}
      {visit.payments.length > 0 && (
        <ul className="space-y-1 rounded-lg bg-muted/30 p-2 text-xs">
          {visit.payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">
                {formatJalaliDate(p.paid_at)} · {p.method_display}
                {p.description ? ` · ${p.description}` : ""}
              </span>
              <span className="flex items-center gap-1">
                <span className="font-medium">{formatToman(p.amount)}</span>
                {!readOnly && (
                  <button
                    onClick={() => removePayment(p.id)}
                    disabled={deletingId === p.id}
                    className="rounded p-1 text-muted-foreground hover:text-destructive"
                    aria-label="حذف پرداخت"
                  >
                    {deletingId === p.id ? <Loader2 className="size-3 animate-spin" /> : <Trash2 className="size-3" />}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* ── دکمه‌ها ── */}
      <div className="flex flex-wrap gap-2">
        {!readOnly && !cancelled && visit.balance > 0 && (
          <Button size="sm" className="gap-1.5" onClick={() => setPayOpen(true)}>
            <Plus className="size-4" /> ثبت پرداخت
          </Button>
        )}
        {!cancelled && (
          <Button size="sm" variant="outline" className="gap-1.5" asChild>
            <Link href={`/invoice/${visit.id}`} target="_blank">
              <Printer className="size-4" /> چاپ فاکتور
            </Link>
          </Button>
        )}
        {!readOnly && !cancelled && !editing && (
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>تخفیف / مالیات</Button>
        )}
      </div>

      <PaymentDialog
        visitId={visit.id}
        balance={visit.balance}
        open={payOpen}
        onOpenChange={setPayOpen}
        onPaid={onChanged}
      />
    </div>
  )
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between text-muted-foreground">
      <span>{label}</span>
      <span>{value < 0 ? `− ${formatToman(-value)}` : formatToman(value)}</span>
    </div>
  )
}
