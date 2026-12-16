"use client"

import { use, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import useSWR from "swr"
import { ArrowRight, Car as CarIcon, Loader2, Phone, User as UserIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { LicensePlate } from "@/components/license-plate"
import { NoPlateBadge } from "@/components/no-plate-badge"
import { SetPlateDialog } from "@/components/set-plate-dialog"
import { OwnerDialog } from "@/components/owner-dialog"
import { RequireAdmin } from "@/components/require-admin"
import { VisitDetailSheet } from "@/components/visit-detail-sheet"
import { ShowMoreButton, useShowMore } from "@/components/show-more"
import { fetchCarHistory } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { carModelLabel, formatToman, toFa, VISIT_STATUS_LABEL, plateText } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import { carToPlate, type Visit } from "@/lib/types"

export default function CarProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return (
    <RequireAdmin>
      <CarProfile carId={Number(id)} />
    </RequireAdmin>
  )
}

function CarProfile({ carId }: { carId: number }) {
  const { data, error, isLoading, mutate } = useSWR(["car-history", carId], () => fetchCarHistory(carId))
  const [openId, setOpenId] = useState<number | null>(null)
  const [plateOpen, setPlateOpen] = useState(false)
  const [ownerOpen, setOwnerOpen] = useState(false)
  const router = useRouter()
  const openVisit: Visit | null = data?.visits.find((v) => v.id === openId) ?? null
  const visitsShown = useShowMore(data?.visits ?? [], 15, carId)

  if (isLoading) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>
  }
  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3">
        <p>{getApiErrorMessage(error, "پرونده‌ی خودرو پیدا نشد")}</p>
        <Button variant="outline" asChild><Link href="/garage">بازگشت</Link></Button>
      </div>
    )
  }

  const { car, stats, visits, other_cars } = data
  const owner = car.owner
  const ownerName = [owner?.profile?.first_name, owner?.profile?.last_name].filter(Boolean).join(" ")
  const plate = carToPlate(car)

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Button variant="ghost" size="icon" asChild title="بازگشت">
            <Link href="/garage"><ArrowRight className="size-5" /></Link>
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold">پرونده‌ی خودرو</h1>
            <p className="truncate text-sm text-muted-foreground">{carModelLabel(car.model)}</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {/* مشخصات */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card className="gap-3 p-5 md:col-span-1">
            {plate ? (
              <LicensePlate plate={plate} />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <NoPlateBadge />
                <Button size="sm" className="h-9" onClick={() => setPlateOpen(true)}>ثبت پلاک</Button>
                <SetPlateDialog
                  carId={car.id}
                  open={plateOpen}
                  onOpenChange={setPlateOpen}
                  summary={`${carModelLabel(car.model)}${ownerName ? ` · ${ownerName}` : ""}`}
                  onDone={(id, merged) => (merged ? router.replace(`/garage/cars/${id}`) : mutate())}
                />
              </div>
            )}
            <div className="space-y-1.5 text-sm">
              <p className="flex items-center gap-2"><CarIcon className="size-4 text-muted-foreground" /> {carModelLabel(car.model)}</p>
              {car.manufacturing_year && <p className="text-muted-foreground">سال ساخت: {toFa(car.manufacturing_year)}</p>}
              {car.last_mileage != null && <p className="text-muted-foreground">کارکرد: {toFa(car.last_mileage.toLocaleString("en-US"))} کیلومتر</p>}
            </div>
            <div className="space-y-1.5 border-t border-border pt-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="flex min-w-0 items-center gap-2">
                  <UserIcon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{owner ? ownerName || "مالک بدون نام" : "مالک ثبت نشده"}</span>
                </p>
                <Button size="sm" variant={owner ? "ghost" : "default"} className="h-9 shrink-0" onClick={() => setOwnerOpen(true)}>
                  {owner ? "ویرایش" : "ثبت مالک"}
                </Button>
              </div>
              {owner?.phone && (
                <a href={`tel:${owner.phone}`} className="flex items-center gap-2 text-primary hover:underline">
                  <Phone className="size-4" /> {toFa(owner.phone)}
                </a>
              )}
              <OwnerDialog
                carId={car.id}
                current={owner ? { phone: owner.phone, first_name: owner.profile?.first_name, last_name: owner.profile?.last_name } : null}
                open={ownerOpen}
                onOpenChange={setOwnerOpen}
                onDone={() => mutate()}
              />
            </div>
            {other_cars.length > 0 && (
              <div className="border-t border-border pt-3 text-sm">
                <p className="mb-1 text-xs text-muted-foreground">خودروهای دیگر این مشتری</p>
                {other_cars.map((c) => (
                  <Link key={c.id} href={`/garage/cars/${c.id}`} className="block text-primary hover:underline">
                    {carModelLabel(c.model)} — {plateText(c)}
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <div className="grid grid-cols-2 gap-3 md:col-span-2">
            <Stat label="تعداد مراجعه" value={toFa(stats.visit_count)} />
            <Stat label="مجموع خرید" value={formatToman(stats.total_spent)} />
            <Stat label="پرداخت‌شده" value={formatToman(stats.total_paid)} />
            <Stat label="بدهی فعلی" value={formatToman(Math.max(stats.balance, 0))} danger={stats.balance > 0} />
            <Stat label="اولین مراجعه" value={stats.first_visit ? formatJalaliDate(stats.first_visit) : "—"} />
            <Stat
              label="میانگین فاصله‌ی مراجعه"
              value={stats.avg_days_between_visits != null ? `${toFa(stats.avg_days_between_visits)} روز` : "—"}
            />
          </div>
        </div>

        {/* تاریخچه */}
        <section>
          <h2 className="mb-3 text-base font-semibold">تاریخچه‌ی مراجعات ({toFa(visits.length)})</h2>
          {visits.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">مراجعه‌ای ثبت نشده است.</p>
          ) : (
            <ol className="space-y-2">
              {visitsShown.visible.map((v) => (
                <li key={v.id}>
                  <button
                    onClick={() => setOpenId(v.id)}
                    className="flex w-full flex-col gap-2 rounded-xl border border-border bg-card p-4 text-right transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {formatJalaliDate(v.created_at)}
                        <Badge variant="outline">{VISIT_STATUS_LABEL[v.status]}</Badge>
                        {v.is_imported && <Badge variant="secondary" title="از سوابق قبلی وارد شده">سابقه‌ی قبلی</Badge>}
                        {v.invoice_number && <span className="text-xs text-muted-foreground">فاکتور {toFa(v.invoice_number)}</span>}
                      </p>
                      <p className="mt-1 truncate text-sm text-muted-foreground">
                        {[...v.service_orders.map((s) => s.title || s.service?.title), ...v.product_orders.map((p) => p.product?.name ?? p.title)]
                          .filter(Boolean).join("، ") || "بدون سرویس"}
                      </p>
                      {v.current_mileage != null && (
                        <p className="text-xs text-muted-foreground">کیلومتر: {toFa(v.current_mileage.toLocaleString("en-US"))}</p>
                      )}
                    </div>
                    <div className="shrink-0 text-left text-sm">
                      <p className="font-bold">{formatToman(v.total_amount)}</p>
                      {v.balance > 0 && v.status !== "cancelled" && (
                        <p className="text-xs text-destructive">مانده {formatToman(v.balance)}</p>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ol>
          )}
          {visitsShown.remaining > 0 && (
            <ShowMoreButton remaining={visitsShown.remaining} onClick={visitsShown.showMore} />
          )}
        </section>
      </main>

      <VisitDetailSheet
        visit={openVisit}
        open={!!openVisit}
        onOpenChange={(o) => !o && setOpenId(null)}
        onUpdate={() => mutate()}
      />
    </div>
  )
}

function Stat({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <Card className="gap-0 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-1 font-bold ${danger ? "text-destructive" : ""}`}>{value}</p>
    </Card>
  )
}
