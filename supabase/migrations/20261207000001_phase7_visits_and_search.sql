-- =============================================================================
-- 0013 Phase 7: a planned visit can no longer hide an overdue one, and the
--      customer search also looks in the timeline (minutes, notes, e-mails).
-- =============================================================================

-- ---- Visit status: the date the class requires is kept next to the planned one
create or replace view public.organization_visit_status with (security_invoker = true) as
select
  o.id as organization_id,
  lv.last_physical_visit_on,
  pv.id as planned_visit_id,
  pv.planned_on,
  nv.next_visit_on,
  nv.next_visit_source,
  -- A planned visit normally decides the state. But if the date the class requires
  -- has passed and the visit is still only planned, the customer is overdue.
  case
    when nv.next_visit_source = 'planned' and dc.next_visit_on is not null and dc.next_visit_on < app.today()
      then 'overdue'
    else app.visit_state(nv.next_visit_on, nv.next_visit_source, app.today(), s.due_soon_days)
  end as visit_state,
  case o.customer_class
    when 'A' then s.visit_interval_a_months when 'B' then s.visit_interval_b_months else s.visit_interval_c_months
  end as visit_interval_months,
  -- When the class requires the next visit (ignoring planned visits).
  dc.next_visit_on as due_by_class_on,
  -- The planned visit is later than the class requires: show a warning.
  coalesce(pv.planned_on > dc.next_visit_on, false) as planned_after_due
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
cross join lateral app.next_visit(o.status, o.customer_class, o.visit_policy, lv.last_physical_visit_on, pv.planned_on,
                                  s.visit_interval_a_months, s.visit_interval_b_months, s.visit_interval_c_months) nv
cross join lateral app.next_visit(o.status, o.customer_class, o.visit_policy, lv.last_physical_visit_on, null,
                                  s.visit_interval_a_months, s.visit_interval_b_months, s.visit_interval_c_months) dc
where s.id = 1;

-- ---- Overview: the two new visit columns and the timeline text for searching
create or replace view public.organization_overview with (security_invoker = true) as
select
  o.*,
  u.full_name as account_manager_name,
  vs.last_physical_visit_on,
  vs.planned_visit_id,
  vs.planned_on,
  vs.next_visit_on,
  vs.next_visit_source,
  vs.visit_state,
  vs.visit_interval_months,
  case vs.visit_state
    when 'never_visited' then 0 when 'overdue' then 1 when 'due_soon' then 2 when 'ok' then 3 else 4
  end as visit_priority,
  lc.occurred_on as last_contact_on,
  lc.type as last_contact_type,
  (select count(*) from public.sales_cases sc
    where sc.organization_id = o.id and sc.stage = 'opportunity' and sc.deleted_at is null)::integer
    as open_opportunity_count,
  (select count(*) from public.sales_cases sc
    where sc.organization_id = o.id and sc.stage = 'lead' and sc.deleted_at is null)::integer
    as open_lead_count,
  lower(concat_ws(' ', o.name, o.registration_number, o.customer_number, o.city, o.postal_code, o.market,
    (select string_agg(c.full_name || ' ' || coalesce(c.email, ''), ' ')
       from public.contacts c where c.organization_id = o.id and c.deleted_at is null))) as search_text,
  vs.due_by_class_on,
  vs.planned_after_due,
  -- Text from the timeline (subjects, summaries/minutes and notes) for the search field.
  lower((select string_agg(concat_ws(' ', i.subject, i.summary), ' ')
           from public.interactions i where i.organization_id = o.id and i.deleted_at is null)) as timeline_text
from public.organizations o
join public.app_users u on u.id = o.account_manager_id
join public.organization_visit_status vs on vs.organization_id = o.id
-- Last contact of any kind (notes are not contact).
left join lateral (
  select i.occurred_on, i.type
  from public.interactions i
  where i.organization_id = o.id and i.deleted_at is null and i.type <> 'note'
  order by i.occurred_on desc, i.created_at desc
  limit 1
) lc on true;
