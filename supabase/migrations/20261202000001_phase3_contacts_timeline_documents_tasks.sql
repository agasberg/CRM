-- =============================================================================
-- 0008 Phase 3: reminders (tasks), logging interactions with contacts,
--      e-mail files and documents.
-- =============================================================================

-- ---- Reminders ("påmindelser") ----------------------------------------------
create type public.task_type as enum ('call', 'email', 'quote', 'other');

create table public.tasks (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id),
  contact_id       uuid references public.contacts (id),
  sales_case_id    uuid references public.sales_cases (id),
  type             public.task_type not null default 'call',
  due_on           date not null,
  due_time         time,
  note             text not null check (char_length(btrim(note)) between 1 and 2000),
  owner_id         uuid not null default auth.uid() references public.app_users (id),
  completed_at     timestamptz,
  completed_by     uuid references public.app_users (id),
  -- The interaction logged when the reminder was completed (optional).
  completed_interaction_id uuid references public.interactions (id),
  created_at       timestamptz not null default now(),
  created_by       uuid references public.app_users (id),
  updated_at       timestamptz not null default now(),
  updated_by       uuid references public.app_users (id),
  deleted_at       timestamptz,
  deleted_by       uuid references public.app_users (id)
);
comment on table public.tasks is 'Reminders to oneself about a customer (call, e-mail, quote ...). Shown only in the app.';
create index tasks_open on public.tasks (due_on) where completed_at is null and deleted_at is null;
create index tasks_org on public.tasks (organization_id);

create trigger tasks_audit_fields before insert or update on public.tasks
  for each row execute function app.set_audit_fields();
create trigger tasks_log_change after insert or update or delete on public.tasks
  for each row execute function app.log_change();

alter table public.tasks enable row level security;
create policy tasks_select on public.tasks for select to authenticated
  using (app.can_read() and (deleted_at is null or app.is_admin()));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (app.can_write());
create policy tasks_update on public.tasks for update to authenticated
  using (app.can_write() and (deleted_at is null or app.is_admin())) with check (app.can_write());
create policy tasks_delete on public.tasks for delete to authenticated
  using (app.is_admin());

-- Soft delete now also covers tasks (owner = owner_id).
create or replace function public.soft_delete_record(p_table text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_allowed boolean;
  v_owner_column text;
begin
  if p_table not in ('organizations', 'contacts', 'interactions', 'planned_visits', 'sales_cases', 'documents', 'tasks') then
    raise exception 'Unsupported table %', p_table;
  end if;
  if not app.can_write() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  v_owner_column := case p_table
    when 'organizations' then 'account_manager_id'
    when 'interactions' then 'owner_id'
    when 'sales_cases' then 'owner_id'
    when 'tasks' then 'owner_id'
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

create or replace function public.restore_record(p_table text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_table not in ('organizations', 'contacts', 'interactions', 'planned_visits', 'sales_cases', 'documents', 'tasks') then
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

-- ---- Logging an interaction (one transaction: interaction + contacts) -------
-- Contacts must belong to the same customer.
create function public.save_interaction(
  p_id uuid,                 -- null = new
  p_organization_id uuid,
  p_type public.interaction_type,
  p_occurred_on date,
  p_subject text,
  p_summary text,
  p_contact_ids uuid[]
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if not app.can_write() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_contact_ids, '{}')) c(id)
    where not exists (select 1 from public.contacts k where k.id = c.id and k.organization_id = p_organization_id)
  ) then
    raise exception 'Contact does not belong to the customer';
  end if;

  if p_id is null then
    insert into public.interactions (organization_id, type, occurred_on, subject, summary)
    values (p_organization_id, p_type, coalesce(p_occurred_on, app.today()), nullif(btrim(p_subject), ''), nullif(btrim(p_summary), ''))
    returning id into v_id;
  else
    update public.interactions
       set type = p_type, occurred_on = coalesce(p_occurred_on, occurred_on),
           subject = nullif(btrim(p_subject), ''), summary = nullif(btrim(p_summary), '')
     where id = p_id and organization_id = p_organization_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Interaction not found';
    end if;
    delete from public.interaction_contacts where interaction_id = v_id;
  end if;

  insert into public.interaction_contacts (interaction_id, contact_id)
  select v_id, c from unnest(coalesce(p_contact_ids, '{}')) c
  on conflict do nothing;
  return v_id;
end;
$$;

grant execute on function public.save_interaction(uuid, uuid, public.interaction_type, date, text, text, uuid[]) to authenticated;

-- ---- E-mail files (.msg / .eml) ---------------------------------------------
-- Creates the e-mail interaction for an uploaded e-mail file and links the
-- document and the customer's contacts whose e-mail addresses appear in it.
create function public.create_email_interaction(
  p_document_id uuid,
  p_sent_on date,
  p_sent_at timestamptz,
  p_subject text,
  p_from text,
  p_to text,
  p_cc text,
  p_body text,
  p_addresses text[]
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_doc public.documents;
  v_id uuid;
begin
  if not app.can_write() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into v_doc from public.documents where id = p_document_id and deleted_at is null;
  if v_doc.id is null then
    raise exception 'Document not found';
  end if;

  insert into public.interactions (organization_id, type, occurred_on, subject, summary, source)
  values (v_doc.organization_id, 'email', coalesce(p_sent_on, app.today()), left(nullif(btrim(p_subject), ''), 300),
          left(nullif(btrim(p_body), ''), 50000), 'email_file')
  returning id into v_id;

  insert into public.interaction_emails (interaction_id, from_address, to_addresses, cc_addresses, sent_at, body_text, parse_ok)
  values (v_id, left(p_from, 1000), left(p_to, 5000), left(p_cc, 5000), p_sent_at, left(p_body, 500000), true);

  insert into public.interaction_contacts (interaction_id, contact_id)
  select v_id, k.id from public.contacts k
  where k.organization_id = v_doc.organization_id and k.deleted_at is null
    and lower(k.email) = any (select lower(a) from unnest(coalesce(p_addresses, '{}')) a)
  on conflict do nothing;

  update public.documents set interaction_id = v_id, category = 'email' where id = p_document_id;
  return v_id;
end;
$$;

grant execute on function public.create_email_interaction(uuid, date, timestamptz, text, text, text, text, text, text[]) to authenticated;

-- ---- Documents: only ready files are listed; storage paths are per customer --
-- Pending uploads older than a day are cleaned up by the nightly job (phase 6).
create index documents_ready on public.documents (organization_id, created_at desc)
  where upload_status = 'ready' and deleted_at is null;

-- Storage: allow the uploader to remove an object again (failed validation),
-- in addition to admins.
drop policy documents_bucket_delete on storage.objects;
create policy documents_bucket_delete on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (app.is_admin() or (app.can_write() and owner_id = auth.uid()::text)));
