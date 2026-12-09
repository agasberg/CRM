import Link from "next/link";
import { getMessages } from "@/i18n/server";

/** The two reports as links under the page title (fase 17). */
export async function ReportNav({ current }: { current: "visits" | "competitors" }) {
  const t = (await getMessages()).reports.tabs;
  const items = [
    { key: "visits", href: "/rapporter", label: t.visits },
    { key: "competitors", href: "/rapporter/konkurrenter", label: t.competitors },
  ] as const;
  return (
    <nav aria-label={t.label} className="mb-6 flex flex-wrap gap-2 border-b border-line">
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          aria-current={i.key === current ? "page" : undefined}
          className={
            i.key === current
              ? "-mb-px border-b-[3px] border-navy px-3 py-2 font-semibold text-navy"
              : "-mb-px border-b-[3px] border-transparent px-3 py-2 text-ink-muted hover:text-navy"
          }
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
