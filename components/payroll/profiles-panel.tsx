"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { Loader2, Pencil, Plus, ShieldCheck, Trash2, UserRound } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { JalaliDatePicker } from "@/components/jalali-date-picker"
import { MoneyInput } from "@/components/money-input"
import { fetchPayProfiles, fetchStaffPayLines, updatePayProfile } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, onlyDigits, toEn, toFa } from "@/lib/format"
import { PAY_TYPE_LABEL, type PayType, type StaffPayProfile, type TitledAmount } from "@/lib/types"
import { cn } from "@/lib/utils"

export function ProfilesPanel() {
  const { data = [], isLoading, mutate } = useSWR("payroll-profiles", fetchPayProfiles)
  const [edit, setEdit] = useState<StaffPayProfile | null>(null)

  if (isLoading) return <div className="flex justify-center py-12"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        قرارداد هر سرویس‌کار را مشخص کنید. سرویس‌کار جدید را از بخش «سرویس‌کاران» در صفحه‌ی گاراژ اضافه کنید.
      </p>
      {data.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">سرویس‌کاری ثبت نشده است.</p>}
      {data.map((p) => (
        <button
          key={p.staff}
          onClick={() => setEdit(p)}
          className={cn("flex w-full flex-col gap-2 rounded-xl border border-border bg-card p-3 text-right hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between", !p.is_active && "opacity-60")}
        >
          <span className="flex items-center gap-2">
            <UserRound className="size-5 text-muted-foreground" />
            <span>
              <span className="block font-medium">{p.staff_name} {!p.is_active && <Badge variant="outline">غیرفعال</Badge>}</span>
              <span className="block text-xs text-muted-foreground">{p.role || "بدون نقش"}</span>
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <Badge variant="secondary">{PAY_TYPE_LABEL[p.pay_type]}</Badge>
            {p.pay_type === "monthly" && <span>پایه {formatToman(p.base_salary)}</span>}
            {p.pay_type === "daily" && <span>روزانه {formatToman(p.daily_wage)}</span>}
            <span>کمیسیون {toFa(p.commission_percent)}٪</span>
            {p.insured && <span className="flex items-center gap-0.5 text-chart-2"><ShieldCheck className="size-3.5" /> بیمه</span>}
            <Pencil className="size-3.5" />
          </span>
        </button>
      ))}
      {edit && <ProfileDialog profile={edit} onClose={() => setEdit(null)} onSaved={() => mutate()} />}
    </div>
  )
}

function RowsEditor({ label, rows, onChange, placeholder }: { label: string; rows: TitledAmount[]; onChange: (r: TitledAmount[]) => void; placeholder: string }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      {rows.map((r, i) => (
        <div key={i} className="flex gap-2">
          <Input value={r.title} placeholder={placeholder} className="flex-1"
            onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
          <MoneyInput value={r.amount} className="w-40" onChange={(v) => onChange(rows.map((x, j) => (j === i ? { ...x, amount: v ?? 0 } : x)))} />
          <Button variant="ghost" size="icon" aria-label="حذف" onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
        </div>
      ))}
      <Button variant="outline" size="sm" className="gap-1" onClick={() => onChange([...rows, { title: "", amount: 0 }])}>
        <Plus className="size-4" /> افزودن
      </Button>
    </fieldset>
  )
}

