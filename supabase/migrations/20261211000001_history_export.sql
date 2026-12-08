-- =============================================================================
-- Excel export of customer history (admin): the change log for chosen customers.
--
-- The change log stores entries per record (customer, contact, interaction ...).
-- This function finds every entry that belongs to the given customers, including
-- their contacts, interactions, reminders, planned visits, sales cases and
-- documents, within a period. Admin only (the change log is admin-only anyway).
-- =============================================================================
create function public.customer_history_audit(p_org_ids uuid[], p_from date, p_to date)
returns table (occurred_at timestamptz, user_id uuid, action text, table_name text,
               record_id uuid, organization_id uuid, changes jsonb)
language plpgsql stable set search_path = '' as $$
begin
  if not app.is_admin() then
    raise exception 'Kun administratorer kan hente ændringsloggen' using errcode = '42501';
  end if;
  return query
  with orgs as (select distinct unnest(p_org_ids) as id),
  recs as (
    select 'organizations'::text as t, o.id as rid, o.id as org from orgs o
    union all select 'contacts', c.id, c.organization_id from public.contacts c join orgs o on o.id = c.organization_id
    union all select 'interactions', i.id, i.organization_id from public.interactions i join orgs o on o.id = i.organization_id
    union all select 'planned_visits', v.id, v.organization_id from public.planned_visits v join orgs o on o.id = v.organization_id
    union all select 'sales_cases', s.id, s.organization_id from public.sales_cases s join orgs o on o.id = s.organization_id
    union all select 'documents', d.id, d.organization_id from public.documents d join orgs o on o.id = d.organization_id
    union all select 'tasks', k.id, k.organization_id from public.tasks k join orgs o on o.id = k.organization_id
  )
  select a.occurred_at, a.user_id, a.action, a.table_name, a.record_id, r.org, a.changes
  from recs r
  join public.audit_log a on a.table_name = r.t and a.record_id = r.rid
  where a.occurred_at >= (p_from::timestamp at time zone 'Europe/Copenhagen')
    and a.occurred_at < ((p_to + 1)::timestamp at time zone 'Europe/Copenhagen')
  order by a.occurred_at, a.id
  limit 50000;
end;
$$;
comment on function public.customer_history_audit(uuid[], date, date) is
  'Change log entries for the given customers and everything on them, within a period (both dates included). Admin only.';
revoke all on function public.customer_history_audit(uuid[], date, date) from public, anon;
grant execute on function public.customer_history_audit(uuid[], date, date) to authenticated;
