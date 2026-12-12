"use client"

/**
 * فروش مستقیم (پیشخوان): فروش کالای انبار بدون پذیرش خودرو، مثلاً یک ضدیخ.
 * کالا از انبار کم می‌شود، فاکتور شماره می‌گیرد و پرداخت/نسیه مثل ویزیت ثبت می‌شود.
 * درآمدهایی که کالای انبار نیستند همچنان از «ثبت تراکنش» حسابداری ثبت می‌شوند.
 */
import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import useSWR from "swr"
import {
  CheckCircle2, Loader2, Minus, Package, Plus, Printer, Receipt, ScanLine, Search, ShoppingCart, Trash2, UserRound, X,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { PriceInput } from "@/components/money-input"
import { Label } from "@/components/ui/label"
import { JalaliDatePicker } from "@/components/jalali-date-picker"
import { BarcodeScanDialog, type ScanFeedback } from "@/components/inventory/barcode-scan-dialog"
import { cancelCounterSale, createCounterSale, fetchCounterSales, fetchProducts, searchUsersByPhone } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, localIsoDate, matchesSearch, normalizeFa, onlyDigits, PAYMENT_METHOD_LABEL, toEn, toFa } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PaymentMethod, Product, Visit } from "@/lib/types"

interface Line {
  product: Product
  quantity: number
  unitPrice: number
}

const METHODS: PaymentMethod[] = ["cash", "card", "transfer", "cheque"]

function apiErrors(e: unknown): string {
  const data = (e as { response?: { data?: Record<string, unknown> } })?.response?.data
  if (data && typeof data === "object") {
    const msgs = Object.values(data).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((v) => typeof v === "string")
    if (msgs.length) return msgs.join(" ")
  }
  return getApiErrorMessage(e)
}

