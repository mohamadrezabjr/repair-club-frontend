"use client"

/**
 * فهرست سرویس‌ها با دسته‌بندی: افزودن، ویرایش (عنوان، دسته، قیمت پایه، فاصله‌ی سرویس) و حذف.
 * سرویس‌ها همان‌هایی‌اند که هنگام پذیرش و در «ورود سوابق قبلی» انتخاب می‌شوند.
 */
import { useMemo, useState } from "react"
import useSWR from "swr"
import { Loader2, Pencil, Plus, Search, Tags, Trash2, Wrench } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CategoryChip } from "@/components/category-chip"
import { CategoryInput } from "@/components/category-input"
import { CategoryManagerDialog } from "@/components/category-manager-dialog"
import {
  createService, createServiceCategory, deleteService, deleteServiceCategory, fetchServiceCategories, fetchServices,
  renameServiceCategory, updateService,
} from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, matchesSearch, onlyDigits, toFa } from "@/lib/format"
import type { Service } from "@/lib/types"

const money = (s: string) => (s ? Number(s).toLocaleString("en-US") : "")

export function ServicesCatalogPage() {
  const { data: services = [], isLoading, mutate } = useSWR("services-catalog", fetchServices)
  const { data: cats = [], mutate: mutateCats } = useSWR("service-categories", fetchServiceCategories)
  const [q, setQ] = useState("")
  const [cat, setCat] = useState<number | "none" | null>(null)
  const [editing, setEditing] = useState<Service | "new" | null>(null)
  const [catsOpen, setCatsOpen] = useState(false)

  const refresh = () => { mutate(); mutateCats() }

  const counts = useMemo(() => {
    const m = new Map<number, number>()
    let none = 0
    for (const s of services) {
      if (s.category) m.set(s.category.id, (m.get(s.category.id) ?? 0) + 1)
      else none++
    }
    return { m, none }
  }, [services])

  const shown = useMemo(() => {
    let list = cat === null ? services : services.filter((s) => (cat === "none" ? !s.category : s.category?.id === cat))
    if (q.trim()) list = list.filter((s) => matchesSearch(q, s.title, s.category?.name, s.description))
    return list
  }, [services, cat, q])

  // گروه‌بندی بر اساس دسته وقتی «همه» انتخاب است
  const groups = useMemo(() => {
    const g = new Map<string, Service[]>()
    for (const s of shown) {
      const key = s.category?.name ?? "بدون دسته"
      g.set(key, [...(g.get(key) ?? []), s])
    }
    return [...g.entries()].sort(([a], [b]) => (a === "بدون دسته" ? 1 : b === "بدون دسته" ? -1 : a.localeCompare(b, "fa")))
  }, [shown])

  async function remove(s: Service) {
    if (!window.confirm(`سرویس «${s.title}» از فهرست حذف شود؟${s.order_count ? ` سوابق قبلی (${toFa(s.order_count)} بار) با عنوانشان باقی می‌مانند.` : ""}`)) return
    try {
      await deleteService(s.id)
      toast.success("سرویس حذف شد")
      refresh()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:py-4">
          <div className="min-w-0">
            <h1 className="text-base font-bold sm:text-xl">فهرست سرویس‌ها</h1>
            <p className="text-xs text-muted-foreground sm:text-sm">سرویس‌ها و اجرت‌ها با دسته‌بندی؛ همین‌ها در پذیرش و ورود سوابق انتخاب می‌شوند</p>
          </div>
          <Button className="shrink-0 gap-1.5" onClick={() => setEditing("new")}>
            <Plus className="size-4" /> <span className="hidden sm:inline">سرویس جدید</span>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-5">
        <div className="relative sm:max-w-sm">
          <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجوی سرویس یا دسته" className="pr-9" aria-label="جستجوی سرویس" />
        </div>

        <div className="flex items-center gap-2">
          <div className="-mx-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="دسته‌ها">
            <CategoryChip active={cat === null} onClick={() => setCat(null)} label="همه" count={services.length} />
            {cats.filter((c) => counts.m.get(c.id)).map((c) => (
              <CategoryChip key={c.id} active={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)} label={c.name} count={counts.m.get(c.id) ?? 0} />
            ))}
            {counts.none > 0 && (
              <CategoryChip active={cat === "none"} onClick={() => setCat(cat === "none" ? null : "none")} label="بدون دسته" count={counts.none} muted />
            )}
          </div>
          <Button variant="outline" size="sm" className="h-9 shrink-0 gap-1.5" onClick={() => setCatsOpen(true)}>
            <Tags className="size-4" /> <span className="hidden sm:inline">دسته‌ها</span>
          </Button>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>
        ) : shown.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border py-14 text-center">
            <Wrench className="mx-auto size-10 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">{services.length ? "سرویسی با این مشخصات پیدا نشد." : "هنوز سرویسی تعریف نشده."}</p>
            {!services.length && (
              <Button variant="outline" size="sm" className="mt-3 gap-1.5" onClick={() => setEditing("new")}><Plus className="size-4" /> سرویس جدید</Button>
            )}
          </div>
        ) : (
          groups.map(([name, list]) => (
            <section key={name} aria-label={name}>
              <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                <Tags className="size-4" /> {name} <span className="text-xs font-normal">({toFa(list.length)})</span>
              </h2>
              <Card className="gap-0 divide-y divide-border overflow-hidden p-0">
                {list.map((s) => (
                  <div key={s.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{s.title}</p>
                      <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                        <span>{s.base_price ? formatToman(s.base_price) : "بدون قیمت پایه"}</span>
                        {s.mileage_interval ? <span>هر {toFa(s.mileage_interval.toLocaleString("en-US"))} کیلومتر</span> : null}
                        {s.order_count ? <span>{toFa(s.order_count)} بار انجام شده</span> : null}
                      </p>
                    </div>
                    <Button size="icon" variant="ghost" className="size-10" aria-label={`ویرایش ${s.title}`} onClick={() => setEditing(s)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button size="icon" variant="ghost" className="size-10 text-destructive hover:text-destructive" aria-label={`حذف ${s.title}`} onClick={() => remove(s)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
              </Card>
            </section>
          ))
        )}
      </main>

      <ServiceDialog
        service={editing}
        categories={cats}
        onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); refresh() }}
      />
      <CategoryManagerDialog
        open={catsOpen}
        onOpenChange={setCatsOpen}
        title="دسته‌بندی سرویس‌ها"
        unit="سرویس"
        items={cats.map((c) => ({ id: c.id, name: c.name, count: counts.m.get(c.id) ?? 0 }))}
        onCreate={createServiceCategory}
        onRename={renameServiceCategory}
        onDelete={async (id) => { await deleteServiceCategory(id); if (cat === id) setCat(null) }}
        onChanged={refresh}
      />
    </div>
  )
}

