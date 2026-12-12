"use client"

/**
 * زبانه‌ی «دسته‌ها» در انبار: تعریف دسته‌ی کالا (مثلاً «فیلتر روغن»)، آمار هر دسته (تعداد کالا، موجودی، ارزش)،
 * تغییر نام / ادغام / حذف، و بردن چند کالا با هم به یک دسته.
 */
import { useMemo, useState } from "react"
import { Check, Eye, FolderPlus, Layers, ListPlus, Loader2, Pencil, Search, Tags, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { CategoryInput } from "@/components/category-input"
import { createProductType, deleteProductType, renameProductType, setProductsCategory } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, matchesSearch, normalizeFa, toFa } from "@/lib/format"
import type { Product } from "@/lib/types"
import { cn } from "@/lib/utils"

export interface CategoryStat {
  id: number
  name: string
  items: number
  units: number
  value: number
}

/** null = انتخاب دسته در خود پنجره (برای کالاهای بدون دسته) */
type AssignTarget = { id: number; name: string } | null

export function CategoriesTab({
  products,
  categories,
  uncategorized,
  onChanged,
  onShowProducts,
}: {
  products: Product[]
  categories: CategoryStat[]
  uncategorized: number
  onChanged: () => void
  onShowProducts: (cat: number | "none") => void
}) {
  const [newName, setNewName] = useState("")
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const [assign, setAssign] = useState<{ open: boolean; target: AssignTarget }>({ open: false, target: null })

  async function add() {
    const name = newName.trim()
    if (!name) return
    if (categories.some((c) => normalizeFa(c.name) === normalizeFa(name))) return toast.error(`دسته‌ی «${name}» وجود دارد`)
    setAdding(true)
    try {
      await createProductType(name)
      toast.success(`دسته‌ی «${name}» اضافه شد`)
      setNewName("")
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setAdding(false)
    }
  }

  async function rename() {
    if (!editing) return
    const name = editing.name.trim()
    const cur = categories.find((c) => c.id === editing.id)
    if (!name || !cur || name === cur.name) return setEditing(null)
    const target = categories.find((c) => c.id !== cur.id && normalizeFa(c.name) === normalizeFa(name))
    if (target && !window.confirm(`دسته‌ی «${target.name}» وجود دارد. ${toFa(cur.items)} کالای «${cur.name}» به آن منتقل و این دسته حذف شود؟`)) return
    setBusy(cur.id)
    try {
      const r = await renameProductType(cur.id, name)
      toast.success(r.merged ? "دو دسته ادغام شدند" : "نام دسته تغییر کرد")
      setEditing(null)
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  async function remove(c: CategoryStat) {
    if (!window.confirm(`دسته‌ی «${c.name}» حذف شود؟${c.items ? ` ${toFa(c.items)} کالای آن «بدون دسته» می‌شوند (خودشان حذف نمی‌شوند).` : ""}`)) return
    setBusy(c.id)
    try {
      await deleteProductType(c.id)
      toast.success("دسته حذف شد")
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="gap-3 p-4">
        <div>
          <h2 className="flex items-center gap-2 font-semibold"><FolderPlus className="size-4 text-primary" /> دسته‌ی جدید</h2>
          <p className="text-xs text-muted-foreground">مثلاً «فیلتر روغن»، «لنت ترمز»، «روغن موتور» — بعد کالاها را به آن ببرید.</p>
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add() }}>
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="نام دسته" aria-label="نام دسته‌ی جدید" className="h-10" />
          <Button type="submit" className="h-10 shrink-0 gap-1.5" disabled={!newName.trim() || adding}>
            {adding ? <Loader2 className="size-4 animate-spin" /> : <FolderPlus className="size-4" />} افزودن
          </Button>
        </form>
      </Card>

      <p className="text-sm text-muted-foreground">
        {toFa(categories.length)} دسته{uncategorized > 0 && <> · <b className="text-foreground">{toFa(uncategorized)}</b> کالا بدون دسته</>}
        {" · "}برای ادغام دو دسته، نام یکی را به نام دیگری تغییر دهید.
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {categories.map((c) => (
          <Card key={c.id} className="gap-3 p-4">
            {editing?.id === c.id ? (
              <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); rename() }}>
                <Input autoFocus value={editing.name} onChange={(e) => setEditing({ id: c.id, name: e.target.value })} aria-label="نام دسته" className="h-9" />
                <Button type="submit" size="icon" variant="ghost" className="size-9 shrink-0" aria-label="ذخیره" disabled={busy === c.id}>
                  {busy === c.id ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                </Button>
                <Button type="button" size="icon" variant="ghost" className="size-9 shrink-0" aria-label="انصراف" onClick={() => setEditing(null)}>
                  <X className="size-4" />
                </Button>
              </form>
            ) : (
              <div className="flex items-start justify-between gap-2">
                <h3 className="flex min-w-0 items-center gap-2 font-semibold"><Tags className="size-4 shrink-0 text-primary" /> <span className="truncate">{c.name}</span></h3>
                <div className="flex shrink-0">
                  <Button size="icon" variant="ghost" className="size-9" aria-label={`تغییر نام ${c.name}`} onClick={() => setEditing({ id: c.id, name: c.name })}>
                    <Pencil className="size-4" />
                  </Button>
                  <Button size="icon" variant="ghost" className="size-9 text-destructive hover:text-destructive" aria-label={`حذف ${c.name}`}
                    disabled={busy === c.id} onClick={() => remove(c)}>
                    {busy === c.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  </Button>
                </div>
              </div>
            )}
            <dl className="grid grid-cols-3 gap-2 text-center">
              <Stat label="کالا" value={toFa(c.items)} />
              <Stat label="موجودی" value={`${toFa(c.units)} عدد`} />
              <Stat label="ارزش خرید" value={c.value ? formatToman(c.value) : "—"} />
            </dl>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={!c.items} onClick={() => onShowProducts(c.id)}>
                <Eye className="size-4" /> کالاها
              </Button>
              <Button variant="outline" size="sm" className="h-9 gap-1.5" onClick={() => setAssign({ open: true, target: { id: c.id, name: c.name } })}>
                <ListPlus className="size-4" /> افزودن کالا
              </Button>
            </div>
          </Card>
        ))}

        {uncategorized > 0 && (
          <Card className="gap-3 border-dashed p-4">
            <h3 className="flex items-center gap-2 font-semibold text-muted-foreground"><Layers className="size-4" /> بدون دسته</h3>
            <p className="text-sm"><b>{toFa(uncategorized)}</b> کالا هنوز دسته ندارد.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" className="h-9 gap-1.5" onClick={() => onShowProducts("none")}>
                <Eye className="size-4" /> کالاها
              </Button>
              <Button size="sm" className="h-9 gap-1.5" onClick={() => setAssign({ open: true, target: null })}>
                <Tags className="size-4" /> دسته دادن
              </Button>
            </div>
          </Card>
        )}
      </div>

      {categories.length === 0 && uncategorized === 0 && (
        <p className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          هنوز دسته‌ای تعریف نشده. از کادر بالا اولین دسته را اضافه کنید.
        </p>
      )}

      <AssignProductsDialog
        open={assign.open}
        target={assign.target}
        products={products}
        categories={categories}
        onOpenChange={(o) => setAssign((a) => ({ ...a, open: o }))}
        onDone={onChanged}
      />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted/50 px-1 py-2">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm font-semibold">{value}</dd>
    </div>
  )
}

