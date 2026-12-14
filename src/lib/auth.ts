import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { getRequestMessages } from "@/i18n/server";
import { pathForStep, twoFactorStep } from "@/lib/two-factor";

export type AppRole = Database["public"]["Enums"]["app_role"];

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  role: AppRole;
  canWrite: boolean;
  isAdmin: boolean;
};

/**
 * Data Access Layer: the one place that answers "who is logged in?".
 * Verifies the session token, then loads the user's role from the database.
 * Cached per request, so calling it many times is free.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: user } = await supabase
    .from("app_users")
    .select("id, email, full_name, role, is_active")
    .eq("id", userId)
    .maybeSingle();

  // No row = the two-factor step is missing or more than 30 days old (the database
  // hides all data until then), or the user is deactivated.
  if (!user) {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const step = aal ? twoFactorStep(aal) : "done";
    if (step !== "done") redirect(pathForStep(step, "/i-dag"));
    // Deactivated, or an admin has just reset this user's 2FA: log out here.
    redirect("/auth/log-ud?fejl=adgang");
  }
  if (!user.is_active) redirect("/auth/log-ud?fejl=adgang");

  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    canWrite: user.role === "admin" || user.role === "sales",
    isAdmin: user.role === "admin",
  };
});

/** Use at the top of Server Actions that change data. */
export async function requireWriter(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user.canWrite) throw new Error((await getRequestMessages()).common.errors.readOnly);
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user.isAdmin) throw new Error((await getRequestMessages()).common.errors.adminOnly);
  return user;
}
