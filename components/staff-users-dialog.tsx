"use client"

import { useState } from "react"
import useSWR from "swr"
import { KeyRound, Loader2, Plus, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { useAuth } from "@/components/auth-provider"
import { createStaffUser, fetchStaffUsers, updateStaffUser } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { onlyDigits, toFa } from "@/lib/format"
import { ROLE_LABEL } from "@/lib/roles"
import type { UserRole } from "@/lib/types"

const ROLES: UserRole[] = ["admin", "reception", "accountant"]

const ROLE_HELP: Record<string, string> = {
  admin: "دسترسی کامل",
  reception: "پذیرش خودرو، ویزیت‌ها، سفارش‌ها و دریافت پول؛ انبار فقط مشاهده",
  accountant: "حسابداری کامل؛ ویزیت‌ها و انبار فقط مشاهده",
}

/** مدیریت کاربران پنل (فقط مدیر): ساخت حساب برای پذیرش/حسابدار، تغییر نقش، غیرفعال‌سازی */
export function StaffUsersDialog({ trigger }: { trigger?: React.ReactElement }) {
  const { user: me } = useAuth()
  const [open, setOpen] = useState(false)
  const { data: users = [], isLoading, mutate } = useSWR(open ? "staff-users" : null, fetchStaffUsers)

  const [phone, setPhone] = useState("")
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [password, setPassword] = useState("")
  const [role, setRole] = useState<UserRole>("reception")
  const [saving, setSaving] = useState(false)

  if (me?.role !== "admin") return null

  async function add() {
    if (!/^09\d{9}$/.test(phone)) return toast.error("شماره باید ۱۱ رقم و با ۰۹ شروع شود")
    if (password.length < 8) return toast.error("رمز عبور حداقل ۸ کاراکتر")
    setSaving(true)
    try {
      await createStaffUser({ phone, password, role, first_name: firstName.trim(), last_name: lastName.trim() })
      toast.success("کاربر ساخته شد")
      setPhone(""); setFirstName(""); setLastName(""); setPassword("")
      mutate()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  async function patch(id: string, body: Parameters<typeof updateStaffUser>[1], msg: string) {
    try {
      await updateStaffUser(id, body)
      toast.success(msg)
      mutate()
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    }
  }

  function resetPassword(id: string) {
    const pw = window.prompt("رمز عبور جدید (حداقل ۸ کاراکتر):")
    if (!pw) return
    if (pw.length < 8) return toast.error("رمز عبور حداقل ۸ کاراکتر")
    patch(id, { password: pw }, "رمز عبور تغییر کرد")
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger ?? <Button variant="ghost" size="icon" title="کاربران و دسترسی‌ها" />}>
        {!trigger && <ShieldCheck className="size-5" />}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle>کاربران پنل و دسترسی‌ها</DialogTitle>
        </DialogHeader>

        {/* افزودن */}
        <div className="space-y-3 rounded-lg border border-border p-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label>نام</Label>
              <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>نام خانوادگی</Label>
              <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>شماره موبایل (نام کاربری)</Label>
              <Input dir="ltr" value={phone} onChange={(e) => setPhone(onlyDigits(e.target.value))} placeholder="09xxxxxxxxx" />
            </div>
            <div className="space-y-1">
              <Label>رمز عبور</Label>
              <Input dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>نقش</Label>
            <div className="grid grid-cols-3 gap-2">
              {ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={`rounded-lg border px-2 py-2 text-xs ${role === r ? "border-primary bg-primary/10 text-primary" : "border-border"}`}
                >
                  {ROLE_LABEL[r]}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{ROLE_HELP[role]}</p>
          </div>
          <Button onClick={add} disabled={saving} className="w-full gap-1.5">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} افزودن کاربر
          </Button>
        </div>

        {/* لیست */}
        {isLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <ul className="space-y-1.5">
            {users.map((u) => {
              const isMe = u.id === me?.id
              return (
                <li key={u.id} className={`rounded-lg border border-border p-3 ${!u.is_active ? "opacity-60" : ""}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {[u.first_name, u.last_name].filter(Boolean).join(" ") || "بدون نام"}
                        {isMe && <span className="mr-1 text-xs text-muted-foreground">(شما)</span>}
                      </p>
                      <p className="text-xs text-muted-foreground" dir="ltr">{toFa(u.phone)}</p>
                    </div>
                    <select
                      value={u.role}
                      disabled={isMe}
                      onChange={(e) => patch(u.id, { role: e.target.value as UserRole }, "نقش تغییر کرد")}
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                    </select>
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => resetPassword(u.id)}>
                      <KeyRound className="size-3.5" /> تغییر رمز
                    </Button>
                    {!isMe && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        onClick={() => patch(u.id, { is_active: !u.is_active }, u.is_active ? "حساب غیرفعال شد" : "حساب فعال شد")}
                      >
                        {u.is_active ? "غیرفعال‌سازی" : "فعال‌سازی"}
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
