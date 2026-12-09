"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, Warehouse } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth, NotAdminError } from "@/components/auth-provider"
import { toEn } from "@/lib/format"
import axios from "axios"

/** پیشنهاد ذخیره‌ی نام کاربری و رمز در مدیر رمز مرورگر، اگر پشتیبانی شود */
async function offerToSavePassword(id: string, password: string, name?: string) {
  const w = window as unknown as {
    PasswordCredential?: new (data: { id: string; password: string; name?: string }) => Credential
  }
  if (!w.PasswordCredential || !navigator.credentials?.store) return
  try {
    await navigator.credentials.store(new w.PasswordCredential({ id, password, name }))
  } catch {
    /* کاربر رد کرد یا مرورگر اجازه نداد — مهم نیست */
  }
}

export function LoginForm() {
  const { login } = useAuth()
  const router = useRouter()

  const [phone, setPhone] = useState("")
  const [password, setPassword] = useState("")
  const [remember, setRemember] = useState(true)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!phone.trim()) {
      toast.error("لطفاً شماره تلفن را وارد کنید")
      return
    }
    if (!password) {
      toast.error("لطفاً رمز عبور را وارد کنید")
      return
    }

    setLoading(true)
    try {
      const user = await login({ phone: toEn(phone.trim()), password, remember })
      // از مرورگر بخواه رمز را ذخیره کند (کروم/اج/اندروید). بقیه‌ی مرورگرها (سافاری) با همان
      // فرم استاندارد و autocomplete خودشان پیشنهاد می‌دهند. روی سایتی که گواهی HTTPS معتبر ندارد
      // (مثلاً سرور آزمایشی با گواهی خودامضا) مرورگرها ذخیره‌ی رمز را عمداً خاموش می‌کنند.
      const name = [user.profile?.first_name, user.profile?.last_name].filter(Boolean).join(" ")
      await offerToSavePassword(toEn(phone.trim()), password, name || undefined)
      toast.success("ورود موفقیت‌آمیز بود")
      router.replace("/garage")
    } catch (err) {
      if (err instanceof NotAdminError) {
        toast.error("این حساب دسترسی مدیریت ندارد. با مدیر سیستم تماس بگیرید.")
      } else if (axios.isAxiosError(err) && err.response?.status === 401) {
        const detail = String(err.response.data?.detail ?? "")
        // حساب درست است ولی نقش پنل ندارد (مثلاً مشتری)
        toast.error(detail.includes("دسترسی") ? detail : "شماره تلفن یا رمز عبور اشتباه است")
      } else {
        toast.error("ارتباط با سرور برقرار نشد. لطفاً دوباره تلاش کنید.")
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        {/* Logo / Brand */}
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Warehouse className="size-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">سامانه مدیریت تعمیرگاه</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              برای ورود، اطلاعات خود را وارد کنید
            </p>
          </div>
        </div>

        {/* Form */}
        <form
          method="post"
          action="#"
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-sm"
          noValidate
        >
          <div className="space-y-1.5">
            <Label htmlFor="phone">شماره تلفن</Label>
            <Input
              id="phone"
              type="tel"
              inputMode="numeric"
              dir="ltr"
              placeholder="09123456789"
              name="username"
              autoComplete="username"
              value={phone}
              onChange={(e) => setPhone(toEn(e.target.value))}
              disabled={loading}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">رمز عبور</Label>
            <Input
              id="password"
              type="password"
              dir="ltr"
              placeholder="••••••••"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="remember"
              className="size-4 accent-[var(--primary)]"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              disabled={loading}
            />
            مرا به خاطر بسپار
            <span className="text-xs text-muted-foreground">(تا چند روز وارد بمانم)</span>
          </label>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                در حال ورود...
              </>
            ) : (
              "ورود به سیستم"
            )}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-muted-foreground">
          حساب کاربری را مدیر سیستم برای شما می‌سازد.
        </p>
      </div>
    </div>
  )
}
