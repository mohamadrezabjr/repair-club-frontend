"use client"

import { Suspense, use, useState } from "react"
import { useSearchParams } from "next/navigation"
import useSWR from "swr"
import { Loader2, Printer } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { RequireAdmin } from "@/components/require-admin"
import { fetchVisit, issueInvoiceNumber } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"

const GARAGE_NAME = process.env.NEXT_PUBLIC_GARAGE_NAME || "تعمیرگاه"
const GARAGE_PHONE = process.env.NEXT_PUBLIC_GARAGE_PHONE || ""
const GARAGE_ADDRESS = process.env.NEXT_PUBLIC_GARAGE_ADDRESS || ""

export default function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return (
    <RequireAdmin bare>
      <Suspense fallback={null}>
        <Invoice visitId={Number(id)} />
      </Suspense>
    </RequireAdmin>
  )
}

function Invoice({ visitId }: { visitId: number }) {
  const search = useSearchParams()
  const isEstimate = search.get("type") === "estimate"
  const { data: visit, isLoading, mutate } = useSWR(["invoice-visit", visitId], () => fetchVisit(visitId))
  const [issuing, setIssuing] = useState(false)

  if (isLoading || !visit) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  async function issue() {
    setIssuing(true)
    try {
      await mutate(await issueInvoiceNumber(visitId), { revalidate: false })
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setIssuing(false)
    }
  }

  const car = visit.car
  const owner = car?.owner
  // فروش مستقیم: خودرو ندارد؛ مشتری (اگر ثبت شده) جدا می‌آید
  const isCounter = visit.kind === "counter"
  const ownerName = isCounter
    ? visit.customer?.name ?? ""
    : [owner?.profile?.first_name, owner?.profile?.last_name].filter(Boolean).join(" ")
  const ownerPhone = isCounter ? visit.customer?.phone : owner?.phone
  const plate = car ? `${toFa(String(car.plate_first).padStart(2, "0"))} ${car.plate_letter} ${toFa(String(car.plate_second).padStart(3, "0"))} - ${toFa(String(car.plate_region).padStart(2, "0"))}` : "—"
  const title = isEstimate ? "پیش‌فاکتور (برآورد هزینه)" : isCounter ? "فاکتور فروش کالا" : "فاکتور فروش خدمات و قطعات"

  let row = 0
  return (
    <div className="min-h-screen bg-muted/30 py-6 print:bg-white print:py-0">
      {/* نوار ابزار — در چاپ مخفی */}
      <div className="mx-auto mb-4 flex max-w-3xl items-center justify-between gap-2 px-4 print:hidden">
        <span className="text-sm text-muted-foreground">
          برای ذخیره‌ی PDF، در پنجره‌ی چاپ «Save as PDF» را انتخاب کنید.
        </span>
        <div className="flex gap-2">
          {!isEstimate && !visit.invoice_number && (
            <Button variant="outline" onClick={issue} disabled={issuing}>
              {issuing && <Loader2 className="size-4 animate-spin" />} صدور شماره فاکتور
            </Button>
          )}
          <Button onClick={() => window.print()} className="gap-1.5">
            <Printer className="size-4" /> چاپ
          </Button>
        </div>
      </div>

      <article className="mx-auto max-w-3xl bg-white p-8 text-black shadow-sm print:max-w-none print:p-0 print:shadow-none">
        {/* سربرگ */}
        <header className="flex items-start justify-between border-b-2 border-black pb-4">
          <div>
            <h1 className="text-2xl font-bold">{GARAGE_NAME}</h1>
            {GARAGE_ADDRESS && <p className="mt-1 text-sm">{GARAGE_ADDRESS}</p>}
            {GARAGE_PHONE && <p className="text-sm">تلفن: {toFa(GARAGE_PHONE)}</p>}
          </div>
          <div className="text-left text-sm">
            <p className="text-lg font-bold">{title}</p>
            {!isEstimate && <p>شماره: {visit.invoice_number ? toFa(visit.invoice_number) : "—"}</p>}
            <p>تاریخ: {formatJalaliDate(isEstimate ? new Date().toISOString() : visit.delivered_at || visit.created_at)}</p>
            {!isCounter && <p>شماره پذیرش: {toFa(visit.id)}</p>}
          </div>
        </header>

        {/* مشخصات */}
        <section className="grid grid-cols-2 gap-x-6 gap-y-1 border-b border-black/30 py-3 text-sm">
          <p>نام مشتری: <b>{ownerName || "—"}</b></p>
          <p>تلفن: <b>{ownerPhone ? toFa(ownerPhone) : "—"}</b></p>
          {!isCounter && (
            <>
              <p>خودرو: <b>{[car?.model?.make, car?.model?.model].filter(Boolean).join(" ") || "—"}</b></p>
              <p>پلاک: <b dir="rtl">{plate}</b></p>
              <p>کیلومتر ورود: <b>{visit.current_mileage ? toFa(visit.current_mileage.toLocaleString("en-US")) : "—"}</b></p>
              <p>سرویس بعدی: <b>{visit.next_mileage ? `${toFa(visit.next_mileage.toLocaleString("en-US"))} کیلومتر` : "—"}</b></p>
            </>
          )}
        </section>

        {/* اقلام */}
        <table className="mt-4 w-full border-collapse text-sm">
          <thead>
            <tr className="border-y border-black bg-black/5">
              <th className="w-10 py-2 text-center">ردیف</th>
              <th className="py-2 text-right">شرح</th>
              <th className="w-16 py-2 text-center">تعداد</th>
              <th className="w-32 py-2 text-left">فی (تومان)</th>
              <th className="w-32 py-2 text-left">مبلغ (تومان)</th>
            </tr>
          </thead>
          <tbody>
            {visit.service_orders.map((so) => (
              <tr key={`s${so.id}`} className="border-b border-black/20">
                <td className="py-1.5 text-center">{toFa(++row)}</td>
                <td className="py-1.5">
                  {so.title || so.service?.title || "سرویس"}
                  {so.extra_description && <span className="text-xs text-black/60"> — {so.extra_description}</span>}
                </td>
                <td className="py-1.5 text-center">{toFa(1)}</td>
                <td className="py-1.5 text-left">{toFa(so.price.toLocaleString("en-US"))}</td>
                <td className="py-1.5 text-left">{toFa(so.price.toLocaleString("en-US"))}</td>
              </tr>
            ))}
            {visit.product_orders.map((po) => {
              const unit = po.unit_price ?? (po.quantity ? po.total_price / po.quantity : 0)
              return (
                <tr key={`p${po.id}`} className="border-b border-black/20">
                  <td className="py-1.5 text-center">{toFa(++row)}</td>
                  <td className="py-1.5">{po.product?.name ?? po.title ?? "قطعه"}</td>
                  <td className="py-1.5 text-center">{toFa(po.quantity)}</td>
                  <td className="py-1.5 text-left">{toFa(unit.toLocaleString("en-US"))}</td>
                  <td className="py-1.5 text-left">{toFa(po.total_price.toLocaleString("en-US"))}</td>
                </tr>
              )
            })}
            {row === 0 && (
              <tr><td colSpan={5} className="py-6 text-center text-black/50">قلمی ثبت نشده است.</td></tr>
            )}
          </tbody>
        </table>

        {/* جمع‌ها */}
        <section className="mr-auto mt-4 w-full max-w-xs space-y-1 text-sm">
          <Line label="جمع اقلام" value={visit.subtotal} />
          {visit.discount > 0 && <Line label="تخفیف" value={-visit.discount} />}
          {visit.tax_percent > 0 && <Line label={`مالیات بر ارزش افزوده (${toFa(visit.tax_percent)}٪)`} value={visit.tax_amount} />}
          <div className="flex justify-between border-t-2 border-black pt-1 text-base font-bold">
            <span>مبلغ قابل پرداخت</span>
            <span>{formatToman(visit.total_amount)}</span>
          </div>
          {!isEstimate && (
            <>
              <Line label="پرداخت‌شده" value={visit.paid_amount} />
              <div className="flex justify-between font-bold">
                <span>مانده</span>
                <span>{formatToman(Math.max(visit.balance, 0))}</span>
              </div>
            </>
          )}
        </section>

        {visit.description && (
          <p className="mt-4 border-t border-black/20 pt-2 text-sm">توضیحات: {visit.description}</p>
        )}
        {isEstimate && (
          <p className="mt-4 text-xs text-black/70">
            این برگه برآورد هزینه است و مبلغ نهایی ممکن است پس از بازدید دقیق تغییر کند.
          </p>
        )}

        <footer className="mt-12 grid grid-cols-2 gap-8 text-center text-sm">
          <div>
            <p>امضای مشتری</p>
            <div className="mt-10 border-t border-dashed border-black/50" />
          </div>
          <div>
            <p>مهر و امضای تعمیرگاه</p>
            <div className="mt-10 border-t border-dashed border-black/50" />
          </div>
        </footer>
      </article>
    </div>
  )
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <span>{label}</span>
      <span>{value < 0 ? `− ${formatToman(-value)}` : formatToman(value)}</span>
    </div>
  )
}
