import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, SectionTitle } from "@/components/ui/Card";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { getCurrentUser } from "@/lib/auth";
import { PasswordForm } from "./PasswordForm";
import { TwoFactorSettings } from "./TwoFactorSettings";

export const metadata: Metadata = { title: "Min konto" };

export default function AccountPage() {
  return (
    <>
      <PageHeader eyebrow="Indstillinger" title="Min konto" />
      <Suspense fallback={<LoadingBlock />}>
        <Account />
      </Suspense>
    </>
  );
}

async function Account() {
  const user = await getCurrentUser();
  return (
    <div className="grid max-w-3xl grid-cols-1 gap-6">
      <Card>
        <SectionTitle>Bruger</SectionTitle>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">Navn</dt><dd>{user.fullName}</dd></div>
          <div><dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">E-mail</dt><dd>{user.email}</dd></div>
        </dl>
      </Card>
      <Card>
        <SectionTitle>Skift adgangskode</SectionTitle>
        <PasswordForm />
      </Card>
      <Card>
        <SectionTitle>Totrinsbekræftelse (2FA)</SectionTitle>
        <TwoFactorSettings />
      </Card>
    </div>
  );
}
