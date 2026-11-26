-- =============================================================================
-- 0001 Foundation: extensions, helper schema, enums, users, roles, settings.
--
-- Conventions used in every migration:
--   * Tables live in "public" (exposed through the Supabase API, protected by RLS).
--   * Helper functions live in "app" (not exposed through the API).
--   * Every business table has created_at/by, updated_at/by and deleted_at/by.
--     These are filled in automatically by app.set_audit_fields().
--   * Rows are never hard-deleted by normal users (soft delete via deleted_at).
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;

create schema if not exists app;
grant usage on schema app to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Enums (database values in English; the UI translates them to Danish)
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'sales', 'read_only');
create type public.organization_status as enum ('prospect', 'active', 'inactive');
create type public.customer_class as enum ('A', 'B', 'C');
create type public.industry as enum ('window', 'furniture', 'diy', 'stairs', 'other');
create type public.lead_source as enum ('trade_fair', 'inbound', 'outbound', 'referral', 'other');
create type public.buying_role as enum ('decision_maker', 'influencer', 'user');
create type public.interaction_type as enum ('physical_visit', 'virtual_meeting', 'phone', 'email', 'other', 'note');
create type public.interaction_source as enum ('manual', 'email_file', 'data_import');
create type public.planned_visit_status as enum ('planned', 'completed', 'cancelled');
create type public.sales_stage as enum ('lead', 'opportunity', 'closed');
create type public.sales_outcome as enum ('won', 'lost', 'cancelled');
create type public.document_category as enum ('agreement', 'quote', 'email', 'other');
create type public.upload_status as enum ('pending', 'ready');
create type public.import_status as enum ('completed', 'rolled_back');

-- -----------------------------------------------------------------------------
-- Users. One row per login (auth.users). Role decides what RLS allows.
-- -----------------------------------------------------------------------------
create table public.app_users (
  id          uuid primary key references auth.users (id) on delete restrict,
  email       text not null,
  full_name   text not null check (char_length(full_name) between 1 and 200),
  role        public.app_role not null default 'sales',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.app_users is 'Application users and their role. Created automatically when a login is created.';

-- Create an app_users row whenever a login is created (by the admin CLI script).
-- Role is read from app_metadata, which only the service role can set.
create function app.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.app_users (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), new.email),
    coalesce((new.raw_app_meta_data ->> 'role')::public.app_role, 'sales')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_auth_user();

-- Keep the role in sync when an administrator changes app_metadata.role
-- (app_metadata can only be changed with the secret key, never by the user).
create function app.sync_auth_user_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.raw_app_meta_data ->> 'role') is distinct from (old.raw_app_meta_data ->> 'role')
     and (new.raw_app_meta_data ->> 'role') is not null then
    update public.app_users
       set role = (new.raw_app_meta_data ->> 'role')::public.app_role
     where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_role_changed
  after update of raw_app_meta_data on auth.users
  for each row execute function app.sync_auth_user_role();

-- -----------------------------------------------------------------------------
-- Role helpers used by every RLS policy.
-- security definer so they can read app_users regardless of its own policies.
-- -----------------------------------------------------------------------------
-- Returns the role of the logged-in user, or null when:
--   * the user is deactivated, or
--   * the user has enabled 2FA but this session has not passed the 2FA step (aal2).
create function app.user_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select u.role
  from public.app_users u
  where u.id = auth.uid()
    and u.is_active
    and (
      coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified')
    )
$$;

create function app.can_read() returns boolean
language sql stable security definer set search_path = '' as $$
  select app.user_role() is not null
$$;

create function app.can_write() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.user_role() in ('admin', 'sales'), false)
$$;

create function app.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.user_role() = 'admin', false)
$$;

-- "Today" is always the Danish calendar date, regardless of server time zone.
create function app.today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Europe/Copenhagen')::date
$$;

grant execute on function app.user_role(), app.can_read(), app.can_write(), app.is_admin(), app.today()
  to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Audit fields trigger: fills created_*/updated_* and stops them being forged.
-- Also guards deleted_at: it may only change through app.soft_delete()/restore().
-- -----------------------------------------------------------------------------
create function app.set_audit_fields() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.updated_at := new.created_at;
    new.updated_by := new.created_by;
    if new.deleted_at is not null and coalesce(current_setting('app.soft_delete', true), '') <> 'on' then
      raise exception 'deleted_at cannot be set directly';
    end if;
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := coalesce(auth.uid(), new.updated_by);
    if (new.deleted_at is distinct from old.deleted_at or new.deleted_by is distinct from old.deleted_by)
       and coalesce(current_setting('app.soft_delete', true), '') <> 'on' then
      raise exception 'Use soft_delete_record()/restore_record() to delete or restore';
    end if;
  end if;
  return new;
end;
$$;

-- Simple updated_at trigger for tables without full audit columns.
create function app.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger app_users_touch before update on public.app_users
  for each row execute function app.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Settings: exactly one row (id = 1).
-- -----------------------------------------------------------------------------
create table public.settings (
  id                        smallint primary key default 1 check (id = 1),
  visit_interval_a_months   integer not null default 3  check (visit_interval_a_months  between 1 and 60),
  visit_interval_b_months   integer not null default 6  check (visit_interval_b_months  between 1 and 60),
  visit_interval_c_months   integer not null default 12 check (visit_interval_c_months  between 1 and 60),
  due_soon_days             integer not null default 30 check (due_soon_days between 0 and 365),
  max_file_size_mb          integer not null default 25 check (max_file_size_mb between 1 and 50),
  audit_retention_months    integer not null default 24 check (audit_retention_months between 1 and 120),
  deleted_retention_days    integer not null default 30 check (deleted_retention_days between 1 and 3650),
  updated_at                timestamptz not null default now(),
  updated_by                uuid references public.app_users (id)
);
comment on table public.settings is 'Global settings. Always exactly one row with id = 1.';

insert into public.settings (id) values (1);

create function app.touch_settings() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

create trigger settings_touch before update on public.settings
  for each row execute function app.touch_settings();