/** انتخاب چند کالا و بردن آن‌ها به یک دسته */
function AssignProductsDialog({
  open,
  target,
  products,
  categories,
  onOpenChange,
  onDone,
}: {
  open: boolean
  target: AssignTarget
  products: Product[]
  categories: CategoryStat[]
  onOpenChange: (o: boolean) => void
  onDone: () => void
}) {
  const [q, setQ] = useState("")
  const [onlyNone, setOnlyNone] = useState(true)
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [catName, setCatName] = useState("")
  const [saving, setSaving] = useState(false)
  const [openedFor, setOpenedFor] = useState<string | null>(null)

  // هر بار باز شدن: انتخاب‌ها پاک
  const key = open ? `${target?.id ?? "none"}` : null
  if (key !== openedFor) {
    setOpenedFor(key)
    setQ("")
    setPicked(new Set())
    setCatName("")
    setOnlyNone(true)
  }

  const list = useMemo(() => {
    let l = products.filter((p) => !target || p.product_type?.id !== target.id)
    if (onlyNone) l = l.filter((p) => !p.product_type)
    if (q.trim()) l = l.filter((p) => matchesSearch(q, p.name, p.code, p.barcode, p.product_type?.name))
    return l.slice(0, 200)
  }, [products, target, onlyNone, q])

  const toggle = (id: number) => setPicked((s) => {
    const n = new Set(s)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    return n
  })
  const allShownPicked = list.length > 0 && list.every((p) => picked.has(p.id))

  async function save() {
    if (!picked.size) return toast.error("دست‌کم یک کالا انتخاب کنید")
    const name = target?.name ?? catName.trim()
    if (!name) return toast.error("دسته را انتخاب کنید یا نام دسته‌ی جدید را بنویسید")
    setSaving(true)
    try {
      const r = await setProductsCategory([...picked], target ? { id: target.id } : { name })
      toast.success(`${toFa(r.updated)} کالا به دسته‌ی «${r.category?.name ?? name}» رفت`)
      onDone()
      onOpenChange(false)
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-3 sm:max-w-lg" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>{target ? `افزودن کالا به «${target.name}»` : "دسته دادن به کالاها"}</DialogTitle>
          <DialogDescription>کالاها را تیک بزنید{target ? "" : " و دسته را انتخاب کنید"}؛ هر کالا فقط یک دسته دارد.</DialogDescription>
        </DialogHeader>

        {!target && (
          <CategoryInput value={catName} onChange={setCatName} options={categories} placeholder="دسته (انتخاب یا نام جدید)" />
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجوی کالا" aria-label="جستجوی کالا" className="pr-9" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={onlyNone} onChange={(e) => setOnlyNone(e.target.checked)} className="size-4 accent-primary" />
            فقط کالاهای بدون دسته
          </label>
          {list.length > 0 && (
            <button type="button" className="text-primary hover:underline"
              onClick={() => setPicked((s) => {
                const n = new Set(s)
                for (const p of list) {
                  if (allShownPicked) n.delete(p.id)
                  else n.add(p.id)
                }
                return n
              })}>
              {allShownPicked ? "برداشتن همه" : `انتخاب همه (${toFa(list.length)})`}
            </button>
          )}
        </div>

        <ul className="min-h-24 flex-1 divide-y divide-border overflow-y-auto overscroll-contain rounded-xl border border-border">
          {list.length === 0 ? (
            <li className="p-6 text-center text-sm text-muted-foreground">
              {onlyNone ? "کالای بدون دسته‌ای نیست؛ تیک «فقط بدون دسته» را بردارید." : "کالایی پیدا نشد."}
            </li>
          ) : list.map((p) => (
            <li key={p.id}>
              <label className={cn("flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-muted/50", picked.has(p.id) && "bg-primary/5")}>
                <input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p.id)} className="size-4 shrink-0 accent-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {p.product_type ? `الان: ${p.product_type.name}` : "بدون دسته"} · موجودی {toFa(p.stock)}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>

        <Button className="h-11 w-full gap-1.5" onClick={save} disabled={saving || !picked.size}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Tags className="size-4" />}
          {picked.size ? `انتقال ${toFa(picked.size)} کالا به ${target ? `«${target.name}»` : "دسته"}` : "کالا انتخاب کنید"}
        </Button>
      </DialogContent>
    </Dialog>
  )
}
