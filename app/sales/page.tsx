"use client"

import { RequireAdmin } from "@/components/require-admin"
import { CounterSalePage } from "@/components/sales/counter-sale-page"

export default function Page() {
  return (
    <RequireAdmin roles={["admin", "reception", "accountant"]}>
      <CounterSalePage />
    </RequireAdmin>
  )
}
