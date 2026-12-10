"use client";
import { Children, useState, type ReactNode } from "react";
import { useMessages } from "@/i18n/client";

/**
 * A list that shows the first `limit` rows and a "Vis alle (N)" button.
 * The rows (`<li>`) are rendered on the server and passed as children.
 */
export function ShowMore({ children, limit = 5, more, className }: {
  children: ReactNode;
  limit?: number;
  /** Button text when collapsed, e.g. "Vis alle (12)". Defaults to the common text. */
  more?: string;
  className?: string;
}) {
  const t = useMessages().today;
  const [all, setAll] = useState(false);
  const rows = Children.toArray(children);
  return (
    <>
      <ul className={className}>{all ? rows : rows.slice(0, limit)}</ul>
      {rows.length > limit && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)}
          className="mt-2 inline-flex min-h-11 items-center font-semibold text-navy underline">
          {all ? t.showFewer : (more ?? t.showAll(rows.length))}
        </button>
      )}
    </>
  );
}
