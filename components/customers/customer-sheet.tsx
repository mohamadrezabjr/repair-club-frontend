"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { BellOff, Car as CarIcon, ExternalLink, Loader2, MessageSquareText, Phone, Plus, Save, X } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { SmsDialog } from "@/components/customers/sms-dialog"
import { useAuth } from "@/components/auth-provider"
import { fetchCustomer, updateCustomer } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { carModelLabel, formatToman, onlyDigits, toFa, VISIT_STATUS_LABEL } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import { cn } from "@/lib/utils"

export const SEGMENT_STYLE: Record<string, string> = {
  vip: "border-chart-4/40 bg-chart-4/10 text-chart-4",
  loyal: "border-chart-2/40 bg-chart-2/10 text-chart-2",
  regular: "border-border bg-muted text-muted-foreground",
  new: "border-primary/40 bg-primary/10 text-primary",
  at_risk: "border-chart-3/40 bg-chart-3/10 text-chart-3",
  lost: "border-destructive/40 bg-destructive/10 text-destructive",
  no_visit: "border-border bg-muted text-muted-foreground",
}

export function CustomerSheet({
  customerId,
  onOpenChange,
  onChanged,
  allTags,
}: {
  customerId: string | null
  onOpenChange: (o: boolean) => void
  onChanged: () => void
  allTags: string[]
}) {
  const { user } = useAuth()
  const { data, mutate, isLoading } = useSWR(customerId ? ["customer", customerId] : null, () => fetchCustomer(customerId!))
  const [form, setForm] = useState({ first_name: "", last_name: "", phone: "", notes: "", tags: [] as string[], sms_opt_out: false })
  const [tagInput, setTagInput] = useState("")
  const [saving, setSaving] = useState(false)
  const [smsOpen, setSmsOpen] = useState(false)
  const canEdit = user?.role === "admin" || user?.role === "reception"

  useEffect(() => {
    if (data) setForm({ first_name: data.first_name, last_name: data.last_name, phone: data.phone, notes: data.notes, tags: data.tags, sms_opt_out: data.sms_opt_out })
  }, [data])

  const dirty = !!data && JSON.stringify(form) !== JSON.stringify({ first_name: data.first_name, last_name: data.last_name, phone: data.phone, notes: data.notes, tags: data.tags, sms_opt_out: data.sms_opt_out })

  async function save() {
    setSaving(true)
    try {
      await mutate(await updateCustomer(customerId!, form), false)
      toast.success("اطلاعات مشتری ذخیره شد")
      onChanged()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ذخیره"))
    } finally {
      setSaving(false)
    }
  }

  function addTag(t: string) {
    const v = t.trim()
    if (v && !form.tags.includes(v)) setForm((f) => ({ ...f, tags: [...f.tags, v] }))
    setTagInput("")
  }

  const s = data?.summary

  return (
    <Sheet open={!!customerId} onOpenChange={onOpenChange}>
      <SheetContent side="right" dir="rtl" className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-xl">
        <SheetHeader className="border-b border-border bg-card p-5 text-right">
          <SheetTitle className="flex flex-wrap items-center gap-2 text-lg">
            {data ? [data.first_name, data.last_name].filter(Boolean).join(" ") || "مشتری بی‌نام" : "مشتری"}
            {s && <Badge variant="outline" className={SEGMENT_STYLE[s.segment]}>{s.segment_label}</Badge>}
            {data?.sms_opt_out && <BellOff className="size-4 text-muted-foreground" aria-label="پیامک تبلیغاتی نمی‌خواهد" />}
          </SheetTitle>
          {data && (
            <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" variant="outline" className="h-9 gap-1" asChild>
                <a href={`tel:${data.phone}`}><Phone className="size-4" /> {toFa(data.phone)}</a>
              </Button>
              {user?.role === "admin" && (
                <Button size="sm" variant="outline" className="h-9 gap-1" onClick={() => setSmsOpen(true)}>
                  <MessageSquareText className="size-4" /> پیامک
                </Button>
              )}
            </div>
          )}
        </SheetHeader>

        {isLoading || !data ? (
          <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <div className="space-y-5 p-5">
            {s && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Mini label="مجموع خرید" value={formatToman(s.total_spent)} />
                <Mini label="بدهی" value={formatToman(Math.max(s.balance, 0))} danger={s.balance > 0} />
                <Mini label="تعداد مراجعه" value={toFa(s.visit_count)} />
                <Mini label="آخرین مراجعه" value={s.last_visit ? formatJalaliDate(s.last_visit) : "—"} />
                <Mini label="فاصله‌ی معمول مراجعه" value={s.avg_interval_days != null ? `${toFa(s.avg_interval_days)} روز` : "—"} />
                <Mini label="مشتری از" value={s.first_visit ? formatJalaliDate(s.first_visit) : "—"} />
              </div>
            )}

            {/* ویرایش */}
            <fieldset disabled={!canEdit} className="space-y-3 rounded-xl border border-border p-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1"><Label>نام</Label><Input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></div>
                <div className="space-y-1"><Label>نام خانوادگی</Label><Input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></div>
              </div>
              <div className="space-y-1">
                <Label>موبایل</Label>
                <Input dir="ltr" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: onlyDigits(e.target.value).slice(0, 11) })} />
              </div>
              <div className="space-y-1">
                <Label>برچسب‌ها</Label>
                <div className="flex flex-wrap gap-1.5">
                  {form.tags.map((t) => (
                    <span key={t} className="flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs text-primary">
                      {t}
                      <button onClick={() => setForm({ ...form, tags: form.tags.filter((x) => x !== t) })} aria-label={`حذف ${t}`}><X className="size-3" /></button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input list="customer-tags" value={tagInput} onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(tagInput) } }}
                    placeholder="مثلاً تاکسی، ناوگان شرکت، همکار…" />
                  <datalist id="customer-tags">{allTags.map((t) => <option key={t} value={t} />)}</datalist>
                  <Button variant="outline" size="icon" onClick={() => addTag(tagInput)} aria-label="افزودن برچسب"><Plus className="size-4" /></Button>
                </div>
              </div>
              <div className="space-y-1">
                <Label>یادداشت</Label>
                <Textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="مثلاً: فقط روغن برند X، صبح‌ها تماس بگیرید…" />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-primary" checked={form.sms_opt_out} onChange={(e) => setForm({ ...form, sms_opt_out: e.target.checked })} />
                پیامک تبلیغاتی و یادآوری نفرستیم
              </label>
              {canEdit && (
                <Button className="w-full gap-1" disabled={!dirty || saving} onClick={save}>
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} ذخیره
                </Button>
              )}
            </fieldset>

            {/* خودروها */}
            <section className="space-y-1.5">
              <h3 className="text-sm font-semibold">خودروها ({toFa(data.cars.length)})</h3>
              {data.cars.map((c) => (
                <Link key={c.id} href={`/garage/cars/${c.id}`} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted/40">
                  <span className="flex items-center gap-2"><CarIcon className="size-4 text-muted-foreground" />{c.model ? carModelLabel(c.model) : "مدل نامشخص"}</span>
                  <span className="text-muted-foreground">{toFa(c.plate_first)} {c.plate_letter} {toFa(c.plate_second)} - {toFa(c.plate_region)}</span>
                </Link>
              ))}
            </section>

            {/* مراجعات */}
            <section className="space-y-1.5">
              <h3 className="text-sm font-semibold">مراجعات ({toFa(data.visits.length)})</h3>
              {data.visits.map((v) => (
                <Link key={v.id} href={`/invoice/${v.id}`} target="_blank"
                  className="block rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex flex-wrap items-center gap-1.5">
                      {formatJalaliDate(v.created_at)}
                      <Badge variant="outline" className="text-[10px]">{VISIT_STATUS_LABEL[v.status]}</Badge>
                      {v.is_imported && <Badge variant="secondary" className="text-[10px]">سابقه‌ی قبلی</Badge>}
                      <ExternalLink className="size-3 text-muted-foreground" />
                    </span>
                    <span className="text-left">
                      {formatToman(v.total_amount)}
                      {v.balance > 0 && <span className="block text-[11px] text-destructive">مانده {formatToman(v.balance)}</span>}
                    </span>
                  </div>
                  {v.items.length > 0 && <p className="mt-0.5 truncate text-xs text-muted-foreground">{v.items.filter(Boolean).join("، ")}</p>}
                </Link>
              ))}
            </section>

            {data.sms.length > 0 && (
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold">پیامک‌های ارسالی</h3>
                {data.sms.map((m) => (
                  <div key={m.id} className="rounded-lg bg-muted/50 px-3 py-2 text-xs">
                    <p className="text-muted-foreground">{formatJalaliDate(m.created_at)} · {m.status === "sent" ? "ارسال شد" : m.status === "failed" ? "ناموفق" : "ارسال نشد"}</p>
                    <p className="mt-0.5">{m.message}</p>
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
        {data && (
          <SmsDialog open={smsOpen} onOpenChange={setSmsOpen} userIds={[data.id]}
            title={`پیامک به ${[data.first_name, data.last_name].filter(Boolean).join(" ") || toFa(data.phone)}`} />
        )}
      </SheetContent>
    </Sheet>
  )
}

function Mini({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn("mt-0.5 text-sm font-bold", danger && "text-destructive")}>{value}</p>
    </div>
  )
}
