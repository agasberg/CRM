import type { Metadata } from "next";
import { getMessages } from "@/i18n/server";
import { Suspense } from "react";
import { AuthShell } from "../AuthShell";
import { TwoFactorForm } from "./TwoFactorForm";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages();
  return { title: m.auth.twoFactor.title };
}

export default async function TwoFactorPage() {
  const m = await getMessages();
  return (
    <AuthShell title={m.auth.twoFactor.title}>
      <Suspense fallback={null}>
        <TwoFactorForm />
      </Suspense>
    </AuthShell>
  );
}
