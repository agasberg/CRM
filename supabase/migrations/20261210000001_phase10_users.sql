-- =============================================================================
-- Fase 10: more users.
--
--  * Invitations: an admin invites a colleague (e-mail, name, role) and gets a
--    secret link. Only someone with that link can create a login, and only for
--    that e-mail. Logins created by the admin script (role already set) still work.
--  * There is always at least one active administrator.
--  * Admins can change name, role and active state, see when users last logged in,
--    and hand a user's customers and open work over to a colleague.
-- =============================================================================

-- ---- Invitations ------------------------------------------------------------------
create table public.user_invitations (
  id                uuid primary key default gen_random_uuid(),
  email             text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  full_name         text not null check (char_length(btrim(full_name)) between 1 and 200),
  role              public.app_role not null default 'sales',
  token_hash        text not null,
  expires_at        timestamptz not null default now() + interval '14 days',
  created_at        timestamptz not null default now(),
  created_by        uuid default auth.uid() references public.app_users (id),
  accepted_at       timestamptz,
  accepted_user_id  uuid,
  revoked_at        timestamptz
);
comment on table public.user_invitations is 'Invitations to create a login. Only the SHA-256 hash of the secret link token is stored.';
create unique index user_invitations_open_email_key on public.user_invitations (lower(email))
  where accepted_at is null and revoked_at is null;

alter table public.user_invitations enable row level security;
create policy user_invitations_admin_select on public.user_invitations for select to authenticated using (app.is_admin());
create policy user_invitations_admin_insert on public.user_invitations for insert to authenticated with check (app.is_admin());
create policy user_invitations_admin_update on public.user_invitations for update to authenticated
  using (app.is_admin()) with check (app.is_admin());
grant select, insert, update on public.user_invitations to authenticated;

-- An e-mail that already has a login cannot be invited again.
create function app.check_invitation_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.app_users u where lower(u.email) = lower(new.email)) then
    raise exception 'Der findes allerede en bruger med denne e-mail'
      using errcode = 'unique_violation', constraint = 'user_invitations_existing_user';
  end if;
  new.email := lower(btrim(new.email));
  return new;
end;
$$;
create trigger user_invitations_email_check before insert on public.user_invitations
  for each row execute function app.check_invitation_email();

-- What the "Opret konto" page may show about a link (no login needed).
create function public.invitation_info(p_token text)
returns table (email text, full_name text, role public.app_role, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.email, i.full_name, i.role, i.expires_at
  from public.user_invitations i
  where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
$$;
grant execute on function public.invitation_info(text) to anon, authenticated;

-- Before a login is created: it must come from the admin script (role set)
-- or carry a valid invitation token for the same e-mail.
create function app.check_signup_invitation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  inv public.user_invitations;
  tok text := new.raw_user_meta_data ->> 'invite_token';
begin
  if coalesce(new.raw_app_meta_data, '{}'::jsonb) ? 'role' then
    return new;
  end if;
  if tok is null then
    raise exception 'Oprettelse af en bruger kræver en invitation' using errcode = 'P0001';
  end if;
  select * into inv from public.user_invitations i
   where lower(i.email) = lower(new.email)
     and i.token_hash = encode(extensions.digest(tok, 'sha256'), 'hex')
     and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
   for update;
  if not found then
    raise exception 'Invitationen er ugyldig, udløbet eller allerede brugt' using errcode = 'P0001';
  end if;
  new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('role', inv.role, 'invitation_id', inv.id);
  new.raw_user_meta_data := (coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'invite_token')
    || jsonb_build_object('full_name', inv.full_name);
  update public.user_invitations set accepted_at = now(), accepted_user_id = new.id where id = inv.id;
  return new;
end;
$$;
create trigger before_auth_user_created
  before insert on auth.users
  for each row execute function app.check_signup_invitation();

-- ---- Users: what admins may change, and always one admin --------------------------
revoke update on public.app_users from authenticated;
grant update (full_name, role, is_active) on public.app_users to authenticated;

create function app.keep_one_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.is_active and not (new.role = 'admin' and new.is_active) then
    if not exists (select 1 from public.app_users u where u.role = 'admin' and u.is_active and u.id <> old.id) then
      raise exception 'Der skal altid være mindst én aktiv administrator'
        using errcode = 'check_violation', constraint = 'app_users_keep_one_admin';
    end if;
  end if;
  return new;
end;
$$;
create trigger app_users_keep_one_admin
  before update of role, is_active on public.app_users
  for each row execute function app.keep_one_admin();

-- Users list for admins, with last login and two-factor status from the login system.
create function public.admin_user_overview()
returns table (id uuid, email text, full_name text, role public.app_role, is_active boolean,
               created_at timestamptz, last_sign_in_at timestamptz, has_two_factor boolean,
               customer_count integer)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email, u.full_name, u.role, u.is_active, u.created_at, a.last_sign_in_at,
         exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified'),
         (select count(*)::int from public.organizations o where o.account_manager_id = u.id and o.deleted_at is null)
  from public.app_users u
  left join auth.users a on a.id = u.id
  where app.is_admin()
  order by u.is_active desc, u.full_name
$$;
grant execute on function public.admin_user_overview() to authenticated;

-- ---- Handover ------------------------------------------------------------------------
-- Moves customers (account manager), open reminders linked to a customer, open sales
-- cases and planned visits from one user to another. Admin only. Every change is in
-- the change log like any other edit.
create function public.transfer_responsibility(p_from uuid, p_to uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n_customers int; n_tasks int; n_cases int; n_visits int;
begin
  if not app.is_admin() then
    raise exception 'Kun administratorer kan overdrage kunder' using errcode = '42501';
  end if;
  if p_from = p_to then
    raise exception 'Vælg en anden bruger at overdrage til' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.app_users u where u.id = p_to and u.is_active and u.role in ('admin', 'sales')) then
    raise exception 'Den nye ansvarlige skal være en aktiv bruger, der må redigere' using errcode = 'P0001';
  end if;

  update public.organizations set account_manager_id = p_to
   where account_manager_id = p_from and deleted_at is null;
  get diagnostics n_customers = row_count;
  update public.tasks set owner_id = p_to
   where owner_id = p_from and completed_at is null and deleted_at is null and organization_id is not null;
  get diagnostics n_tasks = row_count;
  update public.sales_cases set owner_id = p_to
   where owner_id = p_from and stage <> 'closed' and deleted_at is null;
  get diagnostics n_cases = row_count;
  update public.planned_visits set responsible_id = p_to
   where responsible_id = p_from and status = 'planned' and deleted_at is null;
  get diagnostics n_visits = row_count;

  return jsonb_build_object('customers', n_customers, 'tasks', n_tasks, 'sales_cases', n_cases, 'planned_visits', n_visits);
end;
$$;
revoke execute on function public.transfer_responsibility(uuid, uuid) from public, anon;
grant execute on function public.transfer_responsibility(uuid, uuid) to authenticated;
