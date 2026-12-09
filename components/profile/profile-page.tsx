"use client"

/**
 * پروفایل من: نام و ایمیل، تغییر رمز، و دستگاه‌هایی که با این حساب وارد هستند.
 * شماره (نام کاربریِ ورود) و نقش را مدیر از «کاربران و دسترسی‌ها» تعیین می‌کند.
 */
import { useEffect, useState } from "react"
import useSWR from "swr"
import Cookies from "js-cookie"
import { Eye, EyeOff, KeyRound, Laptop, Loader2, LogOut, Save, UserRound } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/components/auth-provider"
import { ThemeToggle } from "@/components/theme-toggle"
import { changeMyPassword, fetchMe, logoutOtherDevices, updateMe } from "@/lib/api"
import { REFRESH_COOKIE, saveTokens } from "@/lib/auth-tokens"
import { getApiErrorMessage } from "@/lib/errors"
import { toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import { ROLE_LABEL } from "@/lib/roles"

function fieldError(e: unknown, field: string): string | null {
  const data = (e as { response?: { data?: Record<string, unknown> } })?.response?.data
  const v = data?.[field]
  return Array.isArray(v) ? String(v[0]) : typeof v === "string" ? v : null
}

export function ProfilePage() {
  const { updateUser } = useAuth()
  const { data: me, mutate, isLoading } = useSWR("me", fetchMe)

  // ── نام و ایمیل ──
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "" })
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (me) setForm({ first_name: me.profile?.first_name ?? "", last_name: me.profile?.last_name ?? "", email: me.profile?.email ?? "" })
  }, [me])
  const dirty =
    !!me &&
    (form.first_name !== (me.profile?.first_name ?? "") || form.last_name !== (me.profile?.last_name ?? "") || form.email !== (me.profile?.email ?? ""))

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const next = await updateMe({ first_name: form.first_name, last_name: form.last_name, email: form.email.trim() || null })
      mutate(next, { revalidate: false })
      updateUser({ profile: next.profile })
      toast.success("پروفایل ذخیره شد")
    } catch (err) {
      toast.error(fieldError(err, "email") ? "ایمیل معتبر نیست" : getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  // ── تغییر رمز ──
  const [pw, setPw] = useState({ current: "", next: "", repeat: "" })
  const [showPw, setShowPw] = useState(false)
  const [pwErr, setPwErr] = useState<{ current?: string; next?: string; repeat?: string }>({})
  const [changing, setChanging] = useState(false)

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    const errs: typeof pwErr = {}
    if (!pw.current) errs.current = "رمز فعلی را وارد کنید"
    if (pw.next.length < 8) errs.next = "دست‌کم ۸ نویسه"
    else if (/^\d+$/.test(pw.next)) errs.next = "رمز نباید فقط عدد باشد"
    if (pw.repeat !== pw.next) errs.repeat = "تکرار رمز با رمز جدید یکی نیست"
    setPwErr(errs)
    if (Object.keys(errs).length) return
    setChanging(true)
    try {
      const tokens = await changeMyPassword({ current_password: pw.current, new_password: pw.next })
      // همین دستگاه وارد می‌ماند؛ دستگاه‌های دیگر خارج شدند
      saveTokens(tokens)
      // پیشنهاد به‌روزرسانی رمز ذخیره‌شده در مرورگر
      const w = window as unknown as { PasswordCredential?: new (d: { id: string; password: string }) => Credential }
      if (me && w.PasswordCredential && navigator.credentials?.store) {
        navigator.credentials.store(new w.PasswordCredential({ id: me.phone, password: pw.next })).catch(() => {})
      }
      setPw({ current: "", next: "", repeat: "" })
      setPwErr({})
      mutate()
      toast.success("رمز عوض شد؛ دستگاه‌های دیگر از حساب خارج شدند")
    } catch (err) {
      const cur = fieldError(err, "current_password")
      const nxt = fieldError(err, "new_password")
      if (cur || nxt) setPwErr({ current: cur ?? undefined, next: nxt ?? undefined })
      else toast.error(getApiErrorMessage(err))
    } finally {
      setChanging(false)
    }
  }

  // ── دستگاه‌ها ──
  const [signingOut, setSigningOut] = useState(false)
  async function signOutOthers() {
    setSigningOut(true)
    try {
      const r = await logoutOtherDevices(Cookies.get(REFRESH_COOKIE))
      mutate()
      toast.success(r.signed_out ? `${toFa(r.signed_out)} دستگاه دیگر از حساب خارج شد` : "دستگاه دیگری وارد نبود")
    } catch (err) {
      toast.error(getApiErrorMessage(err))
    } finally {
      setSigningOut(false)
    }
  }

  const name = me ? [me.profile?.first_name, me.profile?.last_name].filter(Boolean).join(" ") : ""
  const others = Math.max(0, (me?.active_sessions ?? 1) - 1)

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-2.5 px-4 py-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground lg:hidden">
            <UserRound className="size-5" />
          </div>
          <div>
            <h1 className="text-base font-bold sm:text-xl">پروفایل من</h1>
            <p className="hidden text-sm text-muted-foreground sm:block">نام، رمز عبور و دستگاه‌های واردشده</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 py-4">
        {isLoading || !me ? (
          <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <>
            <Card className="flex flex-row items-center gap-4 p-5">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xl font-bold text-primary">
                {(name || me.phone).slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-semibold">{name || "بدون نام"}</p>
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                  <span>{ROLE_LABEL[me.role]}</span>
                  <span dir="ltr">{toFa(me.phone)}</span>
                  <span>عضو از {formatJalaliDate(me.date_joined)}</span>
                </p>
              </div>
            </Card>

            <Card className="p-5">
              <form onSubmit={saveProfile} className="space-y-4">
                <h2 className="font-semibold">اطلاعات من</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="pf-first">نام</Label>
                    <Input id="pf-first" autoComplete="given-name" maxLength={30} value={form.first_name}
                      onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pf-last">نام خانوادگی</Label>
                    <Input id="pf-last" autoComplete="family-name" maxLength={30} value={form.last_name}
                      onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="pf-email">ایمیل <span className="text-xs text-muted-foreground">(اختیاری)</span></Label>
                    <Input id="pf-email" type="email" dir="ltr" autoComplete="email" value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  شماره‌ی موبایل نام کاربریِ ورود است و نقش‌ها را مدیر از «کاربران و دسترسی‌ها» تعیین می‌کند.
                </p>
                <div className="flex justify-end">
                  <Button type="submit" disabled={!dirty || saving} className="gap-1.5">
                    {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} ذخیره
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="p-5">
              {/* فیلد پنهانِ نام کاربری تا مدیر رمز مرورگر بداند رمز جدید مال کدام حساب است */}
              <form onSubmit={changePassword} className="space-y-4" noValidate>
                <input type="text" name="username" autoComplete="username" value={me.phone} readOnly hidden />
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 font-semibold"><KeyRound className="size-4" /> تغییر رمز عبور</h2>
                  <button type="button" onClick={() => setShowPw((v) => !v)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                    aria-pressed={showPw}>
                    {showPw ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} {showPw ? "پنهان کردن" : "نمایش رمزها"}
                  </button>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  {([
                    ["current", "رمز فعلی", "current-password"],
                    ["next", "رمز جدید", "new-password"],
                    ["repeat", "تکرار رمز جدید", "new-password"],
                  ] as const).map(([k, label, ac]) => (
                    <div key={k} className="space-y-1.5">
                      <Label htmlFor={`pw-${k}`}>{label}</Label>
                      <Input id={`pw-${k}`} type={showPw ? "text" : "password"} dir="ltr" autoComplete={ac}
                        value={pw[k]} onChange={(e) => setPw((p) => ({ ...p, [k]: e.target.value }))}
                        aria-invalid={!!pwErr[k]} aria-describedby={pwErr[k] ? `pw-${k}-err` : undefined} />
                      {pwErr[k] && <p id={`pw-${k}-err`} role="alert" className="text-xs text-destructive">{pwErr[k]}</p>}
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  دست‌کم ۸ نویسه و نه فقط عدد. با تغییر رمز، همه‌ی دستگاه‌های دیگر از حساب خارج می‌شوند.
                </p>
                <div className="flex justify-end">
                  <Button type="submit" disabled={changing} className="gap-1.5">
                    {changing && <Loader2 className="size-4 animate-spin" />} تغییر رمز
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="space-y-3 p-5">
              <h2 className="flex items-center gap-2 font-semibold"><Laptop className="size-4" /> دستگاه‌ها</h2>
              <p className="text-sm">
                {others > 0
                  ? `غیر از این دستگاه، با ${toFa(others)} دستگاه دیگر هم وارد هستید.`
                  : "فقط با همین دستگاه وارد هستید."}
                {me.last_login && <span className="text-muted-foreground"> آخرین ورود: {formatJalaliDate(me.last_login)}</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                اگر گوشی یا کامپیوتری را گم کردید یا روی دستگاه مشترکی وارد شده بودید، از همه‌ی دستگاه‌های دیگر خارج شوید.
              </p>
              <Button variant="outline" onClick={signOutOthers} disabled={signingOut || others === 0} className="gap-1.5">
                {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />} خروج از دستگاه‌های دیگر
              </Button>
            </Card>

            <Card className="flex flex-row items-center justify-between gap-3 p-5">
              <div>
                <h2 className="font-semibold">ظاهر</h2>
                <p className="text-xs text-muted-foreground">تم روشن یا تیره</p>
              </div>
              <ThemeToggle />
            </Card>
          </>
        )}
      </main>
    </div>
  )
}
