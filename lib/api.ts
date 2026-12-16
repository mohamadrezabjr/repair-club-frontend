import type { ApiCar, ApiCarModel, ApiUser, ApiVisit, Product, ProductOrder, ProductType, Service, ServiceCategory, ServiceOrder, ServiceOrderStatus, Visit } from "@/lib/types"
import { http } from "@/lib/http"

// ─── Is In Garage ──────────────────────────────────────────────────────────

export interface IsInGaragePayload {
  plate_first: number
  plate_letter: string
  plate_second: number
  plate_region: number
}

export interface IsInGarageResponse {
  in_garage: boolean
  plate_first: number
  plate_letter: string
  plate_second: number
  plate_region: number
  active_visit: ApiVisit | null
}

/**
 * بررسی حضور ماشین در تعمیرگاه بر اساس پلاک
 * POST garage/cars/is_in_garage
 */
export async function checkIsInGarage(
  payload: IsInGaragePayload,
): Promise<IsInGarageResponse> {
  const { data } = await http.post<IsInGarageResponse>(
    "garage/cars/is_in_garage/",
    payload,
  )
  return data
}

// ─── Cars ────────────────────────────────────────────────────────────────────

export async function fetchCars(): Promise<ApiCar[]> {
  try {
    const { data } = await http.get<ApiCar[]>("garage/cars/")
    return data
  } catch {
    return []
  }
}

export interface SearchCarsParams {
  plate_first?: string
  plate_letter?: string
  plate_second?: string
  plate_region?: string
}

export async function searchCars(params: SearchCarsParams): Promise<ApiCar[]> {
  try {
    const query = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== "")
    )
    const { data } = await http.get<ApiCar[]>("garage/cars/search/", { params: query })
    return data
  } catch {
    return []
  }
}

export async function fetchModels(): Promise<ApiCarModel[]> {
  try {
    const { data } = await http.get<ApiCarModel[]>("garage/models/")
    return data
  } catch {
    return []
  }
}

export interface CreateCarPayload {
  owner?: string
  model: number
  manufacturing_year?: number
  last_mileage?: number
  plate_first: number
  plate_letter: string
  plate_second: number
  plate_region: number
}

export async function createCar(body: CreateCarPayload): Promise<ApiCar> {
  const { data } = await http.post<ApiCar>("garage/cars/", body)
  return data
}

export interface UpdateCarPayload {
  manufacturing_year?: number
  last_mileage?: number
  /** مدل موجود ({id}) یا مدل جدید ({id: null, make, model}) */
  model?: { id: number } | { id: null; make?: string | null; model: string }
  /** مالک با شماره؛ اگر مشتری قبلاً ثبت شده باشد فقط فیلدهای خالیِ پروفایلش تکمیل می‌شود */
  owner?: { phone: string; profile?: { first_name?: string | null; last_name?: string | null } }
}

export async function updateCar(id: number, body: UpdateCarPayload): Promise<ApiCar> {
  const { data } = await http.patch<ApiCar>(`garage/cars/${id}`, body)
  return data
}

export async function createModel(body: Omit<ApiCarModel, "id">): Promise<ApiCarModel> {
  const { data } = await http.post<ApiCarModel>("garage/models/", body)
  return data
}

export async function updateModel(id: number, body: Partial<Omit<ApiCarModel, "id">>): Promise<ApiCarModel> {
  const { data } = await http.patch<ApiCarModel>(`garage/models/${id}`, body)
  return data
}

// جستجوی یوزر با شماره — اگه پیدا نشد null برمی‌گردونه
export async function fetchUserByPhone(phone: string): Promise<ApiUser | null> {
  try {
    const { data } = await http.get<ApiUser | ApiUser[]>(`service/users`, {
      params: { phone },
    })
    if (Array.isArray(data)) return data.length > 0 ? data[0] : null
    return data ?? null
  } catch {
    return null
  }
}

