import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BcSyncLog } from "@/components/settings/BcSyncLog";
import { SettingsForm } from "./SettingsForm";

export const metadata: Metadata = { title: "Indstillinger" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader eyebrow="Administration" title="Indstillinger" />
      <Suspense fallback={<LoadingBlock />}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  const user = await getCurrentUser();
  if (!user.isAdmin) notFound();
  const supabase = await createClient();
  const [{ data }, { data: runs }] = await Promise.all([
    supabase.from("settings").select("*").eq("id", 1).single(),
    supabase.from("erp_sync_runs").select("*").order("started_at", { ascending: false }).limit(10),
  ]);
  if (!data) notFound();
  return (
    <>
      <SettingsForm settings={data} />
      <BcSyncLog runs={runs ?? []} />
    </>
  );
}
