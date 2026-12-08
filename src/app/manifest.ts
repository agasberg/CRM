import type { MetadataRoute } from "next";
import { appConfig } from "@/config/app";
import { getRequestLocale } from "@/i18n/server";
import { messagesFor } from "@/i18n/messages";

/**
 * Makes the app installable on the phone's home screen (PWA).
 * In the user's language (cookie, else the browser's language).
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const locale = await getRequestLocale();
  return {
    name: appConfig.appName,
    short_name: appConfig.appName,
    description: messagesFor(locale).common.appDescription,
    lang: locale,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f0ebe4",
    theme_color: "#00385d",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
