/**
 * جای پلاک برای خودروی «بدون پلاک» (سوابق قبلی که پلاکشان معلوم نبود).
 * پلاک از «ورود سوابق قبلی ← بدون پلاک» یا صفحه‌ی خودرو ثبت می‌شود.
 */
import { CircleHelp } from "lucide-react"
import { cn } from "@/lib/utils"

export function NoPlateBadge({ size = "md", className }: { size?: "sm" | "md"; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border-2 border-dashed border-amber-500/60 bg-amber-500/10 font-semibold text-amber-700 dark:text-amber-400",
        size === "sm" ? "h-7 px-2 text-xs" : "h-9 px-3 text-sm",
        className,
      )}
    >
      <CircleHelp className={size === "sm" ? "size-3.5" : "size-4"} />
      بدون پلاک
    </span>
  )
}
