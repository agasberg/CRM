import Link from "next/link";
import { buttonClasses } from "./Button";

export function Pagination({ page, pageSize, total, hrefFor }: { page: number; pageSize: number; total: number; hrefFor: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav aria-label="Sider" className="mt-4 flex items-center justify-between gap-2">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className={buttonClasses("secondary")} rel="prev">Forrige</Link>
      ) : <span />}
      <span className="text-ink-muted tabular">Side {page} af {pages}</span>
      {page < pages ? (
        <Link href={hrefFor(page + 1)} className={buttonClasses("secondary")} rel="next">Næste</Link>
      ) : <span />}
    </nav>
  );
}
