import type { Metadata } from "next";
import { getMessages } from "@/i18n/server";
import { AuthShell } from "../AuthShell";
import { NewPasswordForm } from "./NewPasswordForm";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages();
  return { title: m.auth.newPassword.metaTitle };
}

export default async function NewPasswordPage() {
  const m = await getMessages();
  return (
    <AuthShell title={m.auth.newPassword.title}>
      <NewPasswordForm />
    </AuthShell>
  );
}
