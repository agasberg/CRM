import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/Notice";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { listUsers } from "@/lib/data/organizations";
import { getFormat, getMessages } from "@/i18n/server";
import { RestoreButton } from "./RestoreButton";

export async function generateMetadata() {
  return { title: (await getMessages()).audit.trash.title };
}

export default async function TrashPage() {
  const m = await getMessages();
  return (
    <>
      <PageHeader eyebrow={m.audit.page.eyebrow} title={m.audit.trash.title} />
      <Suspense fallback={<LoadingBlock />}><Trash /></Suspense>
    </>
  );
}

type Item = { table: string; kind: string; id: string; label: string; orgId: string | null; deleted_at: string; deleted_by: string | null };

async function Trash() {
  const [user, m, f] = await Promise.all([getCurrentUser(), getMessages(), getFormat()]);
  if (!user.isAdmin) notFound();
  const t = m.audit.trash;
  const kind = m.audit.table;
  const supabase = await createClient();
  const [settings, users, orgs, contacts, inter, docs, sales, tasks] = await Promise.all([
    supabase.from("settings").select("deleted_retention_days").eq("id", 1).single(),
    listUsers(),
    supabase.from("organizations").select("id, name, deleted_at, deleted_by").not("deleted_at", "is", null),
    supabase.from("contacts").select("id, full_name, organization_id, deleted_at, deleted_by").not("deleted_at", "is", null),
    supabase.from("interactions").select("id, type, subject, occurred_on, organization_id, deleted_at, deleted_by").not("deleted_at", "is", null),
    supabase.from("documents").select("id, file_name, organization_id, deleted_at, deleted_by").not("deleted_at", "is", null),
    supabase.from("sales_cases").select("id, title, organization_id, deleted_at, deleted_by").not("deleted_at", "is", null),
    supabase.from("tasks").select("id, note, organization_id, deleted_at, deleted_by").not("deleted_at", "is", null),
  ]);
  const items: Item[] = [
    ...(orgs.data ?? []).map((r) => ({ table: "organizations", kind: kind.organizations, id: r.id, label: r.name, orgId: r.id, deleted_at: r.deleted_at!, deleted_by: r.deleted_by })),
    ...(contacts.data ?? []).map((r) => ({ table: "contacts", kind: kind.contacts, id: r.id, label: r.full_name, orgId: r.organization_id, deleted_at: r.deleted_at!, deleted_by: r.deleted_by })),
    ...(inter.data ?? []).map((r) => ({ table: "interactions", kind: kind.interactions, id: r.id, label: `${f.date(r.occurred_on)} ${r.subject ?? m.labels.interactionType[r.type]}`, orgId: r.organization_id, deleted_at: r.deleted_at!, deleted_by: r.deleted_by })),
    ...(docs.data ?? []).map((r) => ({ table: "documents", kind: kind.documents, id: r.id, label: r.file_name, orgId: r.organization_id, deleted_at: r.deleted_at!, deleted_by: r.deleted_by })),
    ...(sales.data ?? []).map((r) => ({ table: "sales_cases", kind: kind.sales_cases, id: r.id, label: r.title, orgId: r.organization_id, deleted_at: r.deleted_at!, deleted_by: r.deleted_by })),
    ...(tasks.data ?? []).map((r) => ({ table: "tasks", kind: kind.tasks, id: r.id, label: r.note, orgId: r.organization_id, deleted_at: r.deleted_at!, deleted_by: r.deleted_by })),
  ].sort((a, b) => (a.deleted_at < b.deleted_at ? 1 : -1));
  const days = settings.data?.deleted_retention_days ?? 30;
  const nameOf = (id: string | null) => users.find((u) => u.id === id)?.full_name ?? "";

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-3xl text-ink-muted">{t.intro(days)}</p>
      {items.length === 0 ? <EmptyState title={t.empty} /> : (
        <Table caption={t.caption}>
          <thead><tr><Th>{m.audit.page.type}</Th><Th>{t.name}</Th><Th>{t.deleted}</Th><Th>{t.deletedBy}</Th><Th><span className="sr-only">{t.restore}</span></Th></tr></thead>
          <tbody>
            {items.map((i) => (
              <Tr key={`${i.table}-${i.id}`}>
                <Td>{i.kind}</Td>
                <Td className="font-semibold">{i.label}{i.orgId && i.table !== "organizations" && <> · <Link href={`/kunder/${i.orgId}`} className="text-sm font-normal text-navy underline">{t.customer}</Link></>}</Td>
                <Td className="whitespace-nowrap">{f.dateTime(i.deleted_at)}</Td>
                <Td>{nameOf(i.deleted_by)}</Td>
                <Td><RestoreButton table={i.table} id={i.id} label={i.label} /></Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
