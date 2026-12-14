"use client";
import { useId, useRef, useState, useTransition, type ReactNode } from "react";
import { Button, type ButtonVariant } from "./Button";
import { Notice } from "./Notice";
import { useMessages } from "@/i18n/client";

/**
 * A button that asks "Er du sikker?" in a dialog before running an action.
 * Uses the native <dialog> element: Esc closes it and focus is kept inside.
 */
export function ConfirmButton({
  label,
  icon,
  title,
  body,
  confirmLabel,
  variant = "danger",
  onConfirm,
}: {
  label: string;
  icon?: ReactNode;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  variant?: ButtonVariant;
  onConfirm: () => Promise<{ message?: string } | void>;
}) {
  const m = useMessages().common;
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId(); // unique, so several confirm buttons can be on one page
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <Button variant={variant} icon={icon} onClick={() => ref.current?.showModal()}>
        {label}
      </Button>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-card border border-line bg-white p-6 text-ink backdrop:bg-navy-deep/40"
      >
        <h2 id={titleId} className="mb-2 text-xl">{title}</h2>
        <div className="mb-4">{body}</div>
        {error && <Notice kind="error" className="mb-4">{error}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => ref.current?.close()} autoFocus>{m.cancel}</Button>
          <Button
            variant={variant === "danger" ? "danger" : "primary"}
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await onConfirm();
                if (result?.message) setError(result.message);
              })
            }
          >
            {pending ? m.working : confirmLabel}
          </Button>
        </div>
      </dialog>
    </>
  );
}
