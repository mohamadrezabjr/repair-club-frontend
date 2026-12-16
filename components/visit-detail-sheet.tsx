"use client"

import { useEffect, useState } from "react"
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit2,
  FileText,
  Gauge,
  Loader2,
  Package,
  Phone,
  Save,
  User as UserIcon,
  UserCircle,
  Users,
  Wrench,
  X,
} from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ServiceOrdersTab } from "@/components/service-orders-tab"
import { ProductOrdersTab } from "@/components/product-orders-tab"
import { VisitStaffTab } from "@/components/visit-staff-tab"
import { VisitFinishModal } from "@/components/visit-finish-modal"
import type {
  ProductOrder,
  ServiceOrder,
  Visit,
  VisitStatus,
} from "@/lib/types"
import { carToPlate } from "@/lib/types"
import {
  formatToman,
  toFa,
  VISIT_STATUS_LABEL,
  TRANSMISSION_TYPE_LABEL, onlyDigits } from "@/lib/format"
import { cn } from "@/lib/utils"
import { LicensePlate } from "@/components/license-plate"
import { NoPlateBadge } from "@/components/no-plate-badge"
import { OwnerDialog } from "@/components/owner-dialog"
import { updateVisit, updateCar, fetchVisit, patchVisit } from "@/lib/api"
import useSWR from "swr"
import Link from "next/link"
import { VisitInvoiceCard } from "@/components/visit-invoice-card"
import { VisitIntakeTab } from "@/components/visit-intake-tab"
import { JalaliDatePicker } from "@/components/jalali-date-picker"
import { formatJalaliDate } from "@/lib/jalali"
import { getApiErrorMessage } from "@/lib/errors"
import { toast } from "sonner"

// ---- وضعیت‌های ویزیت ----
const VISIT_STATUS_STYLE: Record<VisitStatus, string> = {
  queued:    "border-muted bg-muted/40 text-muted-foreground",
  repairing: "border-primary/40 bg-primary/20 text-primary",
  ready:     "border-chart-3/40 bg-chart-3/20 text-chart-3",
  delivered: "border-chart-2/40 bg-chart-2/20 text-chart-2",
  cancelled: "border-destructive/40 bg-destructive/20 text-destructive",
}

const ALL_VISIT_STATUSES: VisitStatus[] = [
  "queued",
  "repairing",
  "ready",
  "delivered",
  "cancelled",
]