export function CounterSalePage() {
  const { data: products = [], mutate: mutateProducts } = useSWR<Product[]>("products", fetchProducts)
  const today = localIsoDate()
  const { data: sales = [], mutate: mutateSales } = useSWR<Visit[]>(["counter-sales", today], () => fetchCounterSales(today))

  // ── سبد ──
  const [lines, setLines] = useState<Line[]>([])
  const [q, setQ] = useState("")
  const [showResults, setShowResults] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  const results = useMemo(() => {
    const term = normalizeFa(q)
    if (!term) return []
    return products
      .filter((p) => matchesSearch(q, p.name, p.code, p.barcode, p.location, p.product_type?.name) || `rc-${p.id}` === term)
      .slice(0, 8)
  }, [products, q])

  function add(p: Product) {
    if (p.stock <= 0) return toast.error(`«${p.name}» موجودی ندارد`)
    setLines((ls) => {
      const i = ls.findIndex((l) => l.product.id === p.id)
      if (i >= 0) {
        if (ls[i].quantity >= p.stock) {
          toast.error(`از «${p.name}» فقط ${toFa(p.stock)} عدد موجود است`)
          return ls
        }
        return ls.map((l, k) => (k === i ? { ...l, quantity: l.quantity + 1 } : l))
      }
      return [...ls, { product: p, quantity: 1, unitPrice: p.selling_price }]
    })
    setQ("")
    setShowResults(false)
    searchRef.current?.focus()
  }

  /** کالای یک بارکد: کد کالا (بارکد کارخانه یا کد خودمان) یا برچسب RC-شناسه؛ EAN-13 با صفر اول = UPC-A */
  function byBarcode(raw: string): Product | undefined {
    const term = normalizeFa(raw).replace(/\s+/g, "")
    if (!term) return undefined
    const rc = term.match(/^rc-?(\d+)$/)
    if (rc) return products.find((p) => p.id === Number(rc[1]))
    const alts = new Set([term])
    if (/^0\d{12}$/.test(term)) alts.add(term.slice(1))
    if (/^\d{12}$/.test(term)) alts.add("0" + term)
    const key = (v?: string | null) => normalizeFa(v ?? "").replace(/\s+/g, "")
    // بارکد کارخانه‌ای اول، بعد کد کالا
    return products.find((p) => p.barcode && alts.has(key(p.barcode))) ?? products.find((p) => p.code && alts.has(key(p.code)))
  }

  // ── اسکن با دوربین (پشت‌سرهم) ──
  const [scanOpen, setScanOpen] = useState(false)
  function onScan(code: string): ScanFeedback {
    const p = byBarcode(code)
    if (!p) return { ok: false, text: `کالایی با بارکد «${code}» پیدا نشد` }
    if (p.stock <= 0) return { ok: false, text: `«${p.name}» موجودی ندارد` }
    const inCart = lines.find((l) => l.product.id === p.id)?.quantity ?? 0
    if (inCart >= p.stock) return { ok: false, text: `از «${p.name}» فقط ${toFa(p.stock)} عدد موجود است` }
    add(p)
    return { ok: true, text: `«${p.name}» اضافه شد${inCart ? ` — تعداد: ${toFa(inCart + 1)}` : ""}` }
  }

  function onSearchEnter() {
    // بارکدخوان USB: کد را تایپ می‌کند و Enter می‌زند؛ تطبیق دقیق کد اول
    const term = normalizeFa(q)
    if (!term) return
    const exact = byBarcode(q)
    const pick = exact ?? (results.length === 1 ? results[0] : null)
    if (pick) add(pick)
    else setShowResults(true)
  }

  const setQty = (id: number, qty: number) =>
    setLines((ls) => ls.map((l) => (l.product.id === id ? { ...l, quantity: Math.max(1, Math.min(qty || 1, l.product.stock)) } : l)))
  const setPrice = (id: number, price: number) => setLines((ls) => ls.map((l) => (l.product.id === id ? { ...l, unitPrice: price } : l)))
  const remove = (id: number) => setLines((ls) => ls.filter((l) => l.product.id !== id))

  const [discount, setDiscount] = useState("")
  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0)
  const discountNum = Math.min(Number(discount || 0), subtotal)
  const total = subtotal - discountNum

  // ── مشتری (اختیاری؛ برای نسیه لازم) ──
  const [phone, setPhone] = useState("")
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [known, setKnown] = useState<string | null>(null)
  useEffect(() => {
    setKnown(null)
    if (!/^09\d{9}$/.test(phone)) return
    let stale = false
    searchUsersByPhone(phone).then((us) => {
      if (stale) return
      const u = us.find((x) => x.phone === phone)
      if (u) setKnown([u.profile?.first_name, u.profile?.last_name].filter(Boolean).join(" ") || "مشتری ثبت‌شده")
    }).catch(() => {})
    return () => { stale = true }
  }, [phone])

  // ── پرداخت ──
  const [method, setMethod] = useState<PaymentMethod>("cash")
  const [paid, setPaid] = useState("")
  const [paidTouched, setPaidTouched] = useState(false)
  const [chequeNumber, setChequeNumber] = useState("")
  const [bankName, setBankName] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [note, setNote] = useState("")
  useEffect(() => {
    if (!paidTouched) setPaid(total ? String(total) : "")
  }, [total, paidTouched])
  const paidNum = Math.min(Number(paid || 0), total)
  const credit = total - paidNum

  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState<Visit | null>(null)

  function reset() {
    setLines([]); setDiscount(""); setPhone(""); setFirstName(""); setLastName(""); setKnown(null)
    setMethod("cash"); setPaid(""); setPaidTouched(false); setChequeNumber(""); setBankName(""); setDueDate(""); setNote("")
    setDone(null)
    setTimeout(() => searchRef.current?.focus(), 50)
  }

  async function submit() {
    if (!lines.length) return toast.error("دست‌کم یک کالا اضافه کنید")
    if (credit > 0 && !/^09\d{9}$/.test(phone)) return toast.error("برای فروش نسیه شماره‌ی موبایل مشتری را وارد کنید")
    if (phone && !/^09\d{9}$/.test(phone)) return toast.error("شماره‌ی موبایل مشتری معتبر نیست")
    if (paidNum > 0 && method === "cheque" && !dueDate) return toast.error("تاریخ سررسید چک را انتخاب کنید")
    setSaving(true)
    try {
      const sale = await createCounterSale({
        items: lines.map((l) => ({ product: l.product.id, quantity: l.quantity, unit_price: l.unitPrice })),
        discount: discountNum,
        description: note.trim() || null,
        customer: phone ? { phone, first_name: firstName.trim(), last_name: lastName.trim() } : null,
        payment: paidNum > 0
          ? { amount: paidNum, method, ...(method === "cheque" ? { due_date: dueDate, cheque_number: chequeNumber || null, bank_name: bankName || null } : {}) }
          : null,
      })
      setDone(sale)
      mutateSales()
      mutateProducts()
      toast.success(`فروش ثبت شد — فاکتور ${toFa(sale.invoice_number ?? sale.id)}`)
    } catch (e) {
      toast.error(apiErrors(e))
      mutateProducts() // شاید موجودی در این فاصله عوض شده باشد
    } finally {
      setSaving(false)
    }
  }

  async function cancel(v: Visit) {
    const refund = v.paid_amount
    if (!window.confirm(`فروش فاکتور ${toFa(v.invoice_number ?? v.id)} لغو شود؟\nکالاها به انبار برمی‌گردند${refund ? ` و ${formatToman(refund)} دریافتی برگشت زده می‌شود` : ""}.`)) return
    try {
      await cancelCounterSale(v.id)
      toast.success("فروش لغو شد و کالاها به انبار برگشتند")
      mutateSales()
      mutateProducts()
    } catch (e) {
      toast.error(apiErrors(e))
    }
  }

  const activeSales = sales.filter((s) => s.status !== "cancelled")

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-4 py-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground lg:hidden">
            <ShoppingCart className="size-5" />
          </div>
          <div>
            <h1 className="text-base font-bold sm:text-xl">فروش مستقیم</h1>
            <p className="hidden text-sm text-muted-foreground sm:block">
              فروش کالای انبار بدون پذیرش خودرو؛ از انبار کم می‌شود. درآمدهای دیگر از «ثبت تراکنش» حسابداری.
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-4 px-4 py-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        {done ? (
          <Card className="flex flex-col items-center gap-3 p-8 text-center xl:col-span-2">
            <CheckCircle2 className="size-12 text-chart-2" />
            <p className="text-lg font-bold">فروش ثبت شد</p>
            <p className="text-sm text-muted-foreground">
              فاکتور {toFa(done.invoice_number ?? done.id)} · جمع {formatToman(done.total_amount)}
              {done.balance > 0 && <span className="text-destructive"> · نسیه {formatToman(done.balance)}</span>}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild variant="outline" className="gap-1.5">
                <Link href={`/invoice/${done.id}`} target="_blank"><Printer className="size-4" /> چاپ فاکتور</Link>
              </Button>
              <Button onClick={reset} className="gap-1.5"><Plus className="size-4" /> فروش جدید</Button>
            </div>
          </Card>
        ) : (
          <>
            <div className="min-w-0 space-y-4">
              {/* جستجو و افزودن کالا — overflow-visible تا فهرست نتایج زیر کارت بعدی پنهان/بریده نشود */}
              <Card className="relative z-30 gap-0 overflow-visible p-4">
                <Label htmlFor="cs-search" className="mb-1.5">افزودن کالا</Label>
                <div className="flex items-start gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="cs-search"
                    ref={searchRef}
                    autoFocus
                    autoComplete="off"
                    value={q}
                    onChange={(e) => { setQ(e.target.value); setShowResults(true) }}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onSearchEnter() } }}
                    onFocus={() => setShowResults(true)}
                    placeholder="نام یا کد کالا (بارکدخوان هم کار می‌کند)"
                    className="pr-9"
                    role="combobox"
                    aria-expanded={showResults && results.length > 0}
                    aria-controls="cs-results"
                  />
                  {showResults && results.length > 0 && (
                    <ul id="cs-results" role="listbox" className="absolute inset-x-0 top-full z-50 mt-1 max-h-[min(20rem,50dvh)] overflow-y-auto overscroll-contain rounded-xl border bg-popover p-1 shadow-lg">
                      {results.map((p) => (
                        <li key={p.id} role="option" aria-selected={false}>
                          <button type="button" onClick={() => add(p)} disabled={p.stock <= 0}
                            className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-right text-sm hover:bg-muted disabled:opacity-50">
                            <span className="min-w-0">
                              <span className="block truncate font-medium">{p.name}</span>
                              <span className="block text-xs text-muted-foreground">
                                {p.code ? <span dir="ltr">{p.code}</span> : null}{p.code && p.location ? " · " : ""}{p.location}
                              </span>
                            </span>
                            <span className="shrink-0 text-left text-xs">
                              <span className="block font-medium">{formatToman(p.selling_price)}</span>
                              <span className={cn("block", p.stock <= 0 ? "text-destructive" : "text-muted-foreground")}>
                                {p.stock <= 0 ? "ناموجود" : `موجودی ${toFa(p.stock)}`}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {showResults && q.trim() && results.length === 0 && (
                    <p className="mt-2 text-xs text-muted-foreground">کالایی با این نام یا کد در انبار نیست.</p>
                  )}
                </div>
                <Button type="button" variant="outline" className="shrink-0 gap-1.5" onClick={() => { setShowResults(false); setScanOpen(true) }}
                  aria-label="اسکن بارکد با دوربین">
                  <ScanLine className="size-4" /><span className="hidden sm:inline">اسکن بارکد</span>
                </Button>
                </div>
              </Card>

              {/* سبد */}
              <Card className="gap-0 p-4">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Package className="size-4" /> اقلام فروش</h2>
                {lines.length === 0 ? (
                  <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                    هنوز کالایی اضافه نشده. از جستجوی بالا کالا را انتخاب کنید.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {lines.map((l) => (
                      <li key={l.product.id} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 py-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-center">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{l.product.name}</p>
                          <p className="text-xs text-muted-foreground">موجودی {toFa(l.product.stock)}{l.product.code ? ` · ${l.product.code}` : ""}</p>
                        </div>
                        <button type="button" onClick={() => remove(l.product.id)} aria-label={`حذف ${l.product.name}`}
                          className="row-start-1 flex size-9 items-center justify-center self-start rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive sm:order-last sm:self-center">
                          <Trash2 className="size-4" />
                        </button>
                        <div className="flex items-center gap-1" aria-label="تعداد">
                          <Button type="button" variant="outline" size="icon" className="size-9" onClick={() => setQty(l.product.id, l.quantity - 1)} aria-label="کم کردن" disabled={l.quantity <= 1}>
                            <Minus className="size-4" />
                          </Button>
                          <Input dir="ltr" inputMode="numeric" className="h-9 w-14 text-center" value={l.quantity}
                            onChange={(e) => setQty(l.product.id, Number(onlyDigits(e.target.value)))} aria-label={`تعداد ${l.product.name}`} />
                          <Button type="button" variant="outline" size="icon" className="size-9" onClick={() => setQty(l.product.id, l.quantity + 1)} aria-label="اضافه کردن" disabled={l.quantity >= l.product.stock}>
                            <Plus className="size-4" />
                          </Button>
                        </div>
                        {/* گوشی: قیمت واحد و جمع ردیف یک خط کامل (وگرنه ردیف از عرض صفحه بیرون می‌زد) */}
                        <div className="col-span-2 flex items-center justify-between gap-2 sm:col-span-1 sm:justify-self-end">
                          <PriceInput hint="focus" wrapperClassName="w-32 sm:w-28" className="h-9" value={l.unitPrice}
                            onChange={(v) => setPrice(l.product.id, Number(v || 0))} aria-label={`قیمت واحد ${l.product.name}`} />
                          <span className="w-28 text-left text-sm font-semibold tabular-nums">{formatToman(l.quantity * l.unitPrice)}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            {/* مشتری، پرداخت، ثبت */}
            <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:block xl:space-y-4">
              <Card className="gap-3 p-4">
                <h2 className="flex items-center gap-2 text-sm font-semibold"><UserRound className="size-4" /> مشتری <span className="text-xs font-normal text-muted-foreground">(اختیاری؛ برای نسیه لازم)</span></h2>
                <div className="space-y-1.5">
                  <Label htmlFor="cs-phone">موبایل</Label>
                  <Input id="cs-phone" type="tel" dir="ltr" inputMode="numeric" placeholder="09…" autoComplete="off"
                    value={phone} onChange={(e) => setPhone(toEn(e.target.value).replace(/\D/g, "").slice(0, 11))} />
                  {known && <p className="text-xs text-chart-2">{known}</p>}
                </div>
                {phone.length === 11 && !known && (
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="نام" value={firstName} onChange={(e) => setFirstName(e.target.value)} aria-label="نام مشتری" />
                    <Input placeholder="نام خانوادگی" value={lastName} onChange={(e) => setLastName(e.target.value)} aria-label="نام خانوادگی مشتری" />
                  </div>
                )}
              </Card>

              <Card className="gap-3 p-4">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">جمع اقلام</span><span className="tabular-nums">{formatToman(subtotal)}</span></div>
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="cs-discount" className="font-normal text-muted-foreground">تخفیف</Label>
                    <PriceInput id="cs-discount" hint="focus" wrapperClassName="w-32" className="h-8" value={discount} onChange={setDiscount} />
                  </div>
                  <div className="flex justify-between border-t pt-2 text-base font-bold"><span>جمع کل</span><span className="tabular-nums">{formatToman(total)}</span></div>
                </div>

                <div className="space-y-1.5">
                  <Label>روش پرداخت</Label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {METHODS.map((m) => (
                      <button key={m} type="button" onClick={() => setMethod(m)} aria-pressed={method === m}
                        className={cn("rounded-lg border px-1 py-2 text-xs font-medium transition-colors",
                          method === m ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted")}>
                        {PAYMENT_METHOD_LABEL[m]}
                      </button>
                    ))}
                  </div>
                </div>
                {method === "cheque" && paidNum > 0 && (
                  <div className="grid grid-cols-2 gap-2">
                    <Input dir="ltr" placeholder="شماره چک" value={chequeNumber} onChange={(e) => setChequeNumber(onlyDigits(e.target.value))} aria-label="شماره چک" />
                    <Input placeholder="بانک" value={bankName} onChange={(e) => setBankName(e.target.value)} aria-label="بانک" />
                    <div className="col-span-2 space-y-1">
                      <Label>سررسید</Label>
                      <JalaliDatePicker value={dueDate} onChange={setDueDate} />
                    </div>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="cs-paid">مبلغ دریافتی</Label>
                  <PriceInput id="cs-paid" value={paid}
                    onChange={(v) => { setPaidTouched(true); setPaid(v) }} />
                  {credit > 0 && total > 0 && (
                    <p className="text-xs text-destructive">{formatToman(credit)} نسیه ثبت می‌شود و در «بدهکاران» می‌آید.</p>
                  )}
                </div>
                <Input placeholder="توضیحات (اختیاری)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="توضیحات" />
                <Button className="h-11 w-full gap-1.5" onClick={submit} disabled={saving || !lines.length}>
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <Receipt className="size-4" />}
                  ثبت فروش {total > 0 && `(${formatToman(total)})`}
                </Button>
              </Card>
            </div>
          </>
        )}

        {/* فروش‌های امروز */}
        <Card className="gap-0 p-4 xl:col-span-2">
          <h2 className="mb-2 text-sm font-semibold">
            فروش‌های مستقیم امروز
            {activeSales.length > 0 && (
              <span className="ms-2 text-xs font-normal text-muted-foreground">
                {toFa(activeSales.length)} فروش · {formatToman(activeSales.reduce((s, v) => s + v.total_amount, 0))}
              </span>
            )}
          </h2>
          {sales.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">امروز فروش مستقیمی ثبت نشده است.</p>
          ) : (
            <ul className="divide-y text-sm">
              {sales.map((v) => (
                <li key={v.id} className={cn("flex flex-wrap items-center justify-between gap-2 py-2", v.status === "cancelled" && "opacity-50")}>
                  <span className="min-w-0">
                    <span className="font-medium">فاکتور {toFa(v.invoice_number ?? v.id)}</span>
                    <span className="text-muted-foreground"> · {v.product_orders.map((o) => `${o.product?.name ?? "کالا"}${o.quantity > 1 ? ` ×${toFa(o.quantity)}` : ""}`).join("، ")}</span>
                    {v.customer && <span className="text-muted-foreground"> · {v.customer.name || toFa(v.customer.phone)}</span>}
                    {v.status === "cancelled" && <span className="text-destructive"> · لغو شده</span>}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums">{formatToman(v.total_amount)}</span>
                    {v.status !== "cancelled" && v.balance > 0 && <span className="text-xs text-destructive">نسیه {formatToman(v.balance)}</span>}
                    <Button asChild size="sm" variant="ghost" className="h-8"><Link href={`/invoice/${v.id}`} target="_blank"><Printer className="size-3.5" /></Link></Button>
                    {v.status !== "cancelled" && (
                      <Button size="sm" variant="ghost" className="h-8 text-destructive" onClick={() => cancel(v)} aria-label={`لغو فاکتور ${v.invoice_number ?? v.id}`}>
                        <X className="size-3.5" />
                      </Button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </main>
      <BarcodeScanDialog open={scanOpen} onOpenChange={setScanOpen} onDetected={onScan} continuous title="اسکن بارکد کالا" />
    </div>
  )
}
