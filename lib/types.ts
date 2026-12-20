// ─── Union types ──────────────────────────────────────────────────────────────

export type TransmissionType = "auto" | "man"
export type ServiceOrderStatus = "pending" | "in-progress" | "done"
export type VisitStatus = "ready" | "queued" | "repairing" | "delivered" | "cancelled"
export type UserRole = "admin" | "reception" | "accountant" | "user"
export type ApprovalStatus = "none" | "pending" | "approved" | "rejected"
export type PlateLetter =
  | "الف"
  | "ب"
  | "پ"
  | "ت"
  | "ث"
  | "ج"
  | "د"
  | "ز"
  | "ژ"
  | "س"
  | "ش"
  | "ص"
  | "ط"
  | "ع"
  | "ف"
  | "ق"
  | "ک"
  | "گ"
  | "ل"
  | "م"
  | "ن"
  | "و"
  | "ه"
  | "ی"
  | "D"
  | "S"
  | "معلولین"

// ─── Core domain entities (official definitions) ───────────────────────────────

export interface UserProfile {
  id?: number
  first_name: string | null
  last_name: string | null
  email: string | null
}

export interface User {
  id: string
  phone: string
  profile: UserProfile | null
  role: UserRole
}

export interface StaffRole {
  id: number
  name: string
  description: string | null
}

export interface Staff {
  id: number
  first_name: string
  last_name: string | null
  phone: string | null
  role: StaffRole | null
  is_active: boolean
  commission_percent: number
  created_at: string
}

export interface CarModel {
  id: number
  make: string | null
  model: string
  model_year: number | null
  transmission_type: TransmissionType | null
}

export interface Car {
  id: number
  owner: User | null
  model: CarModel | null
  manufacturing_year: number | null
  registration_date: string
  in_garage: boolean
  last_visit_date: string | null
  last_mileage: number | null
  /** خالی فقط برای سوابق قبلی «بدون پلاک» (has_plate=false) */
  plate_first: number | null
  plate_letter: PlateLetter | null
  plate_second: number | null
  plate_region: number | null
  plate_number: string | null
  has_plate?: boolean
}

/** دسته‌بندی کالا (در کد قدیمی «نوع کالا») */
export interface ProductType {
  id: number
  name: string
  description: string | null
}

/** دسته‌بندی سرویس */
export interface ServiceCategory {
  id: number
  name: string
}

/** ردیف «فروش به تفکیک دسته» در گزارش‌ها (مبلغ ردیف‌ها، قبل از تخفیف کل فاکتور) */
export interface CategorySales {
  category_id: number | null
  name: string
  revenue: number
  count?: number
  quantity?: number
  cost?: number
  profit?: number
}

export interface Product {
  id: number
  name: string
  /** کد فنی / پارت‌نامبر */
  code: string
  /** بارکد کارخانه‌ای بسته‌بندی (خالی = ندارد؛ یکتا) */
  barcode?: string
  /** false = فقط برای سوابق قبلی تعریف شده؛ در انبار نگه‌داری نمی‌شود (با ورود موجودی true می‌شود) */
  stocked?: boolean
  /** محل نگهداری (قفسه / ردیف) */
  location: string
  description: string | null
  selling_price: number
  purchase_price: number | null
  product_type: ProductType | null
  stock: number
  reorder_level: number | null
  created_at: string
  updated_at: string
}

export interface ProductOrder {
  id: number
  product: Product | null
  /** نام آزاد قطعه (سوابق قدیمی بدون کالای انبار) */
  title: string | null
  /** false = سابقه‌ی قدیمی؛ از موجودی کم نشده */
  affects_stock: boolean
  created_at: string
  updated_at: string
  quantity: number
  /** قیمت فروش واحد در لحظه‌ی ثبت */
  unit_price: number | null
  unit_purchase_price: number | null
  total_price: number
}

