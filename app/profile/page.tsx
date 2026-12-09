"use client"

import { RequireAdmin } from "@/components/require-admin"
import { ProfilePage } from "@/components/profile/profile-page"

export default function Page() {
  return (
    <RequireAdmin roles={["admin", "reception", "accountant"]}>
      <ProfilePage />
    </RequireAdmin>
  )
}
