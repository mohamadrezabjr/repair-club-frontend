"use client"

/**
 * ورود گروهی سوابق قبلی از اکسل (CSV):
 * ۱) فایل نمونه را بگیرید و در اکسل پر کنید  ۲) فایل را انتخاب کنید
 * ۳) پیش‌نمایش با خطای هر ردیف (اعتبارسنجی واقعی سرور، بدون ذخیره)  ۴) ثبت ردیف‌های سالم
 */
import { useRef, useState } from "react"
import { AlertTriangle, CheckCircle2, Copy, Download, FileSpreadsheet, Loader2, Upload, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { importVisits } from "@/lib/api"
import { downloadText, parseCsv, readFileText, toCsv } from "@/lib/csv"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, toFa } from "@/lib/format"
import {
  HISTORY_TEMPLATE_HEADER,
  HISTORY_TEMPLATE_ROWS,
  recordsToRows,
  type ParsedHistoryRow,
} from "@/lib/history-import"
import type { ImportRowResult, VisitImportResult } from "@/lib/types"
import { cn } from "@/lib/utils"

const CHUNK = 400

type Status = ImportRowResult["status"] | "local-error"
interface PreviewRow extends ParsedHistoryRow {
  status: Status
  errors: string[]
  total?: number
  paid?: number
}

async function runInChunks(rows: ParsedHistoryRow[], dryRun: boolean, onProgress: (done: number) => void) {
  const results: ImportRowResult[] = []
  const sum: VisitImportResult = { dry_run: dryRun, created: 0, duplicate: 0, error: 0, total_amount: 0, total_paid: 0, results }
  for (let i = 0; i < rows.length; i += CHUNK) {
    const part = rows.slice(i, i + CHUNK)
    const res = await importVisits(part.map((p) => p.row), dryRun)
    sum.created += res.created
    sum.duplicate += res.duplicate
    sum.error += res.error
    sum.total_amount += res.total_amount
    sum.total_paid += res.total_paid
    results.push(...res.results.map((r) => ({ ...r, row: r.row + i })))
    onProgress(Math.min(i + CHUNK, rows.length))
  }
  return sum
}

