-- =============================================================================
-- 0003 Change log (audit log).
-- Every insert/update/delete on business tables is recorded automatically.
-- Only admins can read it. Nobody can edit it through the API.
-- Retention (settings.audit_retention_months) is applied by a nightly job.
-- =============================================================================

create table public.audit_log (
  id           bigint generated always as identity primary key,
  occurred_at  timestamptz not null default now(),
  user_id      uuid,
  action       text not null check (action in
                 ('insert', 'update', 'soft_delete', 'restore', 'hard_delete', 'export', 'anonymize', 'import_rollback')),
  table_name   text not null,
  record_id    uuid,
  -- For updates: only the changed fields, as {"field": {"old": .., "new": ..}}.
  -- For inserts/deletes: the full row.
  changes      jsonb
);
create index audit_log_record on public.audit_log (table_name, record_id, occurred_at desc);
create index audit_log_time on public.audit_log (occurred_at);

-- Tables with a non-uuid id (settings has id = 1) are logged with record_id null.
create function app.uuid_or_null(p text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p::uuid end
$$;

create function app.log_change() returns trigger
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
    v_changes := v_old;
    v_record_id := app.uuid_or_null(v_old ->> 'id');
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
      return null; -- nothing meaningful changed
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

do $$
declare t text;
begin
  foreach t in array array['organizations', 'contacts', 'interactions', 'planned_visits',
                           'sales_cases', 'documents', 'settings', 'app_users']
  loop
    execute format(
      'create trigger %I_log_change after insert or update or delete on public.%I
         for each row execute function app.log_change()', t, t);
  end loop;
end $$;

-- Lets the app record non-data events (export, anonymize, import rollback).
create function public.log_event(p_action text, p_table text, p_record_id uuid, p_details jsonb default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.can_read() then
    raise exception 'Not allowed';
  end if;
  if p_action not in ('export', 'anonymize', 'import_rollback') then
    raise exception 'Unsupported event %', p_action;
  end if;
  insert into public.audit_log (user_id, action, table_name, record_id, changes)
  values (auth.uid(), p_action, p_table, p_record_id, p_details);
end;
$$;
revoke all on function public.log_event(text, text, uuid, jsonb) from public, anon;
grant execute on function public.log_event(text, text, uuid, jsonb) to authenticated;
