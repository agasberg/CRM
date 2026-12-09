/**
 * Creates a login from an admin script (secret key).
 *
 * The database only lets a login be created with an invitation
 * (see app.check_signup_invitation). Newer versions of Supabase Auth no longer
 * hand the role over when the login is first stored, so the scripts make
 * an invitation themselves and use it at once – exactly like a colleague
 * accepting an invitation link.
 */
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export type NewLogin = { email: string; password: string; fullName: string; role: "admin" | "sales" | "read_only" };

export async function createLogin(supabase: SupabaseClient, login: NewLogin) {
  const token = randomBytes(32).toString("base64url");
  const { data: invitation, error: invError } = await supabase
    .from("user_invitations")
    .insert({
      email: login.email,
      full_name: login.fullName,
      role: login.role,
      token_hash: createHash("sha256").update(token).digest("hex"),
      expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    })
    .select("id")
    .single();
  if (invError) return { user: null, error: invError.message };

  const { data, error } = await supabase.auth.admin.createUser({
    email: login.email,
    password: login.password,
    email_confirm: true,
    user_metadata: { full_name: login.fullName, invite_token: token },
    app_metadata: { role: login.role },
  });
  if (error) {
    // Do not leave an unused invitation behind
    await supabase.from("user_invitations").update({ revoked_at: new Date().toISOString() }).eq("id", invitation.id);
    return { user: null, error: error.message };
  }
  return { user: data.user, error: null };
}