export function BulkImport({ onSaved }: { onSaved?: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState("")
  const [rows, setRows] = useState<PreviewRow[]>([])
  const [summary, setSummary] = useState<VisitImportResult | null>(null)
  const [busy, setBusy] = useState<"" | "check" | "save">("")
  const [progress, setProgress] = useState(0)
  const [filter, setFilter] = useState<"all" | "error">("all")
  const [done, setDone] = useState<VisitImportResult | null>(null)

  function reset() {
    setFileName("")
    setRows([])
    setSummary(null)
    setDone(null)
    setFilter("all")
    if (fileRef.current) fileRef.current.value = ""
  }

  async function onFile(file: File) {
    reset()
    setBusy("check")
    setProgress(0)
    try {
      const table = parseCsv(await readFileText(file))
      if (table.length < 2) {
        toast.error("فایل خالی است")
        return
      }
      const { parsed, missing } = recordsToRows(table)
      if (missing.includes("date") || (missing.includes("plate") && missing.includes("plate_first"))) {
        toast.error("ستون‌های «تاریخ» و «پلاک» در فایل پیدا نشد. از فایل نمونه استفاده کنید.")
        return
      }
      setFileName(file.name)
      const valid = parsed.filter((p) => !p.localErrors.length)
      const res = valid.length ? await runInChunks(valid, true, setProgress) : null
      let k = 0
      const preview: PreviewRow[] = parsed.map((p) => {
        if (p.localErrors.length) return { ...p, status: "local-error", errors: p.localErrors }
        const r = res!.results[k++]
        return { ...p, status: r.status, errors: r.errors ?? [], total: r.total, paid: r.paid }
      })
      setRows(preview)
      setSummary(res)
      if (preview.some((r) => r.status === "error" || r.status === "local-error")) setFilter("error")
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در خواندن فایل"))
    } finally {
      setBusy("")
    }
  }

  async function commit() {
    const good = rows.filter((r) => r.status === "created")
    if (!good.length) return
    setBusy("save")
    setProgress(0)
    try {
      const res = await runInChunks(good, false, setProgress)
      setDone(res)
      toast.success(`${toFa(res.created)} سابقه ثبت شد`)
      onSaved?.()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ثبت؛ ردیف‌های ثبت‌شده تکراری حساب می‌شوند و می‌توانید دوباره تلاش کنید"))
    } finally {
      setBusy("")
    }
  }

  function sample() {
    downloadText(toCsv([HISTORY_TEMPLATE_HEADER, ...HISTORY_TEMPLATE_ROWS]), "history-sample.csv")
  }

  function exportErrors() {
    const bad = rows.filter((r) => r.status === "error" || r.status === "local-error")
    downloadText(
      toCsv([["ردیف", "تاریخ", "پلاک", "خطا"], ...bad.map((r) => [rows.indexOf(r) + 2, r.display.date, r.display.plate, r.errors.join(" ")])]),
      "history-errors.csv",
    )
  }

  const errorCount = rows.filter((r) => r.status === "error" || r.status === "local-error").length
  const okRows = rows.filter((r) => r.status === "created")
  const okTotal = okRows.reduce((s, r) => s + (r.total ?? 0), 0)
  const okPaid = okRows.reduce((s, r) => s + (r.paid ?? 0), 0)
  const visible = filter === "error" ? rows.filter((r) => r.status === "error" || r.status === "local-error") : rows

  return (
    <div className="space-y-4">
      <Card className="gap-3 p-4 sm:p-5">
        <ol className="list-inside list-decimal space-y-1 text-sm text-muted-foreground">
          <li>فایل نمونه را دانلود و در اکسل باز کنید؛ هر ردیف = یک مراجعه.</li>
          <li>
            تاریخ شمسی (مثل ۱۴۰۲/۰۸/۱۵)، پلاک در یک ستون (مثل <span dir="ltr">12 ب 345 67</span>)؛
            اگر پلاک را نمی‌دانید خانه‌اش را خالی بگذارید (بعداً از زبانه‌ی «بدون پلاک» ثبت می‌شود).
            سرویس‌ها و قطعات را با «+» جدا کنید: <span className="font-mono text-xs">تعویض روغن:150000 + بالانس:200000</span> — قطعه با تعداد:
            <span className="font-mono text-xs"> فیلتر×2:120000</span> (قیمت واحد). اگر فقط مبلغ کل را دارید، ستون «مبلغ کل» کافی است.
          </li>
          <li>«پرداختی» خالی یعنی تسویه‌ی کامل؛ کمتر از جمع یعنی مشتری بدهکار مانده.</li>
          <li>در اکسل: Save As ← <b>CSV UTF-8</b>، بعد فایل را اینجا انتخاب کنید.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="gap-1.5" onClick={sample}>
            <Download className="size-4" /> فایل نمونه
          </Button>
          <Button className="gap-1.5" onClick={() => fileRef.current?.click()} disabled={!!busy}>
            {busy === "check" ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
            {busy === "check" ? `بررسی… ${toFa(progress)}` : "انتخاب فایل"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv,.txt"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
          />
        </div>
      </Card>

      {done && (
        <Card className="flex-row items-center gap-3 border-chart-2/40 bg-chart-2/5 p-4">
          <CheckCircle2 className="size-6 shrink-0 text-chart-2" />
          <div className="text-sm">
            <p className="font-semibold">{toFa(done.created)} سابقه با تاریخ خودشان ثبت شد.</p>
            <p className="text-muted-foreground">
              جمع فروش {formatToman(done.total_amount)} · دریافتی {formatToman(done.total_paid)}
              {done.duplicate > 0 && ` · ${toFa(done.duplicate)} تکراری رد شد`}
              . گزارش ماه‌های گذشته، پرونده‌ی خودروها و بدهکاران به‌روز شدند.
            </p>
          </div>
          <Button variant="outline" size="sm" className="ms-auto" onClick={reset}>فایل دیگر</Button>
        </Card>
      )}

      {rows.length > 0 && !done && (
        <Card className="gap-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <span className="flex items-center gap-1.5 font-medium"><FileSpreadsheet className="size-4" /> {fileName}</span>
            <span className="text-chart-2">{toFa(okRows.length)} آماده‌ی ثبت</span>
            {summary && summary.duplicate > 0 && <span className="text-chart-3">{toFa(summary.duplicate)} تکراری</span>}
            {errorCount > 0 && <span className="text-destructive">{toFa(errorCount)} خطا</span>}
            <span className="text-muted-foreground">جمع {formatToman(okTotal)} · دریافتی {formatToman(okPaid)}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1 rounded-lg bg-muted p-1 text-xs">
              <button onClick={() => setFilter("all")} className={cn("rounded-md px-2.5 py-1", filter === "all" && "bg-background font-medium shadow-sm")}>
                همه ({toFa(rows.length)})
              </button>
              <button onClick={() => setFilter("error")} className={cn("rounded-md px-2.5 py-1", filter === "error" && "bg-background font-medium shadow-sm")}>
                فقط خطاها ({toFa(errorCount)})
              </button>
            </div>
            {errorCount > 0 && (
              <Button variant="ghost" size="sm" className="gap-1" onClick={exportErrors}>
                <Copy className="size-3.5" /> فهرست خطاها (اکسل)
              </Button>
            )}
          </div>

          <div className="max-h-[28rem] overflow-auto rounded-lg border border-border">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-2 py-1.5 text-right">ردیف</th>
                  <th className="px-2 py-1.5 text-right">تاریخ</th>
                  <th className="px-2 py-1.5 text-right">پلاک</th>
                  <th className="px-2 py-1.5 text-right">مالک</th>
                  <th className="px-2 py-1.5 text-left">مبلغ</th>
                  <th className="px-2 py-1.5 text-right">نتیجه</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visible.slice(0, 500).map((r) => {
                  const idx = rows.indexOf(r)
                  const bad = r.status === "error" || r.status === "local-error"
                  return (
                    <tr key={idx} className={bad ? "bg-destructive/5" : r.status === "duplicate" ? "bg-chart-3/5" : ""}>
                      <td className="px-2 py-1.5 tabular-nums text-muted-foreground">{toFa(idx + 2)}</td>
                      <td className="px-2 py-1.5 whitespace-nowrap">{toFa(r.display.date)}</td>
                      <td className="px-2 py-1.5 whitespace-nowrap">{toFa(r.display.plate)}</td>
                      <td className="max-w-40 truncate px-2 py-1.5">{r.display.owner}</td>
                      <td className="px-2 py-1.5 text-left whitespace-nowrap">
                        {r.total != null ? formatToman(r.total) : "—"}
                        {r.total != null && r.paid != null && r.paid < r.total && (
                          <span className="block text-[11px] text-destructive">مانده {formatToman(r.total - r.paid)}</span>
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                        {bad ? (
                          <span className="flex items-start gap-1 text-destructive"><XCircle className="mt-0.5 size-3.5 shrink-0" />{r.errors.join(" ")}</span>
                        ) : r.status === "duplicate" ? (
                          <span className="flex items-center gap-1 text-chart-3"><AlertTriangle className="size-3.5" /> قبلاً وارد شده</span>
                        ) : (
                          <span className="flex items-center gap-1 text-chart-2"><CheckCircle2 className="size-3.5" /> آماده</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {visible.length > 500 && (
              <p className="p-2 text-center text-xs text-muted-foreground">{toFa(visible.length - 500)} ردیف دیگر نمایش داده نشده (ثبت می‌شوند)</p>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
              ردیف‌های خطادار ثبت نمی‌شوند؛ می‌توانید اصلاحشان کنید و همان فایل را دوباره بدهید (ردیف‌های ثبت‌شده تکراری رد می‌شوند).
            </p>
            <Button className="h-11 gap-1.5 sm:min-w-52" onClick={commit} disabled={!!busy || okRows.length === 0}>
              {busy === "save" && <Loader2 className="size-4 animate-spin" />}
              {busy === "save" ? `در حال ثبت… ${toFa(progress)}` : `ثبت ${toFa(okRows.length)} سابقه`}
            </Button>
          </div>
        </Card>
      )}
    </div>
  )
}
