-- =============================================================================
-- 0007 Phase 2: new customer fields and Excel/CSV import.
--
--  * CVR becomes "registration number": 8 digits only for Danish customers,
--    unique per country.
--  * Potential and customer turnover get a currency. New: potential in m3,
--    wood species, our rolling 12/24/36-month sales.
--  * Import: batches, duplicate check and rollback.
-- =============================================================================

-- Supported currencies in one place.
create domain public.currency_code as text
  check (value in ('DKK', 'SEK', 'NOK', 'EUR', 'GBP'));

create type public.wood_species as enum ('pine', 'spruce');
create type public.sales_figures_source as enum ('manual', 'import', 'erp');

-- The overview view selects o.*, so it must be rebuilt after column changes.
drop view public.organization_overview;

-- ---- Registration number (was: cvr) ----------------------------------------
alter table public.organizations rename column cvr to registration_number;
alter table public.organizations drop constraint organizations_cvr_check;
drop index public.organizations_cvr_unique;

-- Stored normalised: digits and capital letters only (the app strips spaces,
-- dots, dashes and a leading country prefix such as "DK" or "BE").
alter table public.organizations add constraint organizations_registration_number_check check (
  registration_number is null
  or (registration_number ~ '^[0-9A-Z]{1,30}$'
      and (country <> 'DK' or registration_number ~ '^[0-9]{8}$'))
);
create unique index organizations_registration_unique on public.organizations (country, registration_number)
  where deleted_at is null and registration_number is not null;
comment on column public.organizations.registration_number is
  'Company registration number (CVR in Denmark, KvK in NL, KBO/BCE in BE ...). Normalised; unique per country.';

-- ---- Potential, turnover, m3, wood species ---------------------------------
alter table public.organizations rename column annual_potential_dkk to annual_potential_amount;
alter table public.organizations
  add column annual_potential_currency public.currency_code not null default 'DKK',
  add column annual_potential_m3 numeric(14, 2) check (annual_potential_m3 >= 0),
  add column customer_turnover_amount numeric(16, 2) check (customer_turnover_amount >= 0),
  add column customer_turnover_currency public.currency_code not null default 'DKK',
  add column wood_species public.wood_species[] not null default '{}';

comment on column public.organizations.customer_turnover_amount is 'The customer''s own annual turnover.';

-- ---- Our rolling sales to the customer (later filled from the ERP system) ---
alter table public.organizations
  add column sales_12m_amount numeric(16, 2),
  add column sales_24m_amount numeric(16, 2),
  add column sales_36m_amount numeric(16, 2),
  add column sales_currency public.currency_code not null default 'DKK',
  add column sales_as_of date,
  add column sales_source public.sales_figures_source;

comment on column public.organizations.sales_12m_amount is 'Our sales to the customer, rolling 12 months, as of sales_as_of.';

-- ---- Company name normalisation (duplicate check) --------------------------
-- "Jensen Vinduer A/S" and "jensen vinduer as" → "jensen vinduer".
create function app.normalize_company_name(p text) returns text
language sql immutable set search_path = '' as $$
  -- The legal-form pattern runs twice, because adjacent forms ("co s a") share a space.
  with t(v) as (select ' ' || regexp_replace(lower(coalesce(p, '')), '[^[:alnum:]æøåäöüéè ]+', ' ', 'g') || ' '),
  f(re) as (select '( )(a s|as|aps|a p s|ab|a b|asa|oy|gmbh|bv|b v|nv|n v|sa|s a|sarl|s a r l|srl|s r l|ltd|limited|i s|is|k s|ks|p s|ps|ivs|holding|co|kg)(?= )')
  select btrim(regexp_replace(regexp_replace(regexp_replace(t.v, f.re, ' ', 'g'), f.re, ' ', 'g'), ' +', ' ', 'g'))
  from t, f
$$;

create index organizations_normalized_name on public.organizations (app.normalize_company_name(name))
  where deleted_at is null;
create index organizations_normalized_name_trgm on public.organizations
  using gin (app.normalize_company_name(name) extensions.gin_trgm_ops) where deleted_at is null;

-- ---- Rebuild the overview view ----------------------------------------------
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
  case vs.visit_state
    when 'never_visited' then 0 when 'overdue' then 1 when 'due_soon' then 2 when 'ok' then 3 else 4
  end as visit_priority,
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
join public.organization_visit_status vs on vs.organization_id = o.id;

grant select on public.organization_overview to authenticated;

-- =============================================================================
-- Import
-- =============================================================================

alter table public.import_batches
  add column sheet_names text[] not null default '{}',
  add column options jsonb not null default '{}'::jsonb;

