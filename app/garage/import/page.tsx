"use client"

import { useState } from "react"
import useSWR from "swr"
import { CircleHelp, FileSpreadsheet, FileClock, PenLine } from "lucide-react"
import { RequireAdmin } from "@/components/require-admin"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SingleEntryForm } from "@/components/history-import/single-entry-form"
import { BulkImport } from "@/components/history-import/bulk-import"
import { MISSING_PLATES_KEY, MissingPlates } from "@/components/history-import/missing-plates"
import { fetchMissingPlateCars } from "@/lib/api"
import { toFa } from "@/lib/format"

export default function HistoryImportPage() {
  return (
    <RequireAdmin roles={["admin", "reception", "accountant"]}>
      <HistoryImport />
    </RequireAdmin>
  )
}

function HistoryImport() {
  const [tab, setTab] = useState("single")
  const { data: missing } = useSWR(MISSING_PLATES_KEY, fetchMissingPlateCars)
  const missingCount = missing?.count ?? 0
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:py-4">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground sm:size-11 lg:hidden">
            <FileClock className="size-5" />
          </div>
          <div>
            <h1 className="text-base font-bold sm:text-xl">ورود سوابق قبلی</h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              سرویس‌هایی که قبل از سیستم انجام شده — با تاریخ خودشان، بدون اثر روی موجودی انبار و بدون پیامک
            </p>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5">
        <Tabs value={tab} onValueChange={(v) => v && setTab(v as string)}>
          <TabsList className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto">
            <TabsTrigger value="single" className="gap-1.5"><PenLine className="hidden size-4 sm:block" /> تکی<span className="hidden sm:inline"> (از روی دفتر)</span></TabsTrigger>
            <TabsTrigger value="bulk" className="gap-1.5"><FileSpreadsheet className="hidden size-4 sm:block" /><span className="hidden sm:inline">گروهی از </span>اکسل</TabsTrigger>
            <TabsTrigger value="missing" className="gap-1.5">
              <CircleHelp className="hidden size-4 sm:block" /> بدون پلاک
              {missingCount > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 text-[11px] font-bold leading-5 text-white">{toFa(missingCount)}</span>
              )}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="single" className="mt-4"><SingleEntryForm /></TabsContent>
          <TabsContent value="bulk" className="mt-4"><BulkImport /></TabsContent>
          <TabsContent value="missing" className="mt-4"><MissingPlates /></TabsContent>
        </Tabs>
      </main>
    </div>
  )
}
