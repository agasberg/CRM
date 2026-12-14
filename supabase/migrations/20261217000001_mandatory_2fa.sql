-- =============================================================================
-- Two-factor login for everyone, remembered for 30 days.
--
-- A user only gets their role (and so any access to data) when:
--   * they have set up an authenticator app (a verified factor), and
--   * this login passed the app-code step (aal2), and
--   * the app code was entered less than 30 days ago.
-- After 30 days the app logs the user out and both password and app code are
-- needed again. The 30 days must match TWO_FACTOR_DAYS in src/lib/two-factor.ts.
--
-- If a user loses their phone, an admin uses "Nulstil 2FA" under Brugere
-- (public.admin_reset_two_factor). The user then sets up a new app at next login.
-- =============================================================================

create function app.two_factor_days() returns integer
language sql immutable set search_path = '' as $$
  select 30
$$;

-- True when the current login entered an app code within the last 30 days.
-- The login system writes the time of each step into the token ("amr"), and
-- keeps it unchanged when the token is renewed.
create function app.has_fresh_two_factor() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
     and jsonb_typeof(auth.jwt() -> 'amr') = 'array'
     and exists (
       select 1
       from jsonb_array_elements(auth.jwt() -> 'amr') step
       where step ->> 'method' = 'totp'
         and (step ->> 'timestamp') ~ '^\d+$'
         and to_timestamp((step ->> 'timestamp')::bigint) > now() - make_interval(days => app.two_factor_days())
     )
$$;

create or replace function app.user_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select u.role
  from public.app_users u
  where u.id = auth.uid()
    and u.is_active
    and app.has_fresh_two_factor()
    -- Checked as well, so "Nulstil 2FA" takes effect at once and not only when
    -- the user's current token runs out.
    and exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified')
$$;

grant execute on function app.two_factor_days(), app.has_fresh_two_factor() to authenticated, service_role;

-- Saved views: changing or deleting your own also needs a full login now.
drop policy saved_views_update on public.saved_views;
drop policy saved_views_delete on public.saved_views;
create policy saved_views_update on public.saved_views for update to authenticated
  using (app.can_read() and (owner_id = auth.uid() or (shared and app.is_admin())))
  with check (app.can_read() and (owner_id = auth.uid() or (shared and app.is_admin())));
create policy saved_views_delete on public.saved_views for delete to authenticated
  using (app.can_read() and (owner_id = auth.uid() or (shared and app.is_admin())));

-- ---- Admin: reset two-factor for a user who lost their phone ----------------------
alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (action in
  ('insert', 'update', 'soft_delete', 'restore', 'hard_delete', 'export', 'anonymize', 'import_rollback',
   'reset_two_factor'));

-- Removes the user's authenticator app(s) and logs them out everywhere.
-- Admin only, and not for yourself (another admin must do it, or a developer
-- with `npm run user:reset-2fa`), so a stolen admin password alone is not enough.
create function public.admin_reset_two_factor(p_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_admin() then
    raise exception 'Kun administratorer kan nulstille 2FA' using errcode = '42501';
  end if;
  if p_user = auth.uid() then
    raise exception 'Du kan ikke nulstille din egen 2FA. Bed en anden administrator om det.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.app_users u where u.id = p_user) then
    raise exception 'Brugeren findes ikke' using errcode = 'P0001';
  end if;

  delete from auth.mfa_factors where user_id = p_user;
  delete from auth.sessions where user_id = p_user;

  insert into public.audit_log (user_id, action, table_name, record_id, changes)
  values (auth.uid(), 'reset_two_factor', 'app_users', p_user, null);
end;
$$;
revoke all on function public.admin_reset_two_factor(uuid) from public, anon;
grant execute on function public.admin_reset_two_factor(uuid) to authenticated;
