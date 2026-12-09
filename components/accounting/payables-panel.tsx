"use client"

/**
 * بدهی‌های ما: چقدر و به چه کسانی بدهکاریم.
 *  - تأمین‌کنندگان (خرید انبار منهای پرداخت‌ها؛ با ریز خریدها و پرداخت‌ها و دکمه‌ی پرداخت)
 *  - چک‌های صادرشده‌ای که هنوز پاس نشده‌اند (سررسید گذشته = قرمز)
 *  - حقوق قطعی‌شده‌ای که هنوز پرداخت نشده
 */
import Link from "next/link"
import { useState } from "react"
import useSWR from "swr"
import { AlertCircle, ChevronDown, Loader2, RefreshCw, Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { SupplierPaymentForm } from "@/components/suppliers-dialog"
import { fetchPayables } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, PAYMENT_METHOD_LABEL, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import { cn } from "@/lib/utils"
import type { PayablesResponse, PayableSupplier, Supplier } from "@/lib/types"

function Section({ title, amount, children, empty }: { title: string; amount: number; children: React.ReactNode; empty: string }) {
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="text-sm font-bold">{formatToman(amount)}</span>
      </div>
      {amount > 0 ? children : <p className="rounded-xl border border-dashed py-6 text-center text-xs text-muted-foreground">{empty}</p>}
    </section>
  )
}

