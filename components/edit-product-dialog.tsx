"use client"

import { useEffect, useState } from "react"
import { Loader2, Save } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { ProductTypeCombobox } from "@/components/product-type-combobox"
import { BarcodeField } from "@/components/inventory/barcode-field"
import { updateProduct } from "@/lib/api"
import { toEn, onlyDigits } from "@/lib/format"
import { getApiErrorMessage } from "@/lib/errors"
import { ADJUST_REASON_LABEL, type AdjustReason, type Product, type ProductType } from "@/lib/types"

export function EditProductDialog({
  product,
  onSuccess,
  trigger,
}: {
  product: Product
  onSuccess?: () => void
  trigger?: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(product.name)
  const [price, setPrice] = useState(String(product.selling_price))
  const [purchasePrice, setPurchasePrice] = useState(String(product.purchase_price ?? 0))
  const [stock, setStock] = useState(String(product.stock))
  const [reorderLevel, setReorderLevel] = useState(product.reorder_level != null ? String(product.reorder_level) : "")
  const [description, setDescription] = useState(product.description ?? "")
  const [code, setCode] = useState(product.code ?? "")
  const [barcode, setBarcode] = useState(product.barcode ?? "")
  const [location, setLocation] = useState(product.location ?? "")
  const [adjustReason, setAdjustReason] = useState<AdjustReason>("count")
  const [saving, setSaving] = useState(false)

  // نوع کالا
  const [selectedType, setSelectedType] = useState<ProductType | null>(product.product_type ?? null)
  const [newTypeName, setNewTypeName] = useState("")

  // sync هنگام باز شدن دیالوگ
  useEffect(() => {
    if (open) {
      setName(product.name)
      setPrice(String(product.selling_price))
      setPurchasePrice(product.purchase_price != null ? String(product.purchase_price) : "")
      setStock(String(product.stock))
      setReorderLevel(product.reorder_level != null ? String(product.reorder_level) : "")
      setDescription(product.description ?? "")
      setCode(product.code ?? "")
      setBarcode(product.barcode ?? "")
      setLocation(product.location ?? "")
      setAdjustReason("count")
      setSelectedType(product.product_type ?? null)
      setNewTypeName("")
    }
  }, [open, product])

  async function handleSubmit() {
    const sellingPriceNum = Number(toEn(price).replace(/[^\d]/g, ""))
    const purchasePriceNum = Number(toEn(purchasePrice).replace(/[^\d]/g, ""))
    const stockNum = Number(toEn(stock).replace(/[^\d]/g, ""))
    if (!name.trim()) {
      toast.error("نام کالا را وارد کنید")
      return
    }
    if (!sellingPriceNum || sellingPriceNum <= 0) {
      toast.error("قیمت فروش معتبر وارد کنید")
      return
    }
    if (toEn(stock).trim() === "") {
      toast.error("موجودی را وارد کنید (برای صفر، عدد ۰)")
      return
    }
    setSaving(true)
    try {
      const productType = selectedType
        ? { id: selectedType.id }
        : newTypeName.trim()
          ? { id: null as null, name: newTypeName.trim() }
          : null
      // موجودی فقط اگر کاربر عوضش کرده ارسال شود؛ وگرنه ممکن است مصرف قطعات
      // در فاصله‌ی باز بودن دیالوگ با عدد قدیمی بازنویسی شود.
      await updateProduct(product.id, {
        name: name.trim(),
        selling_price: sellingPriceNum,
        // قیمت خرید خالی = بدون تغییر (ارسال ۰ قیمت خرید را صفر می‌کرد)
        ...(purchasePriceNum > 0 ? { purchase_price: purchasePriceNum } : {}),
        ...(stockNum !== product.stock ? { stock: stockNum, adjust_reason: adjustReason } : {}),
        code: code.trim(),
        barcode: barcode.trim(),
        location: location.trim(),
        reorder_level: reorderLevel === "" ? null : Number(reorderLevel),
        description: description.trim() || null,
        product_type: productType,
      })
      toast.success("کالا با موفقیت ویرایش شد")
      setOpen(false)
      onSuccess?.()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ویرایش کالا"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={(trigger as React.ReactElement) ?? <Button size="sm" variant="outline" />}>
        {trigger ? undefined : "ویرایش"}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>ویرایش کالا</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>نام کالا <span className="text-destructive">*</span></Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً: فیلتر روغن" />
          </div>

          <BarcodeField value={barcode} onChange={setBarcode} id={`edit-product-barcode-${product.id}`} />

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>کد کالا <span className="text-xs text-muted-foreground">(پارت‌نامبر)</span></Label>
              <Input dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder="اختیاری" />
            </div>
            <div className="space-y-1.5">
              <Label>محل نگهداری</Label>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="مثلاً قفسه ۳" />
            </div>
            <div className="space-y-1.5">
              <Label>قیمت فروش (تومان) <span className="text-destructive">*</span></Label>
              <Input dir="ltr" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="180000" inputMode="numeric" />
            </div>
            <div className="space-y-1.5">
              <Label>قیمت خرید (تومان)</Label>
              <Input dir="ltr" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} placeholder="120000" inputMode="numeric" />
            </div>
            <div className="space-y-1.5 col-span-2 sm:col-span-1">
              <Label>موجودی (تعداد)</Label>
              <Input dir="ltr" value={stock} onChange={(e) => setStock(onlyDigits(e.target.value))} placeholder="0" inputMode="numeric" />
            </div>
            {stock !== "" && Number(stock) !== product.stock && (
              <div className="col-span-2 space-y-1.5 rounded-lg border border-chart-3/40 bg-chart-3/5 p-2.5">
                <Label className="text-xs">علت تغییر موجودی (در کاردکس ثبت می‌شود)</Label>
                <select
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value as AdjustReason)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  {(Object.keys(ADJUST_REASON_LABEL) as AdjustReason[]).map((r) => (
                    <option key={r} value={r}>{ADJUST_REASON_LABEL[r]}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="space-y-1.5 col-span-2 sm:col-span-1">
              <Label>حد سفارش <span className="text-xs text-muted-foreground">(هشدار کم‌موجودی)</span></Label>
              <Input dir="ltr" value={reorderLevel} onChange={(e) => setReorderLevel(onlyDigits(e.target.value))} placeholder="پیش‌فرض" inputMode="numeric" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>دسته‌بندی</Label>
            <ProductTypeCombobox
              key={open ? "open" : "closed"}
              initialType={product.product_type ?? null}
              onSelectExisting={(t) => { setSelectedType(t); setNewTypeName("") }}
              onNewTypeName={(n) => { setNewTypeName(n); setSelectedType(null) }}
              onClear={() => { setSelectedType(null); setNewTypeName("") }}
            />
          </div>

          <div className="space-y-1.5">
            <Label>توضیحات</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="اختیاری" rows={2} />
          </div>

          <Button onClick={handleSubmit} disabled={saving} className="w-full gap-1.5">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            ذخیره تغییرات
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
