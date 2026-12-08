import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { listUsers } from "@/lib/data/organizations";
import { getFormat, getMessages } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getMessages()).audit.page.title };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  const t = (await getMessages()).audit.page;
  return (
    <>
      <PageHeader eyebrow={t.eyebrow} title={t.title} />
      <Suspense fallback={<LoadingBlock />}><Audit searchParams={searchParams} /></Suspense>
    </>
  );
}

async function Audit({ searchParams }: { searchParams: SearchParams }) {
  const [sp, user, m, f] = await Promise.all([searchParams, getCurrentUser(), getMessages(), getFormat()]);
  if (!user.isAdmin) notFound();
  const t = m.audit.page;
  const tableLabel = m.audit.table;
  const actionLabel = m.audit.action;
  const table = typeof sp.tabel === "string" && sp.tabel in tableLabel ? sp.tabel : "";
  const record = typeof sp.post === "string" && /^[0-9a-f-]{36}$/i.test(sp.post) ? sp.post : "";
  const supabase = await createClient();
  let q = supabase.from("audit_log").select("id, occurred_at, user_id, action, table_name, record_id, changes").order("occurred_at", { ascending: false }).limit(300);
  if (table) q = q.eq("table_name", table);
  if (record) q = q.eq("record_id", record);
  const [{ data }, users, settings] = await Promise.all([q, listUsers(), supabase.from("settings").select("audit_retention_months").eq("id", 1).single()]);
  const nameOf = (id: string | null) => users.find((u) => u.id === id)?.full_name ?? m.common.system;
  const fields = (a: string, c: unknown) => {
    if (!c || typeof c !== "object") return "";
    if ("redacted" in (c as object)) return m.audit.redacted;
    if (a === "update" || a === "soft_delete" || a === "restore") return Object.keys(c as object).map((k) => m.audit.field[k] ?? k).join(", ");
    return "";
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-3xl text-ink-muted">{t.intro(settings.data?.audit_retention_months ?? 24)}</p>
      <form method="get" className="flex flex-wrap items-end gap-3">
        <div className="min-w-56">
          <label htmlFor="tabel" className="text-sm font-semibold">{t.type}</label>
          <Select id="tabel" defaultValue={table} placeholder={t.all} options={Object.entries(tableLabel).map(([value, label]) => ({ value, label }))} />
        </div>
        <button type="submit" className={buttonClasses("secondary")}>{t.filter}</button>
        {(table || record) && <Link href="/aendringslog" className={buttonClasses("ghost")}>{t.reset}</Link>}
      </form>
      <Table caption={t.title}>
        <thead><tr><Th>{t.time}</Th><Th>{t.user}</Th><Th>{t.action}</Th><Th>{t.type}</Th><Th>{t.fields}</Th></tr></thead>
        <tbody>
          {(data ?? []).map((e) => (
            <Tr key={e.id}>
              <Td className="whitespace-nowrap">{f.dateTime(e.occurred_at)}</Td>
              <Td>{nameOf(e.user_id)}</Td>
              <Td>{actionLabel[e.action] ?? e.action}</Td>
              <Td>
                {tableLabel[e.table_name] ?? e.table_name}
                {e.record_id && e.table_name === "organizations" && <> · <Link href={`/kunder/${e.record_id}`} className="text-navy underline">{t.open}</Link></>}
                {e.record_id && <> · <Link href={`/aendringslog?post=${e.record_id}`} className="text-navy underline">{t.history}</Link></>}
              </Td>
              <Td className="max-w-md text-sm break-words text-ink-muted">{fields(e.action, e.changes)}</Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