export interface Service {
  id: number
  title: string
  description: string | null
  car_model: CarModel | null
  base_price: number | null
  products_needed: ProductType[]
  mileage_interval: number | null
  category?: ServiceCategory | null
  /** تعداد دفعات استفاده (فقط در فهرست سرویس‌ها) */
  order_count?: number
}

export interface ServiceOrder {
  id: number
  title: string | null
  service: Service | null
  extra_description: string | null
  price: number
  status: ServiceOrderStatus
  staff: Staff[]
  started_at?: string | null
  finished_at?: string | null
  created_at: string
  updated_at: string
}

export interface Visit {
  id: number
  /** service: پذیرش خودرو · counter: فروش مستقیم کالای انبار (بدون خودرو) */
  kind?: "service" | "counter"
  /** مشتریِ فروش مستقیم (در پذیرش خودرو، مالک خودرو) */
  customer?: { id: string; phone: string; name: string | null } | null
  car: Car | null
  service_orders: ServiceOrder[]
  product_orders: ProductOrder[]
  status: VisitStatus
  staff: Staff[]
  current_mileage: number | null
  next_mileage: number | null
  created_at: string
  updated_at: string
  description: string | null
  is_ready?: boolean
  /** سابقه‌ی قدیمی واردشده */
  is_imported?: boolean

  // ── فاکتور و پرداخت ──
  delivered_at: string | null
  /** شروع تعمیر و آماده‌شدن (تابلوی تعمیرگاه) */
  started_at?: string | null
  ready_at?: string | null
  next_service_date: string | null
  discount: number
  tax_percent: number
  invoice_number: number | null
  services_total: number
  products_total: number
  subtotal: number
  tax_amount: number
  total_amount: number
  paid_amount: number
  balance: number
  payments: VisitPayment[]

  // ── پیش‌فاکتور و پذیرش ──
  approval_status: ApprovalStatus
  approved_at: string | null
  fuel_level: number | null
  checklist: Record<string, boolean | string>
  intake_notes: string | null
  photos: VisitPhoto[]
}

export interface VisitPayment {
  id: number
  amount: number
  method: PaymentMethod
  method_display: string
  paid_at: string
  description: string | null
  cheque: number | null
}

export interface VisitPhoto {
  id: number
  url: string
  caption: string | null
  created_at: string
}

// ─── Auth ───────────��───────────────────────────────────────────────────────

/** کاربر احراز هویت‌شده — منطبق با تعریف رسمی User */
export type AuthUser = User

// ─── Backward-compatible aliases (legacy `Api*` names) ─────────────────────────

export type ApiCarOwnerProfile = UserProfile
export type ApiCarOwner = User
export type ApiUser = User
export type ApiCarModel = CarModel
export type ApiCar = Car
export type ApiServiceOrder = ServiceOrder
export type ApiProductOrder = ProductOrder
export type ApiVisit = Visit

// ─── پلاک ایرانی (برای کامپوننت LicensePlate) ──────────────────────────────────
// نمایش: ۱۲ ل ۳۴۵ ایران ۶۷
export interface Plate {
  twoDigits: string // دو رقم سمت چپ
  letter: string // حرف
  threeDigits: string // سه رقم
  region: string // کد شهر (دو رقم)
}

export const PLATE_LETTERS = [
  "الف",
  "ب",
  "پ",
  "ت",
  "ث",
  "ج",
  "د",
  "ز",
  "ژ",
  "س",
  "ش",
  "ص",
  "ط",
  "ع",
  "ف",
  "ق",
  "ک",
  "گ",
  "ل",
  "م",
  "ن",
  "و",
  "ه",
  "ی",
  // پلاک سیاسی (D) و کنسولی/خدمات (S)
  "D",
  "S",
  "معلولین",
]

// تبدیل فیلدهای پلاک خودرو به شیء Plate برای کامپوننت LicensePlate
// خودروی «بدون پلاک» (سوابق قبلی) ← null؛ جایش <NoPlateBadge /> نشان داده می‌شود
export function carToPlate(car: Car | null | undefined): Plate | null {
  if (!car || car.has_plate === false || car.plate_first == null) return null
  return {
    twoDigits: String(car.plate_first ?? ""),
    letter: car.plate_letter ?? "ب",
    threeDigits: String(car.plate_second ?? ""),
    region: String(car.plate_region ?? ""),
  }
}

