import "server-only";
import { createClient } from "@/lib/supabase/server";

/** All users with last login and two-factor status (admins only; empty for others). */
export async function listUsersForAdmin() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_user_overview");
  if (error) throw new Error(`Kunne ikke hente brugere: ${error.message}`);
  return data ?? [];
}
export type AdminUserRow = Awaited<ReturnType<typeof listUsersForAdmin>>[number];

/** Invitations that are not used or withdrawn yet (expired ones included, to renew). */
export async function listOpenInvitations() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_invitations")
    .select("id, email, full_name, role, expires_at, created_at")
    .is("accepted_at", null)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Kunne ikke hente invitationer: ${error.message}`);
  return data ?? [];
}
export type InvitationRow = Awaited<ReturnType<typeof listOpenInvitations>>[number];
