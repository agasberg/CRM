-- Fase 15: competitors in the Excel import and in "Ret flere på én gang".

-- ---- Import: the rows may now carry competitors (see src/domain/import/competitors.ts) ----
create or replace function public.import_organization_rows(p_batch_id uuid, p_rows jsonb)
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
      key_info, sales_12m_amount, sales_24m_amount, sales_36m_amount, sales_12m_volume_m3, sales_currency, sales_as_of, sales_source,
      competitor_status, competitor_ids, main_competitor_id, own_production,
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
      (x ->> 'sales_12m_volume_m3')::numeric,
      coalesce(nullif(x ->> 'sales_currency', ''), 'DKK'),
      (x ->> 'sales_as_of')::date,
      case when coalesce(x ->> 'sales_12m_amount', x ->> 'sales_24m_amount', x ->> 'sales_36m_amount', x ->> 'sales_12m_volume_m3') is not null
           then 'import'::public.sales_figures_source end,
      nullif(x ->> 'competitor_status', ''),
      coalesce((select array_agg(c::uuid) from jsonb_array_elements_text(x -> 'competitor_ids') c), '{}'),
      nullif(x ->> 'main_competitor_id', '')::uuid,
      coalesce((x ->> 'own_production')::boolean, false),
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

-- ---- "Ret flere på én gang": change competitors on many customers -------------------
-- Runs as the user (security invoker), so row-level security and the change log
-- apply to every customer exactly as when editing one at a time.
--   p_action: 'add' | 'remove' | 'own' | 'unknown' | 'sole_supplier' | 'clear'
--   p_competitor: the competitor for 'add' and 'remove'
-- Returns the number of customers that were changed.
create function public.bulk_set_competitors(p_ids uuid[], p_action text, p_competitor uuid default null)
returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_count integer;
begin
  if not app.can_write() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_action in ('add', 'remove') and p_competitor is null then
    raise exception 'Choose a competitor' using errcode = '22023';
  end if;

  if p_action = 'add' then
    update public.organizations o
       set competitor_ids = o.competitor_ids || p_competitor, competitor_status = 'known'
     where o.id = any(p_ids) and o.deleted_at is null and not (o.competitor_ids @> array[p_competitor]);
  elsif p_action = 'remove' then
    -- When the last supplier goes, the answer goes back to "not filled in".
    update public.organizations o
       set competitor_ids = array_remove(o.competitor_ids, p_competitor),
           main_competitor_id = nullif(o.main_competitor_id, p_competitor),
           competitor_status = case when cardinality(array_remove(o.competitor_ids, p_competitor)) = 0 and not o.own_production
                                    then null else o.competitor_status end
     where o.id = any(p_ids) and o.deleted_at is null and o.competitor_ids @> array[p_competitor];
  elsif p_action = 'own' then
    update public.organizations o
       set own_production = true, competitor_status = 'known'
     where o.id = any(p_ids) and o.deleted_at is null and not o.own_production;
  elsif p_action in ('unknown', 'sole_supplier', 'clear') then
    update public.organizations o
       set competitor_status = nullif(p_action, 'clear'), competitor_ids = '{}', main_competitor_id = null, own_production = false
     where o.id = any(p_ids) and o.deleted_at is null
       and o.competitor_status is distinct from nullif(p_action, 'clear');
  else
    raise exception 'Unknown action %', p_action using errcode = '22023';
  end if;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke execute on function public.bulk_set_competitors(uuid[], text, uuid) from public, anon;
grant execute on function public.bulk_set_competitors(uuid[], text, uuid) to authenticated;