function ServiceDialog({ service, categories, onClose, onSaved }: {
  service: Service | "new" | null
  categories: { id: number; name: string }[]
  onClose: () => void
  onSaved: () => void
}) {
  const isNew = service === "new"
  const s = service && service !== "new" ? service : null
  const [title, setTitle] = useState("")
  const [category, setCategory] = useState("")
  const [price, setPrice] = useState("")
  const [km, setKm] = useState("")
  const [saving, setSaving] = useState(false)
  const [loadedFor, setLoadedFor] = useState<Service | "new" | null>(null)

  // مقداردهی هنگام باز شدن
  if (service !== loadedFor) {
    setLoadedFor(service)
    setTitle(s?.title ?? "")
    setCategory(s?.category?.name ?? "")
    setPrice(s?.base_price ? String(s.base_price) : "")
    setKm(s?.mileage_interval ? String(s.mileage_interval) : "")
  }

  async function save() {
    if (!title.trim()) return toast.error("عنوان سرویس را وارد کنید")
    const body = {
      title: title.trim(),
      base_price: price ? Number(price) : null,
      mileage_interval: km ? Number(km) : null,
      category: category.trim() ? { id: null, name: category.trim() } as const : null,
    }
    setSaving(true)
    try {
      if (s) await updateService(s.id, body)
      else await createService(body)
      toast.success(s ? "سرویس ذخیره شد" : "سرویس اضافه شد")
      onSaved()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={service !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>{isNew ? "سرویس جدید" : "ویرایش سرویس"}</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save() }}>
          <div className="space-y-1.5">
            <Label htmlFor="svc-title">عنوان <span className="text-destructive">*</span></Label>
            <Input id="svc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً تعویض روغن موتور" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="svc-cat">دسته‌بندی</Label>
            <CategoryInput id="svc-cat" value={category} onChange={setCategory} options={categories} placeholder="مثلاً روغن و فیلتر" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="svc-price">قیمت پایه (تومان)</Label>
              <Input id="svc-price" dir="ltr" inputMode="numeric" value={money(price)} onChange={(e) => setPrice(onlyDigits(e.target.value))} placeholder="اختیاری" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="svc-km">هر چند کیلومتر</Label>
              <Input id="svc-km" dir="ltr" inputMode="numeric" value={money(km)} onChange={(e) => setKm(onlyDigits(e.target.value))} placeholder="اختیاری" />
            </div>
          </div>
          <Button type="submit" className="h-11 w-full gap-1.5" disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />} {isNew ? "افزودن سرویس" : "ذخیره"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
