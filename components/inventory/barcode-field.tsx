"use client"

/**
 * فیلد «بارکد» فرم کالا: تایپ، بارکدخوان USB (مثل کیبورد) یا اسکن با دوربین گوشی.
 * بارکد کارخانه‌ای روی بسته‌بندی به کالا اختصاص داده می‌شود تا در فروش مستقیم و انبار با اسکن پیدا شود.
 */
import { useState } from "react"
import { ScanLine, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { BarcodeScanDialog } from "@/components/inventory/barcode-scan-dialog"
import { toEn } from "@/lib/format"

export function BarcodeField({ value, onChange, id = "product-barcode" }: { value: string; onChange: (v: string) => void; id?: string }) {
  const [scanOpen, setScanOpen] = useState(false)
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>بارکد <span className="text-xs text-muted-foreground">(روی بسته‌بندی)</span></Label>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Input
            id={id}
            dir="ltr"
            autoComplete="off"
            value={value}
            onChange={(e) => onChange(toEn(e.target.value))}
            // بارکدخوان USB بعد از کد Enter می‌زند؛ نباید فرم را بفرستد
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault() }}
            placeholder="اسکن کنید یا بنویسید"
            className={value ? "pl-9" : undefined}
          />
          {value && (
            <button type="button" aria-label="پاک کردن بارکد" onClick={() => onChange("")}
              className="absolute left-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="size-4" />
            </button>
          )}
        </div>
        <Button type="button" variant="outline" className="shrink-0 gap-1.5" onClick={() => setScanOpen(true)}>
          <ScanLine className="size-4" /> اسکن
        </Button>
      </div>
      <BarcodeScanDialog
        open={scanOpen}
        onOpenChange={setScanOpen}
        title="اسکن بارکد کالا"
        onDetected={(code) => { onChange(code) }}
      />
    </div>
  )
}
