"use client"

/**
 * مدیریت دسته‌ها (کالا یا سرویس): افزودن، تغییر نام، ادغام (تغییر نام به نام دسته‌ی دیگر) و حذف.
 * حذف دسته چیزی را پاک نمی‌کند؛ اعضایش «بدون دسته» می‌شوند.
 */
import { useState } from "react"
import { Check, FolderPlus, Loader2, Pencil, Tags, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { getApiErrorMessage } from "@/lib/errors"
import { normalizeFa, toFa } from "@/lib/format"

export interface CategoryRow {
  id: number
  name: string
  /** تعداد اعضا (کالا یا سرویس) */
  count: number
}

export function CategoryManagerDialog({
  open,
  onOpenChange,
  title,
  unit,
  items,
  onCreate,
  onRename,
  onDelete,
  onChanged,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  /** «کالا» یا «سرویس» برای متن‌ها */
  unit: string
  items: CategoryRow[]
  onCreate: (name: string) => Promise<unknown>
  onRename: (id: number, name: string) => Promise<{ merged: boolean }>
  onDelete: (id: number) => Promise<void>
  onChanged: () => void
}) {
  const [newName, setNewName] = useState("")
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null)
  const [busy, setBusy] = useState<number | "new" | null>(null)

  async function run(key: number | "new", fn: () => Promise<void>) {
    setBusy(key)
    try {
      await fn()
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const create = () => {
    const name = newName.trim()
    if (!name) return
    if (items.some((c) => normalizeFa(c.name) === normalizeFa(name))) return toast.error("این دسته وجود دارد")
    run("new", async () => {
      await onCreate(name)
      setNewName("")
      toast.success("دسته اضافه شد")
    })
  }

  const rename = () => {
    if (!editing) return
    const name = editing.name.trim()
    const current = items.find((c) => c.id === editing.id)
    if (!name || !current || name === current.name) return setEditing(null)
    const target = items.find((c) => c.id !== editing.id && normalizeFa(c.name) === normalizeFa(name))
    if (target && !window.confirm(`دسته‌ی «${target.name}» وجود دارد. ${toFa(current.count)} ${unit} «${current.name}» به آن منتقل و این دسته حذف شود؟`)) return
    run(editing.id, async () => {
      const r = await onRename(editing.id, name)
      setEditing(null)
      toast.success(r.merged ? "دو دسته ادغام شدند" : "نام دسته تغییر کرد")
    })
  }

  const remove = (c: CategoryRow) => {
    if (!window.confirm(`دسته‌ی «${c.name}» حذف شود؟${c.count ? ` ${toFa(c.count)} ${unit} آن «بدون دسته» می‌شوند (خودشان حذف نمی‌شوند).` : ""}`)) return
    run(c.id, async () => {
      await onDelete(c.id)
      toast.success("دسته حذف شد")
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setEditing(null) }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2"><Tags className="size-5" /> {title}</DialogTitle>
          <DialogDescription>برای ادغام دو دسته، نام یکی را به نام دیگری تغییر دهید.</DialogDescription>
        </DialogHeader>

        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); create() }}>
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="نام دسته‌ی جدید" aria-label="نام دسته‌ی جدید" />
          <Button type="submit" variant="outline" className="shrink-0 gap-1.5" disabled={!newName.trim() || busy === "new"}>
            {busy === "new" ? <Loader2 className="size-4 animate-spin" /> : <FolderPlus className="size-4" />} افزودن
          </Button>
        </form>

        {items.length === 0 ? (
          <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">هنوز دسته‌ای تعریف نشده.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {items.map((c) => (
              <li key={c.id} className="flex items-center gap-2 px-3 py-2">
                {editing?.id === c.id ? (
                  <form className="flex flex-1 items-center gap-1" onSubmit={(e) => { e.preventDefault(); rename() }}>
                    <Input autoFocus value={editing.name} onChange={(e) => setEditing({ id: c.id, name: e.target.value })} className="h-9" aria-label="نام دسته" />
                    <Button type="submit" size="icon" variant="ghost" className="size-9" aria-label="ذخیره" disabled={busy === c.id}>
                      {busy === c.id ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                    </Button>
                    <Button type="button" size="icon" variant="ghost" className="size-9" aria-label="انصراف" onClick={() => setEditing(null)}>
                      <X className="size-4" />
                    </Button>
                  </form>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{toFa(c.count)} {unit}</span>
                    <Button size="icon" variant="ghost" className="size-9" aria-label={`تغییر نام ${c.name}`} onClick={() => setEditing({ id: c.id, name: c.name })}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button size="icon" variant="ghost" className="size-9 text-destructive hover:text-destructive" aria-label={`حذف ${c.name}`}
                      disabled={busy === c.id} onClick={() => remove(c)}>
                      {busy === c.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
