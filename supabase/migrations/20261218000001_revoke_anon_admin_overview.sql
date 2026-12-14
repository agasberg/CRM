-- The hosted Supabase gives new functions EXECUTE for anon by default
-- (the default privileges in 0004 only cover objects created by "postgres"
-- locally). These functions already refuse anyone who is not logged in,
-- but they should not be callable without logging in at all.
-- invitation_info stays open: the sign-up page needs it before login.
revoke execute on function public.admin_user_overview() from public, anon;
revoke execute on function public.create_email_interaction(uuid, date, timestamptz, text, text, text, text, text, text[]) from public, anon;
revoke execute on function public.create_import_batch(text, text[], jsonb) from public, anon;
revoke execute on function public.find_duplicate_candidates(jsonb) from public, anon;
revoke execute on function public.finish_import_batch(uuid, integer, jsonb) from public, anon;
revoke execute on function public.import_organization_rows(uuid, jsonb) from public, anon;
revoke execute on function public.save_interaction(uuid, uuid, public.interaction_type, date, text, text, uuid[], uuid) from public, anon;