// ─── حسابداری ───────────────────────────────────────────────────────────────

export type TransactionKind = "income" | "expense"
export type PaymentMethod = "cash" | "card" | "transfer" | "cheque"
export type ChequeDirection = "received" | "issued"
export type ChequeStatus = "pending" | "cleared" | "bounced" | "cancelled"

export interface TransactionCategory {
  id: number
  name: string
  kind: TransactionKind
  description: string | null
}

export interface Transaction {
  id: number
  kind: TransactionKind
  kind_display?: string
  title: string
  amount: number
  category: TransactionCategory | null
  payment_method: PaymentMethod
  payment_method_display?: string
  description: string | null
  occurred_at: string
  visit: number | null
  created_at: string
  updated_at: string
}

export interface Cheque {
  id: number
  direction: ChequeDirection
  direction_display?: string
  status: ChequeStatus
  status_display?: string
  amount: number
  cheque_number: string | null
  bank_name: string | null
  counterparty: string | null
  issue_date: string | null
  due_date: string
  cleared_at: string | null
  description: string | null
  is_overdue: boolean
  created_at: string
  updated_at: string
}

export interface ChequeStat {
  count: number
  amount: number
}

export interface AccountingSummary {
  date_from: string
  date_to: string
  income: {
    services: number
    products: number
    discounts: number
    tax: number
    other: number
    total: number
  }
  expense: {
    /** بهای تمام‌شده‌ی کالای فروخته‌شده */
    cogs: number
    manual: number
    /** خرید انبار در این بازه (اطلاعاتی؛ جزو هزینه‌ی سود نیست) */
    purchases: number
    by_category: { category: string; amount: number }[]
    total: number
  }
  gross_profit: number
  profit: number
  cash: {
    received: number
    received_by_method: Partial<Record<PaymentMethod, number>>
    other_income: number
    supplier_paid: number
    manual_expenses: number
    cash_in: number
    cash_out: number
    net: number
  }
  receivables: { count: number; amount: number }
  cheques: {
    due: ChequeStat
    cleared: ChequeStat
    overdue: ChequeStat
    received_pending: ChequeStat
    issued_pending: ChequeStat
  }
}

// ─── انبار (گزارش و ورود کالا) ───────────────────────────────────────────────

export interface StockEntry {
  id: number
  product: Product | null
  quantity: number
  unit_purchase_price: number
  unit_selling_price: number
  supplier: string | null
  supplier_ref: number | null
  description: string | null
  total_cost: number
  created_at: string
}

export interface LowStockItem {
  id: number
  name: string
  code: string
  location: string
  stock: number
  selling_price: number
  purchase_price: number | null
  reorder_level: number | null
  /** تعداد پیشنهادی خرید */
  suggested_qty: number
  last_supplier: string | null
  last_supplier_id: number | null
  last_purchase_at: string | null
}

export interface SlowMovingItem {
  id: number
  name: string
  code: string
  stock: number
  last_sale: string | null
  /** سرمایه‌ی خوابیده (به قیمت خرید) */
  tied_value: number
}

export interface InventoryReport {
  product_count: number
  total_units: number
  /** ارزش موجودی به قیمت فروش */
  total_value: number
  /** ارزش موجودی به قیمت خرید */
  purchase_value: number
  /** سود بالقوه؛ اگر قیمت خرید بعضی کالاها ثبت نشده باشد null */
  potential_margin: number | null
  missing_purchase_price_count: number
  out_of_stock_count: number
  low_stock_threshold: number
  low_stock: LowStockItem[]
  slow_days: number
  slow_moving: SlowMovingItem[]
  slow_moving_count: number
  slow_moving_value: number
}

