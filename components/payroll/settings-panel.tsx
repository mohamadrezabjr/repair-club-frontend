"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { Loader2, Save } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MoneyInput } from "@/components/money-input"
import { fetchPayrollSettings, updatePayrollSettings } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { onlyDigits, toEn } from "@/lib/format"
import type { PayrollSettings } from "@/lib/types"

function Choice<T extends string | number>({
  label, hint, value, options, onChange,
}: { label: string; hint?: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <select
        value={String(value)}
        onChange={(e) => onChange((typeof value === "number" ? Number(e.target.value) : e.target.value) as T)}
        className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
      >
        {options.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}
      </select>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function Check({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</span>
    </label>
  )
}

function Num({ label, hint, value, onChange, decimal }: { label: string; hint?: string; value: string | number; onChange: (v: string) => void; decimal?: boolean }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input dir="ltr" inputMode={decimal ? "decimal" : "numeric"} value={String(value)}
        onChange={(e) => onChange(decimal ? toEn(e.target.value).replace(/[^\d.]/g, "") : onlyDigits(e.target.value))} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function SettingsPanel() {
  const { data, mutate } = useSWR("payroll-settings", fetchPayrollSettings)
  const [s, setS] = useState<PayrollSettings | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => { if (data) setS(data) }, [data])
  if (!s) return <div className="flex justify-center py-12"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
  const set = <K extends keyof PayrollSettings>(k: K, v: PayrollSettings[K]) => setS((x) => (x ? { ...x, [k]: v } : x))

  async function save() {
    setSaving(true)
    try {
      const { updated_at, ...body } = s!
      void updated_at
      await mutate(await updatePayrollSettings({
        ...body,
        working_days_per_month: Number(body.working_days_per_month) || 30,
        monthly_hours: Number(body.monthly_hours) || 220,
      }), false)
      toast.success("تنظیمات ذخیره شد؛ فیش‌های پیش‌نویس را دوباره محاسبه کنید")
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ذخیره"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="gap-4 p-4">
        <h3 className="font-semibold">کمیسیون</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Choice label="مبنای کمیسیون سرویس" value={s.commission_basis} onChange={(v) => set("commission_basis", v)}
            options={[["service_price", "مبلغ کامل سرویس"], ["after_discount", "مبلغ سرویس پس از کسر سهم تخفیف فاکتور"]]} />
          <Choice label="کمیسیون در کدام ماه حساب شود؟" value={s.count_on} onChange={(v) => set("count_on", v)}
            options={[["service_date", "ماهی که سرویس ثبت شده"], ["delivered", "ماهی که خودرو تحویل شده"]]} />
          <Choice label="سرویسی که چند نفر انجام داده‌اند" value={s.split_mode} onChange={(v) => set("split_mode", v)}
            options={[["equal", "بین آن‌ها مساوی تقسیم شود"], ["full", "هر نفر کمیسیون کامل بگیرد"]]} />
          <div className="space-y-3 pt-1">
            <Check label="فقط سرویس‌های «انجام‌شده»" checked={s.only_done_services} onChange={(v) => set("only_done_services", v)} />
            <Check label="کمیسیون از فروش قطعات" hint="درصد هر نفر در قرارداد او؛ بین سرویس‌کاران ویزیت تقسیم می‌شود."
              checked={s.parts_commission_enabled} onChange={(v) => set("parts_commission_enabled", v)} />
          </div>
          {s.parts_commission_enabled && (
            <Choice label="مبنای کمیسیون قطعات" value={s.parts_commission_basis} onChange={(v) => set("parts_commission_basis", v)}
              options={[["profit", "سود قطعه (فروش منهای خرید)"], ["sale", "مبلغ فروش قطعه"]]} />
          )}
        </div>
      </Card>

      <Card className="gap-4 p-4">
        <h3 className="font-semibold">کارکرد، اضافه‌کار و غیبت</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <Num label="روزهای کاری ماه" hint="حقوق روزانه = حقوق ماهانه ÷ این عدد" value={s.working_days_per_month} onChange={(v) => set("working_days_per_month", Number(v))} />
          <Num label="ساعت کار ماهانه" hint="نرخ ساعتی = حقوق ماهانه ÷ این عدد" value={s.monthly_hours} onChange={(v) => set("monthly_hours", Number(v))} />
          <Num label="ضریب اضافه‌کار" hint="مثلاً ۱٫۴ یعنی ۴۰٪ بیشتر از نرخ عادی" decimal value={s.overtime_multiplier} onChange={(v) => set("overtime_multiplier", v)} />
        </div>
        <Check label="کسر غیبت از حقوق ماهانه" checked={s.deduct_absence} onChange={(v) => set("deduct_absence", v)} />
      </Card>

      <Card className="gap-4 p-4">
        <h3 className="font-semibold">بیمه و مالیات</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <Num label="سهم بیمه‌ی کارگر (٪)" decimal value={s.insurance_employee_percent} onChange={(v) => set("insurance_employee_percent", v)} />
          <Choice label="مالیات" value={s.tax_mode} onChange={(v) => set("tax_mode", v)} options={[["none", "کسر نشود"], ["percent", "درصد ثابت مازاد بر معافیت"]]} />
          {s.tax_mode === "percent" && <Num label="درصد مالیات" decimal value={s.tax_percent} onChange={(v) => set("tax_percent", v)} />}
        </div>
        {s.tax_mode === "percent" && (
          <div className="space-y-1.5 sm:max-w-xs">
            <Label>سقف معافیت ماهانه</Label>
            <MoneyInput value={s.tax_exempt_amount} onChange={(v) => set("tax_exempt_amount", v ?? 0)} />
          </div>
        )}
        <Check label="بیمه روی کمیسیون هم حساب شود" checked={s.insurance_on_commission} onChange={(v) => set("insurance_on_commission", v)} />
      </Card>

      <Card className="gap-4 p-4">
        <h3 className="font-semibold">پرداخت</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Choice label="گرد کردن خالص پرداختی (رو به پایین)" value={s.rounding} onChange={(v) => set("rounding", v)}
            options={[[1, "گرد نشود"], [1000, "هزار تومان"], [10000, "ده هزار تومان"], [100000, "صد هزار تومان"]]} />
          <div className="pt-6">
            <Check label="ثبت پرداخت حقوق، مساعده و وام در هزینه‌های حسابداری" checked={s.record_in_accounting} onChange={(v) => set("record_in_accounting", v)} />
          </div>
        </div>
      </Card>

      <Button className="h-11 w-full gap-1.5 sm:w-auto" onClick={save} disabled={saving}>
        {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} ذخیره‌ی تنظیمات
      </Button>
    </div>
  )
}
