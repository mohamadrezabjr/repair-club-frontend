import path from "node:path"
import { fileURLToPath } from "node:url"

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  // سرور دوم توسعه (آزمایشگاه پلاک) کنار سرور گوشی، با پوشه‌ی ساخت جدا
  distDir: process.env.NEXT_DIST_DIR || '.next',
  images: {
    unoptimized: true,
  },
  // دسترسی از گوشی در شبکه‌ی محلی (فقط حالت توسعه)
  allowedDevOrigins: ['127.0.0.1', '192.168.*.*', '10.*.*.*'],
  // مسیرهای Django با «/» تمام می‌شوند؛ Next نباید آن را حذف یا ریدایرکت کند
  skipTrailingSlashRedirect: true,
  // تست با گوشی روی HTTPS: صفحه‌ی امن نمی‌تواند مستقیم http://…:8000 را صدا بزند،
  // پس درخواست‌های /api/… از همین سرور Next به بک‌اند فرستاده می‌شوند.
  // (فقط وقتی NEXT_PUBLIC_API_BASE_URL=/api/ باشد استفاده می‌شود.)
  // «جداسازی میان‌مبدأ» تا موتور مدل پلاک بتواند از چند هسته‌ی پردازنده هم‌زمان استفاده کند
  // (SharedArrayBuffer). حالت credentialless منابع بیرونی و تصاویر را خراب نمی‌کند.
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        { key: 'Cross-Origin-Embedder-Policy', value: 'credentialless' },
      ],
    }]
  },
  async rewrites() {
    const backend = process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:8000'
    return [
      { source: '/api/:path(.*)', destination: `${backend}/:path` },
      { source: '/media/:path(.*)', destination: `${backend}/media/:path` },
    ]
  },
  // نشانگر شناور «N» نکست (فقط حالت توسعه) خاموش: روی گوشی روی سربرگ و منوها می‌افتاد.
  // خطاهای ساخت/اجرا همچنان به‌صورت پنجره‌ی خطا نشان داده می‌شوند.
  devIndicators: false,
  // ریشه‌ی پروژه صریح تعیین می‌شود؛ وگرنه به خاطر package-lock.json در پوشه‌ی خانه،
  // Turbopack کل پوشه‌ی خانه را ریشه فرض می‌کند و کامپایل خیلی کند می‌شود.
  turbopack: {
    root: path.dirname(fileURLToPath(import.meta.url)),
  },
}

export default nextConfig
