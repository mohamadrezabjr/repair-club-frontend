import type { MetadataRoute } from "next"

/**
 * مانیفست وب‌اپ: نصب از کروم («افزودن به صفحه‌ی اصلی») و پایه‌ی اپ اندروید (TWA، پوشه‌ی repair-club-android).
 * اگر نام، رنگ یا آیکون عوض شد، APK را هم دوباره بسازید تا صفحه‌ی آغاز و آیکون اپ یکی بماند.
 */
export default function manifest(): MetadataRoute.Manifest {
  const icon = [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }]
  return {
    id: "/",
    name: "مدیریت تعمیرگاه",
    short_name: "تعمیرگاه",
    description: "سامانه مدیریت تعمیرگاه خودرو — پذیرش، انبار، فروش و حسابداری",
    lang: "fa",
    dir: "rtl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f3821d",
    theme_color: "#f3821d",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // نگه‌داشتن آیکون اپ ← میان‌بُرها
    shortcuts: [
      { name: "پذیرش و خودروها", short_name: "پذیرش", url: "/garage", icons: icon },
      { name: "فروش مستقیم", short_name: "فروش", url: "/sales", icons: icon },
      { name: "انبار و قطعات", short_name: "انبار", url: "/inventory", icons: icon },
    ],
  }
}