// جستجوی یوزران با بخشی از شماره تلفن (برای اتوکامپلیت)
export async function searchUsersByPhone(phone: string): Promise<ApiUser[]> {
  try {
    const { data } = await http.get<ApiUser[]>(`auth/users/search-by-phone/${phone}/`)
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}

export interface CreateUserPayload {
  phone: string
  first_name?: string
  last_name?: string
  email?: string
}

export async function createUser(body: CreateUserPayload): Promise<ApiUser> {
  const { data } = await http.post<ApiUser>("service/users", body)
  return data
}

// ─── Visits ─────────────────────────────────────────────────────────

/**
 * پیلود مدل در بادی ویزیت:
 * - اگر مدل موجود: { "id": 1 }
 * - اگر مدل جدید: { "id": null, "make": "...", "model": "...", ... }
 */
export type VisitCarModelPayload =
  | { id: number }
  | {
      id: null
      make: string
      model: string
      model_year: number | null
      transmission_type: "man" | "auto"
    }

/**
 * بادی برای ساخت ویزیت با ماشین (موجود یا جدید)
 * POST /garage/visits/
 */
export interface CreateVisitWithCarPayload {
  car: {
    id?: number | null              // اگر ماشین موجود باشد
    owner?: string | null           // UUID مالک (اختیاری - برای ماشین جدید)
    model: VisitCarModelPayload     // مدل موجود یا جدید
    manufacturing_year?: number | null
    in_garage?: boolean             // پیش‌فرض: true
    last_mileage?: number | null
    plate_first: number
    plate_letter: string
    plate_second: number
    plate_region: number
  }
  status?: "queued" | "repairing" | "ready" | "delivered" | "cancelled"
  description?: string | null
  current_mileage?: number | null
  next_mileage?: number | null
}

/**
 * ساخت ویزیت جدید با ماشین (موجود یا جدید)
 * POST /garage/visits/
 * - برای ماشین موجود: car.id تع��ین می‌شه و model.id و ... باقی فیلدها اختیاری
 * - برای ماشین جدید: car.id را اختیاری بگذار یا حذف کن، model با اطلاعات کامل و id: null
 */
export async function createVisitWithCar(
  payload: CreateVisitWithCarPayload,
): Promise<ApiVisit> {
  const { data } = await http.post<ApiVisit>("garage/visits/", payload)
  return data
}

/**
 * ساخت ویزیت ساده با carId موجود
 * @deprecated از createVisitWithCar استفاده کنید
 */
export async function createVisit(carId: number, description: string): Promise<unknown> {
  const { data } = await http.post<unknown>("garage/visits/", {
    car: carId,
    description,
  })
  return data
}

/** دریافت تمام ویزیت‌ها از API */
export async function fetchVisits(): Promise<ApiVisit[]> {
  try {
    const { data } = await http.get<ApiVisit[]>("garage/visits/")
    return data
  } catch {
    return []
  }
}

/** دریافت لیست سرویس‌های پایه */
export async function fetchServices(): Promise<Service[]> {
  try {
    const { data } = await http.get<Service[]>("garage/services/")
    return data
  } catch {
    return []
  }
}

/** {id} = دسته‌ی موجود، {id:null,name} = دسته‌ی هم‌نام یا جدید، null = بدون دسته */
export type CategoryRef = { id: number } | { id: null; name: string } | null

export interface ServiceCatalogPayload {
  title: string
  base_price?: number | null
  mileage_interval?: number | null
  description?: string | null
  category?: CategoryRef
}

export async function createService(body: ServiceCatalogPayload): Promise<Service> {
  return (await http.post<Service>("garage/services/", { id: null, ...body })).data
}

export async function updateService(id: number, body: Partial<ServiceCatalogPayload>): Promise<Service> {
  return (await http.patch<Service>(`garage/services/${id}`, body)).data
}

export async function deleteService(id: number): Promise<void> {
  await http.delete(`garage/services/${id}`)
}

// ─── دسته‌بندی سرویس‌ها و کالاها ─────────────────────────────────────────────

export async function fetchServiceCategories(): Promise<ServiceCategory[]> {
  return (await http.get<ServiceCategory[]>("garage/service-categories/")).data
}

export async function createServiceCategory(name: string): Promise<ServiceCategory> {
  return (await http.post<ServiceCategory>("garage/service-categories/", { name })).data
}

/** تغییر نام؛ اگر نام دسته‌ی دیگری باشد دو دسته ادغام می‌شوند (merged: true) */
export async function renameServiceCategory(id: number, name: string): Promise<ServiceCategory & { merged: boolean }> {
  return (await http.patch<ServiceCategory & { merged: boolean }>(`garage/service-categories/${id}/`, { name })).data
}

export async function deleteServiceCategory(id: number): Promise<void> {
  await http.delete(`garage/service-categories/${id}/`)
}

export async function createProductType(name: string): Promise<ProductType> {
  return (await http.post<ProductType>("inventory/product_types/", { name })).data
}

/** تغییر نام دسته‌ی کالا؛ نام دسته‌ی دیگر = ادغام */
export async function renameProductType(id: number, name: string): Promise<ProductType & { merged: boolean }> {
  return (await http.patch<ProductType & { merged: boolean }>(`inventory/product_types/${id}/`, { name })).data
}

export async function deleteProductType(id: number): Promise<void> {
  await http.delete(`inventory/product_types/${id}/`)
}

// ─── Service Orders ──────────────────────────────────────────────────────────

/** پیلود سرویس داخل یک service_order */
export type ServicePayload =
  | { id: number }                                              // سرویس موجود
  | {                                                           // سرویس جدید
      id: null
      title: string
      description?: string | null
      base_price?: number | null
      mileage_interval?: number | null
      car_model?: number | null
      products_needed?: number[]
      /** دسته؛ با نام (دسته‌ی هم‌نام یا جدید) */
      category?: { id: null; name: string } | null
    }

export interface ServiceOrderPayload {
  id: number | null
  service: ServicePayload
  title?: string | null
  extra_description?: string | null
  price: number
  status: ServiceOrderStatus
  staff?: number[]
}

/**
 * تغییر وضعیت یک سرویس‌اوردر
 * PATCH garage/visits/<visit_id>/service_orders/<order_id>/
 */
export async function updateServiceOrderStatus(
  visitId: number,
  orderId: number,
  status: ServiceOrderStatus,
): Promise<ServiceOrder> {
  const { data } = await http.patch<ServiceOrder>(
    `garage/service_orders/${orderId}/`,
    { status },
  )
  return data
}

/**
 * ویرایش یک سرویس‌اوردر
 * PATCH garage/service_orders/<order_id>/
 */
export async function updateServiceOrder(
  orderId: number,
  body: Partial<{ title: string | null; price: number; status: ServiceOrderStatus; extra_description: string | null }>,
): Promise<ServiceOrder> {
  const { data } = await http.patch<ServiceOrder>(`garage/service_orders/${orderId}/`, body)
  return data
}

/**
 * ویرایش یک product_order
 * PATCH inventory/product_orders/<order_id>/
 */
export async function updateProductOrder(
  orderId: number,
  body: Partial<{ quantity: number }>,
): Promise<ProductOrder> {
  const { data } = await http.patch<ProductOrder>(`inventory/product_orders/${orderId}/`, body)
  return data
}

/**
 * آپدیت ویزیت (وضعیت، توضیحات، سرویس‌کاران، کیلومتر)
 * PATCH garage/visits/<visit_id>/
 */
export async function updateVisit(
  visitId: number,
  body: Partial<{ status: string; description: string | null; staff: number[]; current_mileage: number | null; next_mileage: number | null }>,
): Promise<ApiVisit> {
  const { data } = await http.patch<ApiVisit>(`garage/visits/${visitId}/`, body)
  return data
}

/**
 * حذف یک سرویس‌اوردر
 * DELETE garage/visits/<visit_id>/service_orders/<order_id>/
 */
export async function deleteServiceOrder(
  visitId: number,
  orderId: number,
): Promise<void> {
  await http.delete(`garage/service_orders/${orderId}/`)
}

// ─── Products & Product Types ────────────────────────────────────────────────

/** دریافت لیست انواع کالا */
export async function fetchProductTypes(): Promise<ProductType[]> {
  try {
    const { data } = await http.get<ProductType[]>("inventory/product_types/")
    return data
  } catch {
    return []
  }
}

export async function searchProductTypes(name: string): Promise<ProductType[]> {
  try {
    const { data } = await http.get<ProductType[]>("inventory/product_types/", {
      params: name.trim() ? { name: name.trim() } : undefined,
    })
    return data
  } catch {
    return []
  }
}

/** دریافت لیست محصولات */
export async function fetchProducts(): Promise<Product[]> {
  try {
    const { data } = await http.get<Product[]>("inventory/products/")
    return data
  } catch {
    return []
  }
}

// ─── Product Orders payload types ────────────────────────────────────────────

/** پایلود product_type در بادی ساخت محصول */
export type ProductTypePayload =
  | { id: number }                  // نوع کالای موجود
  | { id: null; name: string; description?: string | null }  // نوع کالای جدید

/** پایلود product در بادی product_order */
export type ProductPayload =
  | { id: number }                  // محصول موجود
  | {                               // محصول جدید
      id: null
      product_type: ProductTypePayload
      name: string
      selling_price: number
      purchase_price?: number | null
      stock?: number
      description?: string | null
    }

export interface ProductOrderPayload {
  product: ProductPayload
  quantity: number
}

// ─── Combined orders submit ───────────────────────────────────────────────────

export interface VisitOrdersPayload {
  service_orders?: ServiceOrderPayload[]
  product_orders?: ProductOrderPayload[]
}

/**
 * ثبت سرویس‌ها و کالاها به صورت هم‌زمان
 * POST visits/<visit_id>/orders/
 */
export async function submitVisitOrders(
  visitId: number,
  payload: VisitOrdersPayload,
): Promise<ApiVisit> {
  const { data } = await http.post<ApiVisit>(
    `garage/visits/${visitId}/orders/`,
    payload,
  )
  return data
}

/**
 * حذف یک product_order
 * DELETE inventory/product_orders/<order_id>/
 */
export async function deleteProductOrder(
  orderId: number,
): Promise<void> {
  await http.delete(`inventory/product_orders/${orderId}/`)
}

// ─── Visit Search ─────────────────────────────────────────────────────────────

export interface VisitSearchParams {
  plate_first?: string
  plate_letter?: string
  plate_second?: string
  plate_region?: string
  phone?: string
  date_from?: string
  date_to?: string
}

/**
 * جستجوی ویزیت‌ها بر اساس پلاک، شماره تلفن مالک، و بازه تاریخ
 * GET garage/visits/search/?plate_first=...&plate_letter=...&plate_second=...&plate_region=...&phone=...&date_from=...&date_to=...
 */
export async function searchVisits(params: VisitSearchParams): Promise<ApiVisit[]> {
  try {
    const { data } = await http.get<ApiVisit[]>("garage/visits/search/", { params })
    return data
  } catch {
    return []
  }
}

// ─── Staff ────────────────────────────────────────────────────────────────────

import type { Staff, StaffRole, AdjustReason, ProductLedger, StockAdjustment, ProductImportResult, VisitImportResult, VisitImportRow, MissingPlateCar, SetPlateResult } from "@/lib/types"

/** دریافت لیست کارکنان فعال */
export async function fetchStaff(): Promise<Staff[]> {
  try {
    const { data } = await http.get<Staff[]>("garage/staff/")
    return data
  } catch {
    return []
  }
}

/** دریافت لیست نقش‌ها */
export async function fetchStaffRoles(): Promise<StaffRole[]> {
  try {
    const { data } = await http.get<StaffRole[]>("garage/staff/roles/")
    return data
  } catch {
    return []
  }
}

/** ساخت نقش جدید */
export async function createStaffRole(body: Partial<StaffRole>): Promise<StaffRole> {
  const { data } = await http.post<StaffRole>("garage/staff/roles/", body)
  return data
}

/** ساخت کارکن جدید */
export async function createStaff(body: Partial<Staff>): Promise<Staff> {
  const { data } = await http.post<Staff>("garage/staff/", body)
  return data
}

/** ویرایش کارکن */
export async function updateStaff(id: number, body: Partial<Staff>): Promise<Staff> {
  const { data } = await http.patch<Staff>(`garage/staff/${id}/`, body)
  return data
}

/** حذف کارکن */
export async function deleteStaff(id: number): Promise<void> {
  await http.delete(`garage/staff/${id}/`)
}

// ─── حسابداری ───────────────────────────────────────────────────────────────

import type {
  AccountingSummary,
  Cheque,
  ChequeDirection,
  ChequeStatus,
  InventoryReport,
  PaymentMethod,
  StockEntry,
  Transaction,
  TransactionCategory,
  TransactionKind,
} from "@/lib/types"

/** خلاصه‌ی مالی یک بازه (ماه). date_from / date_to به‌صورت میلادی ISO */
export async function fetchAccountingSummary(
  dateFrom: string,
  dateTo: string,
): Promise<AccountingSummary | null> {
  try {
    const { data } = await http.get<AccountingSummary>("accounting/reports/summary/", {
      params: { date_from: dateFrom, date_to: dateTo },
    })
    return data
  } catch {
    return null
  }
}

export interface TransactionFilters {
  kind?: TransactionKind
  date_from?: string
  date_to?: string
  category?: number
}

export async function fetchTransactions(filters: TransactionFilters = {}): Promise<Transaction[]> {
  try {
    const { data } = await http.get<Transaction[]>("accounting/transactions/", { params: filters })
    return data
  } catch {
    return []
  }
}

export interface TransactionPayload {
  kind: TransactionKind
  title: string
  amount: number
  category?: number | null
  payment_method?: PaymentMethod
  description?: string | null
  occurred_at: string
  visit?: number | null
}

export async function createTransaction(body: TransactionPayload): Promise<Transaction> {
  const { data } = await http.post<Transaction>("accounting/transactions/", body)
  return data
}

export async function updateTransaction(
  id: number,
  body: Partial<TransactionPayload>,
): Promise<Transaction> {
  const { data } = await http.patch<Transaction>(`accounting/transactions/${id}/`, body)
  return data
}

export async function deleteTransaction(id: number): Promise<void> {
  await http.delete(`accounting/transactions/${id}/`)
}

export async function fetchTransactionCategories(kind?: TransactionKind): Promise<TransactionCategory[]> {
  try {
    const { data } = await http.get<TransactionCategory[]>("accounting/categories/", {
      params: kind ? { kind } : undefined,
    })
    return data
  } catch {
    return []
  }
}

export async function createTransactionCategory(
  body: { name: string; kind: TransactionKind; description?: string | null },
): Promise<TransactionCategory> {
  const { data } = await http.post<TransactionCategory>("accounting/categories/", body)
  return data
}

// ─── چک‌ها ──────────────────────────────────────────────────────────────────

export interface ChequeFilters {
  direction?: ChequeDirection
  status?: ChequeStatus
  due_from?: string
  due_to?: string
  cleared_from?: string
  cleared_to?: string
}

export async function fetchCheques(filters: ChequeFilters = {}): Promise<Cheque[]> {
  try {
    const { data } = await http.get<Cheque[]>("accounting/cheques/", { params: filters })
    return data
  } catch {
    return []
  }
}

export interface ChequePayload {
  direction: ChequeDirection
  status?: ChequeStatus
  amount: number
  cheque_number?: string | null
  bank_name?: string | null
  counterparty?: string | null
  issue_date?: string | null
  due_date: string
  cleared_at?: string | null
  description?: string | null
}

export async function createCheque(body: ChequePayload): Promise<Cheque> {
  const { data } = await http.post<Cheque>("accounting/cheques/", body)
  return data
}

export async function updateCheque(id: number, body: Partial<ChequePayload>): Promise<Cheque> {
  const { data } = await http.patch<Cheque>(`accounting/cheques/${id}/`, body)
  return data
}

export async function deleteCheque(id: number): Promise<void> {
  await http.delete(`accounting/cheques/${id}/`)
}

// ─── انبار (گزارش + ورود کالا + محصول جدید) ─────────────────────────────────

export async function fetchInventoryReport(threshold?: number, slowDays?: number): Promise<InventoryReport | null> {
  try {
    const { data } = await http.get<InventoryReport>("inventory/report/", {
      params: { ...(threshold != null ? { threshold } : {}), ...(slowDays ? { slow_days: slowDays } : {}) },
    })
    return data
  } catch {
    return null
  }
}

export async function fetchStockEntries(productId?: number): Promise<StockEntry[]> {
  try {
    const { data } = await http.get<StockEntry[]>("inventory/stock_entries/", {
      params: productId != null ? { product: productId } : undefined,
    })
    return data
  } catch {
    return []
  }
}

export interface StockEntryPayload {
  product: number
  quantity: number
  /** قیمت جدید خرید کالا؛ اگر ارسال نشود قیمت فعلی حفظ می‌شود */
  unit_purchase_price?: number
  /** قیمت جدید فروش کالا؛ اگر ارسال نشود قیمت فعلی حفظ می‌شود */
  unit_selling_price?: number
  supplier?: string | null
  supplier_ref?: number | null
  description?: string | null
}

/** ثبت ورود کالا به انبار (شارژ موجودی) */
export async function createStockEntry(body: StockEntryPayload): Promise<StockEntry> {
  const { data } = await http.post<StockEntry>("inventory/stock_entries/", body)
  return data
}

export interface CreateProductPayload {
  name: string
  code?: string
  barcode?: string
  location?: string
  selling_price: number
  purchase_price?: number | null
  stock: number
  description?: string | null
  product_type?: { id: number } | { id: null; name: string } | null
  reorder_level?: number | null
}

/** ساخت محصول جدید در انبار */
export async function createProduct(body: CreateProductPayload): Promise<Product> {
  const { data } = await http.post<Product>("inventory/products/", body)
  return data
}

export interface UpdateProductPayload {
  name?: string
  code?: string
  barcode?: string
  location?: string
  /** علت تغییر موجودی (در کاردکس ثبت می‌شود) */
  adjust_reason?: AdjustReason
  adjust_note?: string
  selling_price?: number
  purchase_price?: number | null
  stock?: number
  description?: string | null
  product_type?: { id: number } | { id: null; name: string } | null
  reorder_level?: number | null
}

/** ویرایش محصول انبار (نام، قیمت، موجودی، نوع، توضیحات) */
export async function updateProduct(id: number, body: UpdateProductPayload): Promise<Product> {
  const { data } = await http.patch<Product>(`inventory/products/${id}/`, body)
  return data
}

/** کاردکس کالا: همه‌ی ورود/خروج‌ها با مانده */
export async function fetchProductLedger(id: number): Promise<ProductLedger> {
  const { data } = await http.get<ProductLedger>(`inventory/products/${id}/ledger/`)
  return data
}

/** اصلاح موجودی با علت: counted = موجودی شمارش‌شده، یا delta = مقدار تغییر */
export async function adjustProductStock(
  id: number,
  body: { counted?: number; delta?: number; reason: AdjustReason; note?: string },
): Promise<{ product: Product; adjustment: StockAdjustment | null }> {
  const { data } = await http.post(`inventory/products/${id}/adjust/`, body)
  return data
}

export async function importProducts(rows: Record<string, unknown>[], dryRun: boolean): Promise<ProductImportResult> {
  const { data } = await http.post<ProductImportResult>("inventory/products/import/", { rows, dry_run: dryRun })
  return data
}

/** دریافت فایل CSV از سرور (با کوکی احراز هویت) و ذخیره */
export async function downloadFromApi(path: string, filename: string): Promise<void> {
  const { data } = await http.get<Blob>(path, { responseType: "blob" })
  const url = URL.createObjectURL(data)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** ورود سوابق قدیمی (ویزیت‌های قبل از راه‌اندازی سیستم) */
export async function importVisits(rows: VisitImportRow[], dryRun: boolean): Promise<VisitImportResult> {
  const { data } = await http.post<VisitImportResult>("garage/visits/import/", { rows, dry_run: dryRun })
  return data
}

/** سوابق قبلی «بدون پلاک» */
export async function fetchMissingPlateCars(): Promise<{ count: number; items: MissingPlateCar[] }> {
  const { data } = await http.get<{ count: number; items: MissingPlateCar[] }>("garage/cars/missing-plates/")
  return data
}

export interface CarOwnerPerson { id: string; phone: string; name: string | null; first_name: string; last_name: string; car_count: number }

export interface OwnerSearchResult {
  id: string; phone: string; first_name: string; last_name: string; car_count: number
  cars: { plate: string; model: string | null }[]
}

/** جستجو در مشتری‌های قبلی با بخشی از شماره یا نام (حداکثر ۱۰) */
export async function searchOwners(q: string): Promise<OwnerSearchResult[]> {
  const { data } = await http.get<OwnerSearchResult[]>("garage/owners/search/", { params: { q } })
  return data
}

/** ثبت/اصلاح مالک خودرو (شماره + نام). dryRun = فقط بگو این شماره مال کیست */
export async function setCarOwner(
  carId: number,
  body: { phone: string; first_name?: string; last_name?: string },
  dryRun = false,
): Promise<{ existing?: CarOwnerPerson | null; same_owner?: boolean; current_owner?: CarOwnerPerson | null; owner?: CarOwnerPerson; created?: boolean; names_kept?: boolean }> {
  const { data } = await http.post(`garage/cars/${carId}/owner/`, { ...body, dry_run: dryRun })
  return data
}

/** ثبت پلاک برای خودروی بدون پلاک؛ اگر خودرویی با همین پلاک باشد سوابق به آن منتقل می‌شود. dryRun = فقط پیش‌نمایش */
export async function setCarPlate(
  carId: number,
  plate: { plate_first: string; plate_letter: string; plate_second: string; plate_region: string },
  dryRun = false,
): Promise<SetPlateResult> {
  const { data } = await http.post<SetPlateResult>(`garage/cars/${carId}/set-plate/`, { ...plate, dry_run: dryRun })
  return data
}

/** حذف محصول انبار */
export async function deleteProduct(id: number): Promise<void> {
  await http.delete(`inventory/products/${id}/`)
}

// ═══════════════════════════════════════════════════════════════════════════
// امکانات جدید: پرداخت، فاکتور، گزارش‌ها، تأمین‌کننده، پیامک، کاربران، سابقه
// (این توابع خطا را پرتاب می‌کنند تا SWR/فرم پیام خطا نشان دهد)
// ═══════════════════════════════════════════════════════════════════════════

import type {
  CarHistory,
  CashClosing,
  DailyReport,
  DayReport,
  Debtor,
  DebtorCustomersResponse,
  MeProfile,
  PayablesResponse,
  NotificationLog,
  AuditLog,
  Paginated,
  Payment,
  StaffPerformance,
  StaffUser,
  Supplier,
  SupplierPayment,
  TopItems,
  TrendPoint,
  UserRole,
  ApprovalStatus,
} from "@/lib/types"

// ─── ویزیت: فاکتور، پیش‌فاکتور، پذیرش ───────────────────────────────────────

export interface VisitExtraPatch {
  discount?: number
  tax_percent?: number
  approval_status?: ApprovalStatus
  next_service_date?: string | null
  fuel_level?: number | null
  checklist?: Record<string, boolean | string>
  intake_notes?: string | null
}

export async function patchVisit(visitId: number, body: VisitExtraPatch): Promise<Visit> {
  const { data } = await http.patch<Visit>(`garage/visits/${visitId}/`, body)
  return data
}

export async function fetchVisit(visitId: number): Promise<Visit> {
  const { data } = await http.get<Visit>(`garage/visits/${visitId}/`)
  return data
}

export async function issueInvoiceNumber(visitId: number): Promise<Visit> {
  const { data } = await http.post<Visit>(`garage/visits/${visitId}/invoice/`)
  return data
}

export async function uploadVisitPhotos(visitId: number, files: File[], caption?: string): Promise<Visit> {
  const form = new FormData()
  files.forEach((f) => form.append("file", f))
  if (caption) form.append("caption", caption)
  const { data } = await http.post<Visit>(`garage/visits/${visitId}/photos/`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  })
  return data
}

export async function deleteVisitPhoto(photoId: number): Promise<void> {
  await http.delete(`garage/visit-photos/${photoId}/`)
}

export async function fetchCarHistory(carId: number): Promise<CarHistory> {
  const { data } = await http.get<CarHistory>(`garage/cars/${carId}/history/`)
  return data
}

export async function fetchVisitNotifications(visitId: number): Promise<NotificationLog[]> {
  const { data } = await http.get<NotificationLog[]>("notifications/", { params: { visit: visitId } })
  return data
}

export async function searchVisitsPage(
  params: VisitSearchParams,
  page: number,
  pageSize = 20,
): Promise<Paginated<Visit>> {
  const { data } = await http.get<Paginated<Visit>>("garage/visits/search/", {
    params: { ...params, page, page_size: pageSize },
  })
  return data
}

// ─── پرداخت مشتری ──────────────────────────────────────────────────────────

export interface PaymentPayload {
  visit: number
  amount: number
  method: PaymentMethod
  paid_at?: string
  description?: string | null
  cheque_number?: string | null
  bank_name?: string | null
  due_date?: string | null
}

export async function createPayment(body: PaymentPayload): Promise<Payment> {
  const { data } = await http.post<Payment>("accounting/payments/", body)
  return data
}

export async function deletePayment(id: number): Promise<void> {
  await http.delete(`accounting/payments/${id}/`)
}

// ─── گزارش‌ها ───────────────────────────────────────────────────────────────

// ─── پروفایل خودم ───────────────────────────────────────────────────────────
export async function fetchMe(): Promise<MeProfile> {
  return (await http.get<MeProfile>("auth/me/")).data
}

export async function updateMe(body: { first_name?: string; last_name?: string; email?: string | null }): Promise<MeProfile> {
  return (await http.patch<MeProfile>("auth/me/", body)).data
}

/** تغییر رمز؛ دستگاه‌های دیگر خارج می‌شوند و برای همین دستگاه توکن تازه برمی‌گردد */
export async function changeMyPassword(body: { current_password: string; new_password: string }): Promise<{ access: string; refresh: string }> {
  return (await http.post<{ access: string; refresh: string }>("auth/me/password/", body)).data
}

export async function logoutOtherDevices(refresh: string | undefined): Promise<{ signed_out: number }> {
  return (await http.post<{ signed_out: number }>("auth/me/logout-others/", { refresh })).data
}

export async function fetchDebtorCustomers(): Promise<DebtorCustomersResponse> {
  return (await http.get<DebtorCustomersResponse>("accounting/debtors/customers/")).data
}

/** دریافت یک‌جا از مشتری؛ سرور از قدیمی‌ترین فاکتور تحویل‌شده پخش می‌کند */
export async function payDebtorCustomer(
  ownerId: string,
  body: { amount: number; method: "cash" | "card" | "transfer"; paid_at?: string; description?: string },
): Promise<{ paid: number; allocations: { visit_id: number; invoice_number: number | null; amount: number }[]; remaining_debt: number }> {
  return (await http.post(`accounting/debtors/customers/${ownerId}/pay/`, body)).data
}

/** بدهی‌های ما: تأمین‌کنندگان، چک‌های صادره‌ی پاس‌نشده، حقوق پرداخت‌نشده */
export async function fetchPayables(): Promise<PayablesResponse> {
  return (await http.get<PayablesResponse>("accounting/payables/")).data
}

export async function fetchDebtors(): Promise<Debtor[]> {
  const { data } = await http.get<Debtor[]>("accounting/debtors/")
  return data
}

export async function fetchTrend(ranges: { from: string; to: string }[]): Promise<TrendPoint[]> {
  const { data } = await http.get<TrendPoint[]>("accounting/reports/trend/", {
    params: { ranges: ranges.map((r) => `${r.from}:${r.to}`).join(",") },
  })
  return data
}

export async function fetchTopItems(dateFrom: string, dateTo: string): Promise<TopItems> {
  const { data } = await http.get<TopItems>("accounting/reports/top-items/", {
    params: { date_from: dateFrom, date_to: dateTo },
  })
  return data
}

export async function fetchStaffPerformance(dateFrom: string, dateTo: string): Promise<StaffPerformance[]> {
  const { data } = await http.get<StaffPerformance[]>("accounting/reports/staff/", {
    params: { date_from: dateFrom, date_to: dateTo },
  })
  return data
}

/** گزارش کامل یک روز: فروش، سرویس‌ها، قطعات، خودروها، دریافت و پرداخت */
export async function fetchDayReport(date: string): Promise<DayReport> {
  return (await http.get<DayReport>("accounting/reports/day/", { params: { date } })).data
}

export async function fetchDailyReport(date: string): Promise<DailyReport> {
  const { data } = await http.get<DailyReport>("accounting/reports/daily/", { params: { date } })
  return data
}

export async function createCashClosing(body: { date: string; counted_cash: number; note?: string | null }): Promise<CashClosing> {
  const { data } = await http.post<CashClosing>("accounting/cash-closings/", body)
  return data
}

export async function deleteCashClosing(id: number): Promise<void> {
  await http.delete(`accounting/cash-closings/${id}/`)
}

export async function fetchDueSoonCheques(days = 7): Promise<Cheque[]> {
  const { data } = await http.get<Cheque[]>("accounting/cheques/", { params: { due_within: days } })
  return data
}

/** دانلود CSV (قابل باز شدن در اکسل) */
export async function downloadExport(
  kind: "transactions" | "payments" | "sales",
  dateFrom: string,
  dateTo: string,
): Promise<void> {
  const res = await http.get(`accounting/export/${kind}/`, {
    params: { date_from: dateFrom, date_to: dateTo },
    responseType: "blob",
  })
  const url = URL.createObjectURL(res.data as Blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${kind}_${dateFrom}_${dateTo}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// ─── تأمین‌کنندگان ──────────────────────────────────────────────────────────

export async function fetchSuppliers(name?: string): Promise<Supplier[]> {
  const { data } = await http.get<Supplier[]>("inventory/suppliers/", {
    params: name ? { name } : undefined,
  })
  return data
}

export async function createSupplier(body: { name: string; phone?: string | null; description?: string | null }): Promise<Supplier> {
  const { data } = await http.post<Supplier>("inventory/suppliers/", body)
  return data
}

export async function createSupplierPayment(body: { supplier: number; amount: number; method?: string; paid_at?: string; description?: string | null }): Promise<SupplierPayment> {
  const { data } = await http.post<SupplierPayment>("inventory/supplier_payments/", body)
  return data
}

export async function fetchSupplierPayments(supplierId: number): Promise<SupplierPayment[]> {
  const { data } = await http.get<SupplierPayment[]>("inventory/supplier_payments/", { params: { supplier: supplierId } })
  return data
}

// ─── کاربران پنل و سابقه ────────────────────────────────────────────────────

export async function fetchStaffUsers(): Promise<StaffUser[]> {
  const { data } = await http.get<StaffUser[]>("auth/staff-users/")
  return data
}

export async function createStaffUser(body: {
  phone: string; password: string; role: UserRole; first_name?: string; last_name?: string
}): Promise<StaffUser> {
  const { data } = await http.post<StaffUser>("auth/staff-users/", body)
  return data
}

export async function updateStaffUser(id: string, body: Partial<{
  role: UserRole; is_active: boolean; password: string; first_name: string; last_name: string
}>): Promise<StaffUser> {
  const { data } = await http.patch<StaffUser>(`auth/staff-users/${id}/`, body)
  return data
}

export async function fetchAuditLogs(params: { model?: string; action?: string; user?: string; page: number }): Promise<Paginated<AuditLog>> {
  const { data } = await http.get<Paginated<AuditLog>>("audit/", { params: { ...params, page_size: 50 } })
  return data
}

// ─── فهرست ویزیت‌ها با فیلتر وضعیت و صفحه‌بندی ──────────────────────────────

export async function fetchVisitsByStatus(statuses: string[]): Promise<Visit[]> {
  const { data } = await http.get<Visit[]>("garage/visits/", { params: { status: statuses.join(",") } })
  return data
}

export async function fetchVisitsPage(params: {
  status: string
  page: number
  page_size?: number
  ordering?: "created_at" | "-created_at"
}): Promise<Paginated<Visit>> {
  const { data } = await http.get<Paginated<Visit>>("garage/visits/", { params })
  return data
}

// ═══ تابلوی تعمیرگاه، حقوق و دستمزد، مشتریان، برچسب کالا ═════════════════════
import type {
  BoardStats,
  CustomerDetail,
  CustomerListResponse,
  Loan,
  PayCalc,
  PayItem,
  PayrollSettings,
  PayRun,
  PayRunLine,
  SmsCampaignResult,
  StaffPayProfile,
} from "@/lib/types"

export async function fetchBoardStats(): Promise<BoardStats> {
  const { data } = await http.get<BoardStats>("garage/board/")
  return data
}

export async function setServiceOrderStaff(orderId: number, staff: number[]): Promise<ServiceOrder> {
  const { data } = await http.patch<ServiceOrder>(`garage/service_orders/${orderId}/`, { staff })
  return data
}

// حقوق
export async function fetchPayrollSettings(): Promise<PayrollSettings> {
  return (await http.get<PayrollSettings>("payroll/settings/")).data
}
export async function updatePayrollSettings(body: Partial<PayrollSettings>): Promise<PayrollSettings> {
  return (await http.patch<PayrollSettings>("payroll/settings/", body)).data
}
export async function fetchPayProfiles(): Promise<StaffPayProfile[]> {
  return (await http.get<StaffPayProfile[]>("payroll/profiles/")).data
}
export async function updatePayProfile(staffId: number, body: Partial<StaffPayProfile>): Promise<StaffPayProfile> {
  return (await http.patch<StaffPayProfile>(`payroll/profiles/${staffId}/`, body)).data
}
export async function fetchPayItems(params: { staff?: number; open?: boolean; date_from?: string; date_to?: string } = {}): Promise<PayItem[]> {
  const { data } = await http.get<PayItem[]>("payroll/items/", {
    params: { ...params, open: params.open ? 1 : undefined },
  })
  return data
}
export async function createPayItem(body: Partial<PayItem>): Promise<PayItem> {
  return (await http.post<PayItem>("payroll/items/", body)).data
}
export async function deletePayItem(id: number): Promise<void> {
  await http.delete(`payroll/items/${id}/`)
}
export async function fetchLoans(staff?: number): Promise<Loan[]> {
  return (await http.get<Loan[]>("payroll/loans/", { params: { staff } })).data
}
export async function createLoan(body: Partial<Loan>): Promise<Loan> {
  return (await http.post<Loan>("payroll/loans/", body)).data
}
export async function deleteLoan(id: number): Promise<void> {
  await http.delete(`payroll/loans/${id}/`)
}
export async function repayLoan(id: number, body: { amount: number; date: string; payment_method?: string }): Promise<Loan> {
  return (await http.post<Loan>(`payroll/loans/${id}/repay/`, body)).data
}
export async function fetchPayrollPreview(dateFrom: string, dateTo: string): Promise<{ rows: PayCalc[]; totals: Record<string, number> }> {
  return (await http.get("payroll/preview/", { params: { date_from: dateFrom, date_to: dateTo } })).data
}
export async function fetchPayRuns(): Promise<PayRun[]> {
  return (await http.get<PayRun[]>("payroll/runs/")).data
}
export async function fetchPayRun(id: number): Promise<PayRun> {
  return (await http.get<PayRun>(`payroll/runs/${id}/`)).data
}
export async function createPayRun(body: { title: string; period_start: string; period_end: string; staff_ids?: number[] }): Promise<PayRun> {
  return (await http.post<PayRun>("payroll/runs/", body)).data
}
export async function deletePayRun(id: number): Promise<void> {
  await http.delete(`payroll/runs/${id}/`)
}
export async function payRunAction(
  id: number,
  action: "recalculate" | "finalize" | "reopen" | "pay" | "unpay",
  body: { line_ids?: number[]; method?: string; paid_at?: string } = {},
): Promise<PayRun> {
  return (await http.post<PayRun>(`payroll/runs/${id}/${action}/`, body)).data
}
export async function fetchStaffPayLines(staff: number): Promise<(PayRunLine & { run: Pick<PayRun, "id" | "title" | "status" | "period_start" | "period_end"> })[]> {
  return (await http.get("payroll/lines/", { params: { staff } })).data
}

// مشتریان
export interface CustomerQuery {
  q?: string
  segment?: string
  debt?: boolean
  tag?: string
  inactive_days?: number
  ordering?: string
  page?: number
  page_size?: number
}
function customerParams(p: CustomerQuery) {
  return {
    q: p.q || undefined,
    segment: p.segment || undefined,
    debt: p.debt ? 1 : undefined,
    tag: p.tag || undefined,
    inactive_days: p.inactive_days || undefined,
    ordering: p.ordering || undefined,
    page: p.page,
    page_size: p.page_size,
  }
}
export async function fetchCustomers(p: CustomerQuery): Promise<CustomerListResponse> {
  return (await http.get<CustomerListResponse>("garage/customers/", { params: customerParams(p) })).data
}
export async function fetchCustomer(id: string): Promise<CustomerDetail> {
  return (await http.get<CustomerDetail>(`garage/customers/${id}/`)).data
}
export async function updateCustomer(
  id: string,
  body: Partial<Pick<CustomerDetail, "first_name" | "last_name" | "phone" | "notes" | "tags" | "sms_opt_out">>,
): Promise<CustomerDetail> {
  return (await http.patch<CustomerDetail>(`garage/customers/${id}/`, body)).data
}
export async function exportCustomersCsv(p: CustomerQuery): Promise<void> {
  const { data } = await http.get<Blob>("garage/customers/export/", { params: customerParams(p), responseType: "blob" })
  const url = URL.createObjectURL(data)
  const a = document.createElement("a")
  a.href = url
  a.download = "customers.csv"
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export async function sendSmsCampaign(body: {
  message: string
  dry_run: boolean
  user_ids?: string[]
  filters?: Record<string, unknown>
}): Promise<SmsCampaignResult> {
  return (await http.post<SmsCampaignResult>("notifications/campaign/", body)).data
}

// ─── فروش مستقیم (پیشخوان) ──────────────────────────────────────────────────
export interface CounterSaleBody {
  items: { product: number; quantity: number; unit_price?: number | null }[]
  customer?: { phone: string; first_name?: string; last_name?: string } | null
  discount?: number
  description?: string | null
  payment?: { amount: number; method: PaymentMethod; due_date?: string | null; cheque_number?: string | null; bank_name?: string | null } | null
}

/** فروش کالای انبار بدون خودرو؛ از انبار کم می‌شود و فاکتور و پرداخت مثل ویزیت است */
export async function createCounterSale(body: CounterSaleBody): Promise<Visit> {
  return (await http.post<Visit>("garage/counter-sales/", body)).data
}

export async function fetchCounterSales(date: string): Promise<Visit[]> {
  return (await http.get<Visit[]>("garage/counter-sales/", { params: { date } })).data
}

/** لغو فروش: پرداخت‌ها برگشت و کالاها به انبار */
export async function cancelCounterSale(id: number): Promise<{ cancelled: boolean; refunded: number }> {
  return (await http.post<{ cancelled: boolean; refunded: number }>(`garage/counter-sales/${id}/cancel/`)).data
}

// برچسب کالا
export async function findProductByBarcode(code: string): Promise<Product | null> {
  const { data } = await http.get<Product[]>("inventory/products/", { params: { barcode: code } })
  return data[0] ?? null
}

import type { ChartData } from "@/lib/types"
export async function fetchChartData(dateFrom: string, dateTo: string): Promise<ChartData> {
  return (await http.get<ChartData>("accounting/reports/charts/", { params: { date_from: dateFrom, date_to: dateTo } })).data
}

// ─── پیامک: تنظیمات و پیامک‌های منتظر تأیید ─────────────────────────────────
import type { PendingSms, SmsMode, SmsSettingsData } from "@/lib/types"

export async function fetchSmsSettings(): Promise<SmsSettingsData> {
  return (await http.get<SmsSettingsData>("notifications/settings/")).data
}

/** متن خالی = برگشت به متن پیش‌فرض */
export async function updateSmsSettings(events: Record<string, { mode?: SmsMode; template?: string }>): Promise<SmsSettingsData> {
  return (await http.patch<SmsSettingsData>("notifications/settings/", { events })).data
}

export async function fetchPendingSms(): Promise<{ sms_enabled: boolean; items: PendingSms[] }> {
  return (await http.get<{ sms_enabled: boolean; items: PendingSms[] }>("notifications/pending/")).data
}

/** ارسال پیامک منتظر تأیید (متن ویرایش‌شده اختیاری) */
export async function sendPendingSms(id: number, message?: string): Promise<PendingSms & { status: string }> {
  return (await http.post<PendingSms & { status: string }>(`notifications/${id}/send/`, message === undefined ? {} : { message })).data
}

export async function discardPendingSms(id: number): Promise<void> {
  await http.post(`notifications/${id}/discard/`)
}

/** چند کالا را یک‌جا به یک دسته ببر؛ {name} = دسته‌ی هم‌نام یا جدید، null = بدون دسته */
export async function setProductsCategory(
  productIds: number[],
  category: { id: number } | { name: string } | null,
): Promise<{ updated: number; category: ProductType | null }> {
  return (await http.post<{ updated: number; category: ProductType | null }>("inventory/products/set-category/", {
    product_ids: productIds, category,
  })).data
}
