"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { TotpEnrollment } from "@/components/auth/TotpEnrollment";
import { createClient } from "@/lib/supabase/browser";
import { safeNextPath } from "@/lib/safe-redirect";
import { useMessages } from "@/i18n/client";
import { syncLanguageAfterLogin } from "@/i18n/actions";

export function SetupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const m = useMessages().auth.twoFactorSetup;

  async function done() {
    const next = safeNextPath(params.get("next"));
    // A full page load: the app's page cache may still hold "go to the 2FA page"
    // for the address, and the user's language may have changed.
    await syncLanguageAfterLogin();
    window.location.assign(next);
  }

  async function cancel() {
    await createClient().auth.signOut();
    router.replace("/login");
  }

  return (
    <div className="flex flex-col gap-4">
      <p>{m.intro}</p>
      <TotpEnrollment confirmLabel={m.confirm} onDone={done} onCancel={cancel} cancelLabel={m.cancel} />
    </div>
  );
}
