"use client"

import { useState } from "react"
import useSWR from "swr"
import { History, Loader2, PackagePlus, TrendingDown, TrendingUp } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { fetchSuppliers, createStockEntry, fetchProducts, fetchStockEntries } from "@/lib/api"
import { formatToman, toEn, toFa, onlyDigits } from "@/lib/format"
import { getApiErrorMessage } from "@/lib/errors"
import { ShowMoreButton, useShowMore } from "@/components/show-more"
import { formatJalaliDate } from "@/lib/jalali"
import type { Product, StockEntry } from "@/lib/types"

/**
 * ورود کالا به انبار (شارژ موجودی یک محصول موجود).
 * - اگر «قیمت جدید» وارد شود، قیمت کالا به همان مقدار به‌روزرسانی می‌شود.
 * - اگر خالی بماند، قیمت فعلی حفظ می‌شود.
 * - هر ورود در تاریخچه ثبت می‌ماند تا روند تغییر قیمت دیده شود.
 */
export function RestockDialog({
  product,
  onSuccess,
  trigger,
}: {
  product?: Product
  onSuccess?: () => void
  trigger?: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [productId, setProductId] = useState<string>(product ? String(product.id) : "")
  const [quantity, setQuantity] = useState("")
  const [newPurchasePrice, setNewPurchasePrice] = useState("")
  const [newSellingPrice, setNewSellingPrice] = useState("")
  const [supplier, setSupplier] = useState("")
  const [supplierId, setSupplierId] = useState<string>("")
  const { data: suppliers = [] } = useSWR(open ? "inventory-suppliers" : null, () => fetchSuppliers())
  const [saving, setSaving] = useState(false)

  const { data: products = [] } = useSWR<Product[]>(
    open && !product ? "inventory-products-picker" : null,
    fetchProducts,
    { revalidateOnFocus: false },
  )

  const selected = product ?? products.find((p) => String(p.id) === productId)

  // تاریخچه‌ی ورود/قیمت برای کالای انتخاب‌شده
  const { data: history = [], mutate: mutateHistory } = useSWR<StockEntry[]>(
    open && selected ? ["stock-history", selected.id] : null,
    () => fetchStockEntries(selected!.id),
    { revalidateOnFocus: false },
  )
  const historyShown = useShowMore(history, 8, selected?.id)

  function reset() {
    setProductId(product ? String(product.id) : "")
    setQuantity("")
    setNewPurchasePrice("")
    setNewSellingPrice("")
    setSupplier("")
    setSupplierId("")
  }

  const purchasePriceNum = Number(toEn(newPurchasePrice).replace(/[^\d]/g, ""))
  const sellingPriceNum = Number(toEn(newSellingPrice).replace(/[^\d]/g, ""))
  const sellingPriceDelta = selected && sellingPriceNum > 0 ? sellingPriceNum - selected.selling_price : 0
  const purchasePriceDelta = selected && purchasePriceNum > 0 && selected.purchase_price != null ? purchasePriceNum - selected.purchase_price : 0

  async function handleSubmit() {
    const pid = product ? product.id : Number(productId)
    const qty = Number(toEn(quantity).replace(/[^\d]/g, ""))
    if (!pid) {
      toast.error("کالا را انتخاب کنید")
      return
    }
    if (!qty || qty <= 0) {
      toast.error("تعداد معتبر وارد کنید")
      return
    }
    // بدون قیمت خرید، هزینه‌ی این خرید در حسابداری ثبت نمی‌شود
    if (selected && selected.purchase_price == null && !(purchasePriceNum > 0)) {
      toast.error("برای این کالا هنوز قیمت خرید ثبت نشده؛ قیمت خرید را وارد کنید")
      return
    }
    setSaving(true)
    try {
      await createStockEntry({
        product: pid,
        quantity: qty,
        ...(purchasePriceNum > 0 ? { unit_purchase_price: purchasePriceNum } : {}),
        ...(sellingPriceNum > 0 ? { unit_selling_price: sellingPriceNum } : {}),
        supplier: supplier.trim() || null,
        supplier_ref: supplierId ? Number(supplierId) : null,
      })
      const priceChanged = purchasePriceNum > 0 || sellingPriceNum > 0
      toast.success(priceChanged ? "ورود کالا ثبت شد و قیمت‌ها به‌روزرسانی شد" : "ورود کالا ثبت شد (قیمت بدون تغییر)")
      reset()
      mutateHistory()
      setOpen(false)
      onSuccess?.()
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در ثبت ورود کالا"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          trigger ? (trigger as React.ReactElement) : <Button size="sm" className="gap-1.5" />
        }
      >
        {trigger ? undefined : (<><PackagePlus className="size-4" />ورود کالا</>)}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>ورود کالا به انبار</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {product ? (
            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2.5">
              <div>
                <p className="font-medium">{product.name}</p>
                <p className="text-xs text-muted-foreground">موجودی فعلی: {toFa(product.stock)} عدد</p>
              </div>
              <div className="text-left">
                <p className="text-xs text-muted-foreground">قیمت فعلی</p>
                <p className="text-sm font-bold">{formatToman(product.selling_price)}</p>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>کالا <span className="text-destructive">*</span></Label>
              <Select value={productId} onValueChange={(v) => setProductId(v ?? "")}>
                <SelectTrigger className="w-full">
                  <SelectValue>{selected ? selected.name : "انتخاب کالا…"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.name} (موجودی {toFa(p.stock)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5 col-span-2 sm:col-span-1">
              <Label>تعداد ورودی <span className="text-destructive">*</span></Label>
              <Input dir="ltr" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="10" inputMode="numeric" />
            </div>
          </div>

          {/* قیمت‌های جدید */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>قیمت خرید این محموله (تومان)</Label>
              <Input
                dir="ltr"
                value={newPurchasePrice}
                onChange={(e) => setNewPurchasePrice(onlyDigits(e.target.value))}
                placeholder={selected?.purchase_price != null ? String(selected.purchase_price) : "الزامی — ثبت نشده"}
                inputMode="numeric"
              />
              {purchasePriceNum > 0 && selected && (
                <p className={[
                  "text-xs",
                  purchasePriceDelta > 0 ? "text-chart-5" : purchasePriceDelta < 0 ? "text-chart-2" : "text-muted-foreground",
                ].join(" ")}>
                  {purchasePriceDelta > 0 ? <TrendingUp className="size-3 inline ml-1" /> : purchasePriceDelta < 0 ? <TrendingDown className="size-3 inline ml-1" /> : null}
                  {purchasePriceDelta > 0 ? "+" : purchasePriceDelta < 0 ? "−" : ""}{purchasePriceDelta !== 0 ? formatToman(Math.abs(purchasePriceDelta)) : "بدون تغییر"}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>قیمت فروش جدید (تومان)</Label>
              <Input
                dir="ltr"
                value={newSellingPrice}
                onChange={(e) => setNewSellingPrice(onlyDigits(e.target.value))}
                placeholder={selected ? String(selected.selling_price) : "بدون تغییر"}
                inputMode="numeric"
              />
              {sellingPriceNum > 0 && selected && (
                <p className={[
                  "text-xs",
                  sellingPriceDelta > 0 ? "text-chart-5" : sellingPriceDelta < 0 ? "text-chart-2" : "text-muted-foreground",
                ].join(" ")}>
                  {sellingPriceDelta > 0 ? <TrendingUp className="size-3 inline ml-1" /> : sellingPriceDelta < 0 ? <TrendingDown className="size-3 inline ml-1" /> : null}
                  {sellingPriceDelta > 0 ? "+" : sellingPriceDelta < 0 ? "−" : ""}{sellingPriceDelta !== 0 ? formatToman(Math.abs(sellingPriceDelta)) : "بدون تغییر"}
                </p>
              )}
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            اگر قیمت‌ها را خالی بگذارید، قیمت فعلی کالا حفظ می‌شود.
          </p>

          <div className="space-y-1.5">
            <Label>تأمین‌کننده</Label>
            {suppliers.length > 0 ? (
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="">— بدون تأمین‌کننده —</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            ) : (
              <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="اختیاری (از «تأمین‌کنندگان» در انبار اضافه کنید)" />
            )}
            <p className="text-xs text-muted-foreground">با انتخاب تأمین‌کننده، این خرید به بدهی شما به او اضافه می‌شود.</p>
          </div>

          <Button onClick={handleSubmit} disabled={saving} className="w-full gap-1.5">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <PackagePlus className="size-4" />}
            ثبت ورود کالا
          </Button>

          {/* تاریخچه‌ی قیمت و ورود کالا */}
          {selected && (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <History className="size-3.5" />
                تاریخچه‌ی قیمت و ورود
              </p>
              {history.length === 0 ? (
                <p className="py-2 text-center text-xs text-muted-foreground">هنوز ورودی‌ای ثبت نشده است.</p>
              ) : (
                <ul className="space-y-1">
                  {historyShown.visible.map((h) => (
                    <li
                      key={h.id}
                      className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-1.5 text-xs"
                    >
                      <span className="text-muted-foreground">{formatJalaliDate(h.created_at)}</span>
                      <span className="flex items-center gap-3">
                        <span className="text-muted-foreground">+{toFa(h.quantity)} عدد</span>
                        <span className="text-xs text-muted-foreground">خ: {formatToman(h.unit_purchase_price)}</span>
                        <span className="font-bold">ف: {formatToman(h.unit_selling_price)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {historyShown.remaining > 0 && (
                <ShowMoreButton remaining={historyShown.remaining} onClick={historyShown.showMore} />
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
