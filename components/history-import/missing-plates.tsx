"use client"

/**
 * زبانه‌ی «بدون پلاک» در ورود سوابق قبلی: سوابقی که پلاکشان معلوم نبود.
 * برای هر خودرو «ثبت پلاک» → اگر آن پلاک قبلاً ثبت شده، سوابق به پرونده‌اش منتقل می‌شود.
 */
import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { CalendarDays, CheckCircle2, Search, User as UserIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { NoPlateBadge } from "@/components/no-plate-badge"
import { SetPlateDialog } from "@/components/set-plate-dialog"
import { OwnerDialog } from "@/components/owner-dialog"
import { fetchMissingPlateCars } from "@/lib/api"
import { formatToman, matchesSearch, toFa } from "@/lib/format"
import { formatJalaliDate } from "@/lib/jalali"
import type { MissingPlateCar } from "@/lib/types"

export const MISSING_PLATES_KEY = "missing-plate-cars"

export function MissingPlates() {
  const { data, isLoading, mutate } = useSWR(MISSING_PLATES_KEY, fetchMissingPlateCars)
  const [q, setQ] = useState("")
  const [editing, setEditing] = useState<MissingPlateCar | null>(null)
  const [ownerOf, setOwnerOf] = useState<MissingPlateCar | null>(null)
  const items = (data?.items ?? []).filter((c) =>
    matchesSearch(q, c.owner, c.model, ...c.visits.flatMap((v) => [...v.items, v.description])),
  )

  if (isLoading) return <p className="py-10 text-center text-sm text-muted-foreground">در حال بارگذاری…</p>

  if (!data?.count) {
    return (
      <Card className="items-center gap-2 p-8 text-center">
        <CheckCircle2 className="size-8 text-chart-2" />
        <p className="font-semibold">سابقه‌ی بدون پلاکی نیست</p>
        <p className="max-w-md text-sm text-muted-foreground">
          اگر هنگام ورود سابقه «پلاک را نمی‌دانم» را بزنید، آن سابقه اینجا می‌آید تا هر وقت پلاک معلوم شد ثبتش کنید.
        </p>
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {toFa(data.count)} خودرو بدون پلاک. با ثبت پلاک، اگر آن خودرو قبلاً ثبت شده باشد سوابق خودکار به پرونده‌اش منتقل می‌شود.
        </p>
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجو: مالک، خودرو، سرویس…" className="h-10 pr-9" />
        </div>
      </div>

      <ul className="grid gap-3 md:grid-cols-2">
        {items.map((c) => {
          const total = c.visits.reduce((s, v) => s + v.total_amount, 0)
          return (
            <li key={c.id}>
              <Card className="h-full gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold">
                      {[c.model, c.year ? toFa(c.year) : null].filter(Boolean).join(" ") || "مدل نامشخص"}
                    </p>
                    <button
                      type="button"
                      onClick={() => setOwnerOf(c)}
                      className="flex min-h-8 items-center gap-1 text-start text-xs text-muted-foreground hover:text-foreground"
                    >
                      <UserIcon className="size-3.5 shrink-0" />
                      <span className="truncate" dir="auto">{c.owner ? toFa(c.owner) : "مالک نامشخص"}</span>
                      <span className="shrink-0 text-primary">· {c.owner ? "ویرایش" : "ثبت مالک"}</span>
                    </button>
                  </div>
                  <NoPlateBadge size="sm" className="shrink-0" />
                </div>

                <ul className="space-y-1.5 border-t border-border pt-2 text-sm">
                  {c.visits.map((v) => (
                    <li key={v.id} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                          <CalendarDays className="size-3.5" /> {formatJalaliDate(v.date)}
                          {v.mileage ? <> · {toFa(v.mileage.toLocaleString("en-US"))} کیلومتر</> : null}
                        </p>
                        <p className="truncate">{v.items.filter(Boolean).join("، ") || "—"}</p>
                      </div>
                      <span className="shrink-0 tabular-nums">{formatToman(v.total_amount)}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3">
                  <Link href={`/garage/cars/${c.id}`} className="text-xs text-muted-foreground hover:text-foreground">
                    پرونده · جمع {formatToman(total)}
                  </Link>
                  <Button className="h-10" onClick={() => setEditing(c)}>ثبت پلاک</Button>
                </div>
              </Card>
            </li>
          )
        })}
      </ul>
      {items.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">موردی با این جستجو پیدا نشد.</p>}

      {ownerOf && (
        <OwnerDialog
          carId={ownerOf.id}
          current={ownerOf.owner_phone ? { phone: ownerOf.owner_phone, first_name: ownerOf.owner_first_name, last_name: ownerOf.owner_last_name } : null}
          open={!!ownerOf}
          onOpenChange={(v) => !v && setOwnerOf(null)}
          onDone={() => mutate()}
        />
      )}

      {editing && (
        <SetPlateDialog
          carId={editing.id}
          open={!!editing}
          onOpenChange={(v) => !v && setEditing(null)}
          summary={toFa(`${[editing.model, editing.owner].filter(Boolean).join(" · ") || "خودروی بدون پلاک"} — ${editing.visits.length} سابقه`)}
          onDone={() => mutate()}
        />
      )}
    </div>
  )
}
