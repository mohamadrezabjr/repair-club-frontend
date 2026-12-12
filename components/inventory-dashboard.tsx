"use client"

import { useMemo, useState } from "react"
import useSWR from "swr"
import {
  AlertTriangle,
  Download,
  FileUp,
  History,
  Loader2,
  MapPin,
  MoreHorizontal,
  Package,
  PackagePlus,
  PackageX,
  Pencil,
  PiggyBank,
  ScanLine,
  Tags,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Snail,
  Tag,
  TrendingUp,
  Wallet,
  Warehouse,
} from "lucide-react"
import { toast } from "sonner"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { RestockDialog } from "@/components/restock-dialog"
import { AddProductDialog } from "@/components/add-product-dialog"
import { EditProductDialog } from "@/components/edit-product-dialog"
import { SuppliersDialog } from "@/components/suppliers-dialog"
import { ShowMoreButton, useShowMore } from "@/components/show-more"
import { ProductLedgerSheet } from "@/components/inventory/product-ledger-sheet"
import { StockAdjustDialog } from "@/components/inventory/stock-adjust-dialog"
import { ProductImportDialog } from "@/components/inventory/product-import-dialog"
import { BarcodeScanDialog } from "@/components/inventory/barcode-scan-dialog"
import { CategoryChip } from "@/components/category-chip"
import { CategoriesTab } from "@/components/inventory/categories-tab"
import {
  downloadFromApi, fetchInventoryReport, fetchProductTypes, fetchProducts,
  findProductByBarcode,
} from "@/lib/api"
import { downloadText, toCsv } from "@/lib/csv"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, matchesSearch, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import type { InventoryReport, Product } from "@/lib/types"
import { cn } from "@/lib/utils"

const LOW_STOCK_THRESHOLD = 5
const SLOW_OPTIONS = [30, 60, 90, 180]


