import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Loading";
import { OrganizationForm } from "@/components/organizations/OrganizationForm";
import { requireWriter } from "@/lib/auth";
import { listCompetitors } from "@/lib/data/competitors";
import { getOrganization, listMarkets, listParentChoices, listUsers } from "@/lib/data/organizations";
import { organizationToFormValues } from "@/domain/organizations/to-form-values";
import { updateOrganization } from "../../actions";
import { getLocale, getMessages } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getMessages()).card.form.editTitle };
}

type Params = Promise<{ id: string }>;

export default async function EditCustomerPage({ params }: { params: Params }) {
  const t = (await getMessages()).card.form;
  return (
    <Suspense fallback={<><PageHeader eyebrow={t.editTitle} title="…" /><LoadingBlock /></>}>
      <EditCustomer params={params} />
    </Suspense>
  );
}

async function EditCustomer({ params }: { params: Params }) {
  const { id } = await params;
  const [, org, users, markets, parents, competitors, m] = await Promise.all([requireWriter(), getOrganization(id), listUsers(), listMarkets(), listParentChoices(id), listCompetitors(), getMessages()]);
  if (!org?.id) notFound();
  // Keep a deactivated account manager selectable so the form stays valid.
  const selectable = users.filter((u) => u.is_active || u.id === org.account_manager_id);
  return (
    <>
      <PageHeader eyebrow={m.card.form.editTitle} title={org.name} />
      <OrganizationForm
        action={updateOrganization.bind(null, org.id)}
        initial={organizationToFormValues(org, await getLocale())}
        users={selectable}
        markets={markets}
        parents={parents}
        competitors={competitors}
        cancelHref={`/kunder/${org.id}`}
        submitLabel={m.card.form.saveChanges}
      />
    </>
  );
}
