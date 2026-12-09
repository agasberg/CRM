import { Suspense } from "react";
import { Card, SectionTitle } from "@/components/ui/Card";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { ImportHistory } from "@/components/import/ImportHistory";
import { ImportWizard } from "@/components/import/ImportWizard";
import { requireWriter } from "@/lib/auth";
import { listImports } from "@/lib/data/imports";
import { listUsers } from "@/lib/data/organizations";
import { listCompetitors } from "@/lib/data/competitors";
import { getMessages } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getMessages()).common.nav.import };
}

export default async function ImportPage() {
  const t = (await getMessages()).importer;
  return (
    <>
      <PageHeader eyebrow={t.eyebrow} title={t.title} />
      <Suspense fallback={<LoadingBlock />}>
        <ImportContent />
      </Suspense>
    </>
  );
}

async function ImportContent() {
  const [user, users, batches, m, competitors] = await Promise.all([requireWriter(), listUsers(), listImports(), getMessages(), listCompetitors()]);
  const nameOf = (id: string | null) => users.find((u) => u.id === id)?.full_name ?? "";
  return (
    <div className="flex flex-col gap-8">
      <ImportWizard
        users={users.filter((u) => u.is_active)}
        currentUserId={user.id}
        competitors={competitors.filter((c) => c.is_active).map((c) => ({ id: c.id, name: c.name }))}
      />
      <Card>
        <SectionTitle>{m.importer.previous}</SectionTitle>
        <ImportHistory
          batches={batches.map((b) => ({
            id: b.id,
            file_name: b.file_name,
            sheet_names: b.sheet_names,
            status: b.status,
            row_count: b.row_count,
            created_count: b.created_count,
            skipped_count: b.skipped_count,
            created_at: b.created_at,
            createdByName: nameOf(b.created_by),
            canRollback: user.isAdmin || b.created_by === user.id,
          }))}
        />
      </Card>
    </div>
  );
}
