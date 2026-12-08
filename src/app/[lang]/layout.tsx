import type { Metadata, Viewport } from "next";
import { lang } from "next/root-params";
import localFont from "next/font/local";
import { appConfig } from "@/config/app";
import { ServiceWorkerRegistration } from "@/components/layout/ServiceWorkerRegistration";
import { LocaleProvider } from "@/i18n/client";
import { isLocale, locales } from "@/i18n/locales";
import "../globals.css";

// Work Sans (OFL licence) is self-hosted from src/app/fonts: no requests to Google (GDPR).
const workSans = localFont({
  src: [
    { path: "../fonts/work-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/work-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../fonts/work-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../fonts/work-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-work-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: appConfig.appName, template: `%s · ${appConfig.appName}` },
  applicationName: appConfig.appName,
  appleWebApp: { capable: true, title: appConfig.appName, statusBarStyle: "default" },
  robots: { index: false, follow: false },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#00385d",
  width: "device-width",
  initialScale: 1,
};

/**
 * The URL segment [lang] is added by src/proxy.ts from the user's language
 * choice; users never see it (they visit /kunder, not /da/kunder).
 */
export function generateStaticParams() {
  return locales.map((l) => ({ lang: l }));
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const l = await lang();
  const locale = isLocale(l) ? l : "da";
  return (
    <html lang={locale} className={workSans.variable}>
      <body>
        <LocaleProvider locale={locale}>{children}</LocaleProvider>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
