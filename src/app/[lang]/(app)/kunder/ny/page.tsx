import { Suspense } from "react";
import { listCompetitors } from "@/lib/data/competitors";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Loading";
import { OrganizationForm } from "@/components/organizations/OrganizationForm";
import { requireWriter } from "@/lib/auth";
import { listMarkets, listParentChoices, listUsers } from "@/lib/data/organizations";
import { createOrganization } from "../actions";
import { getMessages } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getMessages()).customers.newCustomer };
}

export default async function NewCustomerPage() {
  const m = (await getMessages()).customers;
  return (
    <>
      <PageHeader eyebrow={m.title} title={m.newCustomer} />
      <Suspense fallback={<LoadingBlock />}>
        <NewCustomerForm />
      </Suspense>
    </>
  );
}

async function NewCustomerForm() {
  const [user, users, markets, parents, competitors, m] = await Promise.all([requireWriter(), listUsers(), listMarkets(), listParentChoices(null), listCompetitors(), getMessages()]);
  return (
    <OrganizationForm
      action={createOrganization}
      initial={{ status: "prospect", customer_class: "C", country: "DK", account_manager_id: user.id }}
      users={users.filter((u) => u.is_active)}
      markets={markets}
      parents={parents}
      competitors={competitors}
      cancelHref="/kunder"
      submitLabel={m.card.form.create}
    />
  );
}
