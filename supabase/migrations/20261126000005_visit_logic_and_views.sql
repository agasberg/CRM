-- =============================================================================
-- 0005 Visit logic and read views.
--
-- THE VISIT RULES (single source of truth; tested in tests/db/visits.test.ts):
--   1. Only interactions of type 'physical_visit' count as visits.
--   2. An open planned visit (status 'planned') always wins: next visit = planned date.
--   3. Otherwise only ACTIVE customers get a calculated next visit:
--        next visit = last physical visit + interval for the customer class
--        (calendar months; Postgres clamps to month end: 31 Jan + 1 month = 28/29 Feb).
--   4. Active customers with no physical visit and no plan are "never_visited".
--   5. Overdue = next visit date is before today (Danish date).
--      Due soon = within settings.due_soon_days. Otherwise ok.
-- Class changes, cancelled plans and new visits need no extra code: the view
-- always recalculates from current data.
-- =============================================================================

-- Pure function: next visit date and where it comes from.
create function app.next_visit(
  p_status public.organization_status,
  p_class public.customer_class,
  p_last_visit date,
  p_planned date,
  p_interval_a integer,
  p_interval_b integer,
  p_interval_c integer
) returns table (next_visit_on date, next_visit_source text)
language sql immutable set search_path = '' as $$
  select
    case
      when p_planned is not null then p_planned
      when p_status <> 'active' then null
      when p_last_visit is not null then
        (p_last_visit + make_interval(months => case p_class
                                                  when 'A' then p_interval_a
                                                  when 'B' then p_interval_b
                                                  else p_interval_c end))::date
      else null
    end,
    case
      when p_planned is not null then 'planned'
      when p_status <> 'active' then 'none'
      when p_last_visit is not null then 'calculated'
      else 'never_visited'
    end
$$;

-- Pure function: traffic-light state for a next visit date.
create function app.visit_state(p_next date, p_source text, p_today date, p_due_soon_days integer)
returns text
language sql immutable set search_path = '' as $$
  select case
    when p_source = 'never_visited' then 'never_visited'
    when p_next is null then 'none'
    when p_next < p_today then 'overdue'
    when p_next <= p_today + p_due_soon_days then 'due_soon'
    else 'ok'
  end
$$;

grant execute on function app.next_visit(public.organization_status, public.customer_class, date, date, integer, integer, integer),
                          app.visit_state(date, text, date, integer)
  to authenticated, service_role;

-- Visit status per organization. security_invoker = RLS of the caller applies.
create view public.organization_visit_status with (security_invoker = true) as
select
  o.id as organization_id,
  lv.last_physical_visit_on,
  pv.id as planned_visit_id,
  pv.planned_on,
  nv.next_visit_on,
  nv.next_visit_source,
  app.visit_state(nv.next_visit_on, nv.next_visit_source, app.today(), s.due_soon_days) as visit_state
from public.organizations o
cross join public.settings s
left join lateral (
  select max(i.occurred_on) as last_physical_visit_on
  from public.interactions i
  where i.organization_id = o.id and i.type = 'physical_visit' and i.deleted_at is null
) lv on true
left join lateral (
  select p.id, p.planned_on
  from public.planned_visits p
  where p.organization_id = o.id and p.status = 'planned' and p.deleted_at is null
  order by p.planned_on
  limit 1
) pv on true
cross join lateral app.next_visit(o.status, o.customer_class, lv.last_physical_visit_on, pv.planned_on,
                                  s.visit_interval_a_months, s.visit_interval_b_months, s.visit_interval_c_months) nv
where s.id = 1;

-- Customer list / card: organization + manager name + visit status + counts + search text.
create view public.organization_overview with (security_invoker = true) as
select
  o.*,
  u.full_name as account_manager_name,
  vs.last_physical_visit_on,
  vs.planned_visit_id,
  vs.planned_on,
  vs.next_visit_on,
  vs.next_visit_source,
  vs.visit_state,
  -- Sort key: never visited first, then overdue, then due soon, ok, none.
  case vs.visit_state
    when 'never_visited' then 0 when 'overdue' then 1 when 'due_soon' then 2 when 'ok' then 3 else 4
  end as visit_priority,
  (select count(*) from public.sales_cases sc
    where sc.organization_id = o.id and sc.stage = 'opportunity' and sc.deleted_at is null)::integer
    as open_opportunity_count,
  (select count(*) from public.sales_cases sc
    where sc.organization_id = o.id and sc.stage = 'lead' and sc.deleted_at is null)::integer
    as open_lead_count,
  lower(concat_ws(' ', o.name, o.cvr, o.customer_number, o.city, o.postal_code, o.market,
    (select string_agg(c.full_name || ' ' || coalesce(c.email, ''), ' ')
       from public.contacts c where c.organization_id = o.id and c.deleted_at is null))) as search_text
from public.organizations o
join public.app_users u on u.id = o.account_manager_id
join public.organization_visit_status vs on vs.organization_id = o.id;

grant select on public.organization_visit_status, public.organization_overview to authenticated;
