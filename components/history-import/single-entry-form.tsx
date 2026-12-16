"use client"

/**
 * فرم سریع ورود یک سابقه‌ی قدیمی. بعد از ذخیره فرم خالی می‌شود (تاریخ می‌ماند)
 * تا ورود پشت‌سرهم از روی دفتر سریع باشد.
 *
 * سرویس‌ها و قطعات از فهرست انتخاب می‌شوند یا همان‌جا با دسته‌شان به فهرست اضافه می‌شوند (مثل پذیرش).
 * قیمت هر ردیف، قیمتِ همان موقع است. قطعه‌ی انتخاب‌شده از موجودی فعلی کم نمی‌شود؛
 * قطعه‌ی جدید با موجودی ۰ و «فقط سوابق» ساخته می‌شود و در لیست خرید نمی‌آید.
 *
 * «پلاک را نمی‌دانم»: سابقه بدون پلاک ثبت می‌شود و بعداً از زبانه‌ی «بدون پلاک» پلاکش وارد می‌شود.
 * «فقط مبلغ کل»: وقتی ریز سرویس‌ها در دفتر نوشته نشده، یک ردیف با مبلغ کل ثبت می‌شود.
 */
import { useEffect, useMemo, useRef, useState } from "react"
import useSWR, { mutate as globalMutate } from "swr"
import { CheckCircle2, CircleHelp, History, Loader2, Plus, Save, Trash2, User as UserIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { PriceInput } from "@/components/money-input"
import { Label } from "@/components/ui/label"
import { JalaliDatePicker } from "@/components/jalali-date-picker"
import { LicensePlate } from "@/components/license-plate"
import { fetchProductTypes, fetchProducts, fetchServiceCategories, fetchServices, importVisits, searchCars } from "@/lib/api"
import { CategoryInput } from "@/components/category-input"
import { CustomerSearch } from "@/components/customer-search"
import { CatalogPicker, stockNote, type CatalogItem } from "@/components/history-import/catalog-picker"
import { getApiErrorMessage } from "@/lib/errors"
import { LUMP_TITLE } from "@/lib/history-import"
import { carModelLabel, formatToman, localIsoDate, normalizeFa, onlyDigits, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import type { ApiCar, Plate } from "@/lib/types"
import { cn } from "@/lib/utils"

const EMPTY_PLATE: Plate = { twoDigits: "", letter: "ب", threeDigits: "", region: "" }
/** id = از فهرست؛ addToCatalog = نام جدید به فهرست اضافه شود (با دسته) */
type SvcLine = { title: string; price: string; serviceId: number | null; addToCatalog: boolean; category: string }
type PartLine = {
  title: string; quantity: string; price: string; cost: string
  productId: number | null; addToCatalog: boolean; category: string
}
const NEW_SVC: SvcLine = { title: "", price: "", serviceId: null, addToCatalog: true, category: "" }
const NEW_PART: PartLine = { title: "", quantity: "1", price: "", cost: "", productId: null, addToCatalog: true, category: "" }

const num = (s: string) => Number(onlyDigits(s) || 0)
const money = (s: string) => {
  const d = onlyDigits(s)
  return d ? Number(d).toLocaleString("en-US") : ""
}

export function SingleEntryForm({ onSaved }: { onSaved?: () => void }) {
  const [date, setDate] = useState("")
  const [plate, setPlate] = useState<Plate>(EMPTY_PLATE)
  const [plateUnknown, setPlateUnknown] = useState(false)
  const [car, setCar] = useState<ApiCar | null>(null)
  const [lookingUp, setLookingUp] = useState(false)
  const [phone, setPhone] = useState("")
  const [ownerName, setOwnerName] = useState("")
  const [model, setModel] = useState("")
  const [mileage, setMileage] = useState("")
  const [services, setServices] = useState<SvcLine[]>([NEW_SVC])
  const [lumpSum, setLumpSum] = useState(false)
  const [lumpTitle, setLumpTitle] = useState("")
  const [lumpPrice, setLumpPrice] = useState("")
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
  const { data: serviceCats = [] } = useSWR("service-categories", fetchServiceCategories, { revalidateOnFocus: false })
  const { data: productCats = [] } = useSWR("product-types", fetchProductTypes, { revalidateOnFocus: false })
  const serviceItems = useMemo<CatalogItem[]>(
    () => catalog.map((s) => ({ id: s.id, title: s.title, category: s.category?.name, price: s.base_price })),
    [catalog],
  )
  const productItems = useMemo<CatalogItem[]>(
    () => products.map((p) => ({ id: p.id, title: p.name, category: p.product_type?.name, price: p.selling_price, note: stockNote(p.stock, p.stocked) })),
    [products],
  )
  const exactId = (items: CatalogItem[], title: string) => items.find((i) => normalizeFa(i.title) === normalizeFa(title))?.id ?? null
  const setSvc = (i: number, patch: Partial<SvcLine>) => setServices((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const setPart = (i: number, patch: Partial<PartLine>) => setParts((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  const plateComplete = !plateUnknown &&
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

  const servicesTotal = lumpSum ? num(lumpPrice) : services.reduce((s, l) => s + num(l.price), 0)
  const partsTotal = parts.reduce((s, l) => s + num(l.price) * Math.max(1, num(l.quantity) || 1), 0)
  const total = servicesTotal + partsTotal - num(discount)
  const paidAmount = fullyPaid ? total : num(paid)

  const ownerKnown = !!car?.owner?.phone
  const ownerHasName = !!(car?.owner?.profile?.first_name || car?.owner?.profile?.last_name)

  function resetForNext() {
    setPlate(EMPTY_PLATE)
    setPlateUnknown(false)
    plateKey.current++
    setCar(null)
    setPhone("")
    setOwnerName("")
    setModel("")
    setMileage("")
    setServices([NEW_SVC])
    setLumpSum(false)
    setLumpTitle("")
    setLumpPrice("")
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
    if (!plateUnknown && !plateComplete) return toast.error("پلاک را کامل وارد کنید یا «پلاک را نمی‌دانم» را بزنید")
    if (lumpSum && !num(lumpPrice)) return toast.error("مبلغ کل سرویس و اجرت را وارد کنید")
    const svc = lumpSum ? [] : services.filter((s) => s.title.trim() || num(s.price))
    const prt = parts.filter((p) => p.title.trim() || num(p.price))
    if (!lumpSum && !svc.length && !prt.length) return toast.error("حداقل یک سرویس یا قطعه با مبلغ وارد کنید")
    if (svc.some((s) => !num(s.price) && s.price !== "0")) return toast.error("مبلغ همه‌ی سرویس‌ها را وارد کنید")
    if (prt.some((p) => !p.title.trim() || p.price === "")) return toast.error("نام و قیمت آن موقعِ همه‌ی قطعات را وارد کنید")
    if (total < 0) return toast.error("تخفیف از جمع بیشتر است")
    if (paidAmount > total) return toast.error("مبلغ پرداختی از جمع بیشتر است")

    const [first, ...rest] = ownerName.trim().split(/\s+/)
    setSaving(true)
    try {
      const res = await importVisits(
        [
          {
            date,
            plate_first: plateUnknown ? "" : plate.twoDigits,
            plate_letter: plateUnknown ? "" : plate.letter,
            plate_second: plateUnknown ? "" : plate.threeDigits,
            plate_region: plateUnknown ? "" : plate.region,
            plate_unknown: plateUnknown,
            owner_phone: phone,
            owner_first_name: first ?? "",
            owner_last_name: rest.join(" "),
            car_model: model.trim(),
            mileage: onlyDigits(mileage) || null,
            services: lumpSum
              ? [{ title: lumpTitle.trim() || LUMP_TITLE, price: num(lumpPrice) }]
              : svc.map((s) => ({
                  title: s.title.trim() || "سرویس",
                  price: num(s.price),
                  service_id: s.serviceId,
                  new_service: !s.serviceId && s.addToCatalog && !!s.title.trim(),
                  category: s.category.trim(),
                })),
            parts: prt.map((p) => ({
              title: p.title.trim(),
              product_id: p.productId,
              quantity: Math.max(1, num(p.quantity) || 1),
              unit_price: num(p.price),
              unit_purchase_price: p.cost === "" ? null : num(p.cost),
              new_product: !p.productId && p.addToCatalog,
              category: p.category.trim(),
            })),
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
      toast.success(plateUnknown ? "سابقه بدون پلاک ثبت شد؛ بعداً از زبانه‌ی «بدون پلاک» پلاکش را وارد کنید" : "سابقه ثبت شد — مورد بعدی را وارد کنید")
      // سرویس/کالا/دسته‌ی تازه‌ساخته در فهرست‌ها دیده شوند
      if (svc.some((x) => !x.serviceId && x.addToCatalog) || prt.some((x) => !x.productId && x.addToCatalog)) {
        for (const k of ["services-catalog", "inventory-products", "service-categories", "product-types"]) globalMutate(k)
      }
      setSession((s) => [
        { plate: plateUnknown ? "بدون پلاک" : `${plate.twoDigits} ${plate.letter} ${plate.threeDigits} - ${plate.region}`, date, total },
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
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <Label>پلاک {!plateUnknown && <span className="text-destructive">*</span>}</Label>
              <label className="flex min-h-8 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={plateUnknown}
                  onChange={(e) => { setPlateUnknown(e.target.checked); setPlate(EMPTY_PLATE); plateKey.current++ }}
                  className="size-4 accent-primary"
                />
                پلاک را نمی‌دانم
              </label>
            </div>
            {plateUnknown ? (
              <p className="flex items-start gap-2 rounded-lg border border-dashed border-amber-500/60 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-800 dark:text-amber-300">
                <CircleHelp className="mt-0.5 size-4 shrink-0" />
                سابقه بدون پلاک ثبت می‌شود. هر وقت پلاک معلوم شد، از زبانه‌ی «بدون پلاک» واردش کنید؛ اگر آن خودرو قبلاً ثبت شده باشد، سوابق خودکار به پرونده‌اش منتقل می‌شود.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <LicensePlate key={plateKey.current} plate={plate} editable size="md" onPlateChange={setPlate} />
                {lookingUp && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
              </div>
            )}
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

        {!ownerKnown && (
          <CustomerSearch
            onPick={(c) => {
              setPhone(c.phone)
              setOwnerName([c.first_name, c.last_name].filter(Boolean).join(" "))
            }}
          />
        )}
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
          <legend className="sr-only">سرویس‌ها / اجرت</legend>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="text-sm font-semibold">سرویس‌ها / اجرت <span className="text-xs font-normal text-muted-foreground">(مبلغِ همان موقع)</span></p>
            <label className="flex min-h-8 cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={lumpSum} onChange={(e) => setLumpSum(e.target.checked)} className="size-4 accent-primary" />
              فقط مبلغ کل (ریز ننوشته‌ام)
            </label>
          </div>
          {lumpSum ? (
            <div className="space-y-2 rounded-xl border border-border p-2.5">
              <div className="flex flex-wrap items-start gap-2 sm:flex-nowrap">
                <Input
                  value={lumpTitle}
                  onChange={(e) => setLumpTitle(e.target.value)}
                  placeholder="شرح (اختیاری)، مثلاً سرویس کامل"
                  aria-label="شرح سرویس‌ها"
                  className="basis-full sm:basis-0 sm:flex-1"
                />
                <PriceInput
                  value={lumpPrice}
                  onChange={setLumpPrice}
                  placeholder="مبلغ کل سرویس و اجرت"
                  aria-label="مبلغ کل سرویس و اجرت"
                  wrapperClassName="min-w-0 flex-1 sm:w-56 sm:flex-none"
                />
              </div>
              <p className="text-xs text-muted-foreground">یک ردیف با همین مبلغ ثبت می‌شود. قطعات را اگر جدا نوشته‌اید پایین وارد کنید؛ وگرنه خالی بماند.</p>
            </div>
          ) : (<>
          {services.map((s, i) => {
            const current = s.serviceId ? catalog.find((c) => c.id === s.serviceId) : null
            return (
              <div key={i} className="space-y-2 rounded-xl border border-border p-2.5">
                {/* گوشی: جستجو یک خط کامل، مبلغ زیرش؛ صفحه‌ی بزرگ: یک خط */}
                <div className="flex flex-wrap items-start gap-2 sm:flex-nowrap">
                  <CatalogPicker
                    className="basis-full sm:basis-0"
                    items={serviceItems}
                    title={s.title}
                    selectedId={s.serviceId}
                    placeholder="سرویس را جستجو کنید یا بنویسید"
                    newLabel="سرویس جدید"
                    onText={(title) => setSvc(i, { title, serviceId: exactId(serviceItems, title) })}
                    onPick={(it) => setSvc(i, { title: it.title, serviceId: it.id })}
                  />
                  <PriceInput
                    value={s.price}
                    onChange={(price) => setSvc(i, { price })}
                    placeholder={current?.base_price ? `فعلی ${Number(current.base_price).toLocaleString("en-US")}` : "مبلغ"}
                    aria-label="مبلغ آن موقع"
                    wrapperClassName="min-w-0 flex-1 sm:w-48 sm:flex-none"
                  />
                  <Button variant="ghost" size="icon" aria-label="حذف" onClick={() => setServices((l) => l.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                {!s.serviceId && s.title.trim() && (
                  <NotInCatalog
                    kind="سرویس"
                    add={s.addToCatalog}
                    onAdd={(v) => setSvc(i, { addToCatalog: v })}
                    category={s.category}
                    onCategory={(v) => setSvc(i, { category: v })}
                    options={serviceCats}
                  />
                )}
              </div>
            )
          })}
          <Button variant="outline" size="sm" className="gap-1" onClick={() => setServices((l) => [...l, NEW_SVC])}>
            <Plus className="size-4" /> سرویس
          </Button>
          </>)}
        </fieldset>

        {/* قطعات */}
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">
            قطعات <span className="text-xs font-normal text-muted-foreground">(قیمتِ همان موقع؛ از موجودی فعلی انبار کم نمی‌شود)</span>
          </legend>
          {parts.map((p, i) => {
            const current = p.productId ? products.find((x) => x.id === p.productId) : null
            return (
              <div key={i} className="space-y-2 rounded-xl border border-border p-2.5">
                <div className="flex gap-2">
                  <CatalogPicker
                    items={productItems}
                    title={p.title}
                    selectedId={p.productId}
                    placeholder="قطعه را جستجو کنید یا بنویسید"
                    newLabel="کالای جدید"
                    onText={(title) => setPart(i, { title, productId: exactId(productItems, title) })}
                    onPick={(it) => setPart(i, { title: it.title, productId: it.id })}
                  />
                  <Button variant="ghost" size="icon" aria-label="حذف" onClick={() => setParts((l) => l.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <div className="grid grid-cols-[4rem_1fr_1fr] gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">تعداد</Label>
                    <Input dir="ltr" inputMode="numeric" value={p.quantity} onChange={(e) => setPart(i, { quantity: onlyDigits(e.target.value) })} aria-label="تعداد" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">فروش واحد (آن موقع)</Label>
                    <PriceInput value={p.price} onChange={(price) => setPart(i, { price })}
                      placeholder={current ? `فعلی ${current.selling_price.toLocaleString("en-US")}` : "قیمت"} aria-label="قیمت فروش واحد آن موقع" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">خرید واحد (اختیاری)</Label>
                    <PriceInput value={p.cost} onChange={(cost) => setPart(i, { cost })}
                      placeholder={current?.purchase_price ? `فعلی ${current.purchase_price.toLocaleString("en-US")}` : "برای سود"} aria-label="قیمت خرید واحد آن موقع" />
                  </div>
                </div>
                {!p.productId && p.title.trim() && (
                  <NotInCatalog
                    kind="کالا"
                    add={p.addToCatalog}
                    onAdd={(v) => setPart(i, { addToCatalog: v })}
                    category={p.category}
                    onCategory={(v) => setPart(i, { category: v })}
                    options={productCats}
                    note="با موجودی ۰ و «فقط سوابق» ساخته می‌شود؛ در لیست خرید نمی‌آید."
                  />
                )}
              </div>
            )
          })}
          <Button variant="outline" size="sm" className="gap-1" onClick={() => setParts((l) => [...l, NEW_PART])}>
            <Plus className="size-4" /> قطعه
          </Button>
          {parts.length > 0 && (
            <p className="text-xs text-muted-foreground">قیمت خرید آن موقع برای حساب سود همان ماه است؛ اگر خالی بماند قیمت خرید فعلی کالا حساب می‌شود.</p>
          )}
        </fieldset>

        {/* پرداخت */}
        <div className="grid gap-3 rounded-xl border border-border bg-muted/30 p-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>تخفیف</Label>
            <PriceInput value={discount} onChange={setDiscount} placeholder="0" />
          </div>
          <div className="space-y-1.5">
            <Label className="flex items-center gap-2">
              <input type="checkbox" checked={fullyPaid} onChange={(e) => setFullyPaid(e.target.checked)} className="size-4 accent-primary" />
              تسویه‌ی کامل
            </Label>
            <PriceInput
              disabled={fullyPaid}
              value={fullyPaid ? String(Math.max(total, 0)) : paid}
              onChange={setPaid}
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

/** نامی که در فهرست نیست: به فهرست اضافه شود (با دسته) یا فقط در همین سابقه بماند */
function NotInCatalog({ kind, add, onAdd, category, onCategory, options, note }: {
  kind: string
  add: boolean
  onAdd: (v: boolean) => void
  category: string
  onCategory: (v: string) => void
  options: { id: number; name: string }[]
  note?: string
}) {
  return (
    <div className="space-y-2 rounded-lg bg-muted/40 p-2 text-xs">
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={add} onChange={(e) => onAdd(e.target.checked)} className="size-4 accent-primary" />
        <span>در فهرست نیست — به فهرست {kind}‌ها اضافه شود</span>
      </label>
      {add ? (
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
          <span className="shrink-0 text-muted-foreground">دسته:</span>
          <CategoryInput value={category} onChange={onCategory} options={options} className="sm:w-64" placeholder="انتخاب یا نام دسته‌ی جدید" />
          {note && <span className="text-muted-foreground">{note}</span>}
        </div>
      ) : (
        <p className="text-muted-foreground">فقط با همین نام در این سابقه ثبت می‌شود.</p>
      )}
    </div>
  )
}
