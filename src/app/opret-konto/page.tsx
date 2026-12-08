import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/app/login/AuthShell";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/server";
import { roleLabel } from "@/i18n/da";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = { title: "Opret konto" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function SignupPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthShell title="Opret din adgang">
      <Suspense fallback={null}>
        <Invitation searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Invitation({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token.slice(0, 200) : "";
  const supabase = await createClient();
  const { data } = token ? await supabase.rpc("invitation_info", { p_token: token }) : { data: null };
  const inv = data?.[0];
  if (!inv) {
    return (
      <div className="flex flex-col gap-4">
        <Notice kind="error">Linket er ugyldigt, udløbet eller allerede brugt.</Notice>
        <p className="text-ink-muted">Bed administratoren om et nyt link. Har du allerede en adgang, så <Link href="/login" className="text-navy underline">log ind her</Link>.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <p>
        Hej {inv.full_name}. Du er inviteret som <strong>{roleLabel[inv.role].toLowerCase()}</strong>. Vælg en adgangskode for at oprette din adgang.
      </p>
      <SignupForm token={token} email={inv.email} />
    </div>
  );
}
