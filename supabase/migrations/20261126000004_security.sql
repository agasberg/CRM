-- =============================================================================
-- 0004 Row-level security.
--
--   Role        Read  Create/edit  Soft delete     Settings / log / hard delete
--   admin       all   all          all             yes
--   sales       all   all          own records     no
--   read_only   all   no           no              no
--
-- Soft-deleted rows are hidden from everyone except admins ("Papirkurv").
-- The anonymous (not logged in) role gets no access at all.
-- =============================================================================

revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on functions from anon;

-- ---- Users -------------------------------------------------------------------
alter table public.app_users enable row level security;
create policy app_users_select on public.app_users for select to authenticated
  using (app.can_read());
create policy app_users_admin_update on public.app_users for update to authenticated
  using (app.is_admin()) with check (app.is_admin());
-- Users are created by the trigger on auth.users, never through the API.

-- ---- Settings ----------------------------------------------------------------
alter table public.settings enable row level security;
create policy settings_select on public.settings for select to authenticated
  using (app.can_read());
create policy settings_admin_update on public.settings for update to authenticated
  using (app.is_admin()) with check (app.is_admin());

-- ---- Audit log ---------------------------------------------------------------
alter table public.audit_log enable row level security;
create policy audit_log_admin_select on public.audit_log for select to authenticated
  using (app.is_admin());
revoke insert, update, delete on public.audit_log from authenticated;

-- ---- Business tables with soft delete ----------------------------------------
do $$
declare t text;
begin
  foreach t in array array['import_batches', 'organizations', 'contacts', 'interactions',
                           'planned_visits', 'sales_cases', 'documents']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated
         using (app.can_read() and (deleted_at is null or app.is_admin()))', t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
         with check (app.can_write())', t || '_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated
         using (app.can_write() and (deleted_at is null or app.is_admin()))
         with check (app.can_write())', t || '_update', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated
         using (app.is_admin())', t || '_delete', t);
  end loop;
end $$;

-- ---- Child tables without their own soft delete ------------------------------
alter table public.interaction_contacts enable row level security;
create policy interaction_contacts_select on public.interaction_contacts for select to authenticated
  using (app.can_read());
create policy interaction_contacts_insert on public.interaction_contacts for insert to authenticated
  with check (app.can_write());
create policy interaction_contacts_delete on public.interaction_contacts for delete to authenticated
  using (app.can_write());

alter table public.interaction_emails enable row level security;
create policy interaction_emails_select on public.interaction_emails for select to authenticated
  using (app.can_read());
create policy interaction_emails_insert on public.interaction_emails for insert to authenticated
  with check (app.can_write());
create policy interaction_emails_update on public.interaction_emails for update to authenticated
  using (app.can_write()) with check (app.can_write());

-- -----------------------------------------------------------------------------
-- Soft delete / restore. The only way to change deleted_at.
-- Sales users may delete records they created or own; admins may delete all.
-- -----------------------------------------------------------------------------
create function public.soft_delete_record(p_table text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_allowed boolean;
  v_owner_column text;
begin
  if p_table not in ('organizations', 'contacts', 'interactions', 'planned_visits', 'sales_cases', 'documents') then
    raise exception 'Unsupported table %', p_table;
  end if;
  if not app.can_write() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  v_owner_column := case p_table
    when 'organizations' then 'account_manager_id'
    when 'interactions' then 'owner_id'
    when 'sales_cases' then 'owner_id'
    when 'planned_visits' then 'responsible_id'
    else null end;

  if app.is_admin() then
    v_allowed := true;
  else
    execute format(
      'select exists (select 1 from public.%I where id = $1 and deleted_at is null and (created_by = $2 %s))',
      p_table,
      case when v_owner_column is null then '' else format('or %I = $2', v_owner_column) end)
    into v_allowed using p_id, auth.uid();
  end if;

  if not v_allowed then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  perform set_config('app.soft_delete', 'on', true);
  execute format('update public.%I set deleted_at = now(), deleted_by = $2 where id = $1 and deleted_at is null', p_table)
    using p_id, auth.uid();
  perform set_config('app.soft_delete', 'off', true);
end;
$$;

create function public.restore_record(p_table text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_table not in ('organizations', 'contacts', 'interactions', 'planned_visits', 'sales_cases', 'documents') then
    raise exception 'Unsupported table %', p_table;
  end if;
  if not app.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  perform set_config('app.soft_delete', 'on', true);
  execute format('update public.%I set deleted_at = null, deleted_by = null where id = $1', p_table) using p_id;
  perform set_config('app.soft_delete', 'off', true);
end;
$$;

revoke all on function public.soft_delete_record(text, uuid), public.restore_record(text, uuid) from public, anon;
grant execute on function public.soft_delete_record(text, uuid), public.restore_record(text, uuid) to authenticated;
