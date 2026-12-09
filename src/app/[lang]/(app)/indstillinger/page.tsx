import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BcSyncLog } from "@/components/settings/BcSyncLog";
import { CompetitorSettings } from "@/components/settings/CompetitorSettings";
import { listCompetitorUsage } from "@/lib/data/competitors";
import { getMessages } from "@/i18n/server";
import { SettingsForm } from "./SettingsForm";

export async function generateMetadata() {
  return { title: (await getMessages()).settings.title };
}

export default async function SettingsPage() {
  const t = (await getMessages()).settings;
  return (
    <>
      <PageHeader eyebrow={t.eyebrow} title={t.title} />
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
  const [{ data }, { data: runs }, competitors] = await Promise.all([
    supabase.from("settings").select("*").eq("id", 1).single(),
    supabase.from("erp_sync_runs").select("*").order("started_at", { ascending: false }).limit(10),
    listCompetitorUsage(),
  ]);
  if (!data) notFound();
  return (
    <>
      <SettingsForm settings={data} />
      <CompetitorSettings competitors={competitors} />
      <BcSyncLog runs={runs ?? []} />
    </>
  );
}
