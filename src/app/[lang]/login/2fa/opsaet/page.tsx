import type { Metadata } from "next";
import { Suspense } from "react";
import { getMessages } from "@/i18n/server";
import { AuthShell } from "../../AuthShell";
import { SetupForm } from "./SetupForm";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages();
  return { title: m.auth.twoFactorSetup.title };
}

/**
 * Everyone must use an authenticator app. A user without one is sent here
 * after the password step (first login, or after an admin reset their 2FA).
 */
export default async function TwoFactorSetupPage() {
  const m = await getMessages();
  return (
    <AuthShell title={m.auth.twoFactorSetup.title}>
      <Suspense fallback={null}>
        <SetupForm />
      </Suspense>
    </AuthShell>
  );
}
