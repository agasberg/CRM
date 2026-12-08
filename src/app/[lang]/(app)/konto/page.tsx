import { Suspense } from "react";
import { Card, SectionTitle } from "@/components/ui/Card";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { getCurrentUser } from "@/lib/auth";
import { LanguagePicker } from "@/components/layout/LanguagePicker";
import { getMessages } from "@/i18n/server";
import { PasswordForm } from "./PasswordForm";
import { TwoFactorSettings } from "./TwoFactorSettings";

export async function generateMetadata() {
  return { title: (await getMessages()).account.title };
}

export default async function AccountPage() {
  const t = (await getMessages()).account;
  return (
    <>
      <PageHeader eyebrow={t.eyebrow} title={t.title} />
      <Suspense fallback={<LoadingBlock />}>
        <Account />
      </Suspense>
    </>
  );
}

async function Account() {
  const [user, m] = await Promise.all([getCurrentUser(), getMessages()]);
  const t = m.account;
  return (
    <div className="grid max-w-3xl grid-cols-1 gap-6">
      <Card>
        <SectionTitle>{t.user}</SectionTitle>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">{t.name}</dt><dd>{user.fullName}</dd></div>
          <div><dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">{t.email}</dt><dd>{user.email}</dd></div>
        </dl>
      </Card>
      <Card>
        <SectionTitle>{t.language}</SectionTitle>
        <p className="mb-3 text-ink-muted">{t.languageNote}</p>
        <LanguagePicker />
      </Card>
      <Card>
        <SectionTitle>{t.password.title}</SectionTitle>
        <PasswordForm />
      </Card>
      <Card>
        <SectionTitle>{t.twoFactor.title}</SectionTitle>
        <TwoFactorSettings />
      </Card>
    </div>
  );
}
