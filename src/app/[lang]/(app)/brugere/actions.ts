"use server";
/**
 * User administration (admins only): invitations, name/role/active, handover.
 * The database enforces the same rules (RLS, "always one admin"); these checks
 * just give friendlier messages.
 */
import { createHash, randomBytes } from "node:crypto";
import { revalidatePage } from "@/lib/revalidate";
import { headers } from "next/headers";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { issueText, vm } from "@/domain/validation";
import { getRequestMessages } from "@/i18n/server";
import type { Messages } from "@/i18n/messages";

export type UserActionState = { ok?: boolean; message?: string; error?: string; link?: string; errors?: Record<string, string> };

const roleSchema = z.enum(["admin", "sales", "read_only"], { message: vm("chooseRole") });

const fieldErrors = (m: Messages, error: z.ZodError) =>
  Object.fromEntries(error.issues.map((i) => [String(i.path[0]), issueText(m, i.message)]));

function newToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: createHash("sha256").update(token).digest("hex") };
}

async function signupLink(token: string) {
  const h = await headers();
  const origin = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  return `${origin}/opret-konto?token=${token}`;
}

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email(vm("validEmail")),
  full_name: z.string().trim().min(1, vm("writeName")).max(200, vm("maxChars", 200)),
  role: roleSchema,
});

export async function createInvitation(_prev: UserActionState, formData: FormData): Promise<UserActionState> {
  await requireAdmin();
  const m = await getRequestMessages();
  const t = m.users;
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: fieldErrors(m, parsed.error) };
  const { token, hash } = newToken();
  const supabase = await createClient();
  const { error } = await supabase.from("user_invitations").insert({ ...parsed.data, token_hash: hash });
  if (error?.message.includes("allerede en bruger")) return { errors: { email: t.errors.userExists } };
  if (error?.message.includes("user_invitations_open_email_key")) {
    return { errors: { email: t.errors.openInvitation } };
  }
  if (error) return { error: t.errors.inviteFailed };
  revalidatePage("/brugere");
  return { ok: true, link: await signupLink(token), message: t.done.invited(parsed.data.full_name) };
}

/** New secret link (the old one stops working) and 14 more days. */
export async function renewInvitation(id: string): Promise<UserActionState> {
  await requireAdmin();
  const t = (await getRequestMessages()).users;
  const { token, hash } = newToken();
  const supabase = await createClient();
  const { data, error } = await supabase.from("user_invitations")
    .update({ token_hash: hash, expires_at: new Date(Date.now() + 14 * 86400000).toISOString() })
    .eq("id", id).is("accepted_at", null).is("revoked_at", null).select("full_name").single();
  if (error || !data) return { error: t.errors.renewFailed };
  revalidatePage("/brugere");
  return { ok: true, link: await signupLink(token), message: t.done.renewed(data.full_name) };
}

export async function revokeInvitation(id: string): Promise<{ message?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("user_invitations").update({ revoked_at: new Date().toISOString() }).eq("id", id);
  if (error) return { message: (await getRequestMessages()).users.errors.revokeFailed };
  revalidatePage("/brugere");
  return {};
}

const userSchema = z.object({
  full_name: z.string().trim().min(1, vm("writeName")).max(200, vm("maxChars", 200)),
  role: roleSchema,
  is_active: z.enum(["true", "false"]).transform((v) => v === "true"),
});

export async function updateUser(id: string, _prev: UserActionState, formData: FormData): Promise<UserActionState> {
  const me = await requireAdmin();
  const m = await getRequestMessages();
  const t = m.users;
  const parsed = userSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: fieldErrors(m, parsed.error) };
  if (id === me.id && (parsed.data.role !== "admin" || !parsed.data.is_active)) {
    return { error: t.errors.ownAdmin };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("app_users").update(parsed.data).eq("id", id);
  if (error?.message.includes("mindst én aktiv administrator")) return { error: t.errors.lastAdmin };
  if (error) return { error: t.errors.saveFailed };
  revalidatePage("/brugere");
  return { ok: true, message: t.done.saved(parsed.data.full_name) };
}

export async function transferResponsibility(fromId: string, _prev: UserActionState, formData: FormData): Promise<UserActionState> {
  await requireAdmin();
  const t = (await getRequestMessages()).users;
  const to = String(formData.get("to") ?? "");
  if (!z.uuid().safeParse(to).success) return { errors: { to: t.errors.chooseTo } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("transfer_responsibility", { p_from: fromId, p_to: to });
  if (error) return { error: error.message.includes("aktiv bruger") ? t.errors.toInactive : t.errors.transferFailed };
  const r = data as { customers: number; tasks: number; sales_cases: number; planned_visits: number };
  revalidatePage("/brugere");
  revalidatePage("/kunder");
  return {
    ok: true,
    message: t.done.transferred(r.customers, r.tasks, r.sales_cases, r.planned_visits),
  };
}

/** The user lost their phone: remove their authenticator app and log them out everywhere. */
export async function resetTwoFactor(id: string): Promise<{ message?: string }> {
  const me = await requireAdmin();
  const t = (await getRequestMessages()).users;
  if (id === me.id) return { message: t.errors.resetFailed };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_reset_two_factor", { p_user: id });
  if (error) return { message: t.errors.resetFailed };
  revalidatePage("/brugere");
  return {};
}