export type AdjustReason = "count" | "damaged" | "lost" | "returned" | "supplier_return" | "internal" | "other"

export const ADJUST_REASON_LABEL: Record<AdjustReason, string> = {
  count: "انبارگردانی",
  damaged: "خراب / ضایعات",
  lost: "مفقودی",
  returned: "مرجوعی از مشتری",
  supplier_return: "برگشت به تأمین‌کننده",
  internal: "مصرف داخلی",
  other: "سایر",
}

export interface StockAdjustment {
  id: number
  product: number
  product_name: string
  delta: number
  stock_after: number
  reason: AdjustReason
  reason_label: string
  note: string
  created_by_name: string | null
  created_at: string
}

export interface LedgerRow {
  kind: "in" | "out" | "adjust"
  date: string
  qty: number
  unit_price: number | null
  title: string
  note: string
  ref: { type: "stock_entry" | "visit" | "adjustment"; id: number } | null
  balance: number
}

export interface ProductLedger {
  product: Product
  opening_stock: number
  current_stock: number
  total_in: number
  total_out: number
  total_adjust: number
  last_sale: string | null
  rows: LedgerRow[]
}

export interface ImportRowResult {
  row: number
  status: "created" | "updated" | "duplicate" | "error"
  errors?: string[]
  id?: number
  name?: string
  visit_id?: number | null
  car_id?: number | null
  total?: number
  paid?: number
}

export interface ProductImportResult {
  dry_run: boolean
  created: number
  updated: number
  errors: number
  results: ImportRowResult[]
}

export interface VisitImportResult {
  dry_run: boolean
  created: number
  duplicate: number
  error: number
  total_amount: number
  total_paid: number
  results: ImportRowResult[]
}

/** یک ردیف ورود سابقه‌ی قدیمی (همان قرارداد garage/visits/import/) */
export interface VisitImportRow {
  date: string
  plate_first: number | string
  plate_letter: string
  plate_second: number | string
  plate_region: number | string
  /** پلاک را نمی‌دانیم؛ بعداً از «بدون پلاک» ثبت می‌شود */
  plate_unknown?: boolean
  owner_phone?: string
  owner_first_name?: string
  owner_last_name?: string
  car_model?: string
  manufacturing_year?: number | string | null
  mileage?: number | string | null
  next_mileage?: number | string | null
  services: {
    title: string
    price: number | string
    /** سرویس فهرست */
    service_id?: number | null
    /** ساخت سرویس جدید در فهرست با این دسته */
    new_service?: boolean
    category?: string
  }[]
  parts: {
    title?: string
    product_id?: number | null
    quantity: number | string
    /** قیمت فروش آن موقع */
    unit_price?: number | string | null
    /** قیمت خرید آن موقع (اختیاری) */
    unit_purchase_price?: number | string | null
    /** ساخت کالای جدید (موجودی ۰، «فقط سوابق») با این دسته */
    new_product?: boolean
    category?: string
  }[]
  discount?: number | string | null
  /** خالی = تسویه‌ی کامل */
  paid_amount?: number | string | null
  payment_method?: "cash" | "card" | "transfer"
  description?: string
}

// ─── پرداخت، گزارش‌ها و بدهکاران ─────────────────────────────────────────────

export interface Payment {
  id: number
  visit: number
  amount: number
  method: PaymentMethod
  method_display: string
  paid_at: string
  description: string | null
  cheque: number | null
  created_at: string
}

export interface Debtor {
  visit_id: number
  status: VisitStatus
  created_at: string
  invoice_number: number | null
  plate_number: string | null
  car: { plate_first: number | null; plate_letter: string | null; plate_second: number | null; plate_region: number | null } | null
  owner_name: string | null
  owner_phone: string | null
  total_amount: number
  paid_amount: number
  balance: number
}