export function PayablesPanel({ onChanged }: { onChanged?: () => void }) {
  const { data, error, isLoading, mutate } = useSWR<PayablesResponse>("accounting-payables", fetchPayables)
  const [open, setOpen] = useState<Set<number>>(new Set())
  const [payFor, setPayFor] = useState<PayableSupplier | null>(null)

  if (isLoading) return <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
  if (error || !data) {
    return (
      <Card className="flex flex-col items-center gap-3 p-8 text-center">
        <AlertCircle className="size-6 text-destructive" />
        <p className="text-sm">{getApiErrorMessage(error, "خطا در دریافت بدهی‌ها")}</p>
        <Button variant="outline" size="sm" onClick={() => mutate()}><RefreshCw className="size-4" /> تلاش دوباره</Button>
      </Card>
    )
  }

  const s = data.summary
  const toggle = (id: number) =>
    setOpen((o) => {
      const n = new Set(o)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div className="space-y-6">
      <Card className="space-y-3 p-5">
        <div>
          <p className="text-sm text-muted-foreground">مجموع بدهی‌های ما</p>
          <p className="mt-1 text-2xl font-bold text-destructive">{formatToman(s.total)}</p>
        </div>
        <div className="grid grid-cols-3 gap-2 text-xs">
          {[
            ["تأمین‌کنندگان", s.suppliers],
            ["چک‌های پاس‌نشده", s.cheques],
            ["حقوق پرداخت‌نشده", s.salaries],
          ].map(([label, v]) => (
            <div key={label as string} className="rounded-lg bg-muted/50 px-3 py-2">
              <p className="text-muted-foreground">{label}</p>
              <p className="mt-0.5 font-semibold tabular-nums">{formatToman(v as number)}</p>
            </div>
          ))}
        </div>
        {s.overdue_cheques > 0 && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-destructive">
            <AlertCircle className="size-3.5" /> {toFa(s.overdue_cheques)} چک صادرشده از سررسیدش گذشته و هنوز پاس نشده است.
          </p>
        )}
      </Card>

      <Section title="تأمین‌کنندگان" amount={s.suppliers} empty="به هیچ تأمین‌کننده‌ای بدهکار نیستیم.">
        <ul className="space-y-2">
          {data.suppliers.map((sp) => {
            const isOpen = open.has(sp.id)
            return (
              <li key={sp.id} className="overflow-hidden rounded-xl border bg-card">
                <div className="flex items-center justify-between gap-3 p-3">
                  <button type="button" className="flex min-w-0 flex-1 items-start gap-2 text-right" onClick={() => toggle(sp.id)} aria-expanded={isOpen}>
                    <ChevronDown className={cn("mt-1 size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                    <span className="min-w-0">
                      <span className="block font-medium">{sp.name}</span>
                      <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                        {sp.phone && <span dir="ltr">{toFa(sp.phone)}</span>}
                        <span>خرید {formatToman(sp.total_purchases)} · پرداخت {formatToman(sp.total_paid)}</span>
                        {sp.last_purchase && <span>آخرین خرید {formatJalaliDate(sp.last_purchase)}</span>}
                      </span>
                    </span>
                  </button>
                  <span className="text-base font-bold text-destructive">{formatToman(sp.balance)}</span>
                  <Button size="sm" className="gap-1" onClick={() => setPayFor(sp)}>
                    <Wallet className="size-4" /> پرداخت
                  </Button>
                </div>
                {payFor?.id === sp.id && (
                  <div className="border-t p-3">
                    <SupplierPaymentForm
                      supplier={sp as unknown as Supplier}
                      onDone={() => {
                        setPayFor(null)
                        mutate()
                        onChanged?.()
                      }}
                      onCancel={() => setPayFor(null)}
                    />
                  </div>
                )}
                {isOpen && (
                  <div className="grid gap-3 border-t bg-muted/20 p-3 text-xs sm:grid-cols-2">
                    <div>
                      <p className="mb-1 font-medium">خریدها</p>
                      <ul className="space-y-1">
                        {sp.purchases.map((p, i) => (
                          <li key={i} className="flex justify-between gap-3">
                            <span>{formatJalaliDate(p.date)} · {p.product ?? "کالا"} × {toFa(p.quantity)}</span>
                            <span className="tabular-nums text-muted-foreground">{formatToman(p.total)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="mb-1 font-medium">پرداخت‌ها</p>
                      {sp.payments.length ? (
                        <ul className="space-y-1">
                          {sp.payments.map((p, i) => (
                            <li key={i} className="flex justify-between gap-3">
                              <span>{formatJalaliDate(p.date)} · {PAYMENT_METHOD_LABEL[p.method] ?? p.method}</span>
                              <span className="tabular-nums text-muted-foreground">{formatToman(p.amount)}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-muted-foreground">هنوز پرداختی ثبت نشده.</p>
                      )}
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </Section>

      <Section title="چک‌های صادرشده (پاس‌نشده)" amount={s.cheques} empty="چک پاس‌نشده‌ای نداریم.">
        <ul className="space-y-2">
          {data.cheques.map((c) => (
            <li key={c.id} className={cn("flex items-center justify-between gap-3 rounded-xl border bg-card p-3", c.days_left < 0 && "border-destructive/50")}>
              <span className="min-w-0">
                <span className="block font-medium">{c.counterparty || "طرف حساب نامشخص"}</span>
                <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  <span>سررسید {formatJalaliDate(c.due_date)}</span>
                  <span className={cn(c.days_left < 0 ? "font-medium text-destructive" : c.days_left <= 7 ? "text-amber-700 dark:text-amber-400" : "")}>
                    {c.days_left < 0 ? `${toFa(-c.days_left)} روز گذشته` : c.days_left === 0 ? "امروز" : `${toFa(c.days_left)} روز مانده`}
                  </span>
                  {c.cheque_number && <span>چک {toFa(c.cheque_number)}</span>}
                  {c.bank_name && <span>{c.bank_name}</span>}
                  {c.description && <span>{c.description}</span>}
                </span>
              </span>
              <span className="text-base font-bold">{formatToman(c.amount)}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="حقوق قطعی‌شده‌ی پرداخت‌نشده" amount={s.salaries} empty="حقوق پرداخت‌نشده‌ای نداریم.">
        <ul className="space-y-2">
          {data.salaries.map((l) => (
            <li key={l.line_id} className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3">
              <span className="min-w-0">
                <span className="block font-medium">{l.staff_name}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">فیش {l.run_title}</span>
              </span>
              <span className="text-base font-bold">{formatToman(l.net)}</span>
            </li>
          ))}
        </ul>
        <Button asChild variant="outline" size="sm">
          <Link href="/payroll">پرداخت در «حقوق و دستمزد»</Link>
        </Button>
      </Section>
    </div>
  )
}
