import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { buttonClasses } from "./Button";

/** Previous / Page x of y / Next. A Server Component, so `hrefFor` can be a function. */
export async function Pagination({ page, pageSize, total, hrefFor }: { page: number; pageSize: number; total: number; hrefFor: (page: number) => string }) {
  const m = (await getMessages()).common.pagination;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav aria-label={m.label} className="mt-4 flex items-center justify-between gap-2">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className={buttonClasses("secondary")} rel="prev">{m.previous}</Link>
      ) : <span />}
      <span className="text-ink-muted tabular">{m.pageOf(page, pages)}</span>
      {page < pages ? (
        <Link href={hrefFor(page + 1)} className={buttonClasses("secondary")} rel="next">{m.next}</Link>
      ) : <span />}
    </nav>
  );
}
