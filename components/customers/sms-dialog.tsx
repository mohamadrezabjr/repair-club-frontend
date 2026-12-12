"use client"

import { useEffect, useState } from "react"
import { Loader2, MessageSquareText, Send } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import useSWR from "swr"
import { fetchSmsSettings, sendSmsCampaign } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { toFa } from "@/lib/format"
import type { SmsCampaignResult } from "@/lib/types"

const TEMPLATES = [
  "{name}، مدتی است به {garage} سر نزده‌اید. برای سرویس دوره‌ای این هفته ۱۰٪ تخفیف دارید.",
  "{name}، زمان سرویس دوره‌ای خودروی شما نزدیک است. برای نوبت تماس بگیرید — {garage}",
  "{name}، مانده‌ی حساب شما در {garage} را لطفاً تسویه کنید. سپاس.",
]

/** پیامک به یک مشتری (userIds با یک عضو) یا گروهی (userIds یا فیلترهای فعلی فهرست) */
export function SmsDialog({
  open,
  onOpenChange,
  userIds,
  filters,
  title,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  userIds?: string[]
  filters?: Record<string, unknown>
  title: string
}) {
  // روشن بودن سامانه‌ی پیامک روی سرور (SMS_ENABLED)
  const { data: smsSettings } = useSWR(open ? "sms-settings" : null, fetchSmsSettings, { revalidateOnFocus: false })
  const [message, setMessage] = useState("")
  const [preview, setPreview] = useState<SmsCampaignResult | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) setPreview(null)
  }, [open, message])

  const body = () => ({ message, ...(userIds?.length ? { user_ids: userIds } : { filters: filters ?? {} }) })

  async function check() {
    setBusy(true)
    try {
      setPreview(await sendSmsCampaign({ ...body(), dry_run: true }))
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  async function send() {
    setBusy(true)
    try {
      const r = await sendSmsCampaign({ ...body(), dry_run: false })
      toast.success(`${toFa(r.sent)} پیامک ارسال شد${r.failed ? ` (${toFa(r.failed)} ناموفق)` : ""}`)
      onOpenChange(false)
      setMessage("")
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2"><MessageSquareText className="size-5" /> {title}</DialogTitle>
          <DialogDescription>
            «{"{name}"}» با نام مشتری و «{"{garage}"}» با نام تعمیرگاه جایگزین می‌شود. مشتریانی که «عدم دریافت پیامک» دارند کنار گذاشته می‌شوند.
          </DialogDescription>
        </DialogHeader>
        {smsSettings && !smsSettings.sms_enabled && (
          <p role="status" className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
            سامانه‌ی پیامک روی سرور خاموش است؛ پیش‌نمایش کار می‌کند ولی پیامکی ارسال نمی‌شود.
          </p>
        )}
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {TEMPLATES.map((t, i) => (
              <button key={i} onClick={() => setMessage(t)} className="rounded-full border border-border px-2.5 py-1 text-xs hover:bg-muted">
                متن آماده {toFa(i + 1)}
              </button>
            ))}
          </div>
          <Textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="متن پیامک…" />
          <p className="text-xs text-muted-foreground">
            {toFa(message.length)} نویسه · حدود {toFa(message.length <= 70 ? 1 : Math.ceil(message.length / 67))} پیامک برای هر نفر
          </p>
          {preview && (
            <div className="rounded-lg bg-muted p-3 text-sm">
              <p><b>{toFa(preview.recipients)}</b> گیرنده{preview.skipped ? ` · ${toFa(preview.skipped)} نفر کنار گذاشته شد` : ""}</p>
              {preview.sample && <p className="mt-1 text-xs text-muted-foreground">نمونه: {preview.sample}</p>}
            </div>
          )}
          {!preview ? (
            <Button className="h-11 w-full" variant="outline" onClick={check} disabled={busy || !message.trim()}>
              {busy && <Loader2 className="size-4 animate-spin" />} بررسی گیرندگان
            </Button>
          ) : (
            <Button className="h-11 w-full gap-1.5" onClick={send} disabled={busy || preview.recipients === 0 || smsSettings?.sms_enabled === false}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} ارسال به {toFa(preview.recipients)} نفر
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
