// موتور WASM مدل پلاک (onnxruntime-web) را از node_modules به public/ort کپی می‌کند.
// بعد از هر npm install خودکار اجرا می‌شود (postinstall)؛ این فایل‌ها در گیت نیستند.
import { copyFileSync, existsSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const src = join(root, "node_modules/onnxruntime-web/dist")
const dst = join(root, "public/ort")
const files = ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]

if (!existsSync(src)) {
  console.warn("copy-ort: onnxruntime-web not installed, skipping")
} else {
  mkdirSync(dst, { recursive: true })
  for (const f of files) copyFileSync(join(src, f), join(dst, f))
  console.log("copy-ort: copied", files.join(", "))
}

// خواننده‌ی بارکد (zxing-wasm) برای مرورگرهایی که BarcodeDetector ندارند (آیفون، فایرفاکس، کروم کامپیوتر).
// فایل از سرور خودمان بارگذاری می‌شود، نه CDN خارجی (ممکن است در دسترس نباشد).
const zx = join(root, "node_modules/zxing-wasm/dist/reader/zxing_reader.wasm")
if (existsSync(zx)) {
  mkdirSync(join(root, "public/zxing"), { recursive: true })
  copyFileSync(zx, join(root, "public/zxing/zxing_reader.wasm"))
  console.log("copy-ort: copied zxing_reader.wasm")
}
