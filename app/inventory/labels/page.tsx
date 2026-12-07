"use client"

import { RequireAdmin } from "@/components/require-admin"
import { LabelsPrinter } from "@/components/inventory/labels-printer"

export default function LabelsPage() {
  return (
    <RequireAdmin roles={["admin", "reception", "accountant"]} bare>
      <LabelsPrinter />
    </RequireAdmin>
  )
}
