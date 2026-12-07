"use client"

import { useState } from "react"
import useSWR from "swr"
import { HandCoins, Loader2, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { JalaliDatePicker } from "@/components/jalali-date-picker"
import { MoneyInput } from "@/components/money-input"
import { createLoan, deleteLoan, fetchLoans, fetchPayProfiles, repayLoan } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, localIsoDate, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import type { Loan } from "@/lib/types"

export function LoansPanel() {
  const { data: profiles = [] } = useSWR("payroll-profiles", fetchPayProfiles)
  const { data: loans = [], isLoading, mutate } = useSWR("payroll-loans", () => fetchLoans())
  const [staff, setStaff] = useState<number | "">("")
  const [amount, setAmount] = useState<number | null>(null)
  const [installment, setInstallment] = useState<number | null>(null)
  const [date, setDate] = useState(localIsoDate())
  const [firstDate, setFirstDate] = useState("")
  const [method, setMethod] = useState("cash")
  const [note, setNote] = useState("")
  const [saving, setSaving] = useState(false)

  async function add() {
    if (!staff) return toast.error("سرویس‌کار را انتخاب کنید")
    setSaving(true)
    try {
      await createLoan({
        staff: Number(staff), amount: amount ?? 0, installment: installment ?? 0, date,
        first_installment_date: firstDate || null, payment_method: method, note: note.trim(),
      })
      toast.success("وام ثبت شد")
      setAmount(null)
      setInstallment(null)
      setNote("")
      mutate()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ثبت وام"))
    } finally {
      setSaving(false)
    }
  }

  const months = amount && installment ? Math.ceil(amount / installment) : null

  return (
    <div className="space-y-4">
      <Card className="gap-3 p-4">
        <p className="text-sm font-semibold">وام جدید</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label>سرویس‌کار</Label>
            <select value={staff} onChange={(e) => setStaff(e.target.value ? Number(e.target.value) : "")} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">انتخاب…</option>
              {profiles.filter((p) => p.is_active).map((p) => <option key={p.staff} value={p.staff}>{p.staff_name}</option>)}
            </select>
          </div>
          <div className="space-y-1.5"><Label>مبلغ وام</Label><MoneyInput value={amount} allowEmpty onChange={setAmount} /></div>
          <div className="space-y-1.5">
            <Label>قسط ماهانه {months ? <span className="text-xs text-muted-foreground">({toFa(months)} قسط)</span> : null}</Label>
            <MoneyInput value={installment} allowEmpty onChange={setInstallment} />
          </div>
          <div className="space-y-1.5"><Label>تاریخ پرداخت وام</Label><JalaliDatePicker value={date} onChange={setDate} /></div>
          <div className="space-y-1.5"><Label>شروع کسر اقساط <span className="text-xs text-muted-foreground">(اختیاری)</span></Label><JalaliDatePicker value={firstDate} onChange={setFirstDate} /></div>
          <div className="space-y-1.5">
            <Label>روش پرداخت</Label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
              <option value="cash">نقد</option><option value="card">کارت به کارت</option><option value="transfer">انتقال بانکی</option>
            </select>
          </div>
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-3"><Label>توضیح</Label><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="اختیاری" /></div>
        </div>
        <p className="text-xs text-muted-foreground">اقساط در هر فیش حقوق خودکار کسر می‌شوند. پرداخت وام در هزینه‌ها و بازپرداخت دستی در درآمدها ثبت می‌شود.</p>
        <Button onClick={add} disabled={saving} className="h-10 w-full gap-1 sm:w-auto">
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} ثبت وام
        </Button>
      </Card>

      {isLoading ? <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" /> : loans.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">وامی ثبت نشده است.</p>
      ) : (
        <ul className="space-y-2">{loans.map((l) => <LoanRow key={l.id} loan={l} onChanged={() => mutate()} />)}</ul>
      )}
    </div>
  )
}

function LoanRow({ loan: l, onChanged }: { loan: Loan; onChanged: () => void }) {
  const [repayOpen, setRepayOpen] = useState(false)
  const [amount, setAmount] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const pct = l.amount ? Math.round((l.repaid / l.amount) * 100) : 0

  async function repay() {
    setBusy(true)
    try {
      await repayLoan(l.id, { amount: amount ?? 0, date: localIsoDate() })
      toast.success("بازپرداخت ثبت شد")
      setRepayOpen(false)
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!confirm("وام حذف شود؟")) return
    try {
      await deleteLoan(l.id)
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  return (
    <li className="space-y-2 rounded-xl border border-border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{l.staff_name} <span className="text-xs font-normal text-muted-foreground">· {formatJalaliDate(l.date)}{l.note && ` · ${l.note}`}</span></p>
        <p className="text-sm">
          مانده <b className={l.remaining ? "text-destructive" : "text-chart-2"}>{formatToman(l.remaining)}</b>
          <span className="text-muted-foreground"> از {formatToman(l.amount)} · قسط {formatToman(l.installment)}</span>
        </p>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-chart-2" style={{ width: `${pct}%` }} /></div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{toFa(l.repayments.length)} قسط پرداخت شده</span>
        <span className="flex gap-1">
          {l.remaining > 0 && <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => setRepayOpen((o) => !o)}><HandCoins className="size-3.5" /> بازپرداخت دستی</Button>}
          {l.repayments.length === 0 && <Button size="sm" variant="ghost" className="h-8 text-destructive" onClick={remove}><Trash2 className="size-3.5" /></Button>}
        </span>
      </div>
      {repayOpen && (
        <div className="flex gap-2">
          <MoneyInput value={amount} allowEmpty onChange={setAmount} className="flex-1" />
          <Button onClick={repay} disabled={busy || !amount}>{busy ? <Loader2 className="size-4 animate-spin" /> : "ثبت"}</Button>
        </div>
      )}
    </li>
  )
}
