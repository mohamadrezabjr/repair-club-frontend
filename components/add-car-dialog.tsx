"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  ScanLine,
  Check,
  ChevronDown,
  Edit2,
  Loader2,
  Plus,
  Search,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { PLATE_LETTERS, type ApiCar, type ApiCarModel, type ApiUser } from "@/lib/types"
import { toFa, VISIT_STATUS_LABEL, TRANSMISSION_TYPE_LABEL, onlyDigits, carModelLabel } from "@/lib/format"
import { getApiErrorMessage } from "@/lib/errors"
import { LicensePlate } from "@/components/license-plate"
import {
  searchCars,
  fetchModels,
  createVisitWithCar,
  checkIsInGarage,
  searchUsersByPhone,
  updateCar,
  updateModel,
  type CreateVisitWithCarPayload,
  type UpdateCarPayload,
  type IsInGarageResponse,
} from "@/lib/api"
import { ServiceOrdersTab } from "@/components/service-orders-tab"
import { ProductOrdersTab } from "@/components/product-orders-tab"
import { VisitDetailSheet } from "@/components/visit-detail-sheet"
import type { ServiceOrder, ProductOrder, Visit } from "@/lib/types"
import { PlateScanner, type ScanResult } from "@/components/plate-scanner"
import { CarAtAGlance } from "@/components/car-at-a-glance"
import { toast } from "sonner"

// ─────────────────── حالت‌های اولیه ───────────────────

const emptyForm = {
  twoDigits: "",
  letter: "ب",
  threeDigits: "",
  region: "",
  year: "",
  mileage: "",
  currentMileage: "",
  nextMileage: "",
  note: "",
}

const emptyModel = {
  make: "",
  model: "",
  transmission_type: "man" as "man" | "auto",
}

const emptyOwner = {
  phone: "",
  first_name: "",
  last_name: "",
  email: "",
}

type Step = "plate" | "info" | "orders"

// ─────────────────── کامپوننت ───────────────────