/** بدهکاران به تفکیک مشتری (accounting/debtors/customers/) */
export interface DebtorVisit {
  visit_id: number
  kind?: "service" | "counter"
  invoice_number: number | null
  status: VisitStatus
  /** فقط ویزیت‌های تحویل‌شده بدهی حساب می‌شوند؛ بقیه هنوز در تعمیرگاه‌اند */
  delivered: boolean
  created_at: string
  delivered_at: string | null
  car: { plate_first: number | null; plate_letter: string | null; plate_second: number | null; plate_region: number | null; model: string | null } | null
  services: { title: string; price: number }[]
  products: { title: string; quantity: number; unit_price: number; total: number }[]
  discount: number
  tax_amount: number
  total_amount: number
  paid_amount: number
  balance: number
}

export interface DebtorCustomer {
  owner_id: string
  name: string | null
  phone: string
  balance: number
  total_amount: number
  paid_amount: number
  visit_count: number
  oldest_date: string
  oldest_days: number
  visits: DebtorVisit[]
}

export interface DebtorCustomersResponse {
  summary: { amount: number; customers: number; visits: number; in_garage_amount: number; in_garage_visits: number }
  customers: DebtorCustomer[]
}

/** بدهی‌های ما (accounting/payables/) */
export interface PayableSupplier {
  id: number
  name: string
  phone: string | null
  balance: number
  total_purchases: number
  total_paid: number
  last_purchase: string | null
  purchases: { date: string; product: string | null; quantity: number; unit_price: number; total: number }[]
  payments: { date: string; amount: number; method: PaymentMethod; description: string | null }[]
}

export interface PayablesResponse {
  summary: { total: number; suppliers: number; cheques: number; salaries: number; overdue_cheques: number }
  suppliers: PayableSupplier[]
  cheques: { id: number; amount: number; due_date: string; days_left: number; counterparty: string | null; cheque_number: string | null; bank_name: string | null; description: string | null }[]
  salaries: { line_id: number; run_id: number; run_title: string; period_end: string; staff_name: string; net: number }[]
}

/** پروفایل کاربرِ واردشده (auth/me/) */
export interface MeProfile extends User {
  date_joined: string
  last_login: string | null
  /** تعداد دستگاه‌هایی که الان با این حساب وارد هستند */
  active_sessions: number
}

export interface TrendPoint {
  date_from: string
  date_to: string
  income: number
  expense: number
  profit: number
  received: number
}

export interface TopItems {
  service_categories?: CategorySales[]
  product_categories?: CategorySales[]
  services: { title: string; count: number; revenue: number }[]
  products: { product_id: number | null; name: string; quantity: number; revenue: number; cost: number; profit: number }[]
}

export interface StaffPerformance {
  staff_id: number
  name: string
  orders: number
  done: number
  revenue: number
  commission_percent: number
  commission: number
}

export interface CashClosing {
  id: number
  date: string
  expected_cash: number
  counted_cash: number
  difference: number
  note: string | null
  created_at: string
}

/** گزارش کامل یک روز (accounting/reports/day/) */
export interface DayVisitRow {
  visit_id: number
  invoice_number: number | null
  status: VisitStatus
  plate: string | null
  car_model: string | null
  customer: string | null
  phone: string | null
  created_at: string
  delivered_at: string | null
  items: string[]
  total: number
  paid: number
  balance: number
}

