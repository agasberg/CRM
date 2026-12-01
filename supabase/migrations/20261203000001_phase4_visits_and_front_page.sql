-- =============================================================================
-- 0009 Phase 4: visit logic extensions and data for the front page "I dag".
--
--  * "Ingen faste besøg": a customer can be exempted from scheduled visits,
--    with a reason and an optional date to reconsider.
--  * Logging a physical visit can mark a planned visit as completed.
--  * The overview view gets "last contact of any kind" and the class interval.
--
-- THE VISIT RULES (updated; tested in tests/db/visit-logic.test.ts):
--   1. Only interactions of type 'physical_visit' count as visits (per customer,
--      whichever contact person was visited).
--   2. An open planned visit always wins: next visit = planned date.
--   3. Otherwise only ACTIVE customers get a calculated next visit, and only
--      when they are not exempted ("Ingen faste besøg").
--   4. Active, non-exempt customers without a physical visit are "never_visited".
--   5. Overdue = date before today; due soon = within settings.due_soon_days.
-- =============================================================================

create type public.visit_policy as enum ('follow_class', 'none');
create type public.visit_exemption_reason as enum ('low_potential', 'remote_only', 'geography', 'customer_request', 'other');

drop view public.organization_overview;
drop view public.organization_visit_status;
drop function app.next_visit(public.organization_status, public.customer_class, date, date, integer, integer, integer);
drop function app.visit_state(date, text, date, integer);

alter table public.organizations
  add column visit_policy public.visit_policy not null default 'follow_class',
  add column visit_exemption_reason public.visit_exemption_reason,
  add column visit_exemption_note text check (char_length(visit_exemption_note) <= 1000),
  add column visit_review_on date,
  add constraint organizations_visit_exemption_reason check (
    (visit_policy = 'none') = (visit_exemption_reason is not null)
  );
comment on column public.organizations.visit_policy is
  '"follow_class": visits every 3/6/12 months by class. "none": "Ingen faste besøg" (reason required).';

-- Pure function: next visit date and where it comes from.
create function app.next_visit(
  p_status public.organization_status,
  p_class public.customer_class,
  p_policy public.visit_policy,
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
      when p_status <> 'active' or p_policy = 'none' then null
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
      when p_policy = 'none' then 'exempt'
      when p_last_visit is not null then 'calculated'
      else 'never_visited'
    end
$$;

create function app.visit_state(p_next date, p_source text, p_today date, p_due_soon_days integer)
returns text
language sql immutable set search_path = '' as $$
  select case
    when p_source = 'never_visited' then 'never_visited'
    when p_source = 'exempt' then 'exempt'
    when p_next is null then 'none'
    when p_next < p_today then 'overdue'
    when p_next <= p_today + p_due_soon_days then 'due_soon'
    else 'ok'
  end
$$;

grant execute on function app.next_visit(public.organization_status, public.customer_class, public.visit_policy, date, date, integer, integer, integer),
                          app.visit_state(date, text, date, integer)
  to authenticated, service_role;

create view public.organization_visit_status with (security_invoker = true) as
select
  o.id as organization_id,
  lv.last_physical_visit_on,
  pv.id as planned_visit_id,
  pv.planned_on,
  nv.next_visit_on,
  nv.next_visit_source,
  app.visit_state(nv.next_visit_on, nv.next_visit_source, app.today(), s.due_soon_days) as visit_state,
  case o.customer_class
    when 'A' then s.visit_interval_a_months when 'B' then s.visit_interval_b_months else s.visit_interval_c_months
  end as visit_interval_months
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
where s.id = 1;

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
       from public.contacts c where c.organization_id = o.id and c.deleted_at is null))) as search_text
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

grant select on public.organization_visit_status, public.organization_overview to authenticated;

-- ---- Logging a physical visit can complete a planned visit -----------------
drop function public.save_interaction(uuid, uuid, public.interaction_type, date, text, text, uuid[]);

create function public.save_interaction(
  p_id uuid,
  p_organization_id uuid,
  p_type public.interaction_type,
  p_occurred_on date,
  p_subject text,
  p_summary text,
  p_contact_ids uuid[],
  p_complete_planned_visit_id uuid default null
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

  if p_complete_planned_visit_id is not null and p_type = 'physical_visit' then
    update public.planned_visits
       set status = 'completed', completed_by_interaction_id = v_id
     where id = p_complete_planned_visit_id and organization_id = p_organization_id and status = 'planned';
  end if;
  return v_id;
end;
$$;

grant execute on function public.save_interaction(uuid, uuid, public.interaction_type, date, text, text, uuid[], uuid) to authenticated;

create index planned_visits_by_date on public.planned_visits (planned_on) where status = 'planned' and deleted_at is null;
create index interactions_by_date on public.interactions (occurred_on) where deleted_at is null;
