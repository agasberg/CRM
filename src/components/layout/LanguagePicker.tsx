"use client";
import { Languages } from "lucide-react";
import { useTransition } from "react";
import { setLanguage } from "@/i18n/actions";
import { useLocale, useMessages } from "@/i18n/client";
import { localeName, locales, type Locale } from "@/i18n/locales";
import { cn } from "@/components/ui/cn";

/**
 * Dansk | English. Saves the choice and reloads the page in the new language.
 * A full reload makes sure nothing on the page stays in the old language.
 */
export function LanguagePicker({ className }: { className?: string }) {
  const current = useLocale();
  const m = useMessages();
  const [pending, start] = useTransition();
  const choose = (l: Locale) => {
    if (l === current) return;
    start(async () => {
      await setLanguage(l);
      window.location.reload();
    });
  };
  return (
    <div role="group" aria-label={m.auth.language.label} className={cn("inline-flex items-center gap-1", className)}>
      <Languages size={16} aria-hidden className="mr-1 text-ink-muted" />
      {locales.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          onClick={() => choose(l)}
          disabled={pending}
          aria-pressed={l === current}
          className={cn(
            "min-h-11 rounded-control px-3 text-sm font-semibold",
            l === current ? "bg-navy text-white" : "text-navy hover:bg-navy-tint",
          )}
        >
          {localeName[l]}
        </button>
      ))}
    </div>
  );
}