export interface DayReport {
  date: string
  totals: {
    sales: number
    services: number
    products: number
    discounts: number
    tax: number
    cogs: number
    other_income: number
    expenses: number
    gross_profit: number
    profit: number
    received: number
    received_by_method: Partial<Record<PaymentMethod, number>>
    supplier_paid: number
    purchases: number
    new_debt: number
    admitted: number
    delivered: number
    counter_sales: number
    counter_amount: number
  }
  admitted: DayVisitRow[]
  delivered: DayVisitRow[]
  /** فروش مستقیم کالای انبار (بدون خودرو) */
  counter_sales: DayVisitRow[]
  services: { title: string; count: number; revenue: number; staff: string[] }[]
  service_rows: { title: string; price: number; status: string; staff: string[]; visit_id: number | null; plate: string | null }[]
  staff: { name: string; services: number; revenue: number }[]
  products: { title: string; quantity: number; revenue: number; cost: number; profit: number }[]
  payments: { id: number; visit_id: number; amount: number; method: PaymentMethod; plate: string | null; customer: string | null }[]
  other_income: { id: number; title: string; amount: number; category: string | null; method: string | null; description: string | null }[]
  expenses: { id: number; title: string; amount: number; category: string | null; method: string | null; description: string | null }[]
  supplier_payments: { supplier: string; amount: number; method: string }[]
  purchases: { product: string | null; quantity: number; unit_price: number; total: number; supplier: string | null }[]
  cheques_due: { id: number; direction: "received" | "issued"; amount: number; counterparty: string | null; cheque_number: string | null; bank_name: string | null; status: string }[]
  cheques_cleared: { id: number; direction: "received" | "issued"; amount: number; counterparty: string | null; cheque_number: string | null; bank_name: string | null; status: string }[]
}

export interface DailyReport {
  date: string
  payments_by_method: Partial<Record<PaymentMethod, number>>
  payments_total: number
  other_income: number
  expenses: number
  expected_cash: number
  payments: { id: number; visit: number; amount: number; method: PaymentMethod; method_display: string; plate: string | null }[]
  closing: Omit<CashClosing, "date" | "created_at"> | null
}

// ─── تأمین‌کنندگان ───────────────────────────────────────────────────────────

export interface Supplier {
  id: number
  name: string
  phone: string | null
  description: string | null
  is_active: boolean
  created_at: string
  total_purchases: number
  total_paid: number
  balance: number
}

export interface SupplierPayment {
  id: number
  supplier: number
  amount: number
  method: string
  paid_at: string
  description: string | null
}

// ─── پیامک، سابقه‌ی تغییرات، کاربران پنل ─────────────────────────────────────

export interface NotificationLog {
  id: number
  kind: string
  kind_display: string
  recipient: string
  message: string
  status: "sent" | "failed" | "skipped"
  status_display: string
  error: string | null
  visit: number | null
  created_at: string
}

export interface AuditLog {
  id: number
  user: string | null
  user_phone: string | null
  action: "create" | "update" | "delete"
  action_display: string
  model: string
  model_label: string
  object_id: string
  object_repr: string
  /** {فیلد: [نام فارسی، قبل، بعد]} */
  changes_display?: Record<string, [string, unknown, unknown]>
  changes: Record<string, [unknown, unknown]>
  created_at: string
}

export interface StaffUser {
  id: string
  phone: string
  first_name: string | null
  last_name: string | null
  role: UserRole
  is_active: boolean
  last_login: string | null
}

export interface CarHistory {
  car: Car
  stats: {
    visit_count: number
    total_spent: number
    total_paid: number
    balance: number
    first_visit: string | null
    last_visit: string | null
    avg_days_between_visits: number | null
  }
  other_cars: Car[]
  visits: Visit[]
}

export interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

// ─── تابلوی تعمیرگاه ─────────────────────────────────────────────────────────
export interface BoardStaffLoad {
  id: number
  name: string
  role: string | null
  active_visits: number
  pending: number
  in_progress: number
  done_today: number
}

export interface BoardStats {
  staff: BoardStaffLoad[]
  durations: { title: string; count: number; avg_minutes: number | null; max_minutes: number }[]
  avg_wait_minutes: number | null
  avg_repair_minutes: number | null
  delivered_today: number
  received_today: number
}

// ─── حقوق و دستمزد ───────────────────────────────────────────────────────────
export type PayType = "monthly" | "daily" | "commission"
export const PAY_TYPE_LABEL: Record<PayType, string> = {
  monthly: "حقوق ماهانه",
  daily: "روزمزد",
  commission: "فقط کمیسیون",
}

