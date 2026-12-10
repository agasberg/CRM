"use client";
import Link from "next/link";
import type { ComponentProps } from "react";

/**
 * A day in the front-page calendar. On phones and small tablets "Min dag" sits
 * above the calendar, so after choosing a day we scroll up to it.
 */
export function CalendarDayLink(props: ComponentProps<typeof Link>) {
  return (
    <Link
      {...props}
      scroll={false}
      onClick={() => {
        if (!window.matchMedia("(max-width: 1023px)").matches) return;
        requestAnimationFrame(() => document.getElementById("min-dag")?.scrollIntoView({ behavior: "smooth", block: "start" }));
      }}
    />
  );
}
