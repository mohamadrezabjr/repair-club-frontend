"use client"

/**
 * کاردکس کالا: همه‌ی ورودها (خرید)، خروج‌ها (فروش در ویزیت) و اصلاحیه‌ها
 * به ترتیب زمان، با مانده پس از هر حرکت.
 */
import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import {
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardEdit,
  Loader2,
  MapPin,
  PackagePlus,
  SlidersHorizontal,
  Tag,
  Tags,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { RestockDialog } from "@/components/restock-dialog"
import { StockAdjustDialog } from "@/components/inventory/stock-adjust-dialog"
import { ShowMoreButton, useShowMore } from "@/components/show-more"
import { fetchProductLedger } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import type { LedgerRow, Product } from "@/lib/types"
import { cn } from "@/lib/utils"

export function ProductLedgerSheet({
  product,
  open,
  onOpenChange,
  onChanged,
}: {
  product: Product | null
  open: boolean
  onOpenChange: (o: boolean) => void
  onChanged?: () => void
}) {
  const { data, error, isLoading, mutate } = useSWR(
    open && product ? ["product-ledger", product.id] : null,
    () => fetchProductLedger(product!.id),
  )
  const [adjustOpen, setAdjustOpen] = useState(false)
  const rows = useShowMore(data?.rows ?? [], 30, product?.id)
  const p = data?.product ?? product

  function changed() {
    mutate()
    onChanged?.()
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" dir="rtl" className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-xl">
        <SheetHeader className="space-y-2 border-b border-border bg-card p-5 text-right">
          <SheetTitle className="text-lg">{p?.name ?? "کاردکس کالا"}</SheetTitle>
          {p && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {p.code && <span className="flex items-center gap-1" dir="ltr"><Tag className="size-3" />{p.code}</span>}
              {p.location && <span className="flex items-center gap-1"><MapPin className="size-3" />{p.location}</span>}
              {p.product_type && <span>{p.product_type.name}</span>}
            </div>
          )}
          {p && (
            <div className="flex flex-wrap gap-2 pt-1">
              <RestockDialog
                product={p}
                onSuccess={changed}
                trigger={
                  <Button size="sm" variant="outline" className="h-9 gap-1">
                    <PackagePlus className="size-4" /> ورود کالا
                  </Button>
                }
              />
              <Button size="sm" variant="outline" className="h-9 gap-1" onClick={() => setAdjustOpen(true)}>
                <SlidersHorizontal className="size-4" /> اصلاح موجودی
              </Button>
              <Button size="sm" variant="outline" className="h-9 gap-1" asChild>
                <Link href={`/inventory/labels?ids=${p.id}`} target="_blank"><Tags className="size-4" /> برچسب</Link>
              </Button>
            </div>
          )}
        </SheetHeader>

        <div className="space-y-4 p-5">
          {isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
          ) : error || !data ? (
            <p className="py-10 text-center text-sm text-destructive">{getApiErrorMessage(error, "خطا در دریافت کاردکس")}</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Mini label="موجودی فعلی" value={toFa(data.current_stock)} strong />
                <Mini label="کل ورود" value={toFa(data.total_in)} tone="text-chart-2" />
                <Mini label="کل فروش" value={toFa(data.total_out)} tone="text-primary" />
                <Mini label="اصلاحیه‌ها" value={(data.total_adjust > 0 ? "+" : data.total_adjust < 0 ? "−" : "") + toFa(Math.abs(data.total_adjust))} />
              </div>
              <p className="text-xs text-muted-foreground">
                {data.last_sale ? `آخرین فروش: ${formatJalaliDate(data.last_sale)}` : "هنوز فروشی ثبت نشده"}
                {data.opening_stock !== 0 && ` · موجودی اولیه (پیش از ثبت حرکات): ${toFa(data.opening_stock)}`}
              </p>

              {data.rows.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                  هنوز گردشی برای این کالا ثبت نشده است.
                </p>
              ) : (
                <ol className="space-y-1.5">
                  {rows.visible.map((r, i) => <LedgerItem key={`${r.kind}-${r.ref?.id ?? i}-${i}`} row={r} />)}
                </ol>
              )}
              {rows.remaining > 0 && <ShowMoreButton remaining={rows.remaining} onClick={rows.showMore} />}
            </>
          )}
        </div>

        {p && (
          <StockAdjustDialog product={p} open={adjustOpen} onOpenChange={setAdjustOpen} onDone={changed} />
        )}
      </SheetContent>
    </Sheet>
  )
}

function Mini({ label, value, tone, strong }: { label: string; value: string; tone?: string; strong?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p dir="ltr" className={cn("mt-0.5 text-right font-bold tabular-nums", strong && "text-lg", tone)}>{value}</p>
    </div>
  )
}

function LedgerItem({ row }: { row: LedgerRow }) {
  const icon =
    row.kind === "in" ? <ArrowDownLeft className="size-4 text-chart-2" />
    : row.kind === "out" ? <ArrowUpRight className="size-4 text-primary" />
    : <ClipboardEdit className="size-4 text-chart-3" />
  const title =
    row.ref?.type === "visit" ? (
      <Link href={`/invoice/${row.ref.id}`} target="_blank" className="hover:underline">{row.title}</Link>
    ) : row.title
  return (
    <li className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {formatJalaliDate(row.date)}
          {row.note && ` · ${row.note}`}
          {row.unit_price != null && ` · واحد ${formatToman(row.unit_price)}`}
        </p>
      </div>
      <div className="shrink-0 text-left">
        <Badge
          variant="outline"
          className={cn("tabular-nums", row.qty > 0 ? "border-chart-2/40 text-chart-2" : "border-destructive/40 text-destructive")}
          dir="ltr"
        >
          {row.qty > 0 ? "+" : "−"}{toFa(Math.abs(row.qty))}
        </Badge>
        <p className="mt-0.5 text-[11px] text-muted-foreground">مانده {toFa(row.balance)}</p>
      </div>
    </li>
  )
}
