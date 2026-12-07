"use client"

import { useState } from "react"
import useSWR from "swr"
import { Loader2, Lock, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { JalaliDatePicker } from "@/components/jalali-date-picker"
import { MoneyInput } from "@/components/money-input"
import { ShowMoreButton, useShowMore } from "@/components/show-more"
import { createPayItem, deletePayItem, fetchPayItems, fetchPayProfiles } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, localIsoDate, toEn, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import { PAY_ITEM_LABEL, type PayItemKind } from "@/lib/types"

const QTY_KINDS: PayItemKind[] = ["overtime", "absence", "workday"]
const QTY_UNIT: Partial<Record<PayItemKind, string>> = { overtime: "ساعت", absence: "روز", workday: "روز" }
const KIND_HINT: Record<PayItemKind, string> = {
  advance: "پولی که وسط ماه داده شده؛ از حقوق همین ماه کم می‌شود و همان روز در هزینه‌ها ثبت می‌شود.",
  bonus: "به حقوق این ماه اضافه می‌شود.",
  overtime: "ساعت اضافه‌کار؛ با نرخ ساعتی × ضریب اضافه‌کار (تنظیمات) حساب می‌شود. می‌توانید مبلغ را هم مستقیم بدهید.",
  absence: "روز غیبت؛ برای حقوق ماهانه به اندازه‌ی حقوق روزانه کسر می‌شود، برای روزمزد از روزهای کارکرد کم می‌شود.",
  workday: "برای روزمزدها: تعداد روزی که کار کرده. اگر ثبت نشود، روزهای ماه منهای غیبت حساب می‌شود.",
  deduction: "جریمه یا کسر موردی از حقوق این ماه.",
  other_income: "هر دریافتی دیگر (عیدی، حق مأموریت…).",
}

export function ItemsPanel() {
  const { data: profiles = [] } = useSWR("payroll-profiles", fetchPayProfiles)
  const [staffFilter, setStaffFilter] = useState<number | "">("")
  const { data: items = [], isLoading, mutate } = useSWR(["payroll-items", staffFilter], () =>
    fetchPayItems(staffFilter ? { staff: staffFilter } : {}),
  )
  const shown = useShowMore(items, 30, staffFilter)

  const [staff, setStaff] = useState<number | "">("")
  const [kind, setKind] = useState<PayItemKind>("advance")
  const [amount, setAmount] = useState<number | null>(null)
  const [qty, setQty] = useState("")
  const [date, setDate] = useState(localIsoDate())
  const [method, setMethod] = useState("cash")
  const [note, setNote] = useState("")
  const [saving, setSaving] = useState(false)
  const isQty = QTY_KINDS.includes(kind)

  async function add() {
    if (!staff) return toast.error("سرویس‌کار را انتخاب کنید")
    setSaving(true)
    try {
      await createPayItem({
        staff: Number(staff), kind, date, note: note.trim(), payment_method: method,
        amount: amount || null,
        quantity: isQty && qty ? qty : null,
      })
      toast.success(`${PAY_ITEM_LABEL[kind]} ثبت شد`)
      setAmount(null)
      setQty("")
      setNote("")
      mutate()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ثبت"))
    } finally {
      setSaving(false)
    }
  }

  async function remove(id: number) {
    if (!confirm("این مورد حذف شود؟")) return
    try {
      await deletePayItem(id)
      mutate()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  const active = profiles.filter((p) => p.is_active)

  return (
    <div className="space-y-4">
      <Card className="gap-3 p-4">
        <p className="text-sm font-semibold">ثبت مساعده، کارکرد، اضافه‌کار، غیبت، پاداش…</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label>سرویس‌کار</Label>
            <select value={staff} onChange={(e) => setStaff(e.target.value ? Number(e.target.value) : "")} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">انتخاب…</option>
              {active.map((p) => <option key={p.staff} value={p.staff}>{p.staff_name}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>نوع</Label>
            <select value={kind} onChange={(e) => setKind(e.target.value as PayItemKind)} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
              {(Object.keys(PAY_ITEM_LABEL) as PayItemKind[]).map((k) => <option key={k} value={k}>{PAY_ITEM_LABEL[k]}</option>)}
            </select>
          </div>
          {isQty ? (
            <div className="space-y-1.5">
              <Label>تعداد {QTY_UNIT[kind]}</Label>
              <Input dir="ltr" inputMode="decimal" value={qty} onChange={(e) => setQty(toEn(e.target.value).replace(/[^\d.]/g, ""))} placeholder="0" />
            </div>
          ) : null}
          {(!isQty || kind === "overtime") && (
            <div className="space-y-1.5">
              <Label>مبلغ {kind === "overtime" && <span className="text-xs text-muted-foreground">(اختیاری)</span>}</Label>
              <MoneyInput value={amount} allowEmpty onChange={setAmount} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>تاریخ</Label>
            <JalaliDatePicker value={date} onChange={setDate} />
          </div>
          {kind === "advance" && (
            <div className="space-y-1.5">
              <Label>روش پرداخت</Label>
              <select value={method} onChange={(e) => setMethod(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="cash">نقد</option>
                <option value="card">کارت به کارت</option>
                <option value="transfer">انتقال بانکی</option>
              </select>
            </div>
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <Label>توضیح</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="اختیاری" />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{KIND_HINT[kind]}</p>
        <Button onClick={add} disabled={saving} className="h-10 w-full gap-1 sm:w-auto">
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} ثبت
        </Button>
      </Card>

      <div className="flex items-center gap-2">
        <Label className="shrink-0">نمایش:</Label>
        <select value={staffFilter} onChange={(e) => setStaffFilter(e.target.value ? Number(e.target.value) : "")} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
          <option value="">همه</option>
          {profiles.map((p) => <option key={p.staff} value={p.staff}>{p.staff_name}</option>)}
        </select>
      </div>
      {isLoading ? (
        <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">موردی ثبت نشده است.</p>
      ) : (
        <ul className="space-y-1.5">
          {shown.visible.map((it) => (
            <li key={it.id} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  {it.staff_name}
                  <Badge variant="secondary">{it.kind_label}</Badge>
                  {it.settled && <Badge variant="outline" className="gap-0.5 text-[10px]"><Lock className="size-3" /> {it.run_title}</Badge>}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {formatJalaliDate(it.date)}
                  {it.quantity && ` · ${toFa(Number(it.quantity))} ${QTY_UNIT[it.kind] ?? ""}`}
                  {it.note && ` · ${it.note}`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {it.amount ? <span className="text-sm tabular-nums">{formatToman(it.amount)}</span> : null}
                {!it.settled && (
                  <Button size="icon" variant="ghost" className="size-8" aria-label="حذف" onClick={() => remove(it.id)}>
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {shown.remaining > 0 && <ShowMoreButton remaining={shown.remaining} onClick={shown.showMore} />}
    </div>
  )
}
