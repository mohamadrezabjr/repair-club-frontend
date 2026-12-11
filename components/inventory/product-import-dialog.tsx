"use client"

/**
 * ورود گروهی کالاها از فایل اکسل/CSV با پیش‌نمایش و بررسی خطای هر ردیف.
 * کالا با «کد» (یا نام دقیق) پیدا و به‌روز می‌شود؛ نبود → ساخته می‌شود.
 */
import { useRef, useState } from "react"
import { CheckCircle2, Download, FileSpreadsheet, Loader2, Upload, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { importProducts } from "@/lib/api"
import { downloadText, mapByHeader, parseCsv, readFileText, toCsv } from "@/lib/csv"
import { getApiErrorMessage } from "@/lib/errors"
import { toEn, toFa } from "@/lib/format"
import type { ProductImportResult } from "@/lib/types"

const COLUMNS = {
  name: ["نام کالا", "نام", "name"],
  code: ["کد کالا", "کد", "code", "پارت نامبر"],
  barcode: ["بارکد", "barcode", "ean"],
  product_type: ["دسته", "نوع کالا", "نوع", "type"],
  location: ["محل نگهداری", "محل", "قفسه", "location"],
  stock: ["موجودی", "تعداد", "stock"],
  purchase_price: ["قیمت خرید", "خرید", "purchase_price"],
  selling_price: ["قیمت فروش", "فروش", "قیمت", "selling_price"],
  reorder_level: ["حد سفارش", "reorder_level"],
  description: ["توضیحات", "description"],
}
type Key = keyof typeof COLUMNS

const num = (s: string) => {
  const v = toEn(s).replace(/[,٬\s]/g, "")
  return v === "" ? null : v
}

export function ProductImportDialog({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onDone?: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState("")
  const [records, setRecords] = useState<Record<Key, string>[]>([])
  const [preview, setPreview] = useState<ProductImportResult | null>(null)
  const [busy, setBusy] = useState(false)

  function reset() {
    setFileName("")
    setRecords([])
    setPreview(null)
    if (fileRef.current) fileRef.current.value = ""
  }

  function payload() {
    return records.map((r) => ({
      name: r.name,
      code: r.code,
      barcode: toEn(r.barcode),
      product_type: r.product_type,
      location: r.location,
      stock: num(r.stock),
      purchase_price: num(r.purchase_price),
      selling_price: num(r.selling_price),
      reorder_level: num(r.reorder_level),
      description: r.description,
    }))
  }

  async function onFile(file: File) {
    setBusy(true)
    try {
      const rows = parseCsv(await readFileText(file))
      const { records, missing } = mapByHeader(rows, COLUMNS)
      if (missing.includes("name")) {
        toast.error("ستون «نام کالا» در فایل پیدا نشد. از فایل نمونه استفاده کنید.")
        return
      }
      if (!records.length) {
        toast.error("فایل ردیفی ندارد")
        return
      }
      setFileName(file.name)
      setRecords(records)
      const body = records.map((r) => ({
        ...r,
        stock: num(r.stock), purchase_price: num(r.purchase_price),
        selling_price: num(r.selling_price), reorder_level: num(r.reorder_level),
      }))
      setPreview(await importProducts(body, true))
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در خواندن فایل"))
    } finally {
      setBusy(false)
    }
  }

  async function commit() {
    setBusy(true)
    try {
      const res = await importProducts(payload(), false)
      toast.success(`${toFa(res.created)} کالای جدید و ${toFa(res.updated)} به‌روزرسانی ثبت شد`)
      onOpenChange(false)
      reset()
      onDone?.()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ثبت"))
    } finally {
      setBusy(false)
    }
  }

  function sample() {
    downloadText(
      toCsv([
        Object.values(COLUMNS).map((c) => c[0]),
        ["فیلتر روغن پژو", "1109AY", "فیلتر", "قفسه ۲", 12, 120000, 180000, 5, ""],
        ["لنت جلو پراید", "", "لنت", "قفسه ۴", 6, 450000, 600000, 3, ""],
      ]),
      "products-sample.csv",
    )
  }

  const okCount = preview ? preview.created + preview.updated : 0

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>ورود کالاها از اکسل</DialogTitle>
          <DialogDescription>
            فایل را در اکسل با «Save As → CSV UTF-8» ذخیره کنید. کالاهای موجود (با کد یا نام یکسان) به‌روز می‌شوند،
            و تغییر موجودی‌شان به‌عنوان «انبارگردانی» در کاردکس ثبت می‌شود.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={sample}>
            <Download className="size-4" /> فایل نمونه
          </Button>
          <Button size="sm" className="gap-1.5" onClick={() => fileRef.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
            انتخاب فایل
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv,.txt"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
          />
        </div>

        {preview && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <FileSpreadsheet className="size-4 text-muted-foreground" />
              <span className="font-medium">{fileName}</span>
              <span className="text-chart-2">{toFa(preview.created)} جدید</span>
              <span className="text-primary">{toFa(preview.updated)} به‌روزرسانی</span>
              {preview.errors > 0 && <span className="text-destructive">{toFa(preview.errors)} خطا (ثبت نمی‌شوند)</span>}
            </div>
            <div className="max-h-72 overflow-y-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1.5 text-right">ردیف</th>
                    <th className="px-2 py-1.5 text-right">کالا</th>
                    <th className="px-2 py-1.5 text-right">نتیجه</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {preview.results.map((r) => (
                    <tr key={r.row} className={r.status === "error" ? "bg-destructive/5" : ""}>
                      <td className="px-2 py-1.5 tabular-nums text-muted-foreground">{toFa(r.row + 2)}</td>
                      <td className="px-2 py-1.5">{records[r.row]?.name || "—"}</td>
                      <td className="px-2 py-1.5">
                        {r.status === "error" ? (
                          <span className="flex items-start gap-1 text-destructive">
                            <XCircle className="mt-0.5 size-3.5 shrink-0" /> {r.errors?.join(" ")}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-chart-2">
                            <CheckCircle2 className="size-3.5" /> {r.status === "created" ? "کالای جدید" : "به‌روزرسانی"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button className="h-11 w-full gap-1.5" onClick={commit} disabled={busy || okCount === 0}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              ثبت {toFa(okCount)} ردیف سالم
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
