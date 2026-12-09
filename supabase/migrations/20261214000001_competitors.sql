-- =============================================================================
-- Fase 14: competitors (konkurrenter) on the customer.
-- Admins keep the list of competitors under Indstillinger. On each customer the
-- sales people record who else supplies the customer:
--   competitor_status  null           not filled in yet (nobody has asked)
--                      'unknown'      we asked, but do not know ("Ved ikke / ikke kendt")
--                      'sole_supplier' nobody else: we supply everything
--                      'known'        the suppliers are known: competitor_ids and/or own_production
--   competitor_ids     the competitors that supply the customer
--   main_competitor_id the main supplier among them (optional)
--   own_production     the customer also makes it themselves
-- The columns live on the customer row, so every change is in the change log and
-- in the history export, like any other customer field.
-- =============================================================================

create table public.competitors (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 100),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index competitors_name_key on public.competitors (lower(btrim(name)));
comment on table public.competitors is 'Competitors that can be chosen on a customer. Kept by admins under Indstillinger. Deactivate instead of deleting once used.';

create trigger competitors_touch before update on public.competitors
  for each row execute function app.touch_updated_at();
create trigger competitors_log_change after insert or update or delete on public.competitors
  for each row execute function app.log_change();

alter table public.competitors enable row level security;
create policy competitors_select on public.competitors for select to authenticated using (app.can_read());
create policy competitors_insert on public.competitors for insert to authenticated with check (app.is_admin());
create policy competitors_update on public.competitors for update to authenticated using (app.is_admin()) with check (app.is_admin());
create policy competitors_delete on public.competitors for delete to authenticated using (app.is_admin());
grant select, insert, update, delete on public.competitors to authenticated;

-- Placeholders: rename them to the real competitors under Indstillinger → Konkurrenter.
insert into public.competitors (name) values
  ('Konkurrent 1'), ('Konkurrent 2'), ('Konkurrent 3'), ('Konkurrent 4'), ('Konkurrent 5');

alter table public.organizations
  add column competitor_status  text check (competitor_status in ('unknown', 'sole_supplier', 'known')),
  add column competitor_ids     uuid[] not null default '{}',
  add column main_competitor_id uuid,
  add column own_production     boolean not null default false,
  add constraint organizations_competitors_consistent check (
    -- "known" needs at least one supplier; the other answers have none
    (competitor_status = 'known') = (cardinality(competitor_ids) > 0 or own_production)
    and (main_competitor_id is null or main_competitor_id = any (competitor_ids))
  );
comment on column public.organizations.competitor_status is
  'null = not filled in, unknown = asked but not known, sole_supplier = we supply everything, known = see competitor_ids/own_production.';
comment on column public.organizations.competitor_ids is 'Competitors (public.competitors) that supply the customer.';
comment on column public.organizations.main_competitor_id is 'The main supplier among competitor_ids (optional).';
comment on column public.organizations.own_production is 'The customer also produces it themselves.';
comment on column public.organizations.current_suppliers is 'Free-text note about suppliers ("Bemærkning om leverandører"); the competitors themselves are in competitor_ids.';

create index organizations_competitor_ids on public.organizations using gin (competitor_ids);

-- Every competitor on a customer must exist (an array cannot have a foreign key).
create function app.check_competitor_ids() returns trigger
language plpgsql set search_path = '' as $$
begin
  if cardinality(new.competitor_ids) > 0 and exists (
    select 1 from unnest(new.competitor_ids) as x(id)
    where not exists (select 1 from public.competitors c where c.id = x.id)
  ) then
    raise exception 'Unknown competitor' using errcode = '23503';
  end if;
  if cardinality(new.competitor_ids) <> cardinality(array(select distinct unnest(new.competitor_ids))) then
    -- Keep the first occurrence of each, in the order they were chosen
    new.competitor_ids := array(
      select x.id from unnest(new.competitor_ids) with ordinality as x(id, n)
      group by x.id order by min(x.n));
  end if;
  return new;
end;
$$;
create trigger organizations_check_competitors before insert or update of competitor_ids on public.organizations
  for each row execute function app.check_competitor_ids();

-- A competitor that is used on a customer cannot be deleted; deactivate it instead.
create function app.protect_used_competitor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.organizations o where o.competitor_ids @> array[old.id]) then
    raise exception 'Competitor % is used on customers; deactivate it instead', old.name using errcode = '23503';
  end if;
  return old;
end;
$$;
create trigger competitors_protect_used before delete on public.competitors
  for each row execute function app.protect_used_competitor();

-- How many customers (not deleted) use each competitor, for Indstillinger.
create view public.competitor_usage with (security_invoker = true) as
select c.id, c.name, c.is_active,
  (select count(*) from public.organizations o where o.competitor_ids @> array[c.id] and o.deleted_at is null)::integer as customer_count
from public.competitors c;
grant select on public.competitor_usage to authenticated;

-- ---- The views read o.*, so they are created again to include the new columns ----
drop view public.organization_map;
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

create view public.organization_map with (security_invoker = true) as
select
  o.*,
  case
    when coalesce(btrim(o.street), '') = '' and coalesce(btrim(o.postal_code), '') = '' and coalesce(btrim(o.city), '') = ''
      then 'no_address'
    when l.organization_id is null or l.address_key <> app.address_key(o.street, o.postal_code, o.city, o.country)
      then 'pending'
    else l.status
  end as location_state,
  app.address_key(o.street, o.postal_code, o.city, o.country) as address_key,
  case when l.address_key = app.address_key(o.street, o.postal_code, o.city, o.country) then l.latitude end as latitude,
  case when l.address_key = app.address_key(o.street, o.postal_code, o.city, o.country) then l.longitude end as longitude,
  case when l.address_key = app.address_key(o.street, o.postal_code, o.city, o.country) then l.precision end as location_precision
from public.organization_overview o
left join public.organization_locations l on l.organization_id = o.id
where o.deleted_at is null;

grant select on public.organization_map to authenticated;