function ProfileDialog({ profile, onClose, onSaved }: { profile: StaffPayProfile; onClose: () => void; onSaved: () => void }) {
  const [p, setP] = useState(profile)
  const [saving, setSaving] = useState(false)
  const { data: history } = useSWR(["pay-lines", profile.staff], () => fetchStaffPayLines(profile.staff))
  useEffect(() => setP(profile), [profile])
  const set = <K extends keyof StaffPayProfile>(k: K, v: StaffPayProfile[K]) => setP((x) => ({ ...x, [k]: v }))

  async function save() {
    setSaving(true)
    try {
      await updatePayProfile(p.staff, {
        pay_type: p.pay_type,
        base_salary: p.base_salary,
        daily_wage: p.daily_wage,
        commission_percent: p.commission_percent,
        parts_commission_percent: p.parts_commission_percent || "0",
        allowances: p.allowances.filter((a) => a.title.trim() || a.amount),
        fixed_deductions: p.fixed_deductions.filter((a) => a.title.trim() || a.amount),
        insured: p.insured,
        insurance_base: p.insurance_base,
        tax_exempt: p.tax_exempt,
        bank_account: p.bank_account,
        start_date: p.start_date || null,
        note: p.note,
      })
      toast.success("قرارداد ذخیره شد")
      onSaved()
      onClose()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ذخیره"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>قرارداد {profile.staff_name}</DialogTitle>
          <DialogDescription>هر چیزی که روی حقوق این نفر اثر دارد.</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-1.5">
            <Label>نوع پرداخت</Label>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
              {(Object.keys(PAY_TYPE_LABEL) as PayType[]).map((t) => (
                <button key={t} onClick={() => set("pay_type", t)}
                  className={cn("min-h-10 rounded-md text-sm", p.pay_type === t ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}>
                  {PAY_TYPE_LABEL[t]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {p.pay_type === "monthly" && (
              <div className="space-y-1.5">
                <Label>حقوق پایه ماهانه</Label>
                <MoneyInput value={p.base_salary} onChange={(v) => set("base_salary", v ?? 0)} />
              </div>
            )}
            {p.pay_type === "daily" && (
              <div className="space-y-1.5">
                <Label>دستمزد هر روز</Label>
                <MoneyInput value={p.daily_wage} onChange={(v) => set("daily_wage", v ?? 0)} />
              </div>
            )}
            <div className="space-y-1.5">
              <Label>کمیسیون از سرویس‌ها (٪)</Label>
              <Input dir="ltr" inputMode="numeric" value={p.commission_percent ? String(p.commission_percent) : ""}
                onChange={(e) => set("commission_percent", Math.min(100, Number(onlyDigits(e.target.value) || 0)))} placeholder="0" />
            </div>
            <div className="space-y-1.5">
              <Label>کمیسیون از قطعات (٪) <span className="text-xs text-muted-foreground">— اگر در تنظیمات فعال باشد</span></Label>
              <Input dir="ltr" inputMode="decimal" value={p.parts_commission_percent === "0.00" ? "" : p.parts_commission_percent}
                onChange={(e) => set("parts_commission_percent", toEn(e.target.value).replace(/[^\d.]/g, ""))} placeholder="0" />
            </div>
          </div>

          <RowsEditor label="مزایای ثابت ماهانه (حق مسکن، بن، حق اولاد، ایاب و ذهاب…)" rows={p.allowances}
            onChange={(r) => set("allowances", r)} placeholder="عنوان مزایا" />
          <RowsEditor label="کسورات ثابت ماهانه" rows={p.fixed_deductions}
            onChange={(r) => set("fixed_deductions", r)} placeholder="عنوان کسر" />

          <div className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={p.insured} onChange={(e) => set("insured", e.target.checked)} />
              بیمه دارد (کسر سهم کارگر)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={p.tax_exempt} onChange={(e) => set("tax_exempt", e.target.checked)} />
              معاف از مالیات
            </label>
            {p.insured && (
              <div className="space-y-1.5 sm:col-span-2">
                <Label>مبنای بیمه <span className="text-xs text-muted-foreground">(خالی = حقوق + مزایا)</span></Label>
                <MoneyInput value={p.insurance_base} allowEmpty onChange={(v) => set("insurance_base", v)} />
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>شماره کارت / شبا</Label>
              <Input dir="ltr" value={p.bank_account} onChange={(e) => set("bank_account", toEn(e.target.value))} placeholder="اختیاری" />
            </div>
            <div className="space-y-1.5">
              <Label>تاریخ شروع همکاری</Label>
              <JalaliDatePicker value={p.start_date ?? ""} onChange={(v) => set("start_date", v || null)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>یادداشت</Label>
            <Textarea rows={2} value={p.note} onChange={(e) => set("note", e.target.value)} />
          </div>

          <Button className="h-11 w-full gap-1" onClick={save} disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />} ذخیره‌ی قرارداد
          </Button>

          {!!history?.length && (
            <div className="space-y-1">
              <p className="text-sm font-medium">سابقه‌ی فیش‌ها</p>
              {history.map((h) => (
                <div key={h.id} className="flex justify-between border-b border-border/60 py-1 text-sm">
                  <span>{h.run.title} {h.paid ? <span className="text-xs text-chart-2">· پرداخت‌شده</span> : <span className="text-xs text-destructive">· پرداخت‌نشده</span>}</span>
                  <span className="tabular-nums">{formatToman(h.net)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
