"use client"

import { RequireAdmin } from "@/components/require-admin"
import { SmsSettingsPage } from "@/components/settings/sms-settings-page"

export default function Page() {
  return (
    <RequireAdmin roles={["admin"]}>
      <SmsSettingsPage />
    </RequireAdmin>
  )
}
