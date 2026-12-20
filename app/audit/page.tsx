"use client"

import { useState } from "react"
import Link from "next/link"
import useSWRInfinite from "swr/infinite"
import { ArrowRight, History, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { RequireAdmin } from "@/components/require-admin"
import { fetchAuditLogs } from "@/lib/api"
import { toFa } from "@/lib/format"
import type { AuditLog, Paginated } from "@/lib/types"

const MODELS: [string, string][] = [
  ["", "همه"],
  ["accounting_app.Payment", "پرداخت مشتری"],
  ["accounting_app.Transaction", "تراکنش"],
  ["accounting_app.Cheque", "چک"],
  ["accounting_app.CashClosing", "بستن صندوق"],
  ["garage_app.Visit", "ویزیت"],
  ["garage_app.ServiceOrder", "سفارش سرویس"],
  ["inventory_app.ProductOrder", "سفارش قطعه"],
  ["inventory_app.Product", "کالا"],
  ["inventory_app.StockEntry", "ورود کالا"],
  ["inventory_app.SupplierPayment", "پرداخت به تأمین‌کننده"],
  ["inventory_app.Supplier", "تأمین‌کننده"],
  ["inventory_app.StockAdjustment", "اصلاح موجودی"],
  ["garage_app.Staff", "سرویس‌کار"],
  ["payroll_app.PayrollSettings", "تنظیمات حقوق و دستمزد"],
  ["payroll_app.StaffPayProfile", "قرارداد سرویس‌کار"],
  ["payroll_app.PayItem", "کارکرد / مساعده"],
  ["payroll_app.Loan", "وام"],
  ["payroll_app.PayRun", "فیش حقوق ماه"],
  ["payroll_app.PayRunLine", "فیش حقوق سرویس‌کار"],
]

const ACTION_STYLE: Record<string, string> = {
  create: "border-chart-2/40 text-chart-2",
  update: "border-primary/40 text-primary",
  delete: "border-destructive/40 text-destructive",
}

function fmtDateTime(iso: string) {
  try {
    return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso))
  } catch {
    return iso
  }
}

function fmtValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—"
  if (typeof v === "number") return toFa(v.toLocaleString("en-US"))
  if (typeof v === "boolean") return v ? "بله" : "خیر"
  return String(v)
}

export default function AuditPage() {
  return (
    <RequireAdmin roles={["admin"]}>
      <AuditLogView />
    </RequireAdmin>
  )
}

function AuditLogView() {
  const [model, setModel] = useState("")
  const [action, setAction] = useState("")
  const [user, setUser] = useState("")

  const { data: pages, size, setSize, isLoading, isValidating } = useSWRInfinite<Paginated<AuditLog>>(
    (i, prev) => (prev && !prev.next ? null : ["audit", model, action, user, i + 1]),
    ([, m, a, u, page]: [string, string, string, string, number]) =>
      fetchAuditLogs({ model: m || undefined, action: a || undefined, user: u || undefined, page }),
  )
  const logs = pages?.flatMap((p) => p.results) ?? []
  const hasMore = !!pages?.[pages.length - 1]?.next

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Button variant="ghost" size="icon" asChild title="بازگشت">
            <Link href="/garage"><ArrowRight className="size-5" /></Link>
          </Button>
          <History className="size-5 text-primary" />
          <h1 className="text-lg font-bold">سابقه‌ی تغییرات</h1>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
        <div className="flex flex-wrap gap-2">
          <select value={model} onChange={(e) => setModel(e.target.value)} className="h-9 rounded-lg border border-input bg-background px-2 text-sm">
            {MODELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select value={action} onChange={(e) => setAction(e.target.value)} className="h-9 rounded-lg border border-input bg-background px-2 text-sm">
            <option value="">همه‌ی عملیات</option>
            <option value="create">ایجاد</option>
            <option value="update">ویرایش</option>
            <option value="delete">حذف</option>
          </select>
          <input
            value={user}
            onChange={(e) => setUser(e.target.value)}
            placeholder="شماره کاربر"
            dir="ltr"
            className="h-9 w-40 rounded-lg border border-input bg-background px-2 text-sm"
          />
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
        ) : logs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">موردی ثبت نشده است.</p>
        ) : (
          <ul className="space-y-2">
            {logs.map((l) => (
              <li key={l.id} className="rounded-xl border border-border bg-card p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={ACTION_STYLE[l.action]}>{l.action_display}</Badge>
                    <span className="font-medium">{l.model_label}</span>
                    {l.object_repr && l.object_repr !== l.model_label && (
                      <span className="text-muted-foreground">{toFa(l.object_repr)}</span>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {fmtDateTime(l.created_at)} · {l.user_phone ? toFa(l.user_phone) : "سیستم"}
                  </span>
                </div>
                {l.action === "update" && Object.keys(l.changes).length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-xs">
                    {Object.entries(l.changes).map(([field, [from, to]]) => {
                      const [label, a, b] = l.changes_display?.[field] ?? [field, from, to]
                      return (
                        <li key={field} className="text-muted-foreground">
                          <span className="font-medium text-foreground">{label}</span>: {fmtValue(a)} ← {fmtValue(b)}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}

        {hasMore && (
          <div className="flex justify-center">
            <Button variant="outline" onClick={() => setSize(size + 1)} disabled={isValidating}>
              {isValidating && <Loader2 className="size-4 animate-spin" />} نمایش بیشتر
            </Button>
          </div>
        )}
      </main>
    </div>
  )
}
