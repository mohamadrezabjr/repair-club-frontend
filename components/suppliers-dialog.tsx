"use client"

import { useState } from "react"
import useSWR from "swr"
import { Loader2, Plus, Truck, Wallet } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PriceInput } from "@/components/money-input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { createSupplier, createSupplierPayment, fetchSuppliers } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, localIsoDate, onlyDigits, PAYMENT_METHOD_LABEL, toFa } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Supplier } from "@/lib/types"

/** تأمین‌کنندگان: بدهی ما به هر تأمین‌کننده = خریدها − پرداخت‌ها */
export function SuppliersDialog({ readOnly }: { readOnly?: boolean }) {
  const [open, setOpen] = useState(false)
  const { data: suppliers = [], isLoading, mutate } = useSWR(open ? "inventory-suppliers" : null, () => fetchSuppliers())
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [adding, setAdding] = useState(false)
  const [payFor, setPayFor] = useState<Supplier | null>(null)

  const totalDebt = suppliers.reduce((s, x) => s + Math.max(x.balance, 0), 0)

  async function add() {
    if (!name.trim()) return toast.error("نام تأمین‌کننده را وارد کنید")
    setAdding(true)
    try {
      await createSupplier({ name: name.trim(), phone: phone || null })
      setName("")
      setPhone("")
      mutate()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setAdding(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" className="gap-1.5" />}>
        <Truck className="size-4" /> تأمین‌کنندگان
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>تأمین‌کنندگان و بدهی خرید</DialogTitle>
        </DialogHeader>

        <div className="rounded-lg bg-muted/40 px-3 py-2 text-sm">
          مجموع بدهی به تأمین‌کنندگان: <b className="text-destructive">{formatToman(totalDebt)}</b>
        </div>

        {!readOnly && (
          <div className="grid grid-cols-[1fr_9rem_auto] items-end gap-2">
            <div className="space-y-1">
              <Label>نام</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً: پخش قطعات البرز" />
            </div>
            <div className="space-y-1">
              <Label>تلفن</Label>
              <Input dir="ltr" value={phone} onChange={(e) => setPhone(onlyDigits(e.target.value))} />
            </div>
            <Button onClick={add} disabled={adding} size="icon" aria-label="افزودن">
              {adding ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            </Button>
          </div>
        )}

        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
        ) : suppliers.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">تأمین‌کننده‌ای ثبت نشده است.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {suppliers.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{s.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.phone ? `${toFa(s.phone)} · ` : ""}خرید {formatToman(s.total_purchases)} · پرداخت {formatToman(s.total_paid)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={cn("text-sm font-bold", s.balance > 0 ? "text-destructive" : "text-chart-2")}>
                    {s.balance > 0 ? formatToman(s.balance) : "تسویه"}
                  </span>
                  {!readOnly && s.balance > 0 && (
                    <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setPayFor(s)}>
                      <Wallet className="size-3.5" /> پرداخت
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {payFor && (
          <SupplierPaymentForm
            supplier={payFor}
            onDone={() => {
              setPayFor(null)
              mutate()
            }}
            onCancel={() => setPayFor(null)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

export function SupplierPaymentForm({ supplier, onDone, onCancel }: { supplier: Supplier; onDone: () => void; onCancel: () => void }) {
  const [amount, setAmount] = useState(String(Math.max(supplier.balance, 0)))
  const [method, setMethod] = useState("cash")
  const [saving, setSaving] = useState(false)

  async function submit() {
    const n = Number(amount || 0)
    if (!n) return toast.error("مبلغ معتبر وارد کنید")
    setSaving(true)
    try {
      await createSupplierPayment({ supplier: supplier.id, amount: n, method, paid_at: localIsoDate() })
      toast.success("پرداخت به تأمین‌کننده ثبت شد")
      onDone()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
      <p className="text-sm font-medium">پرداخت به «{supplier.name}»</p>
      <div className="grid grid-cols-2 gap-2">
        <PriceInput value={amount} onChange={setAmount} aria-label="مبلغ پرداخت (تومان)" />
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          className="h-10 rounded-lg border border-input bg-background px-2 text-sm"
        >
          {(["cash", "card", "transfer", "cheque"] as const).map((m) => (
            <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>
          ))}
        </select>
      </div>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={saving}>انصراف</Button>
        <Button size="sm" onClick={submit} disabled={saving}>
          {saving && <Loader2 className="size-4 animate-spin" />} ثبت پرداخت
        </Button>
      </div>
    </div>
  )
}
