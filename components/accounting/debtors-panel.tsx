"use client"

import { useState } from "react"
import useSWR from "swr"
import { AlertCircle, Loader2, Phone, RefreshCw, Wallet } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { PaymentDialog } from "@/components/payment-dialog"
import { ShowMoreButton, useShowMore } from "@/components/show-more"
import { VisitDetailSheet } from "@/components/visit-detail-sheet"
import { fetchDebtors, fetchVisit } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { formatToman, toFa, VISIT_STATUS_LABEL } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import type { Debtor, Visit } from "@/lib/types"

export function DebtorsPanel({ onChanged }: { onChanged?: () => void }) {
  const { data = [], error, isLoading, mutate } = useSWR<Debtor[]>("accounting-debtors", fetchDebtors)
  const [payFor, setPayFor] = useState<Debtor | null>(null)
  const [openVisit, setOpenVisit] = useState<Visit | null>(null)
  const [loadingId, setLoadingId] = useState<number | null>(null)

  const total = data.reduce((s, d) => s + d.balance, 0)
  const { visible, remaining, showMore } = useShowMore(data, 20, data.length)

  async function showVisit(id: number) {
    setLoadingId(id)
    try {
      setOpenVisit(await fetchVisit(id))
    } catch (e) {
      toast.error(getApiErrorMessage(e))
    } finally {
      setLoadingId(null)
    }
  }

  function refresh() {
    mutate()
    onChanged?.()
  }

  if (isLoading) {
    return <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
  }
  if (error) {
    return (
      <Card className="flex flex-col items-center gap-3 p-8 text-center">
        <AlertCircle className="size-6 text-destructive" />
        <p className="text-sm">{getApiErrorMessage(error, "خطا در دریافت فهرست بدهکاران")}</p>
        <Button variant="outline" size="sm" onClick={() => mutate()}><RefreshCw className="size-4" /> تلاش دوباره</Button>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-row items-center justify-between gap-4 p-5">
        <div>
          <p className="text-sm text-muted-foreground">مجموع طلب از مشتریان</p>
          <p className="mt-1 text-2xl font-bold text-destructive">{formatToman(total)}</p>
        </div>
        <div className="text-left text-sm text-muted-foreground">{toFa(data.length)} ویزیت تسویه‌نشده</div>
      </Card>

      {data.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          بدهکاری وجود ندارد — همه‌ی ویزیت‌ها تسویه شده‌اند.
        </p>
      ) : (
        <ul className="space-y-2">
          {visible.map((d) => (
            <li key={d.visit_id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
              <button className="min-w-0 text-right" onClick={() => showVisit(d.visit_id)}>
                <p className="flex items-center gap-2 font-medium">
                  {d.owner_name || "مشتری"}
                  {loadingId === d.visit_id && <Loader2 className="size-3.5 animate-spin" />}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                  {d.owner_phone && (
                    <a href={`tel:${d.owner_phone}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 hover:text-foreground">
                      <Phone className="size-3" /> {toFa(d.owner_phone)}
                    </a>
                  )}
                  {d.car && <span>پلاک {toFa(d.car.plate_first)} {d.car.plate_letter} {toFa(d.car.plate_second)} - {toFa(d.car.plate_region)}</span>}
                  <span>{formatJalaliDate(d.created_at)}</span>
                  <span>{VISIT_STATUS_LABEL[d.status]}</span>
                </p>
              </button>
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <div className="text-left text-xs text-muted-foreground">
                  <p>کل {formatToman(d.total_amount)} · پرداخت {formatToman(d.paid_amount)}</p>
                  <p className="text-sm font-bold text-destructive">مانده {formatToman(d.balance)}</p>
                </div>
                <Button size="sm" className="gap-1" onClick={() => setPayFor(d)}>
                  <Wallet className="size-4" /> دریافت
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {remaining > 0 && <ShowMoreButton remaining={remaining} onClick={showMore} />}

      {payFor && (
        <PaymentDialog
          visitId={payFor.visit_id}
          balance={payFor.balance}
          open={!!payFor}
          onOpenChange={(o) => !o && setPayFor(null)}
          onPaid={refresh}
        />
      )}
      <VisitDetailSheet
        visit={openVisit}
        open={!!openVisit}
        onOpenChange={(o) => !o && setOpenVisit(null)}
        onUpdate={refresh}
      />
    </div>
  )
}
