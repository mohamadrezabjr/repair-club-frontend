"use client"

import { use } from "react"
import useSWR from "swr"
import { Loader2, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { RequireAdmin } from "@/components/require-admin"
import { PayBreakdown } from "@/components/payroll/pay-breakdown"
import { fetchPayRun } from "@/lib/api"
import { formatToman, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import { PAY_TYPE_LABEL } from "@/lib/types"

const GARAGE = process.env.NEXT_PUBLIC_GARAGE_NAME || "تعمیرگاه"

export default function SlipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return (
    <RequireAdmin roles={["admin", "accountant"]} bare>
      <Slips runId={Number(id)} />
    </RequireAdmin>
  )
}

function Slips({ runId }: { runId: number }) {
  const { data: run } = useSWR(["payroll-run", runId], () => fetchPayRun(runId))
  if (!run) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="size-6 animate-spin" /></div>
  return (
    <div className="mx-auto max-w-3xl bg-white p-4 text-black print:p-0">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <p className="text-sm">{toFa(run.lines.length)} فیش — هر فیش در یک صفحه چاپ می‌شود.</p>
        <Button onClick={() => window.print()} className="gap-1"><Printer className="size-4" /> چاپ</Button>
      </div>
      {run.lines.map((l) => (
        <section key={l.id} className="mb-6 break-after-page rounded-lg border border-gray-300 p-5 print:mb-0 print:rounded-none print:border-0">
          <header className="mb-4 flex items-start justify-between border-b border-gray-300 pb-3">
            <div>
              <h1 className="text-lg font-bold">فیش حقوق {run.title}</h1>
              <p className="text-sm text-gray-600">{GARAGE}</p>
            </div>
            <div className="text-left text-sm">
              <p className="font-semibold">{l.staff_name}</p>
              <p className="text-gray-600">{PAY_TYPE_LABEL[l.breakdown.pay_type]}</p>
              <p className="text-gray-600">{formatJalaliDate(run.period_start)} تا {formatJalaliDate(run.period_end)}</p>
            </div>
          </header>
          <PayBreakdown earnings={l.breakdown.earnings} deductions={l.breakdown.deductions}
            gross={l.gross} deductionsTotal={l.deductions_total} net={l.net} />
          <footer className="mt-4 grid grid-cols-2 gap-4 text-xs text-gray-600">
            <p>
              {l.breakdown.info.services_count > 0 && `${toFa(l.breakdown.info.services_count)} سرویس · `}
              {l.paid ? `پرداخت ${formatJalaliDate(l.paid_at!)} — ${formatToman(l.net)}` : "پرداخت نشده"}
              {l.breakdown.info.bank_account && <><br />حساب: <span dir="ltr">{l.breakdown.info.bank_account}</span></>}
            </p>
            <p className="text-left">امضای دریافت‌کننده: ................................</p>
          </footer>
        </section>
      ))}
    </div>
  )
}
