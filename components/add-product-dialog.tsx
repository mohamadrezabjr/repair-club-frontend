"use client"

import { useEffect, useState } from "react"
import { Loader2, Plus } from "lucide-react"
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
import { createProduct } from "@/lib/api"
import { toEn, onlyDigits } from "@/lib/format"
import { getApiErrorMessage } from "@/lib/errors"
import type { ProductType } from "@/lib/types"

export function AddProductDialog({
  onSuccess,
  open: openProp,
  onOpenChange,
  initialBarcode,
}: {
  onSuccess?: () => void
  /** کنترل بیرونی (مثلاً باز شدن از اسکن بارکد ناشناخته در انبار) */
  open?: boolean
  onOpenChange?: (o: boolean) => void
  /** بارکد از پیش پرشده */
  initialBarcode?: string
}) {
  const [innerOpen, setInnerOpen] = useState(false)
  const open = openProp ?? innerOpen
  const setOpen = (o: boolean) => {
    if (openProp === undefined) setInnerOpen(o)
    onOpenChange?.(o)
  }
  const [barcode, setBarcode] = useState("")
  useEffect(() => {
    if (open && initialBarcode) setBarcode(initialBarcode)
  }, [open, initialBarcode])
  const [name, setName] = useState("")
  const [price, setPrice] = useState("")
  const [purchasePrice, setPurchasePrice] = useState("")
  const [stock, setStock] = useState("")
  const [reorderLevel, setReorderLevel] = useState("")
  const [description, setDescription] = useState("")
  const [code, setCode] = useState("")
  const [location, setLocation] = useState("")
  const [saving, setSaving] = useState(false)

  // نوع کالا — یا موجود (با id) یا جدید (فقط name)
  const [selectedType, setSelectedType] = useState<ProductType | null>(null)
  const [newTypeName, setNewTypeName] = useState("")

  function reset() {
    setName("")
    setPrice("")
    setPurchasePrice("")
    setStock("")
    setReorderLevel("")
    setDescription("")
    setCode("")
    setBarcode("")
    setLocation("")
    setSelectedType(null)
    setNewTypeName("")
  }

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
    setSaving(true)
    try {
      const productType = selectedType
        ? { id: selectedType.id }
        : newTypeName.trim()
          ? { id: null as null, name: newTypeName.trim() }
          : null
      await createProduct({
        name: name.trim(),
        selling_price: sellingPriceNum,
        // قیمت خرید خالی = نامشخص (null)، نه صفر؛ تا هنگام ورود کالا پرسیده شود
        purchase_price: purchasePriceNum > 0 ? purchasePriceNum : null,
        stock: stockNum || 0,
        reorder_level: reorderLevel === "" ? null : Number(reorderLevel),
        description: description.trim() || null,
        product_type: productType,
        code: code.trim(),
        barcode: barcode.trim(),
        location: location.trim(),
      })
      toast.success("کالا اضافه شد")
      reset()
      setOpen(false)
      onSuccess?.()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در افزودن کالا"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset() }}>
      {/* با کنترل بیرونی دکمه‌ی خودش را ندارد */}
      {openProp === undefined && (
        <DialogTrigger render={<Button size="sm" variant="outline" className="gap-1.5" />}>
          <Plus className="size-4" />
          کالای جدید
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>افزودن کالای جدید</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>نام کالا <span className="text-destructive">*</span></Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً: فیلتر روغن" />
          </div>

          <BarcodeField value={barcode} onChange={setBarcode} id="add-product-barcode" />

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
              <Label>موجودی اولیه</Label>
              <Input dir="ltr" value={stock} onChange={(e) => setStock(onlyDigits(e.target.value))} placeholder="0" inputMode="numeric" />
            </div>
            <div className="space-y-1.5 col-span-2 sm:col-span-1">
              <Label>حد سفارش <span className="text-xs text-muted-foreground">(هشدار کم‌موجودی)</span></Label>
              <Input dir="ltr" value={reorderLevel} onChange={(e) => setReorderLevel(onlyDigits(e.target.value))} placeholder="پیش‌فرض" inputMode="numeric" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>دسته‌بندی</Label>
            <ProductTypeCombobox
              initialType={null}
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
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            افزودن کالا
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
