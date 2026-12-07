"use client"

import { RequireAdmin } from "@/components/require-admin"
import { CustomersPage } from "@/components/customers/customers-page"

export default function Page() {
  return (
    <RequireAdmin roles={["admin", "reception", "accountant"]}>
      <CustomersPage />
    </RequireAdmin>
  )
}
