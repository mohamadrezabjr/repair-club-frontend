"use client"

/**
 * تابلوی تعمیرگاه: خودروهای داخل تعمیرگاه در ستون‌های «در نوبت / در حال تعمیر / آماده تحویل».
 * دسکتاپ: کشیدن و رها کردن کارت بین ستون‌ها. موبایل: یک ستون در هر لحظه + دکمه‌ی «مرحله‌ی بعد».
 * هر کارت: پلاک، مالک، سرویس‌کاران، پیشرفت سرویس‌ها و مدت‌زمان در همین مرحله.
 */
import { useEffect, useMemo, useState } from "react"
import useSWR from "swr"
import {
  AlarmClock,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Hourglass,
  KanbanSquare,
  Loader2,
  PackageCheck,
  RefreshCw,
  Timer,
  User as UserIcon,
  Users,
  Wrench,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { LicensePlate } from "@/components/license-plate"
import { NoPlateBadge } from "@/components/no-plate-badge"
import { VisitDetailSheet } from "@/components/visit-detail-sheet"
import { fetchBoardStats, fetchVisitsByStatus, updateVisit } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/errors"
import { carModelLabel, formatMinutes, toFa } from "@/lib/format"
import { carToPlate, type Visit, type VisitStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

type Col = "queued" | "repairing" | "ready"
const COLUMNS: { key: Col; title: string; icon: React.ReactNode; tone: string; next?: { to: VisitStatus; label: string } }[] = [
  { key: "queued", title: "در نوبت", icon: <Hourglass className="size-4" />, tone: "text-chart-3", next: { to: "repairing", label: "شروع تعمیر" } },
  { key: "repairing", title: "در حال تعمیر", icon: <Wrench className="size-4" />, tone: "text-primary", next: { to: "ready", label: "آماده شد" } },
  { key: "ready", title: "آماده‌ی تحویل", icon: <PackageCheck className="size-4" />, tone: "text-chart-2" },
]

function sinceStage(v: Visit): string {
  if (v.status === "ready") return v.ready_at ?? v.updated_at
  if (v.status === "repairing") return v.started_at ?? v.updated_at
  return v.created_at
}

function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

export function WorkshopBoard() {
  const { data: visits = [], isLoading, mutate } = useSWR<Visit[]>(
    "board-visits",
    () => fetchVisitsByStatus(["queued", "repairing", "ready"]),
    { refreshInterval: 30_000 },
  )
  const { data: stats, mutate: mutateStats } = useSWR("board-stats", fetchBoardStats, { refreshInterval: 60_000 })
  const [openId, setOpenId] = useState<number | null>(null)
  const [mobileCol, setMobileCol] = useState<Col>("repairing")
  const [staffFilter, setStaffFilter] = useState<number | null>(null)
  const [dragId, setDragId] = useState<number | null>(null)
  const [overCol, setOverCol] = useState<Col | null>(null)
  const [movingId, setMovingId] = useState<number | null>(null)
  const now = useNow()

  const filtered = useMemo(
    () =>
      staffFilter == null
        ? visits
        : visits.filter(
            (v) => v.staff.some((s) => s.id === staffFilter) || v.service_orders.some((so) => so.staff.some((s) => s.id === staffFilter)),
          ),
    [visits, staffFilter],
  )
  const byCol = useMemo(() => {
    const m: Record<Col, Visit[]> = { queued: [], repairing: [], ready: [] }
    for (const v of filtered) if (v.status in m) m[v.status as Col].push(v)
    for (const k of Object.keys(m) as Col[]) m[k].sort((a, b) => +new Date(sinceStage(a)) - +new Date(sinceStage(b)))
    return m
  }, [filtered])
  const openVisit = visits.find((v) => v.id === openId) ?? null

  function refresh() {
    mutate()
    mutateStats()
  }

  async function move(v: Visit, to: VisitStatus) {
    if (v.status === to) return
    setMovingId(v.id)
    // به‌روزرسانی خوش‌بینانه تا کارت فوراً جابه‌جا شود
    mutate((list) => list?.map((x) => (x.id === v.id ? { ...x, status: to, updated_at: new Date().toISOString() } : x)), false)
    try {
      await updateVisit(v.id, { status: to })
      toast.success(to === "ready" ? "آماده‌ی تحویل شد — پیامک برای مشتری ارسال می‌شود" : "وضعیت به‌روز شد")
    } catch (e) {
      toast.error(getApiErrorMessage(e, "خطا در تغییر وضعیت"))
    } finally {
      setMovingId(null)
      refresh()
    }
  }

  const avgFor = (col: Col) => (col === "queued" ? stats?.avg_wait_minutes : col === "repairing" ? stats?.avg_repair_minutes : null)

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground lg:hidden">
              <KanbanSquare className="size-5" />
            </div>
            <div>
              <h1 className="text-base font-bold sm:text-xl">تابلوی تعمیرگاه</h1>
              <p className="hidden text-sm text-muted-foreground sm:block">چه خودرویی دست کیست و در چه مرحله‌ای</p>
            </div>
          </div>
          <Button variant="outline" size="icon" onClick={refresh} aria-label="به‌روزرسانی">
            <RefreshCw className="size-4" />
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-4">
        {/* آمار امروز */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <MiniStat icon={<Clock className="size-4" />} label="پذیرش امروز" value={toFa(stats?.received_today ?? 0)} />
          <MiniStat icon={<CheckCircle2 className="size-4" />} label="تحویل امروز" value={toFa(stats?.delivered_today ?? 0)} />
          <MiniStat icon={<Hourglass className="size-4" />} label="میانگین انتظار تا شروع" value={formatMinutes(stats?.avg_wait_minutes)} />
          <MiniStat icon={<Timer className="size-4" />} label="میانگین زمان تعمیر" value={formatMinutes(stats?.avg_repair_minutes)} />
        </div>

        {/* سرویس‌کاران */}
        {!!stats?.staff.length && (
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
            {stats.staff.map((s) => {
              const active = staffFilter === s.id
              const busy = s.pending + s.in_progress
              return (
                <button
                  key={s.id}
                  onClick={() => setStaffFilter(active ? null : s.id)}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-right text-sm transition-colors",
                    active ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-muted/50",
                  )}
                >
                  <span className={cn("flex size-8 items-center justify-center rounded-full text-xs font-bold",
                    busy === 0 ? "bg-chart-2/15 text-chart-2" : busy >= 4 ? "bg-destructive/15 text-destructive" : "bg-chart-3/15 text-chart-3")}>
                    {toFa(busy)}
                  </span>
                  <span>
                    <span className="block font-medium">{s.name}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {busy === 0 ? "آزاد" : `${toFa(s.in_progress)} در دست · ${toFa(s.pending)} منتظر`} · امروز {toFa(s.done_today)} کار
                    </span>
                  </span>
                  {active && <X className="size-3.5 text-muted-foreground" />}
                </button>
              )
            })}
          </div>
        )}

        {/* انتخاب ستون — موبایل */}
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1 md:hidden">
          {COLUMNS.map((c) => (
            <button
              key={c.key}
              onClick={() => setMobileCol(c.key)}
              className={cn("flex min-h-10 items-center justify-center gap-1 rounded-lg text-xs", mobileCol === c.key ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}
            >
              {c.title} <span className="rounded-full bg-muted-foreground/15 px-1.5">{toFa(byCol[c.key].length)}</span>
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-20"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {COLUMNS.map((c) => (
              <section
                key={c.key}
                className={cn(
                  "rounded-2xl border border-border bg-muted/30 p-2.5 transition-colors md:block",
                  mobileCol === c.key ? "block" : "hidden",
                  overCol === c.key && dragId != null && "border-primary bg-primary/5",
                )}
                onDragOver={(e) => { e.preventDefault(); setOverCol(c.key) }}
                onDragLeave={() => setOverCol((o) => (o === c.key ? null : o))}
                onDrop={(e) => {
                  e.preventDefault()
                  setOverCol(null)
                  const v = visits.find((x) => x.id === dragId)
                  setDragId(null)
                  if (v) move(v, c.key)
                }}
              >
                <h2 className={cn("mb-2 flex items-center gap-1.5 px-1 text-sm font-semibold", c.tone)}>
                  {c.icon} {c.title}
                  <span className="text-muted-foreground">({toFa(byCol[c.key].length)})</span>
                </h2>
                <div className="space-y-2">
                  {byCol[c.key].length === 0 && (
                    <p className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                      {dragId != null ? "اینجا رها کنید" : "خالی"}
                    </p>
                  )}
                  {byCol[c.key].map((v) => (
                    <BoardCard
                      key={v.id}
                      visit={v}
                      now={now}
                      avgMinutes={avgFor(c.key) ?? null}
                      next={c.next}
                      moving={movingId === v.id}
                      onOpen={() => setOpenId(v.id)}
                      onNext={() => (c.next ? move(v, c.next.to) : setOpenId(v.id))}
                      onDragStart={() => setDragId(v.id)}
                      onDragEnd={() => { setDragId(null); setOverCol(null) }}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

        {/* زمان واقعی کارها */}
        {!!stats?.durations.length && (
          <Card className="gap-2 p-4">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold"><AlarmClock className="size-4" /> هر کار واقعاً چقدر طول می‌کشد؟ <span className="font-normal text-muted-foreground">(۹۰ روز اخیر)</span></h2>
            <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
              {stats.durations.map((d) => (
                <div key={d.title} className="flex items-center justify-between gap-2 border-b border-border/60 py-1.5 text-sm">
                  <span className="truncate">{d.title} <span className="text-xs text-muted-foreground">({toFa(d.count)} بار)</span></span>
                  <span className="shrink-0 font-medium">{formatMinutes(d.avg_minutes)}</span>
                </div>
              ))}
            </div>
          </Card>
        )}
      </main>

      <VisitDetailSheet visit={openVisit} open={!!openVisit} onOpenChange={(o) => !o && setOpenId(null)} onUpdate={refresh} />
    </div>
  )
}

function MiniStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2">
      <p className="flex items-center gap-1 text-[11px] text-muted-foreground">{icon}{label}</p>
      <p className="mt-0.5 text-sm font-bold">{value}</p>
    </div>
  )
}

function BoardCard({
  visit: v,
  now,
  avgMinutes,
  next,
  moving,
  onOpen,
  onNext,
  onDragStart,
  onDragEnd,
}: {
  visit: Visit
  now: number
  avgMinutes: number | null
  next?: { to: VisitStatus; label: string }
  moving: boolean
  onOpen: () => void
  onNext: () => void
  onDragStart: () => void
  onDragEnd: () => void
}) {
  const plate = carToPlate(v.car)
  const owner = v.car?.owner
  const ownerName = [owner?.profile?.first_name, owner?.profile?.last_name].filter(Boolean).join(" ")
  const elapsed = Math.max(0, (now - +new Date(sinceStage(v))) / 60000)
  const late = avgMinutes != null && avgMinutes > 0 && elapsed > avgMinutes * 2
  const done = v.service_orders.filter((s) => s.status === "done").length
  const total = v.service_orders.length
  const staff = new Map<number, string>()
  for (const s of v.staff) staff.set(s.id, s.first_name)
  for (const so of v.service_orders) for (const s of so.staff) staff.set(s.id, s.first_name)
  const working = v.service_orders.find((s) => s.status === "in-progress")

  return (
    <article
      draggable
      onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; onDragStart() }}
      onDragEnd={onDragEnd}
      className={cn("rounded-xl border bg-card p-3 shadow-sm transition-shadow hover:shadow-md", late ? "border-destructive/50" : "border-border", moving && "opacity-60")}
    >
      <button onClick={onOpen} className="block w-full text-right">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{v.car?.model ? carModelLabel(v.car.model) : "خودرو"}</p>
            <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
              <UserIcon className="size-3" /> {ownerName || (owner?.phone ? toFa(owner.phone) : "بدون مالک")}
            </p>
          </div>
          {plate ? <LicensePlate plate={plate} size="sm" /> : v.car && <NoPlateBadge size="sm" />}
        </div>

        {total > 0 && (
          <div className="mt-2">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="truncate">{working ? `در حال: ${working.title || working.service?.title || "سرویس"}` : "سرویس‌ها"}</span>
              <span>{toFa(done)}/{toFa(total)}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-chart-2 transition-all" style={{ width: `${(done / total) * 100}%` }} />
            </div>
          </div>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className={cn("flex items-center gap-1 rounded-full px-2 py-0.5", late ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground")}>
            <Clock className="size-3" /> {formatMinutes(elapsed)}
          </span>
          {v.approval_status === "pending" && <Badge variant="outline" className="border-chart-3/50 text-[10px] text-chart-3">منتظر تأیید مشتری</Badge>}
          {[...staff.values()].map((n, i) => (
            <span key={i} className="flex items-center gap-0.5 rounded-full bg-primary/10 px-2 py-0.5 text-primary"><Users className="size-3" />{n}</span>
          ))}
        </div>
      </button>

      <Button size="sm" variant={next ? "outline" : "default"} className="mt-2.5 h-9 w-full gap-1" disabled={moving} onClick={onNext}>
        {moving ? <Loader2 className="size-4 animate-spin" /> : next ? <ArrowLeft className="size-4" /> : <PackageCheck className="size-4" />}
        {next ? next.label : "تحویل و تسویه"}
      </Button>
    </article>
  )
}
