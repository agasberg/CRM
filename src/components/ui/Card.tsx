import type { ReactNode } from "react";
import { cn } from "./cn";

export function Card({ children, className, as: As = "section" }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" }) {
  return <As className={cn("rounded-card border border-line bg-white p-5 md:p-6", className)}>{children}</As>;
}

/** Heading with the short thick accent bar underneath (brand signature). */
export function SectionTitle({ children, actions, id }: { children: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <h2 id={id} className="text-xl">
        {children}
        <span aria-hidden="true" className="mt-2 block h-[var(--accent-bar-height)] w-[var(--accent-bar-width)] bg-navy" />
      </h2>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Highlighted "Vigtig info og aftaler" card with orange accent border. */
export function KeyInfoCard({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section
      aria-labelledby="key-info-title"
      className="rounded-card border border-line border-l-[6px] border-l-accent bg-white p-5 md:p-6"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id="key-info-title" className="text-xs font-bold tracking-[0.12em] text-accent-text uppercase">
          {title}
        </h2>
        {actions}
      </div>
      <div className="whitespace-pre-wrap text-ink">{children}</div>
    </section>
  );
}
