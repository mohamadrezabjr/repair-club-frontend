"use client"

import { RequireAdmin } from "@/components/require-admin"
import { ServicesCatalogPage } from "@/components/services/services-catalog-page"
import { SECTION_ROLES } from "@/lib/roles"

export default function Page() {
  return (
    <RequireAdmin roles={SECTION_ROLES.garage}>
      <ServicesCatalogPage />
    </RequireAdmin>
  )
}
