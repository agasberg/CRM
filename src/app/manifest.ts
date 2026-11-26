import type { MetadataRoute } from "next";
import { appConfig } from "@/config/app";

/** Makes the app installable on the phone's home screen (PWA). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: appConfig.appName,
    short_name: appConfig.appName,
    description: "Internt CRM",
    lang: "da",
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
