import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Loading";
import { OrganizationForm } from "@/components/organizations/OrganizationForm";
import { requireWriter } from "@/lib/auth";
import { listMarkets, listParentChoices, listUsers } from "@/lib/data/organizations";
import { createOrganization } from "../actions";

export const metadata: Metadata = { title: "Ny kunde" };

export default function NewCustomerPage() {
  return (
    <>
      <PageHeader eyebrow="Kunder" title="Ny kunde" />
      <Suspense fallback={<LoadingBlock />}>
        <NewCustomerForm />
      </Suspense>
    </>
  );
}

async function NewCustomerForm() {
  const [user, users, markets, parents] = await Promise.all([requireWriter(), listUsers(), listMarkets(), listParentChoices(null)]);
  return (
    <OrganizationForm
      action={createOrganization}
      initial={{ status: "prospect", customer_class: "C", country: "DK", account_manager_id: user.id }}
      users={users.filter((u) => u.is_active)}
      markets={markets}
      parents={parents}
      cancelHref="/kunder"
      submitLabel="Opret kunde"
    />
  );
}
