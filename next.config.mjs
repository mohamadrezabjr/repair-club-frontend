import path from "node:path"
import { fileURLToPath } from "node:url"

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  allowedDevOrigins: ['127.0.0.1'],
  // نشانگر Next (فقط حالت توسعه) روی منوی پایین موبایل نیفتد
  devIndicators: { position: 'top-left' },
  // ریشه‌ی پروژه صریح تعیین می‌شود؛ وگرنه به خاطر package-lock.json در پوشه‌ی خانه،
  // Turbopack کل پوشه‌ی خانه را ریشه فرض می‌کند و کامپایل خیلی کند می‌شود.
  turbopack: {
    root: path.dirname(fileURLToPath(import.meta.url)),
  },
}

export default nextConfig
