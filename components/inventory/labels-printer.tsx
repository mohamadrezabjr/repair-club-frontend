"use client"

/**
 * چاپ برچسب کالا (بارکد Code128). کد کالا الزامی نیست: کالای بدون کد «RC-<شناسه>» می‌گیرد.
 * اندازه‌ها برای چاپگر برچسب (رولی) یا برگه‌ی A4 برچسب‌دار.
 */
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { ArrowRight, Minus, Plus, Printer, Search, Tags } from "lucide-react"
import { Barcode } from "@/components/barcode"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { fetchProducts } from "@/lib/api"
import { productBarcodeValue } from "@/lib/barcode"
import { formatToman, toFa } from "@/lib/format"
import type { Product } from "@/lib/types"
import { cn } from "@/lib/utils"

interface Preset {
  key: string
  label: string
  w: number
  h: number
  page: "roll" | "a4"
  cols?: number
}
const PRESETS: Preset[] = [
  { key: "roll-50x25", label: "چاپگر برچسب ۵۰×۲۵ میلی‌متر", w: 50, h: 25, page: "roll" },
  { key: "roll-40x30", label: "چاپگر برچسب ۴۰×۳۰ میلی‌متر", w: 40, h: 30, page: "roll" },
  { key: "roll-60x40", label: "چاپگر برچسب ۶۰×۴۰ میلی‌متر", w: 60, h: 40, page: "roll" },
  { key: "a4-3x8", label: "برگه‌ی A4 — ۳ ستون × ۸ ردیف", w: 64, h: 34, page: "a4", cols: 3 },
  { key: "a4-4x10", label: "برگه‌ی A4 — ۴ ستون × ۱۰ ردیف", w: 48, h: 27, page: "a4", cols: 4 },
]

interface Settings {
  preset: string
  showName: boolean
  showCode: boolean
  showLocation: boolean
  showPrice: boolean
}
const DEFAULTS: Settings = { preset: "roll-50x25", showName: true, showCode: true, showLocation: true, showPrice: false }
const STORE = "label-settings-v1"

const norm = (x: string) => x.replace(/ي/g, "ی").replace(/ك/g, "ک").toLowerCase()

