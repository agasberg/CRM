"use client";
import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "./cn";
import { useMessages } from "@/i18n/client";

/**
 * Modal dialog built on the native <dialog> element:
 * Esc closes it, focus stays inside, and the page behind is inert.
 * On phones it fills the screen for comfortable typing.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const m = useMessages().common;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="dialog-title"
      className={cn(
        "m-0 h-dvh max-h-dvh w-full max-w-full rounded-none border-0 bg-white p-0 text-ink backdrop:bg-navy-deep/40",
        "sm:m-auto sm:h-auto sm:max-h-[90dvh] sm:rounded-card sm:border sm:border-line",
        wide ? "sm:w-[min(48rem,calc(100%-2rem))]" : "sm:w-[min(36rem,calc(100%-2rem))]",
      )}
    >
      {open && (
        <div className="flex max-h-dvh flex-col sm:max-h-[90dvh]">
          <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
            <h2 id="dialog-title" className="text-xl">{title}</h2>
            <button type="button" onClick={onClose} className="inline-flex h-11 w-11 items-center justify-center rounded-control hover:bg-navy-tint" aria-label={m.close}>
              <X size={22} aria-hidden />
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
        </div>
      )}
    </dialog>
  );
}
