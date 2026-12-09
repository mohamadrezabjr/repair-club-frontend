"use client"

import { useState } from "react"
import useSWR from "swr"
import { CheckCircle2, Loader2, Lock, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { JalaliDatePicker } from "@/components/jalali-date-picker"
import { createCashClosing, deleteCashClosing, fetchDailyReport } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, localIsoDate, onlyDigits, PAYMENT_METHOD_LABEL, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import { cn } from "@/lib/utils"
import type { PaymentMethod } from "@/lib/types"

/**
 * صندوق روزانه: دریافتی‌های روز به تفکیک روش، نقد مورد انتظار، و بستن صندوق.
 * اگر day از بیرون داده شود (گزارش روز)، تاریخ را همان‌جا انتخاب می‌کنند و این‌جا انتخابگر نیست.
 */
export function DailyCashPanel({ day: controlledDay }: { day?: string } = {}) {
  const [ownDay, setDay] = useState(localIsoDate())
  const day = controlledDay ?? ownDay
  const { data, isLoading, mutate } = useSWR(["accounting-daily", day], () => fetchDailyReport(day))
  const [counted, setCounted] = useState("")
  const [note, setNote] = useState("")
  const [saving, setSaving] = useState(false)

  async function close() {
    if (counted === "") return toast.error("مبلغ نقدِ شمرده‌شده را وارد کنید")
    setSaving(true)
    try {
      await createCashClosing({ date: day, counted_cash: Number(counted), note: note.trim() || null })
      toast.success("صندوق بسته شد")
      setCounted("")
      setNote("")
      mutate()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  async function reopen(id: number) {
    if (!window.confirm("بستن صندوق این روز لغو شود؟")) return
    try {
      await deleteCashClosing(id)
      mutate()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  return (
    <div className="space-y-4">
      {!controlledDay && (
        <div className="flex max-w-xs flex-col gap-1.5">
          <Label>روز</Label>
          <JalaliDatePicker value={day} onChange={(v) => setDay(v || localIsoDate())} />
        </div>
      )}

      {isLoading || !data ? (
        <div className="flex justify-center py-12"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(["cash", "card", "transfer", "cheque"] as PaymentMethod[]).map((m) => (
              <Card key={m} className="gap-0 p-4">
                <p className="text-xs text-muted-foreground">دریافت {PAYMENT_METHOD_LABEL[m]}</p>
                <p className="mt-1 font-bold">{formatToman(data.payments_by_method[m] ?? 0)}</p>
              </Card>
            ))}
          </div>

          <Card className="gap-0 p-5">
            <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
              <Stat label="کل دریافتی از مشتریان" value={data.payments_total} />
              <Stat label="سایر درآمدها" value={data.other_income} />
              <Stat label="هزینه‌های ثبت‌شده" value={data.expenses} />
            </div>
            <div className="mt-4 flex items-center justify-between rounded-lg bg-primary/5 px-4 py-3">
              <span className="text-sm font-medium">نقد مورد انتظار در صندوق</span>
              <span className="text-xl font-bold text-primary">{formatToman(data.expected_cash)}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              = دریافت نقدی + درآمدهای نقدی − هزینه‌های نقدی − پرداخت نقدی به تأمین‌کنندگان
            </p>
          </Card>

          {/* بستن صندوق */}
          <Card className="gap-0 p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Lock className="size-4" /> بستن صندوق {formatJalaliDate(day)}
            </h3>
            {data.closing ? (
              <div className="space-y-2 text-sm">
                <p className="flex items-center gap-1.5 text-chart-2"><CheckCircle2 className="size-4" /> صندوق این روز بسته شده است.</p>
                <Stat label="نقد مورد انتظار (هنگام بستن)" value={data.closing.expected_cash} />
                <Stat label="نقد شمرده‌شده" value={data.closing.counted_cash} />
                <div className={cn("flex justify-between font-semibold",
                  data.closing.difference === 0 ? "text-chart-2" : "text-destructive")}>
                  <span>{data.closing.difference === 0 ? "بدون مغایرت" : data.closing.difference > 0 ? "اضافه صندوق" : "کسری صندوق"}</span>
                  <span>{formatToman(Math.abs(data.closing.difference))}</span>
                </div>
                {data.closing.note && <p className="text-muted-foreground">یادداشت: {data.closing.note}</p>}
                <Button size="sm" variant="ghost" className="gap-1 text-destructive" onClick={() => reopen(data.closing!.id)}>
                  <Trash2 className="size-3.5" /> لغو بستن صندوق
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
                <div className="space-y-1.5">
                  <Label>نقد شمرده‌شده (تومان)</Label>
                  <Input dir="ltr" inputMode="numeric" value={counted} onChange={(e) => setCounted(onlyDigits(e.target.value))} />
                </div>
                <div className="space-y-1.5">
                  <Label>یادداشت</Label>
                  <Input value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
                <Button onClick={close} disabled={saving} className="gap-1.5">
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}
                  بستن صندوق
                </Button>
                {counted !== "" && (
                  <p className="text-xs text-muted-foreground sm:col-span-3">
                    مغایرت: {formatToman(Number(counted) - data.expected_cash)}
                  </p>
                )}
              </div>
            )}
          </Card>

          {/* ریز دریافتی‌ها */}
          {data.payments.length > 0 && (
            <Card className="gap-0 p-5">
              <h3 className="mb-2 text-sm font-semibold">ریز دریافتی‌ها ({toFa(data.payments.length)})</h3>
              <ul className="divide-y divide-border text-sm">
                {data.payments.map((p) => (
                  <li key={p.id} className="flex justify-between py-1.5">
                    <span className="text-muted-foreground">ویزیت #{toFa(p.visit)} {p.plate ? `· ${p.plate}` : ""} · {p.method_display}</span>
                    <span className="font-medium">{formatToman(p.amount)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{formatToman(value)}</span>
    </div>
  )
}