export interface PayrollSettings {
  commission_basis: "service_price" | "after_discount"
  count_on: "service_date" | "delivered"
  split_mode: "equal" | "full"
  only_done_services: boolean
  parts_commission_enabled: boolean
  parts_commission_basis: "profit" | "sale"
  working_days_per_month: number
  monthly_hours: number
  overtime_multiplier: string
  deduct_absence: boolean
  insurance_employee_percent: string
  insurance_on_commission: boolean
  tax_mode: "none" | "percent"
  tax_percent: string
  tax_exempt_amount: number
  rounding: number
  record_in_accounting: boolean
  updated_at: string
}

export interface TitledAmount {
  title: string
  amount: number
}

export interface StaffPayProfile {
  staff: number
  staff_name: string
  role: string | null
  is_active: boolean
  pay_type: PayType
  base_salary: number
  daily_wage: number
  commission_percent: number
  parts_commission_percent: string
  allowances: TitledAmount[]
  fixed_deductions: TitledAmount[]
  insured: boolean
  insurance_base: number | null
  tax_exempt: boolean
  bank_account: string
  start_date: string | null
  note: string
  updated_at: string
}

export type PayItemKind = "advance" | "bonus" | "overtime" | "absence" | "workday" | "deduction" | "other_income"
export const PAY_ITEM_LABEL: Record<PayItemKind, string> = {
  advance: "مساعده",
  bonus: "پاداش",
  overtime: "اضافه‌کار",
  absence: "غیبت",
  workday: "روز کارکرد",
  deduction: "کسورات / جریمه",
  other_income: "سایر مزایا",
}

export interface PayItem {
  id: number
  staff: number
  staff_name: string
  kind: PayItemKind
  kind_label: string
  amount: number | null
  quantity: string | null
  date: string
  note: string
  payment_method: string
  run: number | null
  run_title: string | null
  settled: boolean
  created_at: string
}

export interface Loan {
  id: number
  staff: number
  staff_name: string
  amount: number
  installment: number
  date: string
  first_installment_date: string | null
  note: string
  payment_method: string
  repaid: number
  remaining: number
  repayments: { id: number; amount: number; date: string; note: string; run: number | null; run_title: string | null }[]
  created_at: string
}

export interface PayLineEntry {
  key: string
  title: string
  amount: number
  detail: string
}

export interface PayCalc {
  staff_id: number
  staff_name: string
  pay_type: PayType
  earnings: PayLineEntry[]
  deductions: PayLineEntry[]
  gross: number
  deductions_total: number
  net: number
  info: {
    services_count: number
    commission_base: number
    parts_base: number
    worked_days: number | null
    absence_days: number
    overtime_hours: number
    bank_account?: string
  }
}

export interface PayRunLine {
  id: number
  staff: number
  staff_name: string
  breakdown: { earnings: PayLineEntry[]; deductions: PayLineEntry[]; info: PayCalc["info"]; pay_type: PayType }
  gross: number
  deductions_total: number
  net: number
  paid: boolean
  paid_at: string | null
  payment_method: string
}

export type PayRunStatus = "draft" | "finalized" | "paid"
export interface PayRun {
  id: number
  title: string
  period_start: string
  period_end: string
  status: PayRunStatus
  status_label: string
  note: string
  created_at: string
  finalized_at: string | null
  lines: PayRunLine[]
  totals: { gross: number; deductions: number; net: number; paid: number; unpaid: number; staff_count: number }
}

// ─── مشتریان ─────────────────────────────────────────────────────────────────
export type CustomerSegment = "vip" | "loyal" | "regular" | "new" | "at_risk" | "lost" | "no_visit"

export interface CustomerRow {
  id: string
  phone: string
  name: string
  tags: string[]
  sms_opt_out: boolean
  has_notes: boolean
  cars: { id: number; plate: string; model: string | null }[]
  visit_count: number
  total_spent: number
  total_paid: number
  balance: number
  first_visit: string | null
  last_visit: string | null
  avg_interval_days: number | null
  days_since_last: number | null
  segment: CustomerSegment
  segment_label: string
}

