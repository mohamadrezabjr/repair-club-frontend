"use client"

/**
 * فرم سریع ورود یک سابقه‌ی قدیمی. بعد از ذخیره فرم خالی می‌شود (تاریخ می‌ماند)
 * تا ورود پشت‌سرهم از روی دفتر سریع باشد.
 */
import { useEffect, useMemo, useRef, useState } from "react"
import useSWR from "swr"
import { CheckCircle2, History, Loader2, Plus, Save, Trash2, User as UserIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { JalaliDatePicker } from "@/components/jalali-date-picker"
import { LicensePlate } from "@/components/license-plate"
import { fetchProducts, fetchServices, importVisits, searchCars } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { carModelLabel, formatToman, localIsoDate, onlyDigits, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import type { ApiCar, Plate } from "@/lib/types"
import { cn } from "@/lib/utils"

const EMPTY_PLATE: Plate = { twoDigits: "", letter: "ب", threeDigits: "", region: "" }
type SvcLine = { title: string; price: string }
type PartLine = { title: string; quantity: string; price: string }

const num = (s: string) => Number(onlyDigits(s) || 0)
const money = (s: string) => {
  const d = onlyDigits(s)
  return d ? Number(d).toLocaleString("en-US") : ""
}

export function SingleEntryForm({ onSaved }: { onSaved?: () => void }) {
  const [date, setDate] = useState("")
  const [plate, setPlate] = useState<Plate>(EMPTY_PLATE)
  const [car, setCar] = useState<ApiCar | null>(null)
  const [lookingUp, setLookingUp] = useState(false)
  const [phone, setPhone] = useState("")
  const [ownerName, setOwnerName] = useState("")
  const [model, setModel] = useState("")
  const [mileage, setMileage] = useState("")
  const [services, setServices] = useState<SvcLine[]>([{ title: "", price: "" }])
  const [parts, setParts] = useState<PartLine[]>([])
  const [discount, setDiscount] = useState("")
  const [fullyPaid, setFullyPaid] = useState(true)
  const [paid, setPaid] = useState("")
  const [method, setMethod] = useState<"cash" | "card" | "transfer">("cash")
  const [description, setDescription] = useState("")
  const [saving, setSaving] = useState(false)
  const [session, setSession] = useState<{ plate: string; date: string; total: number }[]>([])
  const plateKey = useRef(0)

  const { data: catalog = [] } = useSWR("services-catalog", fetchServices, { revalidateOnFocus: false })
  const { data: products = [] } = useSWR("inventory-products", fetchProducts, { revalidateOnFocus: false })
  const productByName = useMemo(() => new Map(products.map((p) => [p.name.trim(), p])), [products])

  const plateComplete =
    plate.twoDigits.length === 2 && plate.threeDigits.length === 3 && plate.region.length === 2 && !!plate.letter

  // خودروی قبلاً ثبت‌شده را پیدا کن تا مشخصاتش دوباره پرسیده نشود
  useEffect(() => {
    setCar(null)
    if (!plateComplete) return
    let cancelled = false
    setLookingUp(true)
    searchCars({
      plate_first: plate.twoDigits,
      plate_letter: plate.letter,
      plate_second: plate.threeDigits,
      plate_region: plate.region,
    })
      .then((cars) => {
        if (cancelled) return
        const exact = cars.find(
          (c) =>
            String(c.plate_first) === plate.twoDigits && c.plate_letter === plate.letter &&
            String(c.plate_second) === plate.threeDigits && String(c.plate_region) === plate.region,
        )
        setCar(exact ?? null)
      })
      .finally(() => !cancelled && setLookingUp(false))
    return () => {
      cancelled = true
    }
  }, [plateComplete, plate.twoDigits, plate.letter, plate.threeDigits, plate.region])

  const servicesTotal = services.reduce((s, l) => s + num(l.price), 0)
  const partsTotal = parts.reduce((s, l) => s + num(l.price) * Math.max(1, num(l.quantity) || 1), 0)
  const total = servicesTotal + partsTotal - num(discount)
  const paidAmount = fullyPaid ? total : num(paid)

  const ownerKnown = !!car?.owner?.phone
  const ownerHasName = !!(car?.owner?.profile?.first_name || car?.owner?.profile?.last_name)

  function resetForNext() {
    setPlate(EMPTY_PLATE)
    plateKey.current++
    setCar(null)
    setPhone("")
    setOwnerName("")
    setModel("")
    setMileage("")
    setServices([{ title: "", price: "" }])
    setParts([])
    setDiscount("")
    setFullyPaid(true)
    setPaid("")
    setMethod("cash")
    setDescription("")
  }

  async function save() {
    if (!date) return toast.error("تاریخ مراجعه را انتخاب کنید")
    if (date > localIsoDate()) return toast.error("تاریخ نمی‌تواند در آینده باشد")
    if (!plateComplete) return toast.error("پلاک را کامل وارد کنید")
    const svc = services.filter((s) => s.title.trim() || num(s.price))
    const prt = parts.filter((p) => p.title.trim() || num(p.price))
    if (!svc.length && !prt.length) return toast.error("حداقل یک سرویس یا قطعه با مبلغ وارد کنید")
    if (svc.some((s) => !num(s.price) && s.price !== "0")) return toast.error("مبلغ همه‌ی سرویس‌ها را وارد کنید")
    if (prt.some((p) => !p.title.trim() || p.price === "")) return toast.error("نام و قیمت همه‌ی قطعات را وارد کنید")
    if (total < 0) return toast.error("تخفیف از جمع بیشتر است")
    if (paidAmount > total) return toast.error("مبلغ پرداختی از جمع بیشتر است")

    const [first, ...rest] = ownerName.trim().split(/\s+/)
    setSaving(true)
    try {
      const res = await importVisits(
        [
          {
            date,
            plate_first: plate.twoDigits,
            plate_letter: plate.letter,
            plate_second: plate.threeDigits,
            plate_region: plate.region,
            owner_phone: phone,
            owner_first_name: first ?? "",
            owner_last_name: rest.join(" "),
            car_model: model.trim(),
            mileage: onlyDigits(mileage) || null,
            services: svc.map((s) => ({ title: s.title.trim() || "سرویس", price: num(s.price) })),
            parts: prt.map((p) => {
              const product = productByName.get(p.title.trim())
              return {
                title: p.title.trim(),
                product_id: product?.id ?? null,
                quantity: Math.max(1, num(p.quantity) || 1),
                unit_price: num(p.price),
              }
            }),
            discount: num(discount),
            paid_amount: paidAmount,
            payment_method: method,
            description: description.trim(),
          },
        ],
        false,
      )
      const r = res.results[0]
      if (r?.status === "error") {
        toast.error(r.errors?.join(" ") || "خطا در ثبت")
        return
      }
      if (r?.status === "duplicate") {
        toast.warning("برای این خودرو در همین تاریخ قبلاً سابقه وارد شده؛ دوباره ثبت نشد.")
        return
      }
      toast.success("سابقه ثبت شد — مورد بعدی را وارد کنید")
      setSession((s) => [
        { plate: `${plate.twoDigits} ${plate.letter} ${plate.threeDigits} - ${plate.region}`, date, total },
        ...s,
      ])
      resetForNext()
      onSaved?.()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ثبت سابقه"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
      <Card className="gap-5 p-4 sm:p-5">
        {/* تاریخ + پلاک */}
        <div className="grid gap-4 sm:grid-cols-[14rem_1fr] sm:items-end">
          <div className="space-y-1.5">
            <Label>تاریخ مراجعه <span className="text-destructive">*</span></Label>
            <JalaliDatePicker value={date} onChange={setDate} placeholder="مثلاً ۱۴۰۲/۰۸/۱۵" />
          </div>
          <div className="space-y-1.5">
            <Label>پلاک <span className="text-destructive">*</span></Label>
            <div className="flex flex-wrap items-center gap-3">
              <LicensePlate key={plateKey.current} plate={plate} editable size="md" onPlateChange={setPlate} />
              {lookingUp && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
            </div>
          </div>
        </div>

        {/* خودرو و مالک */}
        {car ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-primary"><History className="size-4" /> خودروی ثبت‌شده</span>
            <span>{car.model ? carModelLabel(car.model) : "مدل نامشخص"}</span>
            {car.owner && (
              <span className="flex items-center gap-1 text-muted-foreground">
                <UserIcon className="size-3.5" />
                {[car.owner.profile?.first_name, car.owner.profile?.last_name].filter(Boolean).join(" ") || "بی‌نام"}
                {" · "}<span dir="ltr">{toFa(car.owner.phone)}</span>
              </span>
            )}
          </div>
        ) : null}

        {(!ownerKnown || !ownerHasName || !car?.model) && (
          <div className="grid gap-3 sm:grid-cols-3">
            {!ownerKnown && (
              <div className="space-y-1.5">
                <Label>موبایل مالک</Label>
                <Input dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(onlyDigits(e.target.value).slice(0, 11))} placeholder="09…" />
              </div>
            )}
            {!ownerHasName && (
              <div className="space-y-1.5">
                <Label>نام مالک</Label>
                <Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="اختیاری" />
              </div>
            )}
            {!car?.model && (
              <div className="space-y-1.5">
                <Label>خودرو</Label>
                <Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="مثلاً پژو ۲۰۶" />
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>کیلومتر</Label>
            <Input dir="ltr" inputMode="numeric" value={money(mileage)} onChange={(e) => setMileage(onlyDigits(e.target.value))} placeholder="اختیاری" />
          </div>
        </div>

        {/* سرویس‌ها */}
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">سرویس‌ها / اجرت</legend>
          <datalist id="svc-titles">{catalog.map((s) => <option key={s.id} value={s.title} />)}</datalist>
          {services.map((s, i) => (
            <div key={i} className="flex gap-2">
              <Input
                list="svc-titles"
                value={s.title}
                onChange={(e) => setServices((l) => l.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                placeholder="عنوان سرویس"
                className="flex-1"
              />
              <Input
                dir="ltr"
                inputMode="numeric"
                value={money(s.price)}
                onChange={(e) => setServices((l) => l.map((x, j) => (j === i ? { ...x, price: onlyDigits(e.target.value) } : x)))}
                placeholder="مبلغ"
                className="w-32 sm:w-40"
              />
              <Button variant="ghost" size="icon" aria-label="حذف" onClick={() => setServices((l) => l.filter((_, j) => j !== i))}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <Button variant="outline" size="sm" className="gap-1" onClick={() => setServices((l) => [...l, { title: "", price: "" }])}>
            <Plus className="size-4" /> سرویس
          </Button>
        </fieldset>

        {/* قطعات */}
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">قطعات <span className="text-xs font-normal text-muted-foreground">(از موجودی فعلی انبار کم نمی‌شود)</span></legend>
          <datalist id="part-titles">{products.map((p) => <option key={p.id} value={p.name} />)}</datalist>
          {parts.map((p, i) => (
            <div key={i} className="flex gap-2">
              <Input
                list="part-titles"
                value={p.title}
                onChange={(e) => {
                  const title = e.target.value
                  const prod = productByName.get(title.trim())
                  setParts((l) => l.map((x, j) => (j === i ? { ...x, title, price: x.price || (prod ? String(prod.selling_price) : "") } : x)))
                }}
                placeholder="نام قطعه"
                className="flex-1"
              />
              <Input
                dir="ltr"
                inputMode="numeric"
                value={p.quantity}
                onChange={(e) => setParts((l) => l.map((x, j) => (j === i ? { ...x, quantity: onlyDigits(e.target.value) } : x)))}
                className="w-14"
                aria-label="تعداد"
              />
              <Input
                dir="ltr"
                inputMode="numeric"
                value={money(p.price)}
                onChange={(e) => setParts((l) => l.map((x, j) => (j === i ? { ...x, price: onlyDigits(e.target.value) } : x)))}
                placeholder="قیمت واحد"
                className="w-28 sm:w-36"
              />
              <Button variant="ghost" size="icon" aria-label="حذف" onClick={() => setParts((l) => l.filter((_, j) => j !== i))}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <Button variant="outline" size="sm" className="gap-1" onClick={() => setParts((l) => [...l, { title: "", quantity: "1", price: "" }])}>
            <Plus className="size-4" /> قطعه
          </Button>
        </fieldset>

        {/* پرداخت */}
        <div className="grid gap-3 rounded-xl border border-border bg-muted/30 p-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>تخفیف</Label>
            <Input dir="ltr" inputMode="numeric" value={money(discount)} onChange={(e) => setDiscount(onlyDigits(e.target.value))} placeholder="0" />
          </div>
          <div className="space-y-1.5">
            <Label className="flex items-center gap-2">
              <input type="checkbox" checked={fullyPaid} onChange={(e) => setFullyPaid(e.target.checked)} className="size-4 accent-primary" />
              تسویه‌ی کامل
            </Label>
            <Input
              dir="ltr"
              inputMode="numeric"
              disabled={fullyPaid}
              value={fullyPaid ? money(String(Math.max(total, 0))) : money(paid)}
              onChange={(e) => setPaid(onlyDigits(e.target.value))}
              placeholder="مبلغ پرداختی"
            />
          </div>
          <div className="space-y-1.5">
            <Label>روش پرداخت</Label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as typeof method)}
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="cash">نقد</option>
              <option value="card">کارت‌خوان / کارت به کارت</option>
              <option value="transfer">انتقال بانکی</option>
            </select>
          </div>
          <div className="space-y-1.5 sm:col-span-3">
            <Label>توضیحات</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="اختیاری" />
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm">
            جمع: <b className="text-base">{formatToman(Math.max(total, 0))}</b>
            {paidAmount < total && (
              <span className="ms-3 text-destructive">مانده (بدهی): {formatToman(total - paidAmount)}</span>
            )}
          </div>
          <Button onClick={save} disabled={saving} className="h-11 gap-1.5 sm:min-w-44">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            ثبت و مورد بعدی
          </Button>
        </div>
      </Card>

      {/* ثبت‌شده‌های این جلسه */}
      <Card className="h-fit gap-2 p-4">
        <p className="text-sm font-semibold">ثبت‌شده در این جلسه ({toFa(session.length)})</p>
        {session.length === 0 ? (
          <p className="text-xs text-muted-foreground">هنوز چیزی ثبت نشده. بعد از هر ذخیره، فرم برای مورد بعدی خالی می‌شود و تاریخ حفظ می‌شود.</p>
        ) : (
          <>
            <ul className="max-h-96 space-y-1.5 overflow-y-auto">
              {session.map((s, i) => (
                <li key={i} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 text-chart-2" />
                    <span>{toFa(s.plate)}</span>
                  </span>
                  <span className="text-muted-foreground">{formatJalaliDate(s.date)}</span>
                </li>
              ))}
            </ul>
            <p className={cn("border-t border-border pt-2 text-xs")}>
              جمع: <b>{formatToman(session.reduce((a, b) => a + b.total, 0))}</b>
            </p>
          </>
        )}
      </Card>
    </div>
  )
}