// ---- کمک‌ها ----
function carLabelOf(visit: Visit): string {
  const model = visit.car?.model
  if (!model) return "خودروی ناشناس"
  return [model.make, model.model].filter(Boolean).join(" ") || "خودروی ناشناس"
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

const FINISHED_STATUSES: VisitStatus[] = ["delivered", "cancelled"]

// ---- کامپوننت اصلی ----
export function VisitDetailSheet({
  visit,
  open,
  onOpenChange,
  onUpdate,
}: {
  visit: Visit | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onUpdate?: () => void
}) {
  // ── سرویس و محصول اوردرهای لوکال ──
  const [localOrders, setLocalOrders] = useState<ServiceOrder[]>(visit?.service_orders ?? [])
  const [localProductOrders, setLocalProductOrders] = useState<ProductOrder[]>(visit?.product_orders ?? [])
  const [localStatus, setLocalStatus] = useState<VisitStatus>(visit?.status ?? "queued")

  // ── ویرایش اطلاعات ویزیت (وضعیت + توضیحات) ──
  const [editingInfo, setEditingInfo] = useState(false)
  const [editDescription, setEditDescription] = useState(visit?.description ?? "")
  const [editStatus, setEditStatus] = useState<VisitStatus>(visit?.status ?? "queued")
  const [savingInfo, setSavingInfo] = useState(false)

  // ── ویرایش اطلاعات فنی ماشین ──
  const [editingCar, setEditingCar] = useState(false)
  const [ownerOpen, setOwnerOpen] = useState(false)
  const [editCarForm, setEditCarForm] = useState({
    manufacturing_year: "",
    last_mileage: "",
  })
  const [localCar, setLocalCar] = useState(visit?.car ?? null)
  const [savingCar, setSavingCar] = useState(false)

  // ── ویرایش کیلومتر ویزیت ──
  const [editingMileage, setEditingMileage] = useState(false)
  const [editMileageForm, setEditMileageForm] = useState({
    current_mileage: "",
    next_mileage: "",
  })
  const [savingMileage, setSavingMileage] = useState(false)
  const [localCurrentMileage, setLocalCurrentMileage] = useState<number | null>(visit?.current_mileage ?? null)
  const [localNextMileage, setLocalNextMileage] = useState<number | null>(visit?.next_mileage ?? null)

  // sync داده‌ها هر بار که ویزیت از سرور تازه شد (بدون بستن فرم‌های در حال ویرایش)
  useEffect(() => {
    setLocalOrders(visit?.service_orders ?? [])
    setLocalProductOrders(visit?.product_orders ?? [])
    setLocalStatus(visit?.status ?? "queued")
    setLocalCar(visit?.car ?? null)
    setLocalCurrentMileage(visit?.current_mileage ?? null)
    setLocalNextMileage(visit?.next_mileage ?? null)
  }, [visit])

  // با باز شدن ویزیت دیگر (یا بستن شیت) حالت‌های ویرایش ریست می‌شوند
  useEffect(() => {
    setEditDescription(visit?.description ?? "")
    setEditStatus(visit?.status ?? "queued")
    setEditingInfo(false)
    setEditingCar(false)
    setEditingMileage(false)
  }, [visit?.id, open]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── مودال پایان ویزیت ──
  const [finishModalOpen, setFinishModalOpen] = useState(false)

  // نسخه‌ی تازه‌ی ویزیت از سرور (جمع فاکتور، پرداخت‌ها، عکس‌ها) — مستقل از اینکه
  // شیت از کجا باز شده (داشبورد، دیالوگ پذیرش، پرونده‌ی خودرو)
  const { data: liveVisit, mutate: mutateLive } = useSWR(
    open && visit ? ["visit", visit.id] : null,
    () => fetchVisit(visit!.id),
    { fallbackData: visit ?? undefined, revalidateOnFocus: false },
  )
  function refresh() {
    mutateLive()
    onUpdate?.()
  }

  const [editNextDate, setEditNextDate] = useState("")
  useEffect(() => {
    setEditNextDate(visit?.next_service_date ?? "")
  }, [visit?.id, visit?.next_service_date])

  if (!visit) return null
  const v = visit // ویزیتِ قطعاً غیرتهی برای استفاده در توابع async

  const { created_at, description } = visit
  const car = localCar

  const carLabel = car?.model
    ? [car.model.make, car.model.model].filter(Boolean).join(" ") || "خودروی ناشناس"
    : "خودروی ناشناس"

  const ownerName = car?.owner?.profile
    ? [car.owner.profile.first_name, car.owner.profile.last_name].filter(Boolean).join(" ")
    : null

  const servicesTotal = localOrders.reduce((sum, s) => sum + (Number(s.price) || 0), 0)
  const productsTotal = localProductOrders.reduce(
    (sum, p) =>
      sum +
      (Number(p.total_price) ||
        (p.product ? Number(p.product.selling_price) * Number(p.quantity) : 0) ||
        0),
    0,
  )
  const isFinished = FINISHED_STATUSES.includes(localStatus)
  const current = liveVisit ?? visit
  // کمترین «فاصله‌ی سرویس» از سرویس‌های این ویزیت → پیشنهاد کیلومتر بعدی
  const intervals = localOrders
    .map((o) => o.service?.mileage_interval)
    .filter((x): x is number => !!x && x > 0)
  const suggestedInterval = intervals.length ? Math.min(...intervals) : null

  // ── ذخیره اطلاعات ویزیت ──
  async function saveInfo() {
    setSavingInfo(true)
    try {
      const updated = await updateVisit(v.id, {
        description: editDescription || null,
        status: editStatus,
      })
      setLocalStatus(updated.status ?? editStatus)
      setEditDescription(updated.description ?? "")
      if (updated.product_orders) setLocalProductOrders(updated.product_orders)
      setEditingInfo(false)
      toast.success("اطلاعات ویزیت بروز شد")
      refresh()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ذخیره اطلاعات ویزیت"))
    } finally {
      setSavingInfo(false)
    }
  }

  function cancelEditInfo() {
    setEditDescription(description ?? "")
    setEditStatus(localStatus)
    setEditingInfo(false)
  }

  // ── شروع ویرایش ماشین ──
  function startEditCar() {
    setEditCarForm({
      manufacturing_year: car?.manufacturing_year != null ? String(car.manufacturing_year) : "",
      last_mileage: car?.last_mileage != null ? String(car.last_mileage) : "",
    })
    setEditingCar(true)
  }

  // ── ذخیره اطلاعات ماشین ──
  async function saveCar() {
    if (!car?.id) return
    setSavingCar(true)
    try {
      const updated = await updateCar(car.id, {
        manufacturing_year: editCarForm.manufacturing_year
          ? Number(editCarForm.manufacturing_year)
          : undefined,
        last_mileage: editCarForm.last_mileage
          ? Number(editCarForm.last_mileage)
          : undefined,
      })
      setLocalCar((prev) => prev ? { ...prev, ...updated } : prev)
      setEditingCar(false)
      toast.success("اطلاعات خودرو بروز شد")
      refresh()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ذخیره اطلاعات خودرو"))
    } finally {
      setSavingCar(false)
    }
  }

  // ── ذخیره اطلاعات کیلومتر ویزیت ──
  async function saveMileage() {
    const current = editMileageForm.current_mileage ? Number(editMileageForm.current_mileage) : null
    const next = editMileageForm.next_mileage ? Number(editMileageForm.next_mileage) : null
    if (current != null && next != null && next <= current) {
      toast.error("کیلومتر سرویس بعدی باید بیشتر از کیلومتر فعلی باشد")
      return
    }
    setSavingMileage(true)
    try {
      // سرور کارکرد خودرو (last_mileage) را هم — فقط اگر بیشتر باشد — به‌روز می‌کند
      const updated = await updateVisit(v.id, {
        current_mileage: current,
        next_mileage: next,
      })
      if ((editNextDate || null) !== (v.next_service_date || null)) {
        await patchVisit(v.id, { next_service_date: editNextDate || null })
      }
      if (updated.car) setLocalCar(updated.car)
      setEditingMileage(false)
      setLocalCurrentMileage(updated.current_mileage ?? current)
      setLocalNextMileage(updated.next_mileage ?? next)
      toast.success("اطلاعات کیلومتر بروز شد")
      refresh()
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در ذخیره اطلاعات کیلومتر"))
    } finally {
      setSavingMileage(false)
    }
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          dir="rtl"
          className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-xl"
        >
          {/* ---- هدر ---- */}
          <SheetHeader className="space-y-3 border-b border-border bg-card p-6 text-right">

            {/* ردیف عنوان + وضعیت */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <SheetTitle className="truncate text-xl">{carLabel}</SheetTitle>
                <SheetDescription className="mt-1 flex items-center gap-1.5">
                  <Clock className="size-3.5 shrink-0" />
                  {formatDate(created_at)}
                </SheetDescription>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge className={cn("shrink-0", VISIT_STATUS_STYLE[localStatus])}>
                  {VISIT_STATUS_LABEL[localStatus]}
                </Badge>
                {!editingInfo && !editingCar && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8"
                    onClick={() => {
                      setEditStatus(localStatus)
                      setEditingInfo(true)
                    }}
                    aria-label="ویرایش اطلاعات ویزیت"
                  >
                    <Edit2 className="size-4" />
                  </Button>
                )}
              </div>
            </div>

            {/* ── کارت اطلاعات ماشین ── */}
            <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
              {/* هدر کارت ماشین */}
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  مشخصات خودرو
                  {car?.id && (
                    <Link href={`/garage/cars/${car.id}`} className="font-normal normal-case text-primary hover:underline">
                      پرونده‌ی خودرو ←
                    </Link>
                  )}
                </span>
                {!editingCar && !editingInfo && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                    onClick={startEditCar}
                  >
                    <Edit2 className="size-3.5" />
                    ویرایش
                  </Button>
                )}
              </div>

              {/* پلاک */}
              {(() => {
                const plate = carToPlate(car)
                return plate ? (
                  <LicensePlate plate={plate} />
                ) : car ? (
                  <NoPlateBadge />
                ) : (
                  <p className="text-xs text-muted-foreground">پلاک ثبت نشده</p>
                )
              })()}

              {/* سرویس‌کاران کلی ویزیت */}
              {visit.staff && visit.staff.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <UserCircle className="size-3.5 shrink-0" />
                  <span className="font-medium text-foreground">سرویس‌کاران:</span>
                  {visit.staff.map((s, idx) => (
                    <span key={s.id}>
                      {s.first_name} {s.last_name ?? ""}
                      {idx < visit.staff.length - 1 && "، "}
                    </span>
                  ))}
                </div>
              )}
              {!editingCar ? (
                /* ── نمایش فقط‌خواندنی ── */
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                  {car?.model?.make && (
                    <InfoRow label="سازنده" value={car.model.make} />
                  )}
                  {car?.model?.model && (
                    <InfoRow label="مدل" value={car.model.model} />
                  )}
                  {car?.model?.transmission_type && (
                    <InfoRow
                      label="گیربکس"
                      value={TRANSMISSION_TYPE_LABEL[car.model.transmission_type]}
                    />
                  )}
                  {car?.manufacturing_year != null && (
                    <InfoRow label="سال تولید" value={toFa(car.manufacturing_year)} />
                  )}
                  {car?.last_mileage != null && (
                    <InfoRow
                      label="کارکرد"
                      value={`${toFa(car.last_mileage)} کیلومتر`}
                      icon={<Gauge className="size-3.5" />}
                    />
                  )}
                  {ownerName && (
                    <InfoRow
                      label="مالک"
                      value={ownerName}
                      icon={<UserIcon className="size-3.5" />}
                    />
                  )}
                  {car?.owner?.phone && (
                    <InfoRow
                      label="تماس"
                      value={toFa(car.owner.phone)}
                      icon={<Phone className="size-3.5" />}
                    />
                  )}
                  {car?.id && (
                    <div className="col-span-2 flex items-center sm:col-span-3">
                      <Button
                        size="sm"
                        variant={car.owner ? "ghost" : "outline"}
                        className="h-8 gap-1.5 px-2 text-xs"
                        onClick={() => setOwnerOpen(true)}
                      >
                        <UserIcon className="size-3.5" />
                        {car.owner ? "ویرایش مالک (نام / شماره)" : "ثبت مالک و شماره"}
                      </Button>
                      <OwnerDialog
                        carId={car.id}
                        current={car.owner ? { phone: car.owner.phone, first_name: car.owner.profile?.first_name, last_name: car.owner.profile?.last_name } : null}
                        open={ownerOpen}
                        onOpenChange={setOwnerOpen}
                        onDone={refresh}
                      />
                    </div>
                  )}
                </div>
              ) : (
                /* ── فرم ویرایش ماشین ── */
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">
                        سال تولید
                      </label>
                      <Input
                        inputMode="numeric"
                        value={editCarForm.manufacturing_year}
                        onChange={(e) =>
                          setEditCarForm((f) => ({
                            ...f,
                            manufacturing_year: onlyDigits(e.target.value),
                          }))
                        }
                        placeholder="۱۴۰۰"
                        className="h-9 bg-background text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">
                        کارکرد (کیلومتر)
                      </label>
                      <Input
                        inputMode="numeric"
                        value={editCarForm.last_mileage}
                        onChange={(e) =>
                          setEditCarForm((f) => ({
                            ...f,
                            last_mileage: onlyDigits(e.target.value),
                          }))
                        }
                        placeholder="۵۰۰۰۰"
                        className="h-9 bg-background text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingCar(false)}
                      disabled={savingCar}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <X className="size-3.5" />
                      انصراف
                    </Button>
                    <Button
                      size="sm"
                      onClick={saveCar}
                      disabled={savingCar}
                      className="h-8 gap-1.5 text-xs"
                    >
                      {savingCar ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Save className="size-3.5" />
                      )}
                      ذخیره
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* ── کارت کیلومتر ویزیت ── */}
            {!editingCar && (
              <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    کیلومتر ویزیت
                  </span>
                  {!editingInfo && !editingMileage && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setEditMileageForm({
                          current_mileage: localCurrentMileage != null ? String(localCurrentMileage) : "",
                          next_mileage: localNextMileage != null ? String(localNextMileage) : "",
                        })
                        setEditingMileage(true)
                      }}
                    >
                      <Edit2 className="size-3.5" />
                      ویرایش
                    </Button>
                  )}
                </div>
                {!editingMileage ? (
                  <div className="flex flex-wrap gap-3">
                    {localCurrentMileage != null ? (
                      <div className="flex items-center gap-1.5 text-sm">
                        <Gauge className="size-3.5 text-muted-foreground" />
                        <span className="text-muted-foreground">فعلی:</span>
                        <span className="font-medium">{toFa(localCurrentMileage)}</span>
                      </div>
                    ) : (
                      <span className="text-sm text-muted-foreground">ثبت نشده</span>
                    )}
                    {visit.next_service_date && (
                      <div className="flex items-center gap-1.5 text-sm">
                        <Clock className="size-3.5 text-chart-3" />
                        <span className="text-muted-foreground">سرویس بعدی:</span>
                        <span className="font-medium">{formatJalaliDate(visit.next_service_date)}</span>
                      </div>
                    )}
                    {localNextMileage != null && (
                      <div className="flex items-center gap-1.5 text-sm">
                        <Gauge className="size-3.5 text-chart-3" />
                        <span className="text-muted-foreground">بعدی:</span>
                        <span className="font-medium">{toFa(localNextMileage)}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">
                          کیلومتر فعلی
                        </label>
                        <Input
                          inputMode="numeric"
                          value={editMileageForm.current_mileage}
                          onChange={(e) =>
                            setEditMileageForm((f) => ({
                              ...f,
                              current_mileage: onlyDigits(e.target.value),
                            }))
                          }
                          placeholder="۵۲۰۰۰"
                          className="h-9 bg-background text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">
                          کیلومتر بعدی
                        </label>
                        <Input
                          inputMode="numeric"
                          value={editMileageForm.next_mileage}
                          onChange={(e) =>
                            setEditMileageForm((f) => ({
                              ...f,
                              next_mileage: onlyDigits(e.target.value),
                            }))
                          }
                          placeholder="۶۰۰۰۰"
                          className="h-9 bg-background text-sm"
                        />
                        {suggestedInterval && editMileageForm.current_mileage && (
                          <button
                            type="button"
                            className="text-xs text-primary hover:underline"
                            onClick={() =>
                              setEditMileageForm((f) => ({
                                ...f,
                                next_mileage: String(Number(f.current_mileage) + suggestedInterval),
                              }))
                            }
                          >
                            پیشنهاد: +{toFa(suggestedInterval.toLocaleString("en-US"))} کیلومتر
                          </button>
                        )}
                      </div>
                      <div className="col-span-2 space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">
                          تاریخ سرویس بعدی (برای پیامک یادآوری)
                        </label>
                        <JalaliDatePicker value={editNextDate} onChange={setEditNextDate} />
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingMileage(false)}
                        disabled={savingMileage}
                        className="h-8 gap-1.5 text-xs"
                      >
                        <X className="size-3.5" />
                        انصراف
                      </Button>
                      <Button
                        size="sm"
                        onClick={saveMileage}
                        disabled={savingMileage}
                        className="h-8 gap-1.5 text-xs"
                      >
                        {savingMileage ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Save className="size-3.5" />
                        )}
                        ذخیره
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* فرم ویرایش وضعیت و توضیحات ویزیت */}
            {editingInfo && (
              <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">وضعیت ویزیت</label>
                  <Select
                    value={editStatus}
                    onValueChange={(v) => v && setEditStatus(v as VisitStatus)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue>{VISIT_STATUS_LABEL[editStatus]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {ALL_VISIT_STATUSES.map((st) => (
                        <SelectItem key={st} value={st}>
                          {VISIT_STATUS_LABEL[st]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {editStatus === "cancelled" && localStatus !== "cancelled" && localProductOrders.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      با لغو ویزیت، قطعات ثبت‌شده به انبار برمی‌گردند.
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">توضیحات</label>
                  <Textarea
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    rows={3}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={cancelEditInfo}
                    disabled={savingInfo}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <X className="size-3.5" />
                    انصراف
                  </Button>
                  <Button size="sm" onClick={saveInfo} disabled={savingInfo} className="h-8 gap-1.5 text-xs">
                    {savingInfo ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                    ذخیره
                  </Button>
                </div>
              </div>
            )}

            {/* توضیحات read-only */}
            {!editingInfo && (description || editDescription) && (
              <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-3 text-sm">
                <FileText className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <p className="leading-relaxed text-muted-foreground">
                  {editDescription || description}
                </p>
              </div>
            )}

            {/* دکمه پایان ویزیت */}
            {!isFinished && !editingInfo && !editingCar && (
              <Button
                onClick={() => setFinishModalOpen(true)}
                className="w-full gap-2 font-semibold"
                variant="default"
              >
                <CheckCircle2 className="size-4" />
                پایان ویزیت
              </Button>
            )}
          </SheetHeader>

          {/* ---- تب‌ها ---- */}
          <Tabs defaultValue="services" className="flex-1 p-6">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="services" className="gap-1.5">
                <Wrench className="size-4" />
                سرویس‌ها ({toFa(localOrders.length)})
              </TabsTrigger>
              <TabsTrigger value="products" className="gap-1.5">
                <Package className="size-4" />
                قطعات ({toFa(localProductOrders.length)})
              </TabsTrigger>
              <TabsTrigger value="intake" className="gap-1.5">
                <ClipboardList className="size-4" />
                پذیرش
              </TabsTrigger>
            </TabsList>

            <TabsContent value="services" className="mt-4">
              <ServiceOrdersTab
                visitId={visit.id}
                visit={visit}
                serviceOrders={localOrders}
                readOnly={isFinished}
                onProductOrdersChange={(orders) => {
                  setLocalProductOrders(orders)
                  refresh()
                }}
                onUpdate={(updated) => {
                  setLocalOrders(updated)
                  refresh()
                }}
              />
            </TabsContent>

            <TabsContent value="products" className="mt-4">
              <ProductOrdersTab
                visitId={visit.id}
                productOrders={localProductOrders}
                readOnly={isFinished}
                onUpdate={(updated) => {
                  setLocalProductOrders(updated)
                  refresh()
                }}
              />
            </TabsContent>

            <TabsContent value="intake" className="mt-4">
              {current && <VisitIntakeTab visit={current} readOnly={localStatus === "cancelled"} onChanged={refresh} />}
            </TabsContent>
          </Tabs>

          {/* ---- فاکتور، پرداخت و مانده ---- */}
          <div className="border-t border-border bg-card p-6">
            {current && current.total_amount !== undefined ? (
              <VisitInvoiceCard visit={current} readOnly={localStatus === "cancelled"} onChanged={refresh} />
            ) : (
              <div className="flex items-center justify-between">
                <span className="font-semibold">مبلغ کل</span>
                <span className="text-lg font-bold text-primary">{formatToman(servicesTotal + productsTotal)}</span>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* ---- مودال پایان ویزیت ---- */}
      <VisitFinishModal
        open={finishModalOpen}
        onOpenChange={setFinishModalOpen}
        visit={visit}
        serviceOrders={localOrders}
        productOrders={localProductOrders}
        onOrdersChange={(updatedOrders) => {
          setLocalOrders(updatedOrders)
          refresh()
        }}
        onFinished={(updatedOrders, newStatus) => {
          setLocalOrders(updatedOrders)
          setLocalStatus(newStatus)
          refresh()
        }}
      />
    </>
  )
}

// ---- کامپوننت کمکی ----
function InfoRow({
  label,
  value,
  icon,
  className,
}: {
  label: string
  value: string
  icon?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        {icon}
        {label}
      </span>
      <span className="font-medium">{value}</span>
    </div>
  )
}
