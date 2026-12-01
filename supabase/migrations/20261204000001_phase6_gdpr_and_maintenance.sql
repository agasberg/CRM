-- =============================================================================
-- 0010 Phase 6: GDPR (anonymise / delete contact persons, export log) and
--      maintenance (empty the recycle bin, trim the change log).
--
-- Maintenance runs nightly from scripts/maintenance.mts (GitHub Actions), not
-- from a database scheduler, so the database stays portable to any PostgreSQL.
-- =============================================================================

-- ---- Remove personal data about a contact from the change log --------------
-- The change log stores old/new values. When a person is anonymised or deleted,
-- their values are removed from the log too (the fact that something changed is kept).
create function app.scrub_audit_log(p_table text, p_record_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.audit_log
     set changes = jsonb_build_object('redacted', true)
   where table_name = p_table and record_id = p_record_id
$$;

-- ---- Anonymise a contact person ---------------------------------------------
-- Keeps the timeline (who was met is shown as "Anonymiseret kontakt"), removes
-- name, e-mail, phones, title, department and notes.
create function public.anonymize_contact(p_contact_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if not app.can_write() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select organization_id into v_org from public.contacts where id = p_contact_id and anonymized_at is null;
  if v_org is null then
    raise exception 'Contact not found or already anonymised';
  end if;

  update public.contacts
     set full_name = 'Anonymiseret kontakt', title = null, department = null, email = null,
         phone = null, mobile = null, notes = null, buying_role = null, is_primary = false,
         has_left = true, anonymized_at = now()
   where id = p_contact_id;

  perform app.scrub_audit_log('contacts', p_contact_id);
  insert into public.audit_log (user_id, action, table_name, record_id, changes)
  values (auth.uid(), 'anonymize', 'contacts', p_contact_id, jsonb_build_object('organization_id', v_org));
end;
$$;

-- ---- Delete a contact person permanently (admin) ----------------------------
-- Removes the person and the links from interactions, reminders and sales cases.
-- The interactions themselves stay on the customer's timeline.
create function public.delete_contact_permanently(p_contact_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if not app.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select organization_id into v_org from public.contacts where id = p_contact_id;
  if v_org is null then
    raise exception 'Contact not found';
  end if;
  update public.tasks set contact_id = null where contact_id = p_contact_id;
  update public.sales_cases set contact_id = null where contact_id = p_contact_id;
  delete from public.interaction_contacts where contact_id = p_contact_id;
  delete from public.contacts where id = p_contact_id;
  perform app.scrub_audit_log('contacts', p_contact_id);
  insert into public.audit_log (user_id, action, table_name, record_id, changes)
  values (auth.uid(), 'hard_delete', 'contacts', p_contact_id, jsonb_build_object('organization_id', v_org, 'gdpr', true));
end;
$$;

revoke all on function public.anonymize_contact(uuid), public.delete_contact_permanently(uuid) from public, anon;
grant execute on function public.anonymize_contact(uuid), public.delete_contact_permanently(uuid) to authenticated;

-- The change-log trigger must not re-insert personal data when the contact is deleted.
create or replace function app.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_changes jsonb := '{}'::jsonb;
  v_action text;
  k text;
  v_record_id uuid;
begin
  if tg_op = 'INSERT' then
    v_new := to_jsonb(new);
    v_action := 'insert';
    v_changes := v_new;
    v_record_id := app.uuid_or_null(v_new ->> 'id');
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_action := 'hard_delete';
    v_record_id := app.uuid_or_null(v_old ->> 'id');
    -- Contacts: never copy personal data into the log on deletion.
    v_changes := case when tg_table_name = 'contacts' then jsonb_build_object('redacted', true) else v_old end;
  else
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_record_id := app.uuid_or_null(v_new ->> 'id');
    for k in select jsonb_object_keys(v_new) loop
      if k not in ('updated_at', 'updated_by') and (v_new -> k) is distinct from (v_old -> k) then
        v_changes := v_changes || jsonb_build_object(k, jsonb_build_object('old', v_old -> k, 'new', v_new -> k));
      end if;
    end loop;
    if v_changes = '{}'::jsonb then
      return null;
    end if;
    if (v_old ->> 'deleted_at') is null and (v_new ->> 'deleted_at') is not null then
      v_action := 'soft_delete';
    elsif (v_old ->> 'deleted_at') is not null and (v_new ->> 'deleted_at') is null then
      v_action := 'restore';
    else
      v_action := 'update';
    end if;
  end if;

  insert into public.audit_log (user_id, action, table_name, record_id, changes)
  values (auth.uid(), v_action, tg_table_name, v_record_id, v_changes);
  return null;
end;
$$;

-- ---- Maintenance (called nightly with the secret key) ------------------------
-- Permanently removes rows that have been in the recycle bin longer than
-- settings.deleted_retention_days, and change-log entries older than
-- settings.audit_retention_months. Returns the storage paths of removed
-- documents so the maintenance script can delete the files.
create function app.purge_expired() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.settings;
  v_cutoff timestamptz;
  v_paths text[];
  v_counts jsonb := '{}'::jsonb;
  n integer;
begin
  select * into s from public.settings where id = 1;
  v_cutoff := now() - make_interval(days => s.deleted_retention_days);

  -- Documents: deleted long enough ago, or uploads never finished (older than a day).
  select coalesce(array_agg(storage_path), '{}') into v_paths
  from public.documents
  where (deleted_at is not null and deleted_at < v_cutoff)
     or (upload_status = 'pending' and created_at < now() - interval '1 day');
  delete from public.documents
   where (deleted_at is not null and deleted_at < v_cutoff)
      or (upload_status = 'pending' and created_at < now() - interval '1 day');
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('documents', n);

  delete from public.tasks where deleted_at < v_cutoff;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('tasks', n);
  delete from public.planned_visits where deleted_at < v_cutoff;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('planned_visits', n);
  update public.tasks set completed_interaction_id = null
   where completed_interaction_id in (select id from public.interactions where deleted_at < v_cutoff);
  update public.planned_visits set completed_by_interaction_id = null
   where completed_by_interaction_id in (select id from public.interactions where deleted_at < v_cutoff);
  update public.documents set interaction_id = null
   where interaction_id in (select id from public.interactions where deleted_at < v_cutoff);
  delete from public.interactions where deleted_at < v_cutoff;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('interactions', n);
  delete from public.sales_cases where deleted_at < v_cutoff;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('sales_cases', n);
  update public.tasks set contact_id = null where contact_id in (select id from public.contacts where deleted_at < v_cutoff);
  update public.sales_cases set contact_id = null where contact_id in (select id from public.contacts where deleted_at < v_cutoff);
  delete from public.interaction_contacts where contact_id in (select id from public.contacts where deleted_at < v_cutoff);
  delete from public.contacts where deleted_at < v_cutoff;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('contacts', n);

  -- Customers: only when nothing else refers to them any more.
  delete from public.organizations o
   where o.deleted_at < v_cutoff
     and not exists (select 1 from public.contacts c where c.organization_id = o.id)
     and not exists (select 1 from public.interactions i where i.organization_id = o.id)
     and not exists (select 1 from public.planned_visits p where p.organization_id = o.id)
     and not exists (select 1 from public.sales_cases sc where sc.organization_id = o.id)
     and not exists (select 1 from public.documents d where d.organization_id = o.id)
     and not exists (select 1 from public.tasks t where t.organization_id = o.id);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('organizations', n);

  delete from public.audit_log where occurred_at < now() - make_interval(months => s.audit_retention_months);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('audit_log', n);

  return jsonb_build_object('removed', v_counts, 'storage_paths', to_jsonb(v_paths));
end;
$$;

-- Only the maintenance job (secret key) may run it.
revoke all on function app.purge_expired() from public, anon, authenticated;
grant execute on function app.purge_expired() to service_role;
-- Expose a wrapper in the API schema for the maintenance script (service role only).
create function public.run_maintenance() returns jsonb
language sql security definer set search_path = '' as $$ select app.purge_expired() $$;
revoke all on function public.run_maintenance() from public, anon, authenticated;
grant execute on function public.run_maintenance() to service_role;
