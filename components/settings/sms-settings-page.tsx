"use client"

/**
 * تنظیمات پیامک: برای هر مرحله‌ی خودرو در گاراژ (پذیرش، شروع تعمیر، آماده‌ی تحویل، تحویل) و یادآوری سرویس،
 * حالت ارسال (خودکار / با تأیید / خاموش) و متن پیامک.
 * روشن/خاموش کل سامانه از تنظیمات سرور (SMS_ENABLED) است و اینجا فقط نمایش داده می‌شود.
 */
import { useEffect, useState } from "react"
import useSWR from "swr"
import { CheckCircle2, Loader2, MessageSquareText, RotateCcw, Save, ShieldAlert } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { fetchSmsSettings, updateSmsSettings } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { toFa } from "@/lib/format"
import type { SmsEventSetting, SmsMode, SmsSettingsData } from "@/lib/types"
import { cn } from "@/lib/utils"

const MODE_HELP: Record<SmsMode, string> = {
  auto: "بلافاصله برای مشتری فرستاده می‌شود",
  manual: "آماده می‌شود و منتظر می‌ماند تا «ارسال» بزنید",
  off: "پیامکی ساخته نمی‌شود",
}

const PLACEHOLDERS: { token: string; label: string; only?: string }[] = [
  { token: "{name}", label: "نام مشتری" },
  { token: "{plate}", label: "پلاک" },
  { token: "{garage}", label: "نام تعمیرگاه" },
  { token: "{mileage}", label: "کیلومتر پیشنهادی", only: "service_reminder" },
]

function preview(template: string, garage: string) {
  return template
    .replaceAll("{name}", "علی رضایی")
    .replaceAll("{plate}", "12 ب 345 - 67")
    .replaceAll("{garage}", garage)
    .replaceAll("{mileage}", " کیلومتر پیشنهادی: 125,000.")
    .replace(/[ \t]+/g, " ")
    .trim()
}

/** تعداد تقریبی بخش پیامک فارسی (۷۰ نویسه یک پیامک، ۶۷ برای چندبخشی) */
const smsParts = (len: number) => (len <= 70 ? 1 : Math.ceil(len / 67))

export function SmsSettingsPage() {
  const { data, mutate, isLoading } = useSWR("sms-settings", fetchSmsSettings)

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto max-w-3xl px-4 py-3 sm:py-4">
          <h1 className="text-base font-bold sm:text-xl">تنظیمات پیامک</h1>
          <p className="text-xs text-muted-foreground sm:text-sm">پیامک هر مرحله‌ی خودرو در گاراژ: خودکار، با تأیید شما، یا خاموش</p>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-5">
        {isLoading || !data ? (
          <div className="flex justify-center py-16"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>
        ) : (
          <>
            <SystemBanner data={data} />
            <Card className="gap-2 p-4 text-sm">
              <p className="font-semibold">حالت‌ها</p>
              <ul className="space-y-1 text-muted-foreground">
                <li><b className="text-foreground">خودکار:</b> {MODE_HELP.auto}.</li>
                <li><b className="text-foreground">با تأیید:</b> {MODE_HELP.manual} — در گوشه‌ی صفحه «پیامک‌های منتظر تأیید» می‌آید؛ متن را می‌بینید یا ویرایش می‌کنید و «ارسال» یا «نفرست» می‌زنید.</li>
                <li><b className="text-foreground">خاموش:</b> {MODE_HELP.off}.</li>
              </ul>
            </Card>
            {data.events.map((e) => (
              <EventCard key={e.key} event={e} data={data} onSaved={(d) => mutate(d, { revalidate: false })} />
            ))}
          </>
        )}
      </main>
    </div>
  )
}

