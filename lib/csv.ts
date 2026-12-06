/**
 * ابزار سبک CSV برای ورود/خروج اکسل:
 * - BOM و جداکننده‌ی «,» / «;» / «tab» را خودکار تشخیص می‌دهد
 * - فیلدهای داخل "..." (با کاما یا خط جدید) را درست می‌خواند
 * - خروجی با BOM تا اکسل فارسی را به‌هم‌ریخته نشان ندهد
 */

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "")
  const firstLine = src.split(/\r?\n/, 1)[0] ?? ""
  const counts = { ",": 0, ";": 0, "\t": 0 } as Record<string, number>
  for (const ch of firstLine) if (ch in counts) counts[ch]++
  const delim = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][1] > 0
    ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
    : ","

  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let inQuotes = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else inQuotes = false
      } else field += c
      continue
    }
    if (c === '"') inQuotes = true
    else if (c === delim) {
      row.push(field)
      field = ""
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++
      row.push(field)
      rows.push(row)
      row = []
      field = ""
    } else field += c
  }
  if (field !== "" || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((x) => x.trim() !== ""))
}

function esc(v: unknown): string {
  const s = v == null ? "" : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: unknown[][]): string {
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n")
}

export function downloadText(text: string, filename: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** خواندن فایل انتخاب‌شده به متن (UTF-8؛ اگر خراب بود windows-1256 برای فایل‌های قدیمی اکسل) */
export async function readFileText(file: File): Promise<string> {
  const buf = await file.arrayBuffer()
  const utf8 = new TextDecoder("utf-8").decode(buf)
  if (!utf8.includes("�")) return utf8
  try {
    return new TextDecoder("windows-1256").decode(buf)
  } catch {
    return utf8
  }
}

/** سطرها را با کمک نام ستون‌ها (هر کدام چند نام مجاز) به آبجکت تبدیل می‌کند */
export function mapByHeader<K extends string>(
  rows: string[][],
  columns: Record<K, string[]>,
): { records: Record<K, string>[]; missing: K[] } {
  const norm = (s: string) => s.trim().replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/‌/g, " ").toLowerCase()
  const header = (rows[0] ?? []).map(norm)
  const idx = {} as Record<K, number>
  const missing: K[] = []
  for (const key of Object.keys(columns) as K[]) {
    const names = columns[key].map(norm)
    const i = header.findIndex((h) => names.includes(h))
    idx[key] = i
    if (i < 0) missing.push(key)
  }
  const records = rows.slice(1).map((r) => {
    const rec = {} as Record<K, string>
    for (const key of Object.keys(columns) as K[]) rec[key] = idx[key] >= 0 ? (r[idx[key]] ?? "").trim() : ""
    return rec
  })
  return { records, missing }
}
