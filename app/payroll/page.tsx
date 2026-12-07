"use client"

import { useEffect, useState } from "react"
import { Banknote, CalendarCheck, FileText, HandCoins, Settings2, Users } from "lucide-react"
import { RequireAdmin } from "@/components/require-admin"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { RunsPanel } from "@/components/payroll/runs-panel"
import { ProfilesPanel } from "@/components/payroll/profiles-panel"
import { ItemsPanel } from "@/components/payroll/items-panel"
import { LoansPanel } from "@/components/payroll/loans-panel"
import { SettingsPanel } from "@/components/payroll/settings-panel"

const TABS = ["runs", "items", "staff", "loans", "settings"]

export default function PayrollPage() {
  return (
    <RequireAdmin roles={["admin", "accountant"]}>
      <Payroll />
    </RequireAdmin>
  )
}

function Payroll() {
  const [tab, setTab] = useState("runs")
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab")
    if (t && TABS.includes(t)) setTab(t)
  }, [])
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-4 py-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground lg:hidden">
            <Banknote className="size-5" />
          </div>
          <div>
            <h1 className="text-base font-bold sm:text-xl">حقوق و دستمزد</h1>
            <p className="hidden text-sm text-muted-foreground sm:block">قرارداد، کارکرد، مساعده، وام و فیش ماهانه‌ی سرویس‌کاران</p>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-4">
        <Tabs value={tab} onValueChange={(v) => v && setTab(v as string)}>
          <TabsList className="grid w-full grid-cols-5 sm:inline-flex sm:w-auto [&>button]:gap-1 [&>button]:px-1 [&>button]:text-xs sm:[&>button]:px-3 sm:[&>button]:text-sm">
            <TabsTrigger value="runs"><FileText className="hidden size-4 sm:block" /> فیش حقوق</TabsTrigger>
            <TabsTrigger value="items"><CalendarCheck className="hidden size-4 sm:block" /> کارکرد و مساعده</TabsTrigger>
            <TabsTrigger value="staff"><Users className="hidden size-4 sm:block" /> قراردادها</TabsTrigger>
            <TabsTrigger value="loans"><HandCoins className="hidden size-4 sm:block" /> وام</TabsTrigger>
            <TabsTrigger value="settings"><Settings2 className="hidden size-4 sm:block" /> تنظیمات</TabsTrigger>
          </TabsList>
          <TabsContent value="runs" className="mt-4"><RunsPanel /></TabsContent>
          <TabsContent value="items" className="mt-4"><ItemsPanel /></TabsContent>
          <TabsContent value="staff" className="mt-4"><ProfilesPanel /></TabsContent>
          <TabsContent value="loans" className="mt-4"><LoansPanel /></TabsContent>
          <TabsContent value="settings" className="mt-4"><SettingsPanel /></TabsContent>
        </Tabs>
      </main>
    </div>
  )
}