function SystemBanner({ data }: { data: SmsSettingsData }) {
  if (!data.sms_enabled) {
    return (
      <div role="status" className="flex gap-3 rounded-xl border border-amber-500/50 bg-amber-500/10 p-4 text-sm">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
        <div className="space-y-1">
          <p className="font-semibold">سامانه‌ی پیامک خاموش است — هیچ پیامکی برای مشتریان فرستاده نمی‌شود.</p>
          <p className="text-muted-foreground">
            روشن کردن آن فقط از تنظیمات سرور است (<span dir="ltr">SMS_ENABLED=1</span>)، بعد از راه‌اندازی سرویس پیامک.
            تنظیمات زیر ذخیره می‌شوند و از همان وقت اعمال می‌شوند.
          </p>
        </div>
      </div>
    )
  }
  return (
    <div role="status" className="flex gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm">
      <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <p>
        <b>سامانه‌ی پیامک روشن است.</b>{" "}
        {data.provider === "test"
          ? "حالت آزمایشی: پیامک واقعی فرستاده نمی‌شود، فقط در سوابق ثبت می‌شود."
          : `سرویس: ${data.provider}`}
      </p>
    </div>
  )
}

function EventCard({ event, data, onSaved }: { event: SmsEventSetting; data: SmsSettingsData; onSaved: (d: SmsSettingsData) => void }) {
  const [template, setTemplate] = useState(event.template)
  const [saving, setSaving] = useState<"mode" | "text" | null>(null)
  useEffect(() => setTemplate(event.template), [event.template])
  const dirty = template.trim() !== event.template.trim()
  const shown = preview(template, data.garage_name)

  async function save(body: { mode?: SmsMode; template?: string }, what: "mode" | "text") {
    setSaving(what)
    try {
      const d = await updateSmsSettings({ [event.key]: body })
      onSaved(d)
      toast.success(what === "mode" ? `«${event.label}»: ${data.modes.find((m) => m.value === body.mode)?.label}` : "متن پیامک ذخیره شد")
    } catch (err) {
      toast.error(getApiErrorMessage(err))
    } finally {
      setSaving(null)
    }
  }

  return (
    <Card className="gap-3 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-semibold"><MessageSquareText className="size-4 text-primary" /> {event.label}</h2>
          <p className="text-xs text-muted-foreground">{event.hint}</p>
        </div>
        <div role="radiogroup" aria-label={`حالت ارسال «${event.label}»`} className="grid shrink-0 grid-cols-3 rounded-lg border border-border p-0.5">
          {data.modes.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={event.mode === m.value}
              disabled={saving !== null}
              onClick={() => event.mode !== m.value && save({ mode: m.value }, "mode")}
              className={cn(
                "h-9 rounded-md px-3 text-sm font-medium transition-colors disabled:opacity-60",
                event.mode === m.value
                  ? m.value === "off" ? "bg-muted text-foreground" : "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{MODE_HELP[event.mode]}.</p>

      {event.mode !== "off" && (
        <div className="space-y-2">
          <Textarea
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            rows={3}
            aria-label={`متن پیامک «${event.label}»`}
            className="text-sm"
          />
          <div className="flex flex-wrap gap-1.5">
            {PLACEHOLDERS.filter((p) => !p.only || p.only === event.key).map((p) => (
              <button key={p.token} type="button" onClick={() => setTemplate((t) => `${t}${t.endsWith(" ") || !t ? "" : " "}${p.token}`)}
                className="rounded-full border border-border px-2.5 py-1 text-xs hover:bg-muted" title={`افزودن ${p.label}`}>
                <span dir="ltr">{p.token}</span> {p.label}
              </button>
            ))}
          </div>
          <div className="rounded-lg bg-muted/50 p-3 text-sm">
            <p className="mb-1 text-xs text-muted-foreground">پیش‌نمایش ({toFa(shown.length)} نویسه، حدود {toFa(smsParts(shown.length))} پیامک)</p>
            <p className="whitespace-pre-line">{shown}</p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {template.trim() !== event.default_template.trim() && (
              <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={() => setTemplate(event.default_template)}>
                <RotateCcw className="size-4" /> متن پیش‌فرض
              </Button>
            )}
            <Button type="button" size="sm" className="gap-1.5" disabled={!dirty || !template.trim() || saving !== null}
              onClick={() => save({ template: template.trim() === event.default_template.trim() ? "" : template.trim() }, "text")}>
              {saving === "text" ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} ذخیره‌ی متن
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
