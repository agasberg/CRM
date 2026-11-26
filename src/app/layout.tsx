import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { appConfig } from "@/config/app";
import { ServiceWorkerRegistration } from "@/components/layout/ServiceWorkerRegistration";
import "./globals.css";

// Work Sans (OFL licence) is self-hosted from src/app/fonts: no requests to Google (GDPR).
const workSans = localFont({
  src: [
    { path: "./fonts/work-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/work-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/work-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/work-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-work-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: appConfig.appName, template: `%s · ${appConfig.appName}` },
  description: "Internt CRM",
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

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="da" className={workSans.variable}>
      <body>
        {children}
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
