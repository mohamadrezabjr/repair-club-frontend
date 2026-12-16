"use client"

/**
 * خلاصه‌ی «یک نگاه» از خودروی قبلاً ثبت‌شده، برای پذیرش سریع:
 * مالک (تماس با یک لمس)، خودرو و کارکرد، تعداد مراجعه، آخرین مراجعه و کارهای انجام‌شده،
 * بدهی قبلی، و موعد سرویس بعدی — بدون اینکه کاربر چیزی را دوباره وارد کند.
 */
import Link from "next/link"
import useSWR from "swr"
import {
  AlertTriangle,
  CalendarClock,
  Car as CarIcon,
  ExternalLink,
  Gauge,
  History,
  Loader2,
  Phone,
  User as UserIcon,
  Wrench,
  X,
} from "lucide-react"
import { LicensePlate } from "@/components/license-plate"
import { NoPlateBadge } from "@/components/no-plate-badge"
import { fetchCarHistory } from "@/lib/api"
import { carModelLabel, formatToman, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import { cn } from "@/lib/utils"
import { carToPlate, type ApiCar } from "@/lib/types"

export function CarAtAGlance({
  car,
  currentMileage,
  onClear,
}: {
  car: ApiCar
  /** کیلومتر فعلیِ واردشده در این پذیرش (برای هشدار موعد سرویس) */
  currentMileage?: number | null
  onClear?: () => void
}) {
  const { data, isLoading } = useSWR(["car-history", car.id], () => fetchCarHistory(car.id), {
    revalidateOnFocus: false,
  })

  const owner = car.owner
  const ownerName = [owner?.profile?.first_name, owner?.profile?.last_name].filter(Boolean).join(" ")
  const plate = carToPlate(car)
  const visits = (data?.visits ?? []).filter((v) => v.status !== "cancelled")
  const last = visits[0]
  // آخرین ویزیتی که موعد سرویس بعدی برایش ثبت شده
  const withNext = visits.find((v) => v.next_mileage || v.next_service_date)
  const balance = data?.stats.balance ?? 0
  const lastItems = last
    ? [
        ...last.service_orders.map((s) => s.title || s.service?.title),
        ...last.product_orders.map((p) => p.product?.name ?? p.title),
      ].filter(Boolean) as string[]
    : []
  const serviceDue =
    !!withNext?.next_mileage && !!currentMileage && currentMileage >= withNext.next_mileage

  return (
    <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-3.5">
      {/* سرتیتر: خودرو + پلاک */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-medium text-primary">
            <History className="size-3.5" />
            {isLoading ? "در حال بارگذاری سوابق…" : visits.length ? `مشتری قبلی · ${toFa(visits.length)} مراجعه` : "قبلاً ثبت شده"}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 font-semibold">
            <CarIcon className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{car.model ? carModelLabel(car.model) : "مدل نامشخص"}</span>
            {car.manufacturing_year ? <span className="text-xs font-normal text-muted-foreground">{toFa(car.manufacturing_year)}</span> : null}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {plate ? <LicensePlate plate={plate} size="sm" /> : car && <NoPlateBadge size="sm" />}
          {onClear && (
            <button
              onClick={onClear}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
              aria-label="انتخاب خودروی دیگر"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      {/* بدهی قبلی — مهم‌ترین هشدار برای پذیرش */}
      {balance > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertTriangle className="size-4 shrink-0" />
          <span>
            بدهی قبلی این مشتری: <b>{formatToman(balance)}</b>
          </span>
        </div>
      )}

      {/* موعد سرویس */}
      {serviceDue && (
        <div className="flex items-center gap-2 rounded-lg border border-chart-3/40 bg-chart-3/10 px-3 py-2 text-sm">
          <CalendarClock className="size-4 shrink-0 text-chart-3" />
          موعد سرویس دوره‌ای رسیده است (کیلومتر پیشنهادی قبلی: {toFa(withNext!.next_mileage!.toLocaleString("en-US"))})
        </div>
      )}

      <div className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
        {/* مالک */}
        <div className="flex items-center gap-2">
          <UserIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className={cn("truncate", !ownerName && "text-muted-foreground")}>{ownerName || "نام مالک ثبت نشده"}</span>
        </div>
        <div className="flex items-center gap-2">
          <Phone className="size-4 shrink-0 text-muted-foreground" />
          {owner?.phone ? (
            <a href={`tel:${owner.phone}`} className="font-medium text-primary hover:underline" dir="ltr">
              {toFa(owner.phone)}
            </a>
          ) : (
            <span className="text-muted-foreground">شماره ثبت نشده</span>
          )}
        </div>

        {/* کارکرد و سرویس بعدی */}
        <div className="flex items-center gap-2">
          <Gauge className="size-4 shrink-0 text-muted-foreground" />
          <span>
            کارکرد قبلی: {car.last_mileage != null ? `${toFa(car.last_mileage.toLocaleString("en-US"))} کیلومتر` : "—"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <CalendarClock className="size-4 shrink-0 text-muted-foreground" />
          <span>
            سرویس بعدی:{" "}
            {withNext
              ? [
                  withNext.next_mileage ? `${toFa(withNext.next_mileage.toLocaleString("en-US"))} کیلومتر` : null,
                  withNext.next_service_date ? formatJalaliDate(withNext.next_service_date) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "—"}
          </span>
        </div>
      </div>

      {/* آخرین مراجعه */}
      {isLoading ? (
        <div className="flex justify-center py-1"><Loader2 className="size-4 animate-spin text-muted-foreground" /></div>
      ) : last ? (
        <div className="rounded-lg bg-background/70 px-3 py-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Wrench className="size-3.5" /> آخرین مراجعه: {formatJalaliDate(last.created_at)}
            </span>
            <span className="text-xs font-medium">{formatToman(last.total_amount)}</span>
          </div>
          {lastItems.length > 0 && (
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {lastItems.slice(0, 5).join("، ")}
              {lastItems.length > 5 ? ` و ${toFa(lastItems.length - 5)} مورد دیگر` : ""}
            </p>
          )}
        </div>
      ) : null}

      <Link
        href={`/garage/cars/${car.id}`}
        target="_blank"
        className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
      >
        پرونده‌ی کامل خودرو <ExternalLink className="size-3" />
      </Link>
    </div>
  )
}
