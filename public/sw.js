/*
 * سرویس‌ورکر سامانه: عمداً چیزی از برنامه را کش نمی‌کند (داده‌ها همیشه تازه از سرور می‌آیند
 * و بعد از هر دیپلوی نسخه‌ی کهنه نمی‌ماند). فقط وقتی اینترنت/سرور در دسترس نیست،
 * به‌جای صفحه‌ی خطای مرورگر، صفحه‌ی «اتصال برقرار نیست» نشان داده می‌شود.
 */
const CACHE = "offline-v1"
const OFFLINE_URL = "/offline.html"

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll([OFFLINE_URL, "/icon-192.png"])).then(() => self.skipWaiting()),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener("fetch", (event) => {
  const req = event.request
  if (req.method !== "GET") return
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)))
    return
  }
  // آیکون صفحه‌ی آفلاین
  if (new URL(req.url).pathname === "/icon-192.png") {
    event.respondWith(fetch(req).catch(() => caches.match(req)))
  }
})