export function AddCarDialog({
  onSuccessAction,
  openSignal = 0,
}: { onSuccessAction?: () => void; openSignal?: number } = {}) {
  const [open, setOpen] = useState(false)
  // باز شدن از بیرون (دسترسی سریع / دکمه‌ی حالت خالی): با هر افزایش openSignal
  useEffect(() => {
    if (openSignal > 0) setOpen(true)
  }, [openSignal])
  const [step, setStep] = useState<Step>("plate")

  // ── فرم پلاک / اطلاعات ماشین ──
  const [form, setForm] = useState(emptyForm)
  const set = (key: keyof typeof emptyForm, value: string) =>
    setForm((f) => ({ ...f, [key]: value }))

  // ── دوربین ──
  // اسکنر پلاک (یادگیری از اصلاحات داخل خود اسکنر، هنگام تأیید کاربر انجام می‌شود)
  const [scannerOpen, setScannerOpen] = useState(false)

  // ── جستجوی پلاک از بک‌اند ──
  const [searchedCars, setSearchedCars] = useState<ApiCar[]>([])
  const [carsLoading, setCarsLoading] = useState(false)
  const [plateDropOpen, setPlateDropOpen] = useState(false)
  const [selectedCar, setSelectedCar] = useState<ApiCar | null>(null)
  const plateSearchRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ── مدل خودرو ──
  const [allModels, setAllModels] = useState<ApiCarModel[]>([])
  const [modelsLoading, setModelsLoading] = useState(false)
  const [modelSearch, setModelSearch] = useState("")
  const [modelDropOpen, setModelDropOpen] = useState(false)
  const [selectedModel, setSelectedModel] = useState<ApiCarModel | null>(null)
  const [isNewModel, setIsNewModel] = useState(false)
  const [newModelForm, setNewModelForm] = useState(emptyModel)
  const setNm = (key: keyof typeof emptyModel, value: string) =>
    setNewModelForm((f) => ({ ...f, [key]: value }))

  // ── بخش مالک ──
  const [ownerForm, setOwnerForm] = useState(emptyOwner)
  const setOwn = (key: keyof typeof emptyOwner, value: string) =>
    setOwnerForm((f) => ({ ...f, [key]: value }))
  const [selectedOwner, setSelectedOwner] = useState<ApiUser | null>(null)
  const [ownerSearchResults, setOwnerSearchResults] = useState<ApiUser[]>([])
  const [ownerSearchLoading, setOwnerSearchLoading] = useState(false)
  const [ownerDropOpen, setOwnerDropOpen] = useState(false)
  const [showNewOwnerForm, setShowNewOwnerForm] = useState(false)
  const ownerDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ── حالت ویرایش ماشین / مدل موجود ──
  const [editingCar, setEditingCar] = useState(false)
  const [editCarForm, setEditCarForm] = useState({ year: "", mileage: "" })
  const [editingCarLoading, setEditingCarLoading] = useState(false)

  const [editingModel, setEditingModel] = useState(false)
  const [editModelForm, setEditModelForm] = useState({
    make: "",
    model: "",
    transmission_type: "man" as "man" | "auto",
  })
  const [editingModelLoading, setEditingModelLoading] = useState(false)

  // ── توضیحات ویزیت ──
  const [visitDescription, setVisitDescription] = useState("")
  // تکمیل اطلاعات ناقصِ خودروی قبلاً ثبت‌شده (فقط فیلدهای خالی پرسیده می‌شوند)
  const emptyFill = { phone: "", firstName: "", lastName: "", make: "", model: "", year: "" }
  const [fill, setFill] = useState(emptyFill)
  const setF = (k: keyof typeof emptyFill, v: string) => setFill((f) => ({ ...f, [k]: v }))

  // ── وضعیت submit ──
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState("")

  // ── بررسی حضور در گاراژ (is_in_garage) ──
  const [checkingPlate, setCheckingPlate] = useState(false)
  const [inGarageResult, setInGarageResult] = useState<IsInGarageResponse | null>(null)
  const [activeVisitSheetOpen, setActiveVisitSheetOpen] = useState(false)

  // ── مرحله سوم: ویزیت ایجادشده و لیست اوردرها ──
  const [createdVisitId, setCreatedVisitId] = useState<number | null>(null)
  const [visitServiceOrders, setVisitServiceOrders] = useState<ServiceOrder[]>([])
  const [visitProductOrders, setVisitProductOrders] = useState<ProductOrder[]>([])

  // ── جستجوی پلاک با debounce از بک‌اند ──
  useEffect(() => {
    if (plateSearchRef.current) clearTimeout(plateSearchRef.current)

    const hasInput =
      form.twoDigits.trim() ||
      form.letter !== "ب" ||
      form.threeDigits.trim() ||
      form.region.trim()

    if (!hasInput) {
      setSearchedCars([])
      setPlateDropOpen(false)
      return
    }

    plateSearchRef.current = setTimeout(() => {
      setCarsLoading(true)
      searchCars({
        plate_first: form.twoDigits.trim() || undefined,
        plate_letter: form.letter !== "ب" ? form.letter : undefined,
        plate_second: form.threeDigits.trim() || undefined,
        plate_region: form.region.trim() || undefined,
      })
        .then((cars) => {
          setSearchedCars(cars)
          // پلاک کامل و دقیقاً مطابق یک خودروی ثبت‌شده → خودکار انتخاب کن (بدون کلیک اضافه)
          const complete =
            /^\d{2}$/.test(form.twoDigits) && /^\d{3}$/.test(form.threeDigits) && /^\d{2}$/.test(form.region)
          const exact = complete
            ? cars.find(
                (c) =>
                  c.plate_first === Number(form.twoDigits) &&
                  c.plate_letter === form.letter &&
                  c.plate_second === Number(form.threeDigits) &&
                  c.plate_region === Number(form.region),
              )
            : undefined
          if (exact) {
            handleSelectCar(exact)
            toast.info("این خودرو قبلاً ثبت شده؛ اطلاعاتش بارگذاری شد")
            // هم‌زمان بررسی کن الان داخل تعمیرگاه است یا نه
            checkIsInGarage({
              plate_first: exact.plate_first,
              plate_letter: exact.plate_letter,
              plate_second: exact.plate_second,
              plate_region: exact.plate_region,
            })
              .then(setInGarageResult)
              .catch(() => {})
            return
          }
          if (cars.length > 0) setPlateDropOpen(true)
        })
        .catch(() => {})
        .finally(() => setCarsLoading(false))
    }, 400)

    return () => {
      if (plateSearchRef.current) clearTimeout(plateSearchRef.current)
    }
  }, [form.twoDigits, form.letter, form.threeDigits, form.region])

  // ── بارگذاری مدل‌ها هنگام رفتن به مرحله دوم ──
  useEffect(() => {
    if (step !== "info") return
    setModelsLoading(true)
    fetchModels()
      .then(setAllModels)
      .catch(() => {})
      .finally(() => setModelsLoading(false))
  }, [step])

  // ─────────────────── فیلتر پلاک ───────────────────

  const hasAnyPlateInput =
    form.twoDigits.trim().length > 0 ||
    form.letter !== "ب" ||
    form.threeDigits.trim().length > 0 ||
    form.region.trim().length > 0

  // ─────────────────── فیلتر مدل ───────────────────

  const filteredModels =
    modelSearch.length < 1
      ? allModels.slice(0, 8)
      : allModels.filter(
          (m) =>
            (m.make ?? "").includes(modelSearch) ||
            m.model.includes(modelSearch) ||
            String(m.model_year ?? "").includes(modelSearch),
        )

  // ────────────────── جستجوی مالک با debounce ───────────────────

  const handleOwnerPhoneChange = (value: string) => {
    const cleaned = onlyDigits(value)
    setOwn("phone", cleaned)
    setSelectedOwner(null)
    setShowNewOwnerForm(false)

    if (ownerDebounceRef.current) clearTimeout(ownerDebounceRef.current)

    if (cleaned.length >= 3) {
      ownerDebounceRef.current = setTimeout(async () => {
        setOwnerSearchLoading(true)
        setOwnerDropOpen(true)
        try {
          const results = await searchUsersByPhone(cleaned)
          setOwnerSearchResults(results)
        } catch {
          setOwnerSearchResults([])
        } finally {
          setOwnerSearchLoading(false)
        }
      }, 300)
    } else {
      setOwnerSearchResults([])
      setOwnerDropOpen(false)
    }
  }

  const handleSelectOwner = (user: ApiUser) => {
    setSelectedOwner(user)
    setOwnerForm({
      phone: user.phone,
      first_name: user.profile?.first_name ?? "",
      last_name: user.profile?.last_name ?? "",
      email: user.profile?.email ?? "",
    })
    setOwnerDropOpen(false)
    setShowNewOwnerForm(false)
  }

  const handleNewOwner = () => {
    setSelectedOwner(null)
    setShowNewOwnerForm(true)
    setOwnerDropOpen(false)
  }

  // ─────────────────── انتخاب ماشین از dropdown ───────────────────

  const handleSelectCar = useCallback((car: ApiCar) => {
    setSelectedCar(car)
    setFill({ phone: "", firstName: "", lastName: "", make: "", model: "", year: "" })
    setPlateDropOpen(false)
    setEditingCar(false)
    setEditingModel(false)
    setForm({
      twoDigits: String(car.plate_first),
      letter: car.plate_letter,
      threeDigits: String(car.plate_second),
      region: String(car.plate_region),
      year: String(car.manufacturing_year ?? ""),
      mileage: String(car.last_mileage ?? ""),
      currentMileage: "",
      nextMileage: "",
      note: "",
    })
    setSelectedModel(car.model ?? null)
    if (car.model) {
      setModelSearch(
        `${car.model.make ?? ""} ${car.model.model} ${car.model.model_year ?? ""}`.trim(),
      )
    } else {
      setModelSearch("")
    }
    // پر کردن اطلاعات مالک از ماشین موجود
    if (car.owner) {
      setSelectedOwner(car.owner)
      setOwnerForm({
        phone: car.owner.phone,
        first_name: car.owner.profile?.first_name ?? "",
        last_name: car.owner.profile?.last_name ?? "",
        email: car.owner.profile?.email ?? "",
      })
    }
  }, [])

  // ───────────���───── انتخاب مدل از dropdown ───────────────────

  const handleSelectModel = useCallback((model: ApiCarModel) => {
    setSelectedModel(model)
    setIsNewModel(false)
    setModelDropOpen(false)
    setModelSearch(`${model.make ?? ""} ${model.model} ${model.model_year ?? ""}`.trim())
  }, [])

  // ─────────────────── اعمال ویرایش خودرو ───────────────────

  const handleApplyCarEdit = async () => {
    if (!selectedCar) return
    setEditingCarLoading(true)
    try {
      const updated = await updateCar(selectedCar.id, {
        manufacturing_year: editCarForm.year ? Number(editCarForm.year) : undefined,
        last_mileage: editCarForm.mileage ? Number(editCarForm.mileage) : undefined,
      })
      setSelectedCar(updated)
      setForm((f) => ({
        ...f,
        year: String(updated.manufacturing_year ?? ""),
        mileage: String(updated.last_mileage ?? ""),
      }))
      setEditingCar(false)
      toast.success("اطلاعات خودرو بروزرسانی شد")
    } catch {
      toast.error("خطا در بروزرسانی اطلاعات خودرو")
    } finally {
      setEditingCarLoading(false)
    }
  }

  // ─────���──────────── اعمال ویرایش مدل ───────────────────

  const handleApplyModelEdit = async () => {
    if (!selectedModel) return
    setEditingModelLoading(true)
    try {
      const updated = await updateModel(selectedModel.id, {
        make: editModelForm.make || undefined,
        model: editModelForm.model || undefined,
        transmission_type: editModelForm.transmission_type,
      })
      setSelectedModel(updated)
      setModelSearch(`${updated.make ?? ""} ${updated.model} ${updated.model_year ?? ""}`.trim())
      setEditingModel(false)
      toast.success("اطلاعات مدل بروزرسانی شد")
    } catch {
      toast.error("خطا در بروزرسانی مدل")
    } finally {
      setEditingModelLoading(false)
    }
  }

  // ─────────────────── اسکن پلاک ───────────────────

  const onScanResult = ({ plate }: ScanResult) => {
    // پلاک تازه خوانده شد → خودروی انتخاب‌شده‌ی قبلی دیگر معتبر نیست
    setSelectedCar(null)
    setInGarageResult(null)
    setPlateDropOpen(true)
    set("twoDigits", plate.twoDigits)
    set("letter", plate.letter || "ب")
    set("threeDigits", plate.threeDigits)
    set("region", plate.region)
    toast.success("پلاک تأیید و ثبت شد")
  }

  // ─────────────────── ریست ───────────────────

  const reset = () => {
    setForm(emptyForm)
    setSelectedCar(null)
    setSelectedModel(null)
    setIsNewModel(false)
    setModelSearch("")
    setNewModelForm(emptyModel)
    setOwnerForm(emptyOwner)
    setSelectedOwner(null)
    setOwnerSearchResults([])
    setOwnerDropOpen(false)
    setShowNewOwnerForm(false)
    setEditingCar(false)
    setEditingModel(false)
    setVisitDescription("")
    setPlateDropOpen(false)
    setModelDropOpen(false)
    setStep("plate")
    setSubmitError("")
    setCheckingPlate(false)
    setInGarageResult(null)
    setActiveVisitSheetOpen(false)
    setCreatedVisitId(null)
    setVisitServiceOrders([])
    setVisitProductOrders([])
    setScannerOpen(false)
    setFill({ phone: "", firstName: "", lastName: "", make: "", model: "", year: "" })
  }

  // ─────────────────── اعتبارسنجی ───────────────────

  const plateValid =
    /^\d{2}$/.test(form.twoDigits) && /^\d{3}$/.test(form.threeDigits) && /^\d{2}$/.test(form.region)

  // مالک: یا از لیست انتخاب شده، یا شماره‌ی معتبر وارد شده، یا اصلاً شماره‌ای وارد نشده
  const ownerPhoneValid =
    !!selectedOwner || ownerForm.phone === "" || /^09\d{9}$/.test(ownerForm.phone)

  const modelValid =
    selectedModel !== null ||
    (isNewModel && !!newModelForm.model.trim())

  // ─────────────────── ارسال نهایی ───────────────────

  const handleSubmit = async () => {
    setSubmitting(true)
    setSubmitError("")
    try {
      // ساخت آبجکت مالک (انتخاب‌شده یا جدید)
      const ownerPayload = selectedOwner
        ? {
            id: selectedOwner.id,
            phone: selectedOwner.phone,
            profile: selectedOwner.profile ?? {
              first_name: ownerForm.first_name || null,
              last_name: ownerForm.last_name || null,
              email: ownerForm.email || null,
            },
            role: selectedOwner.role,
          }
        : showNewOwnerForm || ownerForm.phone
        ? {
            id: undefined,
            phone: ownerForm.phone,
            profile: {
              first_name: ownerForm.first_name || null,
              last_name: ownerForm.last_name || null,
              email: ownerForm.email || null,
            },
            role: "user" as const,
          }
        : undefined

      // خودروی قبلاً ثبت‌شده: اول اطلاعات ناقصی که کاربر پر کرده ذخیره شود
      if (selectedCar) {
        const patch: UpdateCarPayload = {}
        const o = selectedCar.owner
        const phone = fill.phone || o?.phone || ""
        if ((fill.phone || fill.firstName || fill.lastName) && phone) {
          if (fill.phone && !/^09\d{9}$/.test(fill.phone)) throw new Error("شماره موبایل مالک باید ۱۱ رقم و با ۰۹ شروع شود")
          patch.owner = {
            phone,
            profile: { first_name: fill.firstName || null, last_name: fill.lastName || null },
          }
        }
        if (fill.model.trim()) patch.model = { id: null, make: fill.make.trim() || null, model: fill.model.trim() }
        if (fill.year) patch.manufacturing_year = Number(fill.year)
        if (Object.keys(patch).length) await updateCar(selectedCar.id, patch)
      }

      const payload: CreateVisitWithCarPayload = selectedCar
        ? {
            car: { id: selectedCar.id },
            status: "queued",
            description: visitDescription || null,
            current_mileage: form.currentMileage ? Number(form.currentMileage) : null,
            next_mileage: form.nextMileage ? Number(form.nextMileage) : null,
          }
        : {
            car: {
              owner: ownerPayload as any,
              model: isNewModel || !selectedModel
                ? {
                    id: null,
                    make: newModelForm.make || null,
                    model: newModelForm.model,
                    model_year: null,
                    transmission_type: newModelForm.transmission_type,
                  }
                : { id: selectedModel!.id },
              manufacturing_year: form.year ? Number(form.year) : null,
              in_garage: true,
              last_mileage: form.mileage ? Number(form.mileage) : null,
              plate_first: Number(form.twoDigits),
              plate_letter: form.letter,
              plate_second: Number(form.threeDigits),
              plate_region: Number(form.region),
            } as any,
            status: "queued",
            description: visitDescription || form.note || null,
            current_mileage: form.currentMileage ? Number(form.currentMileage) : null,
            next_mileage: form.nextMileage ? Number(form.nextMileage) : null,
          }

      const createdVisit = await createVisitWithCar(payload)
      toast.success("خودرو با موفقیت به گاراژ اضافه شد")
      setCreatedVisitId(createdVisit.id)
      setVisitServiceOrders(createdVisit.service_orders ?? [])
      setVisitProductOrders(createdVisit.product_orders ?? [])
      setStep("orders")
      onSuccessAction?.()
    } catch (e: unknown) {
      const msg = e instanceof Error && !("isAxiosError" in e) ? e.message : getApiErrorMessage(e)
      setSubmitError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  // ────────────────── رندر ───────────────────

  return (
    <>
    <Dialog
      open={open}
      onOpenChange={(o) => {
        // سفارش‌های مرحله‌ی سوم فقط در state محلی‌اند؛ با بستن دیالوگ داشبورد را تازه کن
        if (!o && step === "orders") onSuccessAction?.()
        setOpen(o)
        if (!o) reset()
      }}
    >
      <DialogTrigger render={<Button size="lg" className="gap-2 font-semibold" />}>
        <Plus className="size-5" />
        ثبت خودروی جدید
      </DialogTrigger>

      <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="text-right">
          <DialogTitle className="text-xl">ثبت خودروی ورودی به گاراژ</DialogTitle>
          <DialogDescription>
            {step === "plate"
              ? "پلاک را با دوربین اسکن یا دستی وارد کنید، سپس از لیست انتخاب کنید یا خودروی جدید ثبت کنید."
              : step === "info"
              ? "اطلاعات خودرو، مدل و مالک را تکمیل کنید."
              : "سرویس‌ها و کالاهای این ویزیت را ثبت کنید یا این مرحله را رد کنید."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-4">

          {/* ══════════════ مرحله ۱: پلاک ═════════════ */}
          {step === "plate" && (
            <>
              {/* اسکن پلاک */}
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="flex w-full items-center gap-3 rounded-xl border border-dashed border-primary/50 bg-primary/5 p-4 text-right transition-colors hover:bg-primary/10"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <ScanLine className="size-6" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">اسکن پلاک با دوربین</span>
                  <span className="block text-xs text-muted-foreground">
                    دوربین را روی پلاک بگیرید؛ خودکار خوانده می‌شود. یا پایین‌تر دستی وارد کنید.
                  </span>
                </span>
              </button>

              {/* ورود دستی پلاک */}
              <div className="flex justify-center">
                <LicensePlate
                  plate={{
                    twoDigits: form.twoDigits,
                    letter: form.letter,
                    threeDigits: form.threeDigits,
                    region: form.region,
                  }}
                  size="lg"
                  editable
                  onPlateChange={(p) => {
                    set("twoDigits", p.twoDigits)
                    set("letter", p.letter)
                    set("threeDigits", p.threeDigits)
                    set("region", p.region)
                    setSelectedCar(null)
                    setInGarageResult(null) // با تغییر پلاک، نتیجه قبلی بی اعتبار می‌شه
                    setPlateDropOpen(true)
                  }}
                />
              </div>

              {/* dropdown جستجوی پلاک */}
              {plateDropOpen && (
                <div className="rounded-xl border border-border bg-card shadow-lg">
                  <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                    <Search className="size-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">
                      {carsLoading
                        ? "در حال جستجو..."
                        : searchedCars.length > 0
                        ? `${searchedCars.length} خودرو یافت شد`
                        : "خودروی مطابق پیدا نشد"}
                    </span>
                    <button
                      onClick={() => setPlateDropOpen(false)}
                      className="mr-auto text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  {carsLoading ? (
                    <div className="flex items-center justify-center py-6">
                      <Loader2 className="size-5 animate-spin text-muted-foreground" />
                    </div>
                  ) : searchedCars.length > 0 ? (
                    <ul className="max-h-52 divide-y divide-border overflow-y-auto">
                      {searchedCars.map((car) => (
                        <li key={car.id}>
                          <button
                            onClick={() => handleSelectCar(car)}
                            className="w-full px-4 py-3 text-right transition-colors hover:bg-accent"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <div className="text-sm font-semibold">
                                  {car.model
                                    ? [car.model.make, car.model.model].filter(Boolean).join(" ")
                                    : "مدل نامشخص"}
                                  {car.model && (
                                    <span className="mr-2 text-xs text-muted-foreground">
                                      {car.model.model_year}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 text-xs text-muted-foreground">
                                  {car.owner
                                    ? `مالک: ${car.owner.phone}`
                                    : "مالک نامشخص"}
                                  {(car.last_mileage ?? 0) > 0 &&
                                    ` · کارکرد: ${toFa(String(car.last_mileage))} کیلومتر`}
                                </div>
                              </div>
                              <div className="shrink-0">
                                <LicensePlate
                                  plate={{
                                    twoDigits: String(car.plate_first),
                                    letter: car.plate_letter,
                                    threeDigits: String(car.plate_second),
                                    region: String(car.plate_region),
                                  }}
                                  size="sm"
                                />
                              </div>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : hasAnyPlateInput ? (
                    <div className="px-4 py-4 text-center text-sm text-muted-foreground">
                      خودرویی با این پلاک در سیستم ثبت نشده — می‌توانید خودروی جدید ثبت کنید.
                    </div>
                  ) : null}
                </div>
              )}

              {/* نمایش ماشین انتخاب‌شده */}
              {/* │ کارت هشدار: ماشین در تعمیرگاه حضور دار │ */}
              {inGarageResult?.in_garage && (() => {
                const v = inGarageResult.active_visit
                return (
                  <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 space-y-3">
                    {/* عنوان هشدار */}
                    <div className="flex items-center gap-2 text-destructive">
                      <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="12" cy="12" r="10"/>
                        <line x1="12" y1="8" x2="12" y2="12"/>
                        <line x1="12" y1="16" x2="12.01" y2="16"/>
                      </svg>
                      <span className="text-sm font-semibold">
                        این ماشین در حال حاضر در تعمیرگاه حضور دارد
                      </span>
                    </div>

                    {/* جزئیات ویزیت فعال — کلیک برای باز کردن sheet */}
                    {v && (
                      <button
                        type="button"
                        onClick={() => setActiveVisitSheetOpen(true)}
                        className="w-full rounded-lg border border-border bg-card p-3 space-y-2 text-sm text-right transition-colors hover:bg-accent"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">ویزیت فعال</span>
                          <span className="rounded-full border px-2 py-0.5 text-xs font-medium
                            bg-primary/10 border-primary/30 text-primary">
                            {VISIT_STATUS_LABEL[v.status as keyof typeof VISIT_STATUS_LABEL] ?? v.status}
                          </span>
                        </div>
                        {v.car?.model && (
                          <div className="flex gap-2">
                            <span className="text-muted-foreground">خودرو:</span>
                            <span className="font-medium">
                              {[v.car.model.make, v.car.model.model].filter(Boolean).join(" ")}
                              {v.car.model.model_year ? ` — ${v.car.model.model_year}` : ""}
                            </span>
                          </div>
                        )}
                        {v.description && (
                          <div className="flex gap-2">
                            <span className="text-muted-foreground shrink-0">مشکل:</span>
                            <span className="text-muted-foreground">{v.description}</span>
                          </div>
                        )}
                        {v.service_orders.length > 0 && (
                          <div className="flex gap-2">
                            <span className="text-muted-foreground">سرویس‌ها:</span>
                            <span>{v.service_orders.length} مورد</span>
                          </div>
                        )}
                        <div className="flex gap-2 text-xs text-muted-foreground pt-1 border-t border-border">
                          <span>ثبت ویزیت:</span>
                          <span dir="ltr">
                            {new Intl.DateTimeFormat("fa-IR", {
                              year: "numeric", month: "long", day: "numeric",
                            }).format(new Date(v.created_at))}
                          </span>
                        </div>
                        <div className="flex items-center justify-end gap-1 pt-1 text-xs text-primary">
                          کلیک برای مشاهده جزئیات ←
                        </div>
                      </button>
                    )}
                  </div>
                )
              })()}

              {selectedCar && !inGarageResult?.in_garage && (
                <CarAtAGlance
                  car={selectedCar}
                  onClear={() => {
                    setSelectedCar(null)
                    setForm(emptyForm)
                    setInGarageResult(null)
                  }}
                />
              )}
            </>
          )}

          {/* ══════════════ مرحله ۲: اطلاعات ══════════════ */}
          {step === "info" && (
            <>
              {selectedCar ? (
                /* ────────── ماشین موجود ────────── */
                <div className="space-y-4">
                  <CarAtAGlance
                    car={selectedCar}
                    currentMileage={form.currentMileage ? Number(form.currentMileage) : null}
                  />

                  {/* ── فقط اطلاعاتِ ناقص پرسیده می‌شود ── */}
                  {(() => {
                    const o = selectedCar.owner
                    const needPhone = !o?.phone
                    const needName = !o?.profile?.first_name && !o?.profile?.last_name
                    const needModel = !selectedCar.model
                    const needYear = !selectedCar.manufacturing_year
                    if (!needPhone && !needName && !needModel && !needYear) return null
                    return (
                      <div className="space-y-3 rounded-xl border border-chart-3/40 bg-chart-3/5 p-4">
                        <p className="text-sm font-semibold">تکمیل اطلاعات ناقص <span className="text-xs font-normal text-muted-foreground">(اختیاری — فقط موارد خالی)</span></p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {needPhone && (
                            <div className="space-y-1.5">
                              <Label>موبایل مالک</Label>
                              <Input dir="ltr" inputMode="tel" value={fill.phone} onChange={(e) => setF("phone", onlyDigits(e.target.value))} placeholder="09xxxxxxxxx" />
                            </div>
                          )}
                          {needName && (
                            <>
                              <div className="space-y-1.5">
                                <Label>نام مالک</Label>
                                <Input value={fill.firstName} onChange={(e) => setF("firstName", e.target.value)} />
                              </div>
                              <div className="space-y-1.5">
                                <Label>نام خانوادگی مالک</Label>
                                <Input value={fill.lastName} onChange={(e) => setF("lastName", e.target.value)} />
                              </div>
                            </>
                          )}
                          {needModel && (
                            <>
                              <div className="space-y-1.5">
                                <Label>سازنده</Label>
                                <Input value={fill.make} onChange={(e) => setF("make", e.target.value)} placeholder="مثلاً ایران خودرو" />
                              </div>
                              <div className="space-y-1.5">
                                <Label>مدل خودرو</Label>
                                <Input value={fill.model} onChange={(e) => setF("model", e.target.value)} placeholder="مثلاً پژو ۲۰۶" />
                              </div>
                            </>
                          )}
                          {needYear && (
                            <div className="space-y-1.5">
                              <Label>سال ساخت</Label>
                              <Input inputMode="numeric" value={fill.year} onChange={(e) => setF("year", onlyDigits(e.target.value))} placeholder="۱۳۹۸" />
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })()}

                  <details className="group rounded-xl border border-border bg-card">
                    <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold">
                      مشخصات کامل و ویرایش
                      <span className="text-xs font-normal text-muted-foreground group-open:hidden">نمایش</span>
                      <span className="hidden text-xs font-normal text-muted-foreground group-open:inline">بستن</span>
                    </summary>
                    <div className="space-y-4 border-t border-border p-3">

                  {/* ── مدل خودرو (موجود) ── */}
                  <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">مدل خودرو</span>
                      {!editingModel ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5 text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setEditModelForm({
                              make: selectedModel?.make ?? "",
                              model: selectedModel?.model ?? "",
                              transmission_type: (selectedModel?.transmission_type as "man" | "auto") ?? "man",
                            })
                            setEditingModel(true)
                          }}
                        >
                          <Edit2 className="size-3.5" /> ویرایش
                        </Button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-muted-foreground"
                            onClick={() => setEditingModel(false)}
                          >
                            انصراف
                          </Button>
                          <Button
                            size="sm"
                            className="gap-1.5"
                            disabled={editingModelLoading}
                            onClick={handleApplyModelEdit}
                          >
                            {editingModelLoading ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Check className="size-3.5" />
                            )}
                            اعمال تغییرات
                          </Button>
                        </div>
                      )}
                    </div>

                    {!editingModel ? (
                      selectedModel ? (
                        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                          <div className="flex gap-2">
                            <span className="text-muted-foreground">سازنده:</span>
                            <span className="font-medium">{selectedModel.make}</span>
                          </div>
                          <div className="flex gap-2">
                            <span className="text-muted-foreground">مدل:</span>
                            <span className="font-medium">{selectedModel.model}</span>
                          </div>
                          <div className="flex gap-2">
                            <span className="text-muted-foreground">سال:</span>
                            <span className="font-medium">{selectedModel.model_year}</span>
                          </div>
                          <div className="flex gap-2">
                            <span className="text-muted-foreground">گیربکس:</span>
                            <span className="font-medium">
                              {selectedModel.transmission_type ? TRANSMISSION_TYPE_LABEL[selectedModel.transmission_type] : "نامشخص"}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">مدل نامشخص</p>
                      )
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label>سازنده <span className="text-xs text-muted-foreground">(اختیاری)</span></Label>
                          <Input
                            value={editModelForm.make}
                            onChange={(e) =>
                              setEditModelForm((f) => ({ ...f, make: e.target.value }))
                            }
                            placeholder="ایران خودرو"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>مدل</Label>
                          <Input
                            value={editModelForm.model}
                            onChange={(e) =>
                              setEditModelForm((f) => ({ ...f, model: e.target.value }))
                            }
                            placeholder="پژو ۴۰۵"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>گیربکس</Label>
                          <Select
                            value={TRANSMISSION_TYPE_LABEL[editModelForm.transmission_type]}
                            onValueChange={(v) =>
                              setEditModelForm((f) => ({
                                ...f,
                                transmission_type: v as "man" | "auto",
                              }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue placeholder={TRANSMISSION_TYPE_LABEL[editModelForm.transmission_type]} />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="man">دنده‌ای</SelectItem>
                              <SelectItem value="auto">اتوماتیک</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ── اطلاعات خودرو (موجود) ── */}
                  <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">اطلاعات خودرو</span>
                      {!editingCar ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5 text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setEditCarForm({
                              year: String(selectedCar.manufacturing_year ?? ""),
                              mileage: String(selectedCar.last_mileage ?? ""),
                            })
                            setEditingCar(true)
                          }}
                        >
                          <Edit2 className="size-3.5" /> ویرایش
                        </Button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-muted-foreground"
                            onClick={() => setEditingCar(false)}
                          >
                            انصراف
                          </Button>
                          <Button
                            size="sm"
                            className="gap-1.5"
                            disabled={editingCarLoading}
                            onClick={handleApplyCarEdit}
                          >
                            {editingCarLoading ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Check className="size-3.5" />
                            )}
                            اعمال تغییرات
                          </Button>
                        </div>
                      )}
                    </div>

                    {!editingCar ? (
                      <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                        <div className="flex gap-2">
                          <span className="text-muted-foreground">کارکرد:</span>
                          <span className="font-medium">
                            {toFa(String(selectedCar.last_mileage ?? "—"))} کیلومتر
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <span className="text-muted-foreground">سال ساخت:</span>
                          <span className="font-medium">
                            {toFa(String(selectedCar.manufacturing_year ?? "—"))}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label>سال ساخت</Label>
                          <Input
                            inputMode="numeric"
                            value={editCarForm.year}
                            onChange={(e) =>
                              setEditCarForm((f) => ({
                                ...f,
                                year: onlyDigits(e.target.value),
                              }))
                            }
                            placeholder="۱۴۰۰"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>کارکرد (کیلومتر)</Label>
                          <Input
                            inputMode="numeric"
                            value={editCarForm.mileage}
                            onChange={(e) =>
                              setEditCarForm((f) => ({
                                ...f,
                                mileage: onlyDigits(e.target.value),
                              }))
                            }
                            placeholder="۱۲۰۰۰۰"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ── بخش مالک (موجود) ── */}
                  <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <span className="text-sm font-semibold">مالک خودرو</span>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                      {(selectedCar.owner?.profile?.first_name || selectedCar.owner?.profile?.last_name) && (
                        <div className="flex gap-2 col-span-2">
                          <span className="text-muted-foreground">نام:</span>
                          <span className="font-medium">
                            {selectedCar.owner?.profile?.first_name}{" "}
                            {selectedCar.owner?.profile?.last_name}
                          </span>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <span className="text-muted-foreground">تلفن:</span>
                        <span className="font-medium">
                          {toFa(selectedCar.owner?.phone ?? "—")}
                        </span>
                      </div>
                      {selectedCar.owner?.profile?.email && (
                        <div className="flex gap-2">
                          <span className="text-muted-foreground">ایمیل:</span>
                          <span className="font-medium">
                            {selectedCar.owner.profile.email}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                    </div>
                  </details>

                  {/* ── کیلومتر ویزیت ── */}
                  <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <span className="text-sm font-semibold">کیلومتر ویزیت</span>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>کیلومتر فعلی</Label>
                        <Input
                          inputMode="numeric"
                          value={form.currentMileage}
                          onChange={(e) => set("currentMileage", onlyDigits(e.target.value))}
                          placeholder={selectedCar.last_mileage ? `بیشتر از ${toFa(selectedCar.last_mileage)}` : "مثلاً ۵۲۰۰۰"}
                          autoFocus
                        />
                        {form.currentMileage && selectedCar.last_mileage != null && Number(form.currentMileage) < selectedCar.last_mileage && (
                          <p className="text-xs text-destructive">
                            از کارکرد قبلی ({toFa(selectedCar.last_mileage)}) کمتر است؛ بررسی کنید.
                          </p>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <Label>کیلومتر بعدی (سرویس بعدی)</Label>
                        <Input
                          inputMode="numeric"
                          value={form.nextMileage}
                          onChange={(e) => set("nextMileage", onlyDigits(e.target.value))}
                          placeholder="مثلاً ۶۰۰۰۰"
                        />
                      </div>
                    </div>
                  </div>

                  {/* ── توضیحات ویزیت ── */}
                  <div className="space-y-1.5">
                    <Label>مشکل اعلام‌شده / توضیحات ویزیت</Label>
                    <Input
                      value={visitDescription}
                      onChange={(e) => setVisitDescription(e.target.value)}
                      placeholder="مثلاً صدای غیرعادی از موتور"
                    />
                  </div>
                </div>
              ) : (
                /* ────────── ماشین جدید ────────── */
                <div className="space-y-5">

                  {/* ── بخش مالک (جداگانه و برجسته) ── */}
                  <div className="rounded-xl border-2 border-border bg-card p-4 space-y-3">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="flex size-7 items-center justify-center rounded-full bg-primary/10">
                        {selectedOwner ? (
                          <UserCheck className="size-4 text-primary" />
                        ) : (
                          <UserPlus className="size-4 text-muted-foreground" />
                        )}
                      </div>
                      <span className="text-sm font-semibold">مشخصات مالک</span>
                    </div>

                    {/* نمایش مالک انتخاب‌شده */}
                    {selectedOwner && !showNewOwnerForm ? (
                      <div className="flex items-center justify-between rounded-lg border border-primary/40 bg-primary/10 px-3 py-2.5 text-sm">
                        <div>
                          <div className="font-medium">
                            {selectedOwner.profile?.first_name}{" "}
                            {selectedOwner.profile?.last_name}
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {toFa(selectedOwner.phone)}
                            {selectedOwner.profile?.email && ` · ${selectedOwner.profile.email}`}
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            setSelectedOwner(null)
                            setOwnerForm(emptyOwner)
                          }}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* فیلد جستجو با شماره تلفن */}
                        <div className="relative space-y-1.5">
                          <Label>شماره تلفن مالک</Label>
                          <div className="relative">
                            <Input
                              inputMode="numeric"
                              value={ownerForm.phone}
                              onChange={(e) => handleOwnerPhoneChange(e.target.value)}
                              placeholder="۰۹۱۲..."
                              className="pl-8"
                            />
                            {ownerSearchLoading ? (
                              <Loader2 className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
                            ) : (
                              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                            )}
                          </div>

                          {/* dropdown نتایج جستجوی مالک */}
                          {ownerDropOpen && (
                            <div className="absolute z-20 w-full rounded-xl border border-border bg-card shadow-lg">
                              <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                                <Search className="size-4 text-muted-foreground" />
                                <span className="text-sm text-muted-foreground">
                                  {ownerSearchLoading
                                    ? "در حال جستجو..."
                                    : ownerSearchResults.length > 0
                                    ? `${ownerSearchResults.length} کاربر یافت شد`
                                    : "کاربری یافت نشد"}
                                </span>
                                <button
                                  onClick={() => setOwnerDropOpen(false)}
                                  className="mr-auto text-muted-foreground hover:text-foreground"
                                >
                                  <X className="size-4" />
                                </button>
                              </div>
                              {ownerSearchLoading ? (
                                <div className="flex items-center justify-center py-5">
                                  <Loader2 className="size-5 animate-spin text-muted-foreground" />
                                </div>
                              ) : (
                                <ul className="max-h-44 divide-y divide-border overflow-y-auto">
                                  {ownerSearchResults.map((user) => (
                                    <li key={user.id}>
                                      <button
                                        onClick={() => handleSelectOwner(user)}
                                        className="w-full px-4 py-2.5 text-right text-sm transition-colors hover:bg-accent"
                                      >
                                        <div className="font-medium">
                                          {user.profile?.first_name} {user.profile?.last_name}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                          {toFa(user.phone)}
                                          {user.profile?.email && ` · ${user.profile.email}`}
                                        </div>
                                      </button>
                                    </li>
                                  ))}
                                  <li>
                                    <button
                                      onClick={handleNewOwner}
                                      className="flex w-full items-center gap-2 px-4 py-2.5 text-right text-sm text-primary hover:bg-accent"
                                    >
                                      <UserPlus className="size-4" />
                                      ثبت مالک جدید با این شماره
                                    </button>
                                  </li>
                                </ul>
                              )}
                            </div>
                          )}
                        </div>

                        {/* فرم مالک جدید */}
                        {(showNewOwnerForm || (ownerForm.phone.length >= 3 && ownerSearchResults.length === 0 && !ownerSearchLoading && !ownerDropOpen)) && (
                          <div className="grid grid-cols-2 gap-3 pt-1">
                            <div className="space-y-1.5">
                              <Label>نام</Label>
                              <Input
                                value={ownerForm.first_name}
                                onChange={(e) => setOwn("first_name", e.target.value)}
                                placeholder="علی"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label>نام خانوادگی</Label>
                              <Input
                                value={ownerForm.last_name}
                                onChange={(e) => setOwn("last_name", e.target.value)}
                                placeholder="محمدی"
                              />
                            </div>
                            <div className="space-y-1.5 col-span-2">
                              <Label>ایمیل</Label>
                              <Input
                                type="email"
                                value={ownerForm.email}
                                onChange={(e) => setOwn("email", e.target.value)}
                                placeholder="ali@gmail.com"
                              />
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <Separator />

                  {/* ── اطلاعات فنی خودرو ── */}
                  <div className="space-y-4">
                    <p className="text-sm font-semibold">اطلاعات فنی خودرو</p>

                    {/* جستجوی مدل */}
                    <div className="space-y-1.5">
                      <Label>مدل خودرو *</Label>
                      <div className="relative">
                        <Input
                          value={modelSearch}
                          onChange={(e) => {
                            setModelSearch(e.target.value)
                            setSelectedModel(null)
                            setIsNewModel(false)
                            setModelDropOpen(true)
                          }}
                          onFocus={() => setModelDropOpen(true)}
                          placeholder="جستجو: ایران خودرو، پژو ۴۰۵، ۱۳۹۵..."
                          className="pl-8"
                        />
                        <ChevronDown className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      </div>

                      {modelDropOpen && (
                        <div className="rounded-xl border border-border bg-card shadow-lg">
                          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                            <Search className="size-4 text-muted-foreground" />
                            <span className="text-sm text-muted-foreground">
                              {modelsLoading
                                ? "در حال بارگذاری..."
                                : `${filteredModels.length} مدل`}
                            </span>
                            <button
                              onClick={() => setModelDropOpen(false)}
                              className="mr-auto text-muted-foreground hover:text-foreground"
                            >
                              <X className="size-4" />
                            </button>
                          </div>
                          {modelsLoading ? (
                            <div className="flex items-center justify-center py-6">
                              <Loader2 className="size-5 animate-spin text-muted-foreground" />
                            </div>
                          ) : (
                            <ul className="max-h-44 divide-y divide-border overflow-y-auto">
                              {filteredModels.map((m) => (
                                <li key={m.id}>
                                  <button
                                    onClick={() => handleSelectModel(m)}
                                    className="w-full px-4 py-2.5 text-right text-sm transition-colors hover:bg-accent"
                                  >
                                    <span className="font-medium">
                                      {m.make} {m.model}
                                    </span>
                                    <span className="mr-2 text-xs text-muted-foreground">
                                      {m.model_year} ·{" "}
                                      {m.transmission_type ? TRANSMISSION_TYPE_LABEL[m.transmission_type] : "نامشخص"}
                                    </span>
                                  </button>
                                </li>
                              ))}
                              <li>
                                <button
                                  onClick={() => {
                                    setIsNewModel(true)
                                    setSelectedModel(null)
                                    setModelDropOpen(false)
                                    // متن جستجو شده را به‌عنوان نام مدل جدید پیش‌فرض بگذار
                                    setNewModelForm((f) => ({ ...f, model: f.model || modelSearch.trim() }))
                                  }}
                                  className="flex w-full items-center gap-2 px-4 py-2.5 text-right text-sm text-primary hover:bg-accent"
                                >
                                  <Plus className="size-4" />
                                  ثبت مدل جدید: &laquo;{modelSearch || "..."}&raquo;
                                </button>
                              </li>
                            </ul>
                          )}
                        </div>
                      )}

                      {selectedModel && !isNewModel && (
                        <div className="flex items-center justify-between rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm">
                          <span>
                            {selectedModel.make} {selectedModel.model} —{" "}
                            {selectedModel.model_year}
                          </span>
                          <button
                            onClick={() => {
                              setSelectedModel(null)
                              setModelSearch("")
                            }}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* فرم مدل جدید */}
                    {isNewModel && (
                      <div className="rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4 space-y-3">
                        <p className="text-sm font-semibold text-primary">مشخصات مدل جدید</p>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label>سازنده <span className="text-xs text-muted-foreground">(اختیاری)</span></Label>
                            <Input
                              value={newModelForm.make}
                              onChange={(e) => setNm("make", e.target.value)}
                              placeholder="ایران خودرو"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label>مدل *</Label>
                            <Input
                              value={newModelForm.model}
                              onChange={(e) => setNm("model", e.target.value)}
                              placeholder="پژو ۴۰۵"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label>گیربکس</Label>
                            <Select
                              value={TRANSMISSION_TYPE_LABEL[newModelForm.transmission_type]}
                              onValueChange={(v) => setNm("transmission_type", v ?? "man")}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder={TRANSMISSION_TYPE_LABEL[newModelForm.transmission_type]} />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="man">دنده‌ای</SelectItem>
                                <SelectItem value="auto">اتوماتیک</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* سایر اطلاعات فنی */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>سال ساخت</Label>
                        <Input
                          inputMode="numeric"
                          value={form.year}
                          onChange={(e) => set("year", onlyDigits(e.target.value))}
                          placeholder="۱۴۰۰"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>کارکرد فعلی (کیلومتر)</Label>
                        <Input
                          inputMode="numeric"
                          value={form.mileage}
                          onChange={(e) => set("mileage", onlyDigits(e.target.value))}
                          placeholder="۵۰۰۰۰"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>کیلومتر فعلی ویزیت</Label>
                        <Input
                          inputMode="numeric"
                          value={form.currentMileage}
                          onChange={(e) => set("currentMileage", onlyDigits(e.target.value))}
                          placeholder="مثلاً ۵۲۰۰۰"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>کیلومتر بعدی (سرویس بعدی)</Label>
                        <Input
                          inputMode="numeric"
                          value={form.nextMileage}
                          onChange={(e) => set("nextMileage", onlyDigits(e.target.value))}
                          placeholder="مثلاً ۶۰۰۰۰"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label>مشکل اعلام‌شده / توضیحات ویزیت</Label>
                      <Input
                        value={form.note}
                        onChange={(e) => set("note", e.target.value)}
                        placeholder="مثلاً صدای غیرعادی از موتور"
                      />
                    </div>
                  </div>
                </div>
              )}

              {submitError && (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {submitError}
                </p>
              )}
            </>
          )}

          {/* ══════════════ مرحله ۳: سرویس‌ها و کالاها ══════════════ */}
          {step === "orders" && createdVisitId !== null && (
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold shrink-0">
                    1
                  </div>
                  <p className="text-sm font-semibold">سرویس‌ها</p>
                </div>
                <ServiceOrdersTab
                  visitId={createdVisitId}
                  serviceOrders={visitServiceOrders}
                  onUpdate={setVisitServiceOrders}
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold shrink-0">
                    2
                  </div>
                  <p className="text-sm font-semibold">قطعات و کالاها</p>
                </div>
                <ProductOrdersTab
                  visitId={createdVisitId}
                  productOrders={visitProductOrders}
                  onUpdate={setVisitProductOrders}
                />
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          {step === "orders" ? (
            /* مرحله ۳: فقط دکمه اتمام */
            <Button
              onClick={() => {
                reset()
                setOpen(false)
                onSuccessAction?.()
              }}
              className="gap-2 font-semibold"
            >
              <Check className="size-4" /> اتمام و بستن
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  if (step === "plate") setOpen(false)
                  else setStep("plate")
                }}
              >
                {step === "plate" ? "انصراف" : "مرحله قبل"}
              </Button>

              {step === "plate" && (
                <Button
                  onClick={async () => {
                    // پاک کردن نتیجه قبلی در صورت فشار مجدد
                    setInGarageResult(null)

                    // ارسال ریکوئست بررسی حضور
                    setCheckingPlate(true)
                    try {
                      const result = await checkIsInGarage({
                        plate_first:  Number(form.twoDigits),
                        plate_letter: form.letter,
                        plate_second: Number(form.threeDigits),
                        plate_region: Number(form.region),
                      })
                      setInGarageResult(result)

                      if (result.in_garage) {
                        // ماشین در گاراژ است — در همین صفحه بمان و کارت نمایش ده
                        return
                      }

                      // ماشین در گاراژ نیست — exact match روی نتایج جستجو
                      if (!selectedCar) {
                        const matched = searchedCars.find(
                          (c) =>
                            String(c.plate_first)  === form.twoDigits.trim() &&
                            c.plate_letter         === form.letter &&
                            String(c.plate_second) === form.threeDigits.trim() &&
                            String(c.plate_region) === form.region.trim(),
                        )
                        if (matched) handleSelectCar(matched)
                      }
                      setStep("info")
                    } catch {
                      // اگه ایندپوینت خطا داد، بدون بررسی به مرحله بعد برو
                      if (!selectedCar) {
                        const matched = searchedCars.find(
                          (c) =>
                            String(c.plate_first)  === form.twoDigits.trim() &&
                            c.plate_letter         === form.letter &&
                            String(c.plate_second) === form.threeDigits.trim() &&
                            String(c.plate_region) === form.region.trim(),
                        )
                        if (matched) handleSelectCar(matched)
                      }
                      setStep("info")
                    } finally {
                      setCheckingPlate(false)
                    }
                  }}
                  disabled={!plateValid || checkingPlate}
                  className="gap-2 font-semibold"
                >
                  {checkingPlate ? (
                    <><Loader2 className="size-4 animate-spin" /> در حال بررسی...</>
                  ) : (
                    "ادامه"
                  )}
                </Button>
              )}

              {step === "info" && selectedCar && (
                <Button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="gap-2 font-semibold"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> در حال ذخیره...
                    </>
                  ) : (
                    <>
                      <Check className="size-4" /> ثبت ورود به گاراژ
                    </>
                  )}
                </Button>
              )}

              {step === "info" && !selectedCar && (
                <Button
                  onClick={handleSubmit}
                  disabled={submitting || !modelValid || !ownerPhoneValid}
                  className="gap-2 font-semibold"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> در حال ذخیره...
                    </>
                  ) : (
                    <>
                      <Plus className="size-4" /> ثبت خودروی جدید
                    </>
                  )}
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <PlateScanner open={scannerOpen} onOpenChange={setScannerOpen} onResult={onScanResult} />

    {/* Sheet جزئیات ویزیت فعال — خارج از Dialog تا z-index و focus-trap درست کار کند */}
    <VisitDetailSheet
      visit={inGarageResult?.active_visit as Visit | null ?? null}
      open={activeVisitSheetOpen}
      onOpenChange={setActiveVisitSheetOpen}
      onUpdate={() => {
        onSuccessAction?.()
        setInGarageResult(null)
      }}
    />
    </>
  )
}
