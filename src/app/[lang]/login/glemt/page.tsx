import type { Metadata } from "next";
import { getMessages } from "@/i18n/server";
import { AuthShell } from "../AuthShell";
import { ForgotForm } from "./ForgotForm";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages();
  return { title: m.auth.forgot.title };
}

export default async function ForgotPage() {
  const m = await getMessages();
  return (
    <AuthShell title={m.auth.forgot.title}>
      <ForgotForm />
    </AuthShell>
  );
}
