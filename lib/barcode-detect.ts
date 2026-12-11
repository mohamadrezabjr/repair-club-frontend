/**
 * خواندن بارکد از تصویر/ویدیو، روی همه‌ی مرورگرها.
 *
 * اگر مرورگر BarcodeDetector داخلی دارد (کروم اندروید) همان استفاده می‌شود؛ وگرنه (آیفون، فایرفاکس،
 * کروم کامپیوتر) کتابخانه‌ی barcode-detector (‏ZXing، مجوز MIT) با فایل wasm از سرور خودمان
 * (public/zxing، کپی‌شده در postinstall) — نه CDN خارجی.
 */
export interface BarcodeResult {
  rawValue: string
  format: string
}
export interface Detector {
  detect(source: ImageBitmapSource | HTMLVideoElement | HTMLCanvasElement): Promise<BarcodeResult[]>
}

// برچسب‌های خودمان Code128 هستند؛ کالاهای کارخانه‌ای معمولاً EAN-13/UPC
const FORMATS = ["code_128", "ean_13", "ean_8", "upc_a", "upc_e", "code_39", "code_93", "itf", "codabar", "qr_code", "data_matrix"]

let cached: Promise<Detector> | null = null

export function getBarcodeDetector(): Promise<Detector> {
  cached ??= (async () => {
    type NativeCtor = (new (o?: { formats?: string[] }) => Detector) & { getSupportedFormats?: () => Promise<string[]> }
    const Native = (globalThis as unknown as { BarcodeDetector?: NativeCtor }).BarcodeDetector
    if (Native) {
      try {
        const supported = (await Native.getSupportedFormats?.()) ?? []
        const formats = FORMATS.filter((f) => supported.includes(f))
        if (formats.includes("code_128") && formats.includes("ean_13")) return new Native({ formats })
      } catch {
        /* به کتابخانه برمی‌گردیم */
      }
    }
    const { BarcodeDetector, prepareZXingModule } = await import("barcode-detector/ponyfill")
    prepareZXingModule({
      overrides: {
        locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `${location.origin}/zxing/zxing_reader.wasm` : prefix + path),
      },
    })
    return new BarcodeDetector({ formats: FORMATS as never }) as unknown as Detector
  })()
  cached.catch(() => { cached = null })
  return cached
}
