"use client"

import { RequireAdmin } from "@/components/require-admin"
import { WorkshopBoard } from "@/components/board/workshop-board"

export default function BoardPage() {
  return (
    <RequireAdmin roles={["admin", "reception", "accountant"]}>
      <WorkshopBoard />
    </RequireAdmin>
  )
}
