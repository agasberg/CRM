import type { ReactNode } from "react";

/**
 * Page title with small uppercase section label above (eyebrow)
 * and the brand accent bar below.
 */
export function PageHeader({ eyebrow, title, actions, children }: { eyebrow?: string; title: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-xs font-bold tracking-[0.12em] text-ink-muted uppercase">{eyebrow}</p>}
        <h1 className="text-2xl break-words md:text-3xl">{title}</h1>
        <span aria-hidden="true" className="mt-3 block h-[var(--accent-bar-height)] w-[var(--accent-bar-width)] bg-navy" />
        {children}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
