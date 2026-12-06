import type { UserRole } from "@/lib/types"

export const PANEL_ROLES: UserRole[] = ["admin", "reception", "accountant"]

export const ROLE_LABEL: Record<UserRole, string> = {
  admin: "مدیر",
  reception: "پذیرش",
  accountant: "حسابدار",
  user: "مشتری",
}

/** هر بخش برای کدام نقش‌ها قابل مشاهده است (ویرایش را سرور کنترل می‌کند) */
export const SECTION_ROLES = {
  garage: ["admin", "reception", "accountant"],
  inventory: ["admin", "reception", "accountant"],
  accounting: ["admin", "accountant"],
  admin: ["admin"],
} satisfies Record<string, UserRole[]>

export function hasRole(role: UserRole | undefined | null, allowed: UserRole[]): boolean {
  return !!role && allowed.includes(role)
}
