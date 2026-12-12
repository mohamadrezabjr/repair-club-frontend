"use client"

/**
 * پیامک‌های «منتظر تأیید» (مرحله‌هایی که در تنظیمات پیامک «با تأیید» هستند).
 * وقتی پیامکی منتظر است، دکمه‌ی شناوری در گوشه‌ی صفحه می‌آید؛ با زدن آن فهرست باز می‌شود و
 * برای هر پیامک متن را می‌بینید/ویرایش می‌کنید و «ارسال» یا «نفرست» می‌زنید.
 */
import { useEffect, useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { Loader2, MessageSquareMore, Send, Settings2, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { discardPendingSms, fetchPendingSms, sendPendingSms } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatJalaliDate } from "@/lib/jalali"
import { toFa } from "@/lib/format"
import type { PendingSms } from "@/lib/types"

export function PendingSmsCenter({ isAdmin }: { isAdmin: boolean }) {
  const { data, mutate } = useSWR("sms-pending", fetchPendingSms, { refreshInterval: 60_000 })
  const [open, setOpen] = useState(false)
  const items = data?.items ?? []

  useEffect(() => {
    if (open && items.length === 0) setOpen(false)
  }, [open, items.length])

  if (!items.length) return null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-4 z-40 flex h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-lg transition-transform active:scale-95 lg:bottom-5 print:hidden"
        aria-label={`${items.length} پیامک منتظر تأیید`}
      >
        <MessageSquareMore className="size-5" />
        {toFa(items.length)} پیامک منتظر تأیید
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-full gap-0 p-0 sm:max-w-md" dir="rtl">
          <SheetHeader className="border-b border-border px-4 py-3 text-right">
            <SheetTitle>پیامک‌های منتظر تأیید</SheetTitle>
            <SheetDescription>متن را ببینید یا ویرایش کنید؛ «ارسال» یا «نفرست».</SheetDescription>
          </SheetHeader>
          <ul className="flex-1 space-y-3 overflow-y-auto p-4">
            {items.map((s) => (
              <PendingItem key={s.id} sms={s} onDone={() => mutate()} />
            ))}
          </ul>
          {isAdmin && (
            <div className="border-t border-border p-3">
              <Link href="/settings/sms" onClick={() => setOpen(false)} className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                <Settings2 className="size-4" /> تنظیمات پیامک (خودکار / با تأیید / خاموش)
              </Link>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}

function PendingItem({ sms, onDone }: { sms: PendingSms; onDone: () => void }) {
  const [text, setText] = useState(sms.message)
  const [busy, setBusy] = useState<"send" | "discard" | null>(null)

  async function act(kind: "send" | "discard") {
    setBusy(kind)
    try {
      if (kind === "send") {
        await sendPendingSms(sms.id, text.trim() !== sms.message ? text.trim() : undefined)
        toast.success(`پیامک «${sms.kind_display}» ارسال شد`)
      } else {
        await discardPendingSms(sms.id)
        toast(`پیامک «${sms.kind_display}» فرستاده نشد`)
      }
      onDone()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
      onDone()
    } finally {
      setBusy(null)
    }
  }

  return (
    <li className="space-y-2 rounded-xl border border-border p-3">
      <div className="flex items-start justify-between gap-2 text-sm">
        <div className="min-w-0">
          <p className="font-semibold">{sms.kind_display}</p>
          <p className="truncate text-xs text-muted-foreground">
            {sms.plate && <span dir="ltr">{toFa(sms.plate)}</span>}
            {sms.customer && <> · {sms.customer}</>}
          </p>
        </div>
        <span className="shrink-0 text-xs text-muted-foreground">{formatJalaliDate(sms.created_at)}</span>
      </div>
      <p className="text-xs">
        گیرنده: {sms.recipient ? <span dir="ltr">{toFa(sms.recipient)}</span> : <span className="text-destructive">شماره‌ای ثبت نشده</span>}
      </p>
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="text-sm" aria-label="متن پیامک" />
      <div className="flex gap-2">
        <Button className="h-10 flex-1 gap-1.5" onClick={() => act("send")} disabled={busy !== null || !sms.recipient || !text.trim()}>
          {busy === "send" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} ارسال
        </Button>
        <Button variant="outline" className="h-10 gap-1.5" onClick={() => act("discard")} disabled={busy !== null}>
          {busy === "discard" ? <Loader2 className="size-4 animate-spin" /> : <X className="size-4" />} نفرست
        </Button>
      </div>
    </li>
  )
}
