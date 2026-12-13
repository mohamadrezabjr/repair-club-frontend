"use client"

/** ثبت سرویس‌ورکر (فقط نسخه‌ی ساخته‌شده؛ در حالت توسعه با بارگذاری خودکار تداخل دارد). */
import { useEffect } from "react"

export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return
    navigator.serviceWorker.register("/sw.js").catch(() => {})
  }, [])
  return null
}
