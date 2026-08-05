"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { fetchProductTypes, updateProduct } from "@/lib/api"
import { toEn } from "@/lib/format"
import type { Product, ProductType } from "@/lib/types"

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
  const [purchasePrice, setBuyingPrice] = useState(String(product.purchase_price ?? 0))
  const [stock, setStock] = useState(String(product.stock))
  const [typeId, setTypeId] = useState<string>(product.product_type ? String(product.product_type.id) : "")
  const [newType, setNewType] = useState("")
  const [description, setDescription] = useState(product.description ?? "")
  const [saving, setSaving] = useState(false)

  const { data: types = [] } = useSWR<ProductType[]>(
    open ? "inventory-product-types" : null,
    fetchProductTypes,
    { revalidateOnFocus: false },
  )

  // هر بار دیالوگ باز می‌شود، فرم با مقادیر فعلی کالا هم‌گام می‌شود
  useEffect(() => {
    if (open) {
      setName(product.name)
      setPrice(String(product.selling_price))
      setBuyingPrice(String(product.purchase_price ?? 0))
      setStock(String(product.stock))
      setTypeId(product.product_type ? String(product.product_type.id) : "")
      setNewType("")
      setDescription(product.description ?? "")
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
    setSaving(true)
    try {
      const productType = newType.trim()
        ? { id: null as null, name: newType.trim() }
        : typeId
          ? { id: Number(typeId) }
          : null
      await updateProduct(product.id, {
        name: name.trim(),
        selling_price: sellingPriceNum,
        purchase_price: purchasePriceNum || 0,
        stock: stockNum,
        description: description.trim() || null,
        product_type: productType,
      })
      toast.success("کالا با موفقیت ویرایش شد")
      setOpen(false)
      onSuccess?.()
    } catch {
      toast.error("خطا در ویرایش کالا")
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

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>قیمت فروش (تومان) <span className="text-destructive">*</span></Label>
              <Input dir="ltr" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="180000" inputMode="numeric" />
            </div>
            <div className="space-y-1.5">
              <Label>قیمت خرید (تومان)</Label>
              <Input dir="ltr" value={purchasePrice} onChange={(e) => setBuyingPrice(e.target.value)} placeholder="120000" inputMode="numeric" />
            </div>
            <div className="space-y-1.5 col-span-2 sm:col-span-1">
              <Label>موجودی (تعداد)</Label>
              <Input dir="ltr" value={stock} onChange={(e) => setStock(e.target.value)} placeholder="0" inputMode="numeric" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>نوع کالا</Label>
            <Select value={typeId} onValueChange={(v) => { setTypeId(v ?? ""); setNewType("") }}>
              <SelectTrigger className="w-full">
                <SelectValue>
                  {typeId ? types.find((t) => String(t.id) === typeId)?.name ?? product.product_type?.name ?? "بدون نوع" : "بدون نوع"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {types.map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={newType}
              onChange={(e) => { setNewType(e.target.value); if (e.target.value) setTypeId("") }}
              placeholder="یا افزودن نوع جدید…"
              className="h-9"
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