-- Duplicate candidates for rows about to be imported.
-- p_rows: [{"i": 0, "name": "...", "country": "NL", "registration_number": "12345678"}, ...]
-- match: 'registration' (same country + number), 'name' (same normalised name), 'similar' (similar name).
create function public.find_duplicate_candidates(p_rows jsonb)
returns table (row_index integer, organization_id uuid, organization_name text, match text, score real)
language sql stable security invoker set search_path = '' as $$
  with r as (
    select (x ->> 'i')::integer as i, x ->> 'name' as name, x ->> 'country' as country,
           nullif(x ->> 'registration_number', '') as reg, app.normalize_company_name(x ->> 'name') as norm
    from jsonb_array_elements(p_rows) x
  ),
  hits as (
    select r.i, o.id, o.name, 'registration'::text as match, 1::real as score, 1 as rank
      from r join public.organizations o
        on o.deleted_at is null and r.reg is not null and o.registration_number = r.reg and o.country = r.country
    union all
    select r.i, o.id, o.name, 'name', 1::real, 2
      from r join public.organizations o
        on o.deleted_at is null and r.norm <> '' and app.normalize_company_name(o.name) = r.norm
    union all
    select r.i, o.id, o.name, 'similar', extensions.similarity(app.normalize_company_name(o.name), r.norm), 3
      from r join public.organizations o
        on o.deleted_at is null and r.norm <> ''
       and app.normalize_company_name(o.name) <> r.norm
       and extensions.similarity(app.normalize_company_name(o.name), r.norm) >= 0.7
  )
  select distinct on (i, id) i, id, name, match, score
  from hits
  order by i, id, rank
$$;

grant execute on function public.find_duplicate_candidates(jsonb) to authenticated;

