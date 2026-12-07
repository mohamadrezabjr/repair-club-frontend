"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import {
  Calculator,
  CheckCircle2,
  ChevronDown,
  FileText,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
  Trash2,
  Undo2,
  Wallet,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { JalaliDatePicker } from "@/components/jalali-date-picker"
import { MonthPicker, monthInfo, type JMonth } from "@/components/payroll/month-picker"
import { PayBreakdown } from "@/components/payroll/pay-breakdown"
import { createPayRun, deletePayRun, fetchPayrollPreview, fetchPayRun, fetchPayRuns, payRunAction } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, localIsoDate, toFa } from "@/lib/format"
import { currentJalaliYearMonth, formatJalaliDate } from "@/lib/jalali"
import { PAY_TYPE_LABEL, type PayRun, type PayRunStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

const STATUS_STYLE: Record<PayRunStatus, string> = {
  draft: "border-chart-3/40 bg-chart-3/10 text-chart-3",
  finalized: "border-primary/40 bg-primary/10 text-primary",
  paid: "border-chart-2/40 bg-chart-2/10 text-chart-2",
}

export function RunsPanel() {
  const [month, setMonth] = useState<JMonth>(() => {
    const c = currentJalaliYearMonth()
    return { jy: c.jy, jm: c.jm }
  })
  const info = monthInfo(month)
  const { data: runs = [], mutate, isLoading } = useSWR("payroll-runs", fetchPayRuns)
  const preview = useSWR(["payroll-preview", info.from, info.to], () => fetchPayrollPreview(info.from, info.to), {
    revalidateOnFocus: false,
  })
  const [openRun, setOpenRun] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  const existing = runs.find((r) => r.period_start === info.from && r.period_end === info.to)

  async function create() {
    setCreating(true)
    try {
      const run = await createPayRun({ title: info.label, period_start: info.from, period_end: info.to })
      toast.success(`فیش «${run.title}» به‌صورت پیش‌نویس ساخته شد`)
      mutate()
      setOpenRun(run.id)
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ساخت فیش"))
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="gap-3 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1.5">
            <Label>ماه حقوق</Label>
            <MonthPicker value={month} onChange={setMonth} />
          </div>
          {existing ? (
            <Button variant="outline" className="gap-1.5" onClick={() => setOpenRun(existing.id)}>
              <FileText className="size-4" /> فیش «{existing.title}» ({existing.status_label})
            </Button>
          ) : (
            <Button className="gap-1.5" onClick={create} disabled={creating || !preview.data?.rows.length}>
              {creating ? <Loader2 className="size-4 animate-spin" /> : <Calculator className="size-4" />}
              ساخت فیش حقوق {info.label}
            </Button>
          )}
        </div>

        <p className="text-xs text-muted-foreground">
          پیش‌نمایش {info.label} ({formatJalaliDate(info.from)} تا {formatJalaliDate(info.to)}) — با تغییر کارکرد، مساعده یا
          تنظیمات به‌روز می‌شود.
        </p>
        {preview.isLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
        ) : !preview.data?.rows.length ? (
          <p className="rounded-xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
            سرویس‌کار فعالی ثبت نشده است.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[32rem] text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-right">نام</th>
                  <th className="px-3 py-2 text-right">نوع</th>
                  <th className="px-3 py-2 text-left">دریافتی</th>
                  <th className="px-3 py-2 text-left">کسورات</th>
                  <th className="px-3 py-2 text-left">خالص</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {preview.data.rows.map((r) => (
                  <tr key={r.staff_id}>
                    <td className="px-3 py-2 font-medium">{r.staff_name}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{PAY_TYPE_LABEL[r.pay_type]}</td>
                    <td className="px-3 py-2 text-left tabular-nums">{formatToman(r.gross)}</td>
                    <td className="px-3 py-2 text-left tabular-nums text-destructive">{formatToman(r.deductions_total)}</td>
                    <td className="px-3 py-2 text-left font-bold tabular-nums">{formatToman(r.net)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-muted/50 font-semibold">
                <tr>
                  <td className="px-3 py-2" colSpan={2}>جمع</td>
                  <td className="px-3 py-2 text-left">{formatToman(preview.data.totals.gross)}</td>
                  <td className="px-3 py-2 text-left">{formatToman(preview.data.totals.deductions_total)}</td>
                  <td className="px-3 py-2 text-left">{formatToman(preview.data.totals.net)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">فیش‌های قبلی</h2>
        {isLoading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : runs.length === 0 ? (
          <p className="text-sm text-muted-foreground">هنوز فیشی ساخته نشده است.</p>
        ) : (
          runs.map((r) => (
            <button
              key={r.id}
              onClick={() => setOpenRun(r.id)}
              className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 text-right hover:bg-muted/40"
            >
              <span className="flex items-center gap-2 font-medium">
                <FileText className="size-4 text-muted-foreground" /> {r.title}
                <Badge variant="outline" className={STATUS_STYLE[r.status]}>{r.status_label}</Badge>
              </span>
              <span className="text-sm text-muted-foreground">
                {toFa(r.totals.staff_count)} نفر · خالص <b className="text-foreground">{formatToman(r.totals.net)}</b>
                {r.totals.unpaid > 0 && r.status !== "draft" && <span className="text-destructive"> · پرداخت‌نشده {formatToman(r.totals.unpaid)}</span>}
              </span>
            </button>
          ))
        )}
      </section>

      {openRun != null && (
        <RunDialog
          runId={openRun}
          onClose={() => setOpenRun(null)}
          onChanged={() => { mutate(); preview.mutate() }}
        />
      )}
    </div>
  )
}

function RunDialog({ runId, onClose, onChanged }: { runId: number; onClose: () => void; onChanged: () => void }) {
  const { data: run, mutate } = useSWR(["payroll-run", runId], () => fetchPayRun(runId))
  const [busy, setBusy] = useState("")
  const [expanded, setExpanded] = useState<number | null>(null)
  const [payOpen, setPayOpen] = useState<number[] | null>(null)

  async function act(action: "recalculate" | "finalize" | "reopen" | "unpay", body = {}) {
    setBusy(action)
    try {
      await mutate(await payRunAction(runId, action, body), false)
      onChanged()
      toast.success(
        { recalculate: "دوباره محاسبه شد", finalize: "فیش قطعی شد", reopen: "به پیش‌نویس برگشت", unpay: "پرداخت برگشت داده شد" }[action],
      )
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setBusy("")
    }
  }

  async function remove() {
    if (!confirm("فیش پیش‌نویس حذف شود؟")) return
    try {
      await deletePayRun(runId)
      onChanged()
      onClose()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl" dir="rtl">
        {!run ? (
          <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <>
            <DialogHeader className="text-right">
              <DialogTitle className="flex items-center gap-2">
                فیش حقوق {run.title}
                <Badge variant="outline" className={STATUS_STYLE[run.status]}>{run.status_label}</Badge>
              </DialogTitle>
              <DialogDescription>
                {formatJalaliDate(run.period_start)} تا {formatJalaliDate(run.period_end)} · خالص کل {formatToman(run.totals.net)}
                {run.status !== "draft" && ` · پرداخت‌شده ${formatToman(run.totals.paid)}`}
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-wrap gap-2">
              {run.status === "draft" && (
                <>
                  <Button size="sm" variant="outline" className="gap-1" onClick={() => act("recalculate")} disabled={!!busy}>
                    {busy === "recalculate" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} محاسبه‌ی دوباره
                  </Button>
                  <Button size="sm" className="gap-1" onClick={() => act("finalize")} disabled={!!busy}>
                    {busy === "finalize" ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />} قطعی کردن
                  </Button>
                  <Button size="sm" variant="ghost" className="gap-1 text-destructive" onClick={remove}>
                    <Trash2 className="size-4" /> حذف
                  </Button>
                </>
              )}
              {run.status !== "draft" && (
                <>
                  {run.totals.unpaid > 0 && (
                    <Button size="sm" className="gap-1" onClick={() => setPayOpen([])}>
                      <Wallet className="size-4" /> پرداخت همه
                    </Button>
                  )}
                  {run.totals.paid === 0 && (
                    <Button size="sm" variant="outline" className="gap-1" onClick={() => act("reopen")} disabled={!!busy}>
                      <Undo2 className="size-4" /> برگشت به پیش‌نویس
                    </Button>
                  )}
                </>
              )}
              <Button size="sm" variant="outline" className="gap-1" asChild>
                <Link href={`/payroll/slip/${run.id}`} target="_blank"><Printer className="size-4" /> چاپ فیش‌ها</Link>
              </Button>
            </div>
            {run.status === "draft" && (
              <p className="rounded-lg bg-chart-3/10 px-3 py-2 text-xs text-chart-3">
                پیش‌نویس است: با ثبت کارکرد، مساعده یا تغییر تنظیمات «محاسبه‌ی دوباره» بزنید. با «قطعی کردن»، مساعده‌ها و اقساط وام این ماه تسویه می‌شوند.
              </p>
            )}

            <div className="space-y-2">
              {run.lines.map((l) => (
                <div key={l.id} className="rounded-xl border border-border">
                  <button
                    onClick={() => setExpanded(expanded === l.id ? null : l.id)}
                    className="flex w-full items-center justify-between gap-2 p-3 text-right"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <ChevronDown className={cn("size-4 transition-transform", expanded === l.id && "rotate-180")} />
                      {l.staff_name}
                      <span className="text-xs font-normal text-muted-foreground">{PAY_TYPE_LABEL[l.breakdown.pay_type]}</span>
                      {l.paid && <CheckCircle2 className="size-4 text-chart-2" aria-label="پرداخت شده" />}
                    </span>
                    <span className="text-sm font-bold tabular-nums">{formatToman(l.net)}</span>
                  </button>
                  {expanded === l.id && (
                    <div className="space-y-3 border-t border-border p-3">
                      <PayBreakdown earnings={l.breakdown.earnings} deductions={l.breakdown.deductions}
                        gross={l.gross} deductionsTotal={l.deductions_total} net={l.net} />
                      {run.status !== "draft" && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>
                            {l.paid ? `پرداخت ${formatJalaliDate(l.paid_at!)}` : "پرداخت نشده"}
                            {l.breakdown.info.bank_account && ` · حساب: ${l.breakdown.info.bank_account}`}
                          </span>
                          {l.paid ? (
                            <Button size="sm" variant="ghost" className="h-8" onClick={() => act("unpay", { line_ids: [l.id] })}>برگشت پرداخت</Button>
                          ) : l.net > 0 ? (
                            <Button size="sm" className="h-8" onClick={() => setPayOpen([l.id])}>پرداخت</Button>
                          ) : null}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {payOpen && (
              <PayDialog
                runId={run.id}
                lineIds={payOpen}
                amount={payOpen.length ? run.lines.filter((l) => payOpen.includes(l.id)).reduce((s, l) => s + l.net, 0) : run.totals.unpaid}
                onClose={() => setPayOpen(null)}
                onDone={(r) => { mutate(r, false); onChanged() }}
              />
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function PayDialog({
  runId,
  lineIds,
  amount,
  onClose,
  onDone,
}: {
  runId: number
  lineIds: number[]
  amount: number
  onClose: () => void
  onDone: (r: PayRun) => void
}) {
  const [method, setMethod] = useState("transfer")
  const [date, setDate] = useState(localIsoDate())
  const [saving, setSaving] = useState(false)
  const label = useMemo(() => (lineIds.length ? "پرداخت حقوق" : "پرداخت همه‌ی حقوق‌ها"), [lineIds])

  async function pay() {
    setSaving(true)
    try {
      onDone(await payRunAction(runId, "pay", { line_ids: lineIds.length ? lineIds : undefined, method, paid_at: date }))
      toast.success("پرداخت ثبت شد و در هزینه‌های حسابداری آمد")
      onClose()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>مبلغ: {formatToman(amount)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>روش پرداخت</Label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
              <option value="transfer">انتقال بانکی</option>
              <option value="card">کارت به کارت</option>
              <option value="cash">نقد</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>تاریخ پرداخت</Label>
            <JalaliDatePicker value={date} onChange={setDate} />
          </div>
          <Button className="h-11 w-full gap-1" onClick={pay} disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />} ثبت پرداخت
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
