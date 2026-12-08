import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Loading";
import { OrganizationForm } from "@/components/organizations/OrganizationForm";
import { requireWriter } from "@/lib/auth";
import { getOrganization, listMarkets, listParentChoices, listUsers } from "@/lib/data/organizations";
import { organizationToFormValues } from "@/domain/organizations/to-form-values";
import { updateOrganization } from "../../actions";

export const metadata: Metadata = { title: "Rediger kunde" };

type Params = Promise<{ id: string }>;

export default function EditCustomerPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<><PageHeader eyebrow="Rediger kunde" title="…" /><LoadingBlock /></>}>
      <EditCustomer params={params} />
    </Suspense>
  );
}

async function EditCustomer({ params }: { params: Params }) {
  const { id } = await params;
  const [, org, users, markets, parents] = await Promise.all([requireWriter(), getOrganization(id), listUsers(), listMarkets(), listParentChoices(id)]);
  if (!org?.id) notFound();
  // Keep a deactivated account manager selectable so the form stays valid.
  const selectable = users.filter((u) => u.is_active || u.id === org.account_manager_id);
  return (
    <>
      <PageHeader eyebrow="Rediger kunde" title={org.name} />
      <OrganizationForm
        action={updateOrganization.bind(null, org.id)}
        initial={organizationToFormValues(org)}
        users={selectable}
        markets={markets}
        parents={parents}
        cancelHref={`/kunder/${org.id}`}
        submitLabel="Gem ændringer"
      />
    </>
  );
}
