-- =============================================================================
-- 0014 Phase 8: groups of companies (koncerner) and the link to Business Central.
--
--  * organizations.parent_organization_id: a customer can belong to a parent
--    company. Several levels are allowed; a loop (A → B → A) is refused.
--  * organizations.bc_customer_no: the customer's number in Business Central.
--    The nightly sync (scripts/bc-sync.mts) uses it to update the sales figures.
--  * erp_sync_runs: one row per sync, shown to admins under Indstillinger.
-- =============================================================================

-- ---- Groups -------------------------------------------------------------------
alter table public.organizations
  add column parent_organization_id uuid references public.organizations (id) on delete set null,
  add constraint organizations_parent_not_self check (parent_organization_id is distinct from id);

create index organizations_parent_idx on public.organizations (parent_organization_id)
  where parent_organization_id is not null;

-- Refuse loops: walking up from the new parent must never reach the customer itself.
create function app.check_organization_parent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_current uuid := new.parent_organization_id;
  v_depth   integer := 0;
begin
  while v_current is not null loop
    if v_current = new.id then
      raise exception 'Kunden kan ikke være moderselskab for sig selv (direkte eller via et datterselskab)'
        using errcode = 'check_violation', constraint = 'organizations_parent_no_loop';
    end if;
    v_depth := v_depth + 1;
    if v_depth > 20 then
      raise exception 'Koncernen har for mange niveauer (højst 20)'
        using errcode = 'check_violation', constraint = 'organizations_parent_no_loop';
    end if;
    select o.parent_organization_id into v_current from public.organizations o where o.id = v_current;
  end loop;
  return new;
end $$;

create trigger organizations_parent_check
  before insert or update of parent_organization_id on public.organizations
  for each row when (new.parent_organization_id is not null)
  execute function app.check_organization_parent();

-- The top company of a customer's group (the customer itself when it has no parent).
create function app.organization_group_root(p_id uuid) returns uuid
language sql stable security invoker set search_path = '' as $$
  with recursive up as (
    select o.id, o.parent_organization_id, 0 as depth
      from public.organizations o where o.id = p_id
    union all
    select p.id, p.parent_organization_id, up.depth + 1
      from public.organizations p join up on p.id = up.parent_organization_id
     where up.depth < 20
  )
  select id from up order by depth desc limit 1
$$;
grant execute on function app.organization_group_root(uuid) to authenticated;

-- ---- Business Central -----------------------------------------------------------
alter table public.organizations
  add column bc_customer_no text check (char_length(bc_customer_no) between 1 and 20);

-- One customer per BC number (deleted customers do not count).
create unique index organizations_bc_customer_no_key on public.organizations (bc_customer_no)
  where bc_customer_no is not null and deleted_at is null;

create type public.erp_sync_status as enum ('running', 'succeeded', 'partial', 'failed');

create table public.erp_sync_runs (
  id                  uuid primary key default gen_random_uuid(),
  source              text not null default 'business_central' check (source in ('business_central')),
  mode                text not null check (mode in ('live', 'dry_run', 'file')),
  status              public.erp_sync_status not null default 'running',
  started_at          timestamptz not null default now(),
  finished_at         timestamptz,
  period_end          date,
  customers_read      integer,
  documents_read      integer,
  customers_matched   integer,
  customers_updated   integer,
  -- BC customers with sales that no CRM customer is linked to: [{"number","name"}]
  unmatched           jsonb not null default '[]'::jsonb,
  -- Things worth a look, e.g. an invoice in another currency than the customer's.
  warnings            jsonb not null default '[]'::jsonb,
  error               text check (char_length(error) <= 4000)
);
create index erp_sync_runs_started_idx on public.erp_sync_runs (started_at desc);

-- Only admins read the log. Only the sync (server key, outside the web app) writes it.
alter table public.erp_sync_runs enable row level security;
create policy erp_sync_runs_select on public.erp_sync_runs for select to authenticated using (app.is_admin());
grant select on public.erp_sync_runs to authenticated;

-- ---- The overview view gets the group columns ----------------------------------
-- o.* changed, so the view is dropped and created again (same columns + new ones last).
drop view public.organization_overview;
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
  lower(concat_ws(' ', o.name, o.registration_number, o.customer_number, o.bc_customer_no, o.city, o.postal_code, o.market,
    (select string_agg(c.full_name || ' ' || coalesce(c.email, ''), ' ')
       from public.contacts c where c.organization_id = o.id and c.deleted_at is null))) as search_text,
  vs.due_by_class_on,
  vs.planned_after_due,
  lower((select string_agg(concat_ws(' ', i.subject, i.summary), ' ')
           from public.interactions i where i.organization_id = o.id and i.deleted_at is null)) as timeline_text,
  -- Groups
  parent.name as parent_name,
  app.organization_group_root(o.id) as group_root_id,
  (select count(*) from public.organizations ch
    where ch.parent_organization_id = o.id and ch.deleted_at is null)::integer as child_count
from public.organizations o
join public.app_users u on u.id = o.account_manager_id
join public.organization_visit_status vs on vs.organization_id = o.id
left join public.organizations parent on parent.id = o.parent_organization_id and parent.deleted_at is null
left join lateral (
  select i.occurred_on, i.type
  from public.interactions i
  where i.organization_id = o.id and i.deleted_at is null and i.type <> 'note'
  order by i.occurred_on desc, i.created_at desc
  limit 1
) lc on true;

grant select on public.organization_overview to authenticated;