export function LabelsPrinter() {
  const { data: products = [] } = useSWR("inventory-products", fetchProducts)
  const [settings, setSettings] = useState<Settings>(DEFAULTS)
  const [copies, setCopies] = useState<Record<number, number>>({})
  const [q, setQ] = useState("")

  useEffect(() => {
    try {
      const s = localStorage.getItem(STORE)
      if (s) setSettings({ ...DEFAULTS, ...JSON.parse(s) })
    } catch {}
    const ids = new URLSearchParams(window.location.search).get("ids")
    if (ids) setCopies(Object.fromEntries(ids.split(",").filter(Boolean).map((id) => [Number(id), 1])))
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(settings))
    } catch {}
  }, [settings])

  const preset = PRESETS.find((p) => p.key === settings.preset) ?? PRESETS[0]
  const filtered = useMemo(() => {
    const n = norm(q.trim())
    return n ? products.filter((p) => [p.name, p.code, p.location].some((f) => norm(f ?? "").includes(n))) : products
  }, [products, q])
  const labels = useMemo(
    () => products.flatMap((p) => Array.from({ length: copies[p.id] ?? 0 }, () => p)),
    [products, copies],
  )
  const setCount = (id: number, n: number) => setCopies((c) => ({ ...c, [id]: Math.max(0, Math.min(200, n)) }))

  const pageCss =
    preset.page === "roll"
      ? `@page { size: ${preset.w}mm ${preset.h}mm; margin: 0 } .label-sheet { display: block !important } .label { break-after: page }`
      : `@page { size: A4; margin: 8mm } .label-sheet { grid-template-columns: repeat(${preset.cols}, ${preset.w}mm) !important; gap: 2mm !important }`

  return (
    <div className="min-h-screen bg-background">
      <style>{`@media print { ${pageCss} body { background: #fff !important } }`}</style>
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" asChild><Link href="/inventory" aria-label="بازگشت"><ArrowRight className="size-5" /></Link></Button>
            <h1 className="flex items-center gap-2 text-lg font-bold"><Tags className="size-5" /> برچسب کالا</h1>
          </div>
          <Button className="gap-1.5" disabled={!labels.length} onClick={() => window.print()}>
            <Printer className="size-4" /> چاپ {toFa(labels.length)} برچسب
          </Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-4 px-4 py-4 lg:grid-cols-[22rem_1fr] print:block print:p-0">
        <aside className="space-y-4 print:hidden">
          <div className="space-y-3 rounded-xl border border-border bg-card p-3">
            <div className="space-y-1.5">
              <Label>اندازه</Label>
              <select value={settings.preset} onChange={(e) => setSettings({ ...settings, preset: e.target.value })}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
                {PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              {([["showName", "نام کالا"], ["showCode", "متن کد"], ["showLocation", "محل نگهداری"], ["showPrice", "قیمت فروش"]] as const).map(([k, l]) => (
                <label key={k} className="flex items-center gap-2">
                  <input type="checkbox" className="size-4 accent-primary" checked={settings[k]} onChange={(e) => setSettings({ ...settings, [k]: e.target.checked })} />
                  {l}
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              کالایی که «کد کالا» ندارد برچسب «RC-شناسه» می‌گیرد؛ لازم نیست حتماً کد وارد کنید. برچسب را با دوربین گوشی یا بارکدخوان در صفحه‌ی انبار اسکن کنید.
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-border bg-card p-3">
            <div className="relative">
              <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجوی کالا…" className="pr-9" />
            </div>
            <div className="flex gap-2 text-xs">
              <button className="text-primary hover:underline" onClick={() => setCopies((c) => ({ ...c, ...Object.fromEntries(filtered.map((p) => [p.id, Math.max(c[p.id] ?? 0, 1)])) }))}>
                انتخاب همه ({toFa(filtered.length)})
              </button>
              <button className="text-primary hover:underline" onClick={() => setCopies({})}>پاک کردن</button>
              <button className="text-primary hover:underline" onClick={() => setCopies((c) => ({ ...c, ...Object.fromEntries(filtered.map((p) => [p.id, Math.max(p.stock, 0)])) }))}>
                به تعداد موجودی
              </button>
            </div>
            <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto">
              {filtered.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0 text-sm">
                    <span className="block truncate">{p.name}</span>
                    <span className="block truncate text-[11px] text-muted-foreground" dir="ltr">{productBarcodeValue(p)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <Button variant="outline" size="icon" className="size-8" aria-label="کمتر" onClick={() => setCount(p.id, (copies[p.id] ?? 0) - 1)}><Minus className="size-3.5" /></Button>
                    <span className="w-7 text-center text-sm tabular-nums">{toFa(copies[p.id] ?? 0)}</span>
                    <Button variant="outline" size="icon" className="size-8" aria-label="بیشتر" onClick={() => setCount(p.id, (copies[p.id] ?? 0) + 1)}><Plus className="size-3.5" /></Button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <section className="min-w-0">
          {labels.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border py-20 text-center text-sm text-muted-foreground print:hidden">
              از فهرست کالاها، تعداد برچسب هر کالا را انتخاب کنید.
            </p>
          ) : (
            <div className="label-sheet flex flex-wrap content-start gap-2 rounded-xl bg-muted/40 p-3 print:grid print:rounded-none print:bg-white print:p-0">
              {labels.map((p, i) => <LabelCard key={i} product={p} preset={preset} settings={settings} />)}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

function LabelCard({ product: p, preset, settings }: { product: Product; preset: Preset; settings: Settings }) {
  const value = productBarcodeValue(p)
  const small = preset.h <= 27
  return (
    <div
      className="label flex flex-col items-center justify-between overflow-hidden bg-white p-[1.5mm] text-black ring-1 ring-gray-300 print:ring-0"
      style={{ width: `${preset.w}mm`, height: `${preset.h}mm` }}
      dir="rtl"
    >
      {settings.showName && (
        <p className={cn("w-full truncate text-center font-bold leading-tight", small ? "text-[7pt]" : "text-[8.5pt]")}>{p.name}</p>
      )}
      <Barcode value={value} className="w-full flex-1" />
      <div className={cn("flex w-full items-center justify-between gap-1 leading-tight", small ? "text-[6pt]" : "text-[7pt]")}>
        {settings.showCode && <span dir="ltr" className="font-mono">{value}</span>}
        {settings.showLocation && p.location && <span className="truncate">{p.location}</span>}
        {settings.showPrice && <span className="font-semibold">{formatToman(p.selling_price)}</span>}
      </div>
    </div>
  )
}
