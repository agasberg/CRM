import type { Metadata } from "next";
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
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Ændringslog" };

const tableLabel: Record<string, string> = {
  organizations: "Kunde", contacts: "Kontaktperson", interactions: "Interaktion", planned_visits: "Planlagt besøg",
  sales_cases: "Salgssag", documents: "Dokument", tasks: "Påmindelse", settings: "Indstillinger", app_users: "Bruger", import_batches: "Import",
};
const actionLabel: Record<string, string> = {
  insert: "Oprettet", update: "Ændret", soft_delete: "Slettet (papirkurv)", restore: "Gendannet", hard_delete: "Slettet endeligt",
  export: "Eksporteret", anonymize: "Anonymiseret", import_rollback: "Import rullet tilbage",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageHeader eyebrow="Administration" title="Ændringslog" />
      <Suspense fallback={<LoadingBlock />}><Audit searchParams={searchParams} /></Suspense>
    </>
  );
}

async function Audit({ searchParams }: { searchParams: SearchParams }) {
  const [sp, user] = await Promise.all([searchParams, getCurrentUser()]);
  if (!user.isAdmin) notFound();
  const table = typeof sp.tabel === "string" && sp.tabel in tableLabel ? sp.tabel : "";
  const record = typeof sp.post === "string" && /^[0-9a-f-]{36}$/i.test(sp.post) ? sp.post : "";
  const supabase = await createClient();
  let q = supabase.from("audit_log").select("id, occurred_at, user_id, action, table_name, record_id, changes").order("occurred_at", { ascending: false }).limit(300);
  if (table) q = q.eq("table_name", table);
  if (record) q = q.eq("record_id", record);
  const [{ data }, users, settings] = await Promise.all([q, listUsers(), supabase.from("settings").select("audit_retention_months").eq("id", 1).single()]);
  const nameOf = (id: string | null) => users.find((u) => u.id === id)?.full_name ?? "System";
  const fields = (a: string, c: unknown) => {
    if (!c || typeof c !== "object") return "";
    if ("redacted" in (c as object)) return "Persondata fjernet";
    if (a === "update" || a === "soft_delete" || a === "restore") return Object.keys(c as object).join(", ");
    return "";
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-3xl text-ink-muted">
        Alle oprettelser, ændringer, sletninger og eksporter registreres automatisk. Poster ældre end {settings.data?.audit_retention_months ?? 24} måneder slettes ved den natlige oprydning. Viser de seneste 300.
      </p>
      <form method="get" className="flex flex-wrap items-end gap-3">
        <div className="min-w-56">
          <label htmlFor="tabel" className="text-sm font-semibold">Type</label>
          <Select id="tabel" defaultValue={table} placeholder="Alle" options={Object.entries(tableLabel).map(([value, label]) => ({ value, label }))} />
        </div>
        <button type="submit" className={buttonClasses("secondary")}>Filtrér</button>
        {(table || record) && <Link href="/aendringslog" className={buttonClasses("ghost")}>Nulstil</Link>}
      </form>
      <Table caption="Ændringslog">
        <thead><tr><Th>Tidspunkt</Th><Th>Bruger</Th><Th>Handling</Th><Th>Type</Th><Th>Felter</Th></tr></thead>
        <tbody>
          {(data ?? []).map((e) => (
            <Tr key={e.id}>
              <Td className="whitespace-nowrap">{formatDateTime(e.occurred_at)}</Td>
              <Td>{nameOf(e.user_id)}</Td>
              <Td>{actionLabel[e.action] ?? e.action}</Td>
              <Td>
                {tableLabel[e.table_name] ?? e.table_name}
                {e.record_id && e.table_name === "organizations" && <> · <Link href={`/kunder/${e.record_id}`} className="text-navy underline">åbn</Link></>}
                {e.record_id && <> · <Link href={`/aendringslog?post=${e.record_id}`} className="text-navy underline">historik</Link></>}
              </Td>
              <Td className="max-w-md text-sm break-words text-ink-muted">{fields(e.action, e.changes)}</Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
