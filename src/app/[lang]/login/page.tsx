import type { Metadata } from "next";
import { getMessages } from "@/i18n/server";
import { Suspense } from "react";
import { AuthShell } from "./AuthShell";
import { LoginForm } from "./LoginForm";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages();
  return { title: m.auth.login.title };
}

export default async function LoginPage() {
  const m = await getMessages();
  return (
    <AuthShell title={m.auth.login.title}>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
