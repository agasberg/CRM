"use client";
import { useMessages } from "@/i18n/client";

export function LoadingBlock({ label }: { label?: string }) {
  const m = useMessages();
  return (
    <div role="status" className="flex flex-col gap-3" aria-live="polite">
      <span className="sr-only">{label ?? m.common.loading}</span>
      <div className="h-12 animate-pulse rounded-control bg-white/70" />
      <div className="h-64 animate-pulse rounded-card bg-white/70" />
    </div>
  );
}
