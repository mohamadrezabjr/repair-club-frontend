import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import localFont from "next/font/local";
import './globals.css'
import { AuthProvider } from '@/components/auth-provider'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { PwaRegister } from '@/components/pwa-register'

const vazirmatn = localFont({
  src: [
    {
      path: "../fonts/Vazirmatn/Vazirmatn-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../fonts/Vazirmatn/Vazirmatn-Bold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-vazirmatn",
});

export const metadata: Metadata = {
  title: 'مدیریت تعمیرگاه | سامانه گاراژ',
  description: 'سامانه مدیریت تعمیرگاه خودرو — ثبت پلاک، خودروهای داخل گاراژ، سرویس‌ها و قطعات',
  applicationName: 'مدیریت تعمیرگاه',
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: '/apple-icon.png',
  },
  appleWebApp: { capable: true, title: 'تعمیرگاه', statusBarStyle: 'default' },
}

// رنگ نوار وضعیت گوشی و نوار بالای اپ نصب‌شده
export const viewport: Viewport = {
  themeColor: '#f3821d',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="fa" dir="rtl" className={`${vazirmatn.variable}`} suppressHydrationWarning>
      <body className="font-sans antialiased bg-background">
        <ThemeProvider>
          <AuthProvider>
            {children}
            <Toaster richColors position="top-center" />
          </AuthProvider>
        </ThemeProvider>
        {/* آمار Vercel فقط روی میزبانی خود Vercel کار می‌کند؛ روی سرور خودمان ۴۰۴ می‌داد */}
        {process.env.VERCEL === '1' && <Analytics />}
        <PwaRegister />
      </body>
    </html>
  )
}
