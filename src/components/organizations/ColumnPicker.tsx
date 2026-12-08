"use client";
import { Columns3 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { setListColumns } from "@/app/[lang]/(app)/kunder/actions";
import { optionalColumns, type OptionalColumn } from "@/domain/organizations/list-columns";
import { useMessages } from "@/i18n/client";

/**
 * "Kolonner" menu above the customer list: tick the extra columns you want to see.
 * The choice is saved straight away and remembered in this browser.
 */
export function ColumnPicker({ selected }: { selected: OptionalColumn[] }) {
  const m = useMessages().customers.columns;
  const router = useRouter();
  const [chosen, setChosen] = useState<OptionalColumn[]>(selected);
  // The latest choice, also when two boxes are ticked quickly after each other.
  const latest = useRef(selected);
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLDetailsElement>(null);

  // Close the menu when clicking outside it or pressing Escape.
  useEffect(() => {
    function close(e: MouseEvent | KeyboardEvent) {
      const el = ref.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) el.open = false;
    }
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  function toggle(column: OptionalColumn, on: boolean) {
    const current = latest.current;
    const next = on ? [...current.filter((c) => c !== column), column] : current.filter((c) => c !== column);
    latest.current = next;
    setChosen(next);
    startTransition(async () => {
      await setListColumns(latest.current);
      router.refresh();
    });
  }

  return (
    <details ref={ref} className="relative">
      <summary className={buttonClasses("secondary", "md", "list-none [&::-webkit-details-marker]:hidden")}>
        <Columns3 size={18} aria-hidden /> {m.button}{chosen.length ? ` (${chosen.length})` : ""}
      </summary>
      <fieldset
        className="absolute right-0 z-20 mt-2 flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col gap-1 rounded-card border border-line bg-white p-3 shadow-lg"
        aria-busy={pending}
      >
        <legend className="sr-only">{m.legend}</legend>
        <p className="px-2 pb-1 text-sm text-ink-muted">{m.intro}</p>
        {optionalColumns.map((c) => (
          <label key={c} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 hover:bg-row-hover">
            <input
              type="checkbox"
              className="size-5 accent-navy"
              checked={chosen.includes(c)}
              onChange={(e) => toggle(c, e.target.checked)}
            />
            {m[c].menuLabel}
          </label>
        ))}
      </fieldset>
    </details>
  );
}
