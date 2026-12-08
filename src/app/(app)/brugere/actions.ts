"use server";
/**
 * User administration (admins only): invitations, name/role/active, handover.
 * The database enforces the same rules (RLS, "always one admin"); these checks
 * just give friendlier messages.
 */
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type UserActionState = { ok?: boolean; message?: string; error?: string; link?: string; errors?: Record<string, string> };

const roleSchema = z.enum(["admin", "sales", "read_only"], { message: "Vælg en rolle" });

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
  email: z.string().trim().toLowerCase().max(254).email("Skriv en gyldig e-mail"),
  full_name: z.string().trim().min(1, "Skriv navnet").max(200),
  role: roleSchema,
});

export async function createInvitation(_prev: UserActionState, formData: FormData): Promise<UserActionState> {
  await requireAdmin();
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { errors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  }
  const { token, hash } = newToken();
  const supabase = await createClient();
  const { error } = await supabase.from("user_invitations").insert({ ...parsed.data, token_hash: hash });
  if (error?.message.includes("allerede en bruger")) return { errors: { email: "Der findes allerede en bruger med denne e-mail." } };
  if (error?.message.includes("user_invitations_open_email_key")) {
    return { errors: { email: "Der er allerede en åben invitation til denne e-mail. Lav et nyt link til den i listen." } };
  }
  if (error) return { error: "Kunne ikke oprette invitationen. Prøv igen." };
  revalidatePath("/brugere");
  return { ok: true, link: await signupLink(token), message: `Invitationen til ${parsed.data.full_name} er klar.` };
}

/** New secret link (the old one stops working) and 14 more days. */
export async function renewInvitation(id: string): Promise<UserActionState> {
  await requireAdmin();
  const { token, hash } = newToken();
  const supabase = await createClient();
  const { data, error } = await supabase.from("user_invitations")
    .update({ token_hash: hash, expires_at: new Date(Date.now() + 14 * 86400000).toISOString() })
    .eq("id", id).is("accepted_at", null).is("revoked_at", null).select("full_name").single();
  if (error || !data) return { error: "Kunne ikke lave et nyt link." };
  revalidatePath("/brugere");
  return { ok: true, link: await signupLink(token), message: `Nyt link til ${data.full_name}. Det gamle link virker ikke længere.` };
}

export async function revokeInvitation(id: string): Promise<{ message?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("user_invitations").update({ revoked_at: new Date().toISOString() }).eq("id", id);
  if (error) return { message: "Kunne ikke trække invitationen tilbage." };
  revalidatePath("/brugere");
  return {};
}

const userSchema = z.object({
  full_name: z.string().trim().min(1, "Skriv navnet").max(200),
  role: roleSchema,
  is_active: z.enum(["true", "false"]).transform((v) => v === "true"),
});

export async function updateUser(id: string, _prev: UserActionState, formData: FormData): Promise<UserActionState> {
  const me = await requireAdmin();
  const parsed = userSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { errors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  }
  if (id === me.id && (parsed.data.role !== "admin" || !parsed.data.is_active)) {
    return { error: "Du kan ikke fjerne din egen admin-adgang. Bed en anden administrator om det." };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("app_users").update(parsed.data).eq("id", id);
  if (error?.message.includes("mindst én aktiv administrator")) return { error: "Der skal altid være mindst én aktiv administrator." };
  if (error) return { error: "Kunne ikke gemme brugeren." };
  revalidatePath("/brugere");
  return { ok: true, message: `${parsed.data.full_name} er gemt.` };
}

export async function transferResponsibility(fromId: string, _prev: UserActionState, formData: FormData): Promise<UserActionState> {
  await requireAdmin();
  const to = String(formData.get("to") ?? "");
  if (!z.uuid().safeParse(to).success) return { errors: { to: "Vælg, hvem der skal overtage." } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("transfer_responsibility", { p_from: fromId, p_to: to });
  if (error) return { error: error.message.includes("aktiv bruger") ? "Den nye ansvarlige skal være en aktiv bruger, der må redigere." : "Overdragelsen fejlede." };
  const r = data as { customers: number; tasks: number; sales_cases: number; planned_visits: number };
  revalidatePath("/brugere");
  revalidatePath("/kunder");
  return {
    ok: true,
    message: `Overdraget: ${r.customers} kunder, ${r.tasks} påmindelser, ${r.sales_cases} salgssager og ${r.planned_visits} planlagte besøg.`,
  };
}
