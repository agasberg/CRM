import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/app/[lang]/login/AuthShell";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/server";
import { getMessages } from "@/i18n/server";
import { SignupForm } from "./SignupForm";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).auth.signup.metaTitle };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function SignupPage({ searchParams }: { searchParams: SearchParams }) {
  const m = await getMessages();
  return (
    <AuthShell title={m.auth.signup.title}>
      <Suspense fallback={null}>
        <Invitation searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Invitation({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const all = await getMessages();
  const m = all.auth.signup;
  const token = typeof sp.token === "string" ? sp.token.slice(0, 200) : "";
  const supabase = await createClient();
  const { data } = token ? await supabase.rpc("invitation_info", { p_token: token }) : { data: null };
  const inv = data?.[0];
  if (!inv) {
    return (
      <div className="flex flex-col gap-4">
        <Notice kind="error">{m.invalid}</Notice>
        <p className="text-ink-muted">{m.askAdminBefore}<Link href="/login" className="text-navy underline">{m.loginHere}</Link>.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <p>
        {m.greetingBefore(inv.full_name)}<strong>{all.labels.role[inv.role].toLowerCase()}</strong>{m.greetingAfter}
      </p>
      <SignupForm token={token} email={inv.email} />
    </div>
  );
}