export function InventoryDashboard() {
  const [query, setQuery] = useState("")
  const [tab, setTab] = useState("products")
  const [slowDays, setSlowDays] = useState(90)
  const [ledgerFor, setLedgerFor] = useState<Product | null>(null)
  const [adjustFor, setAdjustFor] = useState<Product | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [scanOpen, setScanOpen] = useState(false)
  /** بارکد ناشناخته‌ی اسکن‌شده → فرم کالای جدید با همین بارکد */
  const [newBarcode, setNewBarcode] = useState<string | null>(null)
  /** فیلتر دسته: null = همه، "none" = بدون دسته */
  const [cat, setCat] = useState<number | "none" | null>(null)
  const { data: productTypes = [], mutate: mutateTypes } = useSWR("product-types", fetchProductTypes, { revalidateOnFocus: false })

  /** برچسب اسکن‌شده (دوربین یا بارکدخوان USB که کد را تایپ و Enter می‌زند) → کاردکس کالا */
  async function openByBarcode(code: string) {
    try {
      const p = await findProductByBarcode(code)
      if (p) {
        setQuery("")
        setTab("products")
        setLedgerFor(p)
      } else {
        setQuery(code)
        // بارکد ناشناخته: همان‌جا کالای جدید با این بارکد تعریف شود
        // (برای اختصاص به کالای موجود: «ویرایش» همان کالا ← اسکن بارکد)
        toast.error(`کالایی با بارکد «${code}» پیدا نشد`, {
          action: { label: "تعریف کالای جدید", onClick: () => { setQuery(""); setNewBarcode(code) } },
          duration: 8000,
        })
      }
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  const { data: report, mutate: mutateReport } = useSWR<InventoryReport | null>(
    ["inventory-report", slowDays],
    () => fetchInventoryReport(LOW_STOCK_THRESHOLD, slowDays),
    { revalidateOnFocus: false, keepPreviousData: true },
  )

  const { data: products = [], isLoading, mutate: mutateProducts } = useSWR<Product[]>(
    "inventory-products",
    fetchProducts,
    { revalidateOnFocus: false },
  )

  function refresh() {
    mutateReport()
    mutateProducts()
    mutateTypes()
  }

  /** دسته‌ها با تعداد کالا، موجودی و ارزش هر دسته (برای چیپ‌ها و خلاصه) */
  const categories = useMemo(() => {
    const stat = new Map<number, { items: number; units: number; value: number }>()
    let none = 0
    for (const p of products) {
      const id = p.product_type?.id
      if (id == null) { none++; continue }
      const s = stat.get(id) ?? { items: 0, units: 0, value: 0 }
      s.items++
      s.units += Math.max(p.stock, 0)
      s.value += Math.max(p.stock, 0) * (p.purchase_price ?? 0)
      stat.set(id, s)
    }
    const list = productTypes
      .map((t) => ({ id: t.id, name: t.name, ...(stat.get(t.id) ?? { items: 0, units: 0, value: 0 }) }))
      .sort((a, b) => b.items - a.items || a.name.localeCompare(b.name, "fa"))
    return { list, none }
  }, [products, productTypes])

  const filtered = useMemo(() => {
    let list = cat === null ? products
      : products.filter((p) => (cat === "none" ? !p.product_type : p.product_type?.id === cat))
    if (query.trim()) list = list.filter((p) => matchesSearch(query, p.name, p.code, p.barcode, p.location, p.product_type?.name))
    return [...list].sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name, "fa"))
  }, [products, query, cat])
  const catSummary = useMemo(() => {
    if (cat === null) return null
    const inStock = filtered.filter((p) => p.stock > 0)
    return {
      items: filtered.length,
      inStock: inStock.length,
      units: inStock.reduce((s, p) => s + p.stock, 0),
      value: inStock.reduce((s, p) => s + p.stock * (p.purchase_price ?? 0), 0),
    }
  }, [cat, filtered])
  const shown = useShowMore(filtered, 30, query)

  const lowStockIds = new Set((report?.low_stock ?? []).map((l) => l.id))
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])

  async function exportProducts() {
    try {
      await downloadFromApi("inventory/products/export/", "products.csv")
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در دریافت فایل"))
    }
  }

  function exportBuyList() {
    if (!report?.low_stock.length) return
    downloadText(
      toCsv([
        ["کالا", "کد", "موجودی", "حد سفارش", "تعداد پیشنهادی", "آخرین تأمین‌کننده", "قیمت خرید", "جمع تقریبی"],
        ...report.low_stock.map((l) => [
          l.name, l.code, l.stock, l.reorder_level ?? report.low_stock_threshold, l.suggested_qty,
          l.last_supplier ?? "", l.purchase_price ?? "", (l.purchase_price ?? 0) * l.suggested_qty,
        ]),
      ]),
      "buy-list.csv",
    )
  }

  const buyTotal = (report?.low_stock ?? []).reduce((s, l) => s + (l.purchase_price ?? 0) * l.suggested_qty, 0)

  const actions = (
    <>
      <SuppliersDialog />
      <AddProductDialog onSuccess={refresh} />
      <RestockDialog onSuccess={refresh} />
    </>
  )

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground sm:size-11 lg:hidden">
              <Package className="size-5 sm:size-6" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight sm:text-xl">انبار</h1>
              <p className="hidden text-sm text-muted-foreground sm:block">موجودی، کاردکس، لیست خرید</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <div className="hidden items-center gap-1 sm:flex">{actions}</div>
            <div className="relative">
              <Button variant="outline" size="icon" aria-label="اکسل" onClick={() => setMoreOpen((o) => !o)}>
                <MoreHorizontal className="size-4" />
              </Button>
              {moreOpen && (
                <>
                  <button className="fixed inset-0 z-10 cursor-default" aria-hidden onClick={() => setMoreOpen(false)} />
                  <div className="absolute left-0 top-11 z-20 w-56 overflow-hidden rounded-xl border border-border bg-popover p-1 text-sm shadow-lg">
                    <MenuItem icon={<FileUp className="size-4" />} onClick={() => { setMoreOpen(false); setImportOpen(true) }}>
                      ورود کالاها از اکسل
                    </MenuItem>
                    <MenuItem icon={<Download className="size-4" />} onClick={() => { setMoreOpen(false); exportProducts() }}>
                      خروجی اکسل همه‌ی کالاها
                    </MenuItem>
                    <MenuItem icon={<Tags className="size-4" />} onClick={() => { setMoreOpen(false); window.open("/inventory/labels", "_blank") }}>
                      چاپ برچسب کالاها
                    </MenuItem>
                    <MenuItem icon={<ScanLine className="size-4" />} onClick={() => { setMoreOpen(false); setScanOpen(true) }}>
                      اسکن برچسب
                    </MenuItem>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* خلاصه */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard
            label="ارزش موجودی (خرید)"
            value={formatToman(report?.purchase_value ?? 0)}
            hint={report?.missing_purchase_price_count ? `${toFa(report.missing_purchase_price_count)} کالا بی‌قیمت خرید` : undefined}
            icon={<Wallet className="size-5" />}
            tone="border-primary/30 bg-primary/5 text-primary"
          />
          <StatCard
            label="ارزش موجودی (فروش)"
            value={formatToman(report?.total_value ?? 0)}
            hint={`${toFa(report?.total_units ?? 0)} واحد · ${toFa(report?.product_count ?? 0)} قلم`}
            icon={<PiggyBank className="size-5" />}
            tone="border-chart-2/30 bg-chart-2/5 text-chart-2"
          />
          <StatCard
            label="سود بالقوه‌ی موجودی"
            value={report?.potential_margin != null ? formatToman(report.potential_margin) : "—"}
            hint={report?.potential_margin == null ? "قیمت خرید همه‌ی کالاها ثبت نشده" : undefined}
            icon={<TrendingUp className="size-5" />}
            tone="border-chart-4/30 bg-chart-4/5 text-chart-4"
          />
          <StatCard
            label="رو به اتمام / ناموجود"
            value={`${toFa(report?.low_stock.length ?? 0)} / ${toFa(report?.out_of_stock_count ?? 0)}`}
            hint="کلیک: لیست خرید"
            icon={<AlertTriangle className="size-5" />}
            tone="border-chart-3/30 bg-chart-3/5 text-chart-3"
            onClick={() => setTab("buy")}
          />
        </div>

        <Tabs value={tab} onValueChange={(v) => v && setTab(v as string)}>
          {/* گوشی: ۴ زبانه در یک ردیف، بدون آیکون تا متن جا شود */}
          <TabsList className="grid w-full grid-cols-4 sm:inline-flex sm:w-auto">
            <TabsTrigger value="products" className="gap-1.5 px-1 sm:px-3"><Warehouse className="hidden size-4 sm:block" /> کالاها</TabsTrigger>
            <TabsTrigger value="buy" className="gap-1 px-1 sm:gap-1.5 sm:px-3">
              <ShoppingCart className="hidden size-4 sm:block" /> لیست خرید
              {!!report?.low_stock.length && <span className="rounded-full bg-chart-3/15 px-1.5 text-xs text-chart-3">{toFa(report.low_stock.length)}</span>}
            </TabsTrigger>
            <TabsTrigger value="slow" className="gap-1.5 px-1 sm:px-3"><Snail className="hidden size-4 sm:block" /> کم‌گردش</TabsTrigger>
            <TabsTrigger value="categories" className="gap-1.5 px-1 sm:px-3"><Tags className="hidden size-4 sm:block" /> دسته‌ها</TabsTrigger>
          </TabsList>

          {/* ── کالاها ── */}
          <TabsContent value="products" className="mt-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-sm">
                <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    // بارکدخوان USB کد را تایپ می‌کند و Enter می‌زند
                    if (e.key === "Enter" && query.trim()) openByBarcode(query.trim())
                  }}
                  placeholder="جستجو: نام، کد، محل، دسته… (یا اسکن برچسب)"
                  className="h-10 pr-9 pl-11"
                />
                <button
                  onClick={() => setScanOpen(true)}
                  className="absolute left-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label="اسکن برچسب با دوربین"
                  title="اسکن برچسب با دوربین"
                >
                  <ScanLine className="size-4" />
                </button>
              </div>
              <div className="flex items-center gap-2 sm:hidden">{actions}</div>
            </div>

            {/* دسته‌ها: روی هر دسته بزنید تا فقط کالاهای همان دسته (مثلاً همه‌ی فیلتر روغن‌ها) دیده شوند */}
            {products.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="-mx-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="دسته‌ها">
                  <CategoryChip active={cat === null} onClick={() => setCat(null)} label="همه" count={products.length} />
                  {categories.list.filter((c) => c.items > 0).map((c) => (
                    <CategoryChip key={c.id} active={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)} label={c.name} count={c.items} />
                  ))}
                  {categories.none > 0 && (
                    <CategoryChip active={cat === "none"} onClick={() => setCat(cat === "none" ? null : "none")} label="بدون دسته" count={categories.none} muted />
                  )}
                </div>
                <Button variant="outline" size="sm" className="h-9 shrink-0 gap-1.5" onClick={() => setTab("categories")}>
                  <Tags className="size-4" /> <span className="hidden sm:inline">دسته‌ها</span>
                </Button>
              </div>
            )}
            {catSummary && (
              <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
                <b>{toFa(catSummary.items)}</b> کالا در این دسته
                {" · "}<b>{toFa(catSummary.inStock)}</b> کالای موجود با <b>{toFa(catSummary.units)}</b> عدد
                {catSummary.value > 0 && <>{" · "}ارزش خرید <b>{formatToman(catSummary.value)}</b></>}
              </p>
            )}

            {isLoading ? (
              <div className="flex items-center justify-center py-20"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>
            ) : filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border py-16 text-center">
                <Warehouse className="mx-auto size-10 text-muted-foreground/40" />
                <p className="mt-3 text-sm text-muted-foreground">
                  {products.length ? "کالایی با این مشخصات پیدا نشد." : "هنوز کالایی ثبت نشده — کالا اضافه کنید یا از اکسل وارد کنید."}
                </p>
                {!products.length && (
                  <Button variant="outline" size="sm" className="mt-3 gap-1.5" onClick={() => setImportOpen(true)}>
                    <FileUp className="size-4" /> ورود از اکسل
                  </Button>
                )}
              </div>
            ) : (
              <Card className="gap-0 overflow-hidden p-0">
                <div className="hidden border-b border-border bg-muted/30 px-4 py-2.5 text-xs font-medium text-muted-foreground md:grid md:grid-cols-[1fr_6rem_7rem_7rem_8rem_9.5rem] md:gap-4">
                  <span>کالا</span>
                  <span className="text-center">موجودی</span>
                  <span className="text-left">قیمت خرید</span>
                  <span className="text-left">قیمت فروش</span>
                  <span className="text-left">ارزش (خرید)</span>
                  <span className="text-center">عملیات</span>
                </div>
                <div className="divide-y divide-border">
                  {shown.visible.map((p) => (
                    <ProductRow
                      key={p.id}
                      product={p}
                      isLow={lowStockIds.has(p.id)}
                      onChanged={refresh}
                      onLedger={() => setLedgerFor(p)}
                      onAdjust={() => setAdjustFor(p)}
                    />
                  ))}
                </div>
                {shown.remaining > 0 && (
                  <div className="border-t border-border py-3">
                    <ShowMoreButton remaining={shown.remaining} onClick={shown.showMore} />
                  </div>
                )}
              </Card>
            )}
          </TabsContent>

          {/* ── لیست خرید ── */}
          <TabsContent value="buy" className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                کالاهایی که به حد سفارش رسیده‌اند (پیش‌فرض {toFa(report?.low_stock_threshold ?? LOW_STOCK_THRESHOLD)}).
                {buyTotal > 0 && <> جمع تقریبی خرید: <b className="text-foreground">{formatToman(buyTotal)}</b></>}
              </p>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={exportBuyList} disabled={!report?.low_stock.length}>
                <Download className="size-4" /> خروجی اکسل
              </Button>
            </div>
            {!report?.low_stock.length ? (
              <Empty icon={<ShoppingCart className="size-10" />} text="همه‌ی کالاها بالای حد سفارش هستند." />
            ) : (
              <ul className="space-y-2">
                {report.low_stock.map((l) => {
                  const product = byId.get(l.id)
                  return (
                    <li key={l.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 font-medium">
                          {l.stock <= 0 ? <PackageX className="size-4 text-destructive" /> : <AlertTriangle className="size-4 text-chart-3" />}
                          {l.name}
                          {l.code && <span className="text-xs font-normal text-muted-foreground" dir="ltr">{l.code}</span>}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          موجودی {toFa(l.stock)} از حد {toFa(l.reorder_level ?? report.low_stock_threshold)}
                          {l.last_supplier && ` · آخرین خرید از ${l.last_supplier}`}
                          {l.last_purchase_at && ` (${formatJalaliDate(l.last_purchase_at)})`}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <div className="text-left text-sm">
                          <p>پیشنهاد خرید: <b>{toFa(l.suggested_qty)}</b> عدد</p>
                          {l.purchase_price != null && (
                            <p className="text-xs text-muted-foreground">≈ {formatToman(l.purchase_price * l.suggested_qty)}</p>
                          )}
                        </div>
                        {product && (
                          <RestockDialog
                            product={product}
                            onSuccess={refresh}
                            trigger={<Button size="sm" className="h-9 gap-1"><PackagePlus className="size-4" /> ورود</Button>}
                          />
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </TabsContent>

          {/* ── کم‌گردش ── */}
          <TabsContent value="slow" className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                کالاهای موجودی که در این مدت فروش نرفته‌اند
                {report && report.slow_moving_count > 0 && (
                  <> — {toFa(report.slow_moving_count)} قلم، سرمایه‌ی خوابیده <b className="text-foreground">{formatToman(report.slow_moving_value)}</b></>
                )}
              </p>
              <div className="flex gap-1 rounded-lg bg-muted p-1">
                {SLOW_OPTIONS.map((d) => (
                  <button
                    key={d}
                    onClick={() => setSlowDays(d)}
                    className={cn("rounded-md px-2.5 py-1 text-xs", slowDays === d ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}
                  >
                    {toFa(d)} روز
                  </button>
                ))}
              </div>
            </div>
            {!report?.slow_moving.length ? (
              <Empty icon={<Snail className="size-10" />} text="کالای کم‌گردشی نیست." />
            ) : (
              <ul className="space-y-2">
                {report.slow_moving.map((s) => (
                  <li key={s.id}>
                    <button
                      onClick={() => byId.get(s.id) && setLedgerFor(byId.get(s.id)!)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-right hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{s.name}</p>
                        <p className="text-xs text-muted-foreground">
                          موجودی {toFa(s.stock)} · {s.last_sale ? `آخرین فروش ${formatJalaliDate(s.last_sale)}` : "تا حالا فروش نرفته"}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-medium">{formatToman(s.tied_value)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
          {/* ── دسته‌ها ── */}
          <TabsContent value="categories" className="mt-4">
            <CategoriesTab
              products={products}
              categories={categories.list}
              uncategorized={categories.none}
              onChanged={refresh}
              onShowProducts={(c) => { setQuery(""); setCat(c); setTab("products") }}
            />
          </TabsContent>
        </Tabs>
      </main>

      <ProductLedgerSheet
        product={ledgerFor}
        open={!!ledgerFor}
        onOpenChange={(o) => !o && setLedgerFor(null)}
        onChanged={refresh}
      />
      {adjustFor && (
        <StockAdjustDialog
          product={adjustFor}
          open={!!adjustFor}
          onOpenChange={(o) => !o && setAdjustFor(null)}
          onDone={refresh}
        />
      )}
      <ProductImportDialog open={importOpen} onOpenChange={setImportOpen} onDone={refresh} />
      <AddProductDialog open={newBarcode !== null} onOpenChange={(o) => { if (!o) setNewBarcode(null) }}
        initialBarcode={newBarcode ?? undefined} onSuccess={refresh} />
      <BarcodeScanDialog open={scanOpen} onOpenChange={setScanOpen} onDetected={(c) => { void openByBarcode(c) }} />
    </div>
  )
}

function MenuItem({ icon, children, onClick }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-right hover:bg-muted">
      <span className="text-muted-foreground">{icon}</span>
      {children}
    </button>
  )
}

function Empty({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border py-14 text-center text-muted-foreground">
      <div className="mx-auto flex justify-center opacity-40">{icon}</div>
      <p className="mt-3 text-sm">{text}</p>
    </div>
  )
}

function StatCard({
  label,
  value,
  hint,
  icon,
  tone,
  onClick,
}: {
  label: string
  value: string
  hint?: string
  icon: React.ReactNode
  tone: string
  onClick?: () => void
}) {
  const Comp = onClick ? "button" : "div"
  return (
    <Comp onClick={onClick} className={cn("rounded-xl border p-3 text-right sm:p-4", tone, onClick && "transition-shadow hover:shadow-md")}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium sm:text-sm">{label}</p>
        {icon}
      </div>
      <p className="mt-2 text-base font-bold tracking-tight tabular-nums sm:text-xl">{value}</p>
      {hint && <p className="mt-0.5 truncate text-[11px] opacity-80">{hint}</p>}
    </Comp>
  )
}

function ProductRow({
  product,
  isLow,
  onChanged,
  onLedger,
  onAdjust,
}: {
  product: Product
  isLow: boolean
  onChanged: () => void
  onLedger: () => void
  onAdjust: () => void
}) {
  const value = product.stock * (product.purchase_price ?? 0)
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[1fr_6rem_7rem_7rem_8rem_9.5rem] md:gap-4">
      <button onClick={onLedger} className="min-w-0 text-right" title="کاردکس کالا">
        <p className="truncate font-medium hover:text-primary">{product.name}</p>
        <p className="flex flex-wrap items-center gap-x-2.5 text-xs text-muted-foreground">
          {product.product_type && <span>{product.product_type.name}</span>}
          {product.code && <span className="flex items-center gap-0.5" dir="ltr"><Tag className="size-3" />{product.code}</span>}
          {product.location && <span className="flex items-center gap-0.5"><MapPin className="size-3" />{product.location}</span>}
        </p>
      </button>

      <div className="text-left md:text-center">
        {product.stock <= 0 && product.stocked === false ? (
          <Badge className="border-border bg-muted text-muted-foreground" title="فقط برای سوابق قبلی تعریف شده؛ در انبار نگه‌داری نمی‌شود">فقط سوابق</Badge>
        ) : product.stock <= 0 ? (
          <Badge className="border-destructive/40 bg-destructive/10 text-destructive">ناموجود</Badge>
        ) : isLow ? (
          <Badge className="border-chart-3/40 bg-chart-3/10 text-chart-3">{toFa(product.stock)} عدد</Badge>
        ) : (
          <span className="text-sm font-bold">{toFa(product.stock)} <span className="text-xs font-normal text-muted-foreground">عدد</span></span>
        )}
      </div>

      <div className="hidden text-left text-sm md:block">
        {product.purchase_price == null ? <span className="text-chart-3">ثبت نشده</span> : formatToman(product.purchase_price)}
      </div>
      <div className="col-span-2 flex items-center justify-between text-xs text-muted-foreground md:col-span-1 md:block md:text-left md:text-sm">
        <span className="md:hidden">
          خرید {product.purchase_price == null ? "—" : formatToman(product.purchase_price)} · فروش {formatToman(product.selling_price)}
        </span>
        <span className="hidden md:inline">{formatToman(product.selling_price)}</span>
      </div>
      <div className="hidden text-left text-sm font-medium md:block">{product.purchase_price == null ? "—" : formatToman(value)}</div>

      <div className="col-span-2 flex justify-end gap-1 md:col-span-1 md:justify-center">
        <RestockDialog
          product={product}
          onSuccess={onChanged}
          trigger={
            <Button size="sm" variant="outline" className="h-9 gap-1 px-2.5" title="ورود کالا">
              <PackagePlus className="size-4" /> <span className="md:sr-only lg:not-sr-only">شارژ</span>
            </Button>
          }
        />
        <Button size="sm" variant="ghost" className="h-9 px-2.5" onClick={onAdjust} title="اصلاح موجودی" aria-label="اصلاح موجودی">
          <SlidersHorizontal className="size-4" />
        </Button>
        <Button size="sm" variant="ghost" className="h-9 px-2.5" onClick={onLedger} title="کاردکس" aria-label="کاردکس">
          <History className="size-4" />
        </Button>
        <EditProductDialog
          product={product}
          onSuccess={onChanged}
          trigger={
            <Button size="sm" variant="ghost" className="h-9 px-2.5" title="ویرایش" aria-label="ویرایش">
              <Pencil className="size-4" />
            </Button>
          }
        />
      </div>
    </div>
  )
}
