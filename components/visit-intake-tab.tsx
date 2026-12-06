"use client"

import { useEffect, useRef, useState } from "react"
import useSWR from "swr"
import { Camera, Fuel, Loader2, MessageSquare, Save, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { deleteVisitPhoto, fetchVisitNotifications, patchVisit, uploadVisitPhotos } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { toFa } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Visit } from "@/lib/types"

/** موارد ثابت چک‌لیست پذیرش */
export const INTAKE_CHECKLIST: { key: string; label: string }[] = [
  { key: "body_scratches", label: "خط و خش بدنه" },
  { key: "body_dents", label: "فرورفتگی بدنه" },
  { key: "glass_damage", label: "شکستگی شیشه/چراغ" },
  { key: "spare_tire", label: "زاپاس موجود است" },
  { key: "jack_tools", label: "جک و آچار چرخ" },
  { key: "documents", label: "مدارک خودرو داخل ماشین" },
  { key: "valuables", label: "وسایل شخصی ارزشمند" },
  { key: "warning_lights", label: "چراغ هشدار روشن روی داشبورد" },
]

export function VisitIntakeTab({
  visit,
  readOnly,
  onChanged,
}: {
  visit: Visit
  readOnly?: boolean
  onChanged: () => void
}) {
  const [checklist, setChecklist] = useState<Record<string, boolean | string>>({})
  const [fuel, setFuel] = useState<number | null>(null)
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setChecklist(visit.checklist ?? {})
    setFuel(visit.fuel_level)
    setNotes(visit.intake_notes ?? "")
  }, [visit.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const { data: sms = [] } = useSWR(["visit-sms", visit.id], () => fetchVisitNotifications(visit.id), {
    revalidateOnFocus: false,
  })

  async function save() {
    setSaving(true)
    try {
      await patchVisit(visit.id, { checklist, fuel_level: fuel, intake_notes: notes.trim() || null })
      toast.success("اطلاعات پذیرش ذخیره شد")
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    setUploading(true)
    try {
      await uploadVisitPhotos(visit.id, Array.from(files))
      toast.success("عکس‌ها آپلود شد")
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در آپلود عکس"))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  async function removePhoto(id: number) {
    if (!window.confirm("این عکس حذف شود؟")) return
    try {
      await deleteVisitPhoto(id)
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  return (
    <div className="space-y-5">
      {/* چک‌لیست */}
      <section className="space-y-2">
        <h4 className="text-sm font-semibold">چک‌لیست تحویل‌گیری</h4>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {INTAKE_CHECKLIST.map((item) => (
            <label
              key={item.key}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm",
                checklist[item.key] && "border-primary/40 bg-primary/5",
                readOnly && "cursor-default",
              )}
            >
              <input
                type="checkbox"
                disabled={readOnly}
                checked={!!checklist[item.key]}
                onChange={(e) => setChecklist((c) => ({ ...c, [item.key]: e.target.checked }))}
                className="size-4 accent-[var(--primary)]"
              />
              {item.label}
            </label>
          ))}
        </div>
      </section>

      {/* سطح سوخت */}
      <section className="space-y-2">
        <h4 className="flex items-center gap-1.5 text-sm font-semibold">
          <Fuel className="size-4" /> سطح سوخت
          {fuel != null && <span className="font-normal text-muted-foreground">({toFa(fuel)}٪)</span>}
        </h4>
        <div className="flex gap-1.5">
          {[0, 25, 50, 75, 100].map((v) => (
            <button
              key={v}
              type="button"
              disabled={readOnly}
              onClick={() => setFuel(v)}
              className={cn(
                "flex-1 rounded-md border px-2 py-1.5 text-xs",
                fuel === v ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted",
              )}
            >
              {v === 0 ? "خالی" : v === 100 ? "پر" : `${toFa(v)}٪`}
            </button>
          ))}
        </div>
      </section>

      {/* یادداشت */}
      <section className="space-y-2">
        <h4 className="text-sm font-semibold">یادداشت پذیرش</h4>
        <Textarea
          rows={3}
          disabled={readOnly}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="مثلاً: صدای غیرعادی از جلو، رادیو کار نمی‌کند…"
        />
      </section>

      {!readOnly && (
        <div className="flex justify-end">
          <Button size="sm" className="gap-1.5" onClick={save} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            ذخیره پذیرش
          </Button>
        </div>
      )}

      {/* عکس‌ها */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold">عکس‌های پذیرش ({toFa(visit.photos.length)})</h4>
          {!readOnly && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                className="hidden"
                onChange={(e) => onFiles(e.target.files)}
              />
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
                افزودن عکس
              </Button>
            </>
          )}
        </div>
        {visit.photos.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
            عکسی ثبت نشده است.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {visit.photos.map((p) => (
              <div key={p.id} className="group relative overflow-hidden rounded-lg border border-border">
                <a href={p.url} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={p.caption ?? "عکس پذیرش"} className="aspect-square w-full object-cover" />
                </a>
                {!readOnly && (
                  <button
                    onClick={() => removePhoto(p.id)}
                    className="absolute left-1 top-1 rounded-md bg-background/80 p-1 text-destructive opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
                    aria-label="حذف عکس"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* پیامک‌ها */}
      <section className="space-y-2">
        <h4 className="flex items-center gap-1.5 text-sm font-semibold">
          <MessageSquare className="size-4" /> پیامک‌های این ویزیت
        </h4>
        {sms.length === 0 ? (
          <p className="text-xs text-muted-foreground">پیامکی ارسال نشده است.</p>
        ) : (
          <ul className="space-y-1.5">
            {sms.map((n) => (
              <li key={n.id} className="rounded-lg bg-muted/30 px-3 py-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{n.kind_display}</span>
                  <span className={n.status === "sent" ? "text-chart-2" : n.status === "failed" ? "text-destructive" : "text-muted-foreground"}>
                    {n.status_display}
                  </span>
                </div>
                <p className="mt-1 text-muted-foreground">{n.message}</p>
                {n.error && <p className="mt-1 text-destructive">{n.error}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