create function public.create_import_batch(p_file_name text, p_sheet_names text[], p_options jsonb)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if not app.can_write() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.import_batches (file_name, sheet_names, options)
  values (left(p_file_name, 255), coalesce(p_sheet_names, '{}'), coalesce(p_options, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;

-- Inserts already-validated rows (the app validates and normalises every row first;
-- CHECK constraints guard the data again). One call = one transaction.
-- Each row: organization fields + optional "last_contact_on", "last_contact_type", "comment".
create function public.import_organization_rows(p_batch_id uuid, p_rows jsonb)
returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  x jsonb;
  v_org uuid;
  v_count integer := 0;
begin
  if not app.can_write() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.import_batches where id = p_batch_id and status = 'completed' and rolled_back_at is null) then
    raise exception 'Unknown import batch';
  end if;

  for x in select * from jsonb_array_elements(p_rows) loop
    insert into public.organizations (
      name, status, customer_class, account_manager_id, registration_number, customer_number, website,
      street, postal_code, city, country, market, main_phone, general_email, industry, lead_source,
      employee_count, annual_potential_amount, annual_potential_currency, annual_potential_m3,
      customer_turnover_amount, customer_turnover_currency, wood_species, current_suppliers, customer_since,
      key_info, sales_12m_amount, sales_24m_amount, sales_36m_amount, sales_currency, sales_as_of, sales_source,
      import_batch_id
    ) values (
      x ->> 'name',
      (x ->> 'status')::public.organization_status,
      (x ->> 'customer_class')::public.customer_class,
      (x ->> 'account_manager_id')::uuid,
      nullif(x ->> 'registration_number', ''),
      nullif(x ->> 'customer_number', ''),
      nullif(x ->> 'website', ''),
      nullif(x ->> 'street', ''),
      nullif(x ->> 'postal_code', ''),
      nullif(x ->> 'city', ''),
      coalesce(nullif(x ->> 'country', ''), 'DK'),
      nullif(x ->> 'market', ''),
      nullif(x ->> 'main_phone', ''),
      nullif(x ->> 'general_email', ''),
      nullif(x ->> 'industry', '')::public.industry,
      nullif(x ->> 'lead_source', '')::public.lead_source,
      (x ->> 'employee_count')::integer,
      (x ->> 'annual_potential_amount')::numeric,
      coalesce(nullif(x ->> 'annual_potential_currency', ''), 'DKK'),
      (x ->> 'annual_potential_m3')::numeric,
      (x ->> 'customer_turnover_amount')::numeric,
      coalesce(nullif(x ->> 'customer_turnover_currency', ''), 'DKK'),
      coalesce((select array_agg(w::public.wood_species) from jsonb_array_elements_text(x -> 'wood_species') w), '{}'),
      nullif(x ->> 'current_suppliers', ''),
      (x ->> 'customer_since')::date,
      nullif(x ->> 'key_info', ''),
      (x ->> 'sales_12m_amount')::numeric,
      (x ->> 'sales_24m_amount')::numeric,
      (x ->> 'sales_36m_amount')::numeric,
      coalesce(nullif(x ->> 'sales_currency', ''), 'DKK'),
      (x ->> 'sales_as_of')::date,
      case when coalesce(x ->> 'sales_12m_amount', x ->> 'sales_24m_amount', x ->> 'sales_36m_amount') is not null
           then 'import'::public.sales_figures_source end,
      p_batch_id
    ) returning id into v_org;

    if nullif(x ->> 'last_contact_on', '') is not null then
      insert into public.interactions (organization_id, type, occurred_on, subject, source, import_batch_id)
      values (v_org, coalesce(nullif(x ->> 'last_contact_type', ''), 'physical_visit')::public.interaction_type,
              (x ->> 'last_contact_on')::date, 'Importeret fra Excel', 'data_import', p_batch_id);
    end if;

    if nullif(btrim(x ->> 'comment'), '') is not null then
      insert into public.interactions (organization_id, type, occurred_on, subject, summary, source, import_batch_id)
      values (v_org, 'note', app.today(), 'Importeret kommentar', x ->> 'comment', 'data_import', p_batch_id);
    end if;

    v_count := v_count + 1;
  end loop;

  update public.import_batches
     set row_count = row_count + jsonb_array_length(p_rows),
         created_count = created_count + v_count
   where id = p_batch_id;
  return v_count;
end;
$$;

create function public.finish_import_batch(p_batch_id uuid, p_skipped integer, p_error_report jsonb)
returns void
language sql security invoker set search_path = '' as $$
  update public.import_batches
     set skipped_count = coalesce(p_skipped, 0),
         row_count = row_count + coalesce(p_skipped, 0),
         error_report = coalesce(p_error_report, '[]'::jsonb)
   where id = p_batch_id
$$;

grant execute on function public.create_import_batch(text, text[], jsonb),
                          public.import_organization_rows(uuid, jsonb),
                          public.finish_import_batch(uuid, integer, jsonb)
  to authenticated;

-- Rolls back an import: soft-deletes the customers and interactions it created.
-- Customers that were changed after the import (edited, or given contacts,
-- interactions, visits, sales cases or documents) are listed, and only removed
-- when p_force is true. Allowed for admins and the person who ran the import.
create function public.rollback_import(p_batch_id uuid, p_force boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_batch public.import_batches;
  v_changed jsonb;
  v_orgs integer;
begin
  select * into v_batch from public.import_batches where id = p_batch_id;
  if v_batch.id is null then
    raise exception 'Unknown import batch';
  end if;
  if not (app.is_admin() or (app.can_write() and v_batch.created_by = auth.uid())) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v_batch.rolled_back_at is not null then
    raise exception 'Import already rolled back';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name) order by o.name), '[]'::jsonb)
    into v_changed
  from public.organizations o
  where o.import_batch_id = p_batch_id and o.deleted_at is null
    and (o.updated_at > o.created_at + interval '2 seconds'
         or exists (select 1 from public.interactions i where i.organization_id = o.id and i.deleted_at is null
                     and i.import_batch_id is distinct from p_batch_id)
         or exists (select 1 from public.contacts c where c.organization_id = o.id and c.deleted_at is null)
         or exists (select 1 from public.planned_visits p where p.organization_id = o.id and p.deleted_at is null)
         or exists (select 1 from public.sales_cases s where s.organization_id = o.id and s.deleted_at is null)
         or exists (select 1 from public.documents d where d.organization_id = o.id and d.deleted_at is null));

  if jsonb_array_length(v_changed) > 0 and not p_force then
    return jsonb_build_object('rolled_back', false, 'changed', v_changed);
  end if;

  perform set_config('app.soft_delete', 'on', true);
  update public.interactions set deleted_at = now(), deleted_by = auth.uid()
   where import_batch_id = p_batch_id and deleted_at is null;
  update public.organizations set deleted_at = now(), deleted_by = auth.uid()
   where import_batch_id = p_batch_id and deleted_at is null;
  get diagnostics v_orgs = row_count;
  perform set_config('app.soft_delete', 'off', true);

  update public.import_batches
     set status = 'rolled_back', rolled_back_at = now(), rolled_back_by = auth.uid()
   where id = p_batch_id;

  insert into public.audit_log (user_id, action, table_name, record_id, changes)
  values (auth.uid(), 'import_rollback', 'import_batches', p_batch_id,
          jsonb_build_object('organizations_removed', v_orgs, 'forced', p_force));

  return jsonb_build_object('rolled_back', true, 'organizations_removed', v_orgs, 'changed', v_changed);
end;
$$;

revoke all on function public.rollback_import(uuid, boolean) from public, anon;
grant execute on function public.rollback_import(uuid, boolean) to authenticated;