export interface CustomerListResponse {
  count: number
  page: number
  results: CustomerRow[]
  stats: {
    total: number
    segments: Partial<Record<CustomerSegment, number>>
    active_90: number
    with_debt: number
    receivables: number
    new_30: number
    total_spent: number
  }
  tags: string[]
  segment_labels: Record<CustomerSegment, string>
}

export interface CustomerVisitSummary {
  id: number
  created_at: string
  status: VisitStatus
  is_imported: boolean
  invoice_number: number | null
  car_id: number | null
  plate: string
  items: string[]
  total_amount: number
  paid_amount: number
  balance: number
  current_mileage: number | null
}

export interface CustomerDetail {
  id: string
  phone: string
  first_name: string
  last_name: string
  notes: string
  tags: string[]
  sms_opt_out: boolean
  date_joined: string
  summary: CustomerRow | null
  cars: Car[]
  visits: CustomerVisitSummary[]
  sms: { id: number; kind: string; message: string; status: string; created_at: string }[]
}

export interface SmsCampaignResult {
  dry_run: boolean
  recipients: number
  skipped: number
  sent: number
  failed: number
  sample: string | null
  parts: number
}

// ─── داده‌ی نمودارهای حسابداری ───────────────────────────────────────────────
export interface ChartData {
  date_from: string
  date_to: string
  daily: { date: string; sales: number; visits: number; received: number }[]
  heatmap: { days: number; weekdays: string[]; hours: number[]; grid: number[][]; weekday_totals: number[] }
  aging: { label: string; min: number; max: number | null; amount: number; count: number }[]
  cheques: {
    weeks: { start: string; end: string; received: number; issued: number; received_count: number; issued_count: number }[]
    overdue: { received: number; issued: number; received_count: number; issued_count: number }
  }
  by_model: { name: string; revenue: number; cost: number; profit: number; visits: number }[]
  by_segment: { segment: CustomerSegment; label: string; revenue: number; visits: number }[]
}

// ─── تنظیمات پیامک ───────────────────────────────────────────────────────────

/** auto خودکار، manual با تأیید (منتظر می‌ماند تا «ارسال» بزنید)، off خاموش */
export type SmsMode = "auto" | "manual" | "off"

export interface SmsEventSetting {
  key: "visit_check_in" | "visit_repairing" | "visit_ready" | "visit_delivered" | "service_reminder"
  label: string
  hint: string
  mode: SmsMode
  template: string
  default_mode: SmsMode
  default_template: string
}

export interface SmsSettingsData {
  /** کلید کل سامانه در تنظیمات سرور (SMS_ENABLED)؛ از پنل عوض نمی‌شود */
  sms_enabled: boolean
  provider: string
  garage_name: string
  modes: { value: SmsMode; label: string }[]
  events: SmsEventSetting[]
}

export interface PendingSms {
  id: number
  kind: string
  kind_display: string
  recipient: string
  message: string
  created_at: string
  visit_id: number | null
  visit_status: string | null
  plate: string | null
  customer: string | null
}

// ─── سوابق قبلی «بدون پلاک» ─────────────────────────────────────────────────
export interface MissingPlateCar {
  id: number
  plate: string
  owner: string | null
  owner_phone: string | null
  owner_first_name: string
  owner_last_name: string
  model: string | null
  year: number | null
  visit_count: number
  visits: { id: number; date: string; is_imported: boolean; total_amount: number; mileage: number | null; items: string[]; description: string | null }[]
}

export interface SetPlateResult {
  /** فقط در dry_run: خودرویی که همین پلاک را دارد (سوابق به آن منتقل می‌شود) */
  merge_into?: { id: number; plate: string; owner: string | null; model: string | null; year: number | null; visit_count: number } | null
  merged?: boolean
  owner_conflict?: boolean
  moved_visits?: number
  car: { id: number; plate: string; owner: string | null; model: string | null; year: number | null; visit_count: number }
}
