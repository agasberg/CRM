"use client";
import { useEffect } from "react";

/** Registers public/sw.js so the app can be installed and shows an offline page. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
        // Not critical: the app works without the service worker.
      });
    }
  }, []);
  return null;
}
