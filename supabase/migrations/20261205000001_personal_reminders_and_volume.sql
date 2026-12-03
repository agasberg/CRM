-- =============================================================================
-- 0012 Personal reminders from the front page, and m³ bought by the customer.
--  * A reminder no longer has to belong to a customer. A reminder without a
--    customer is private: only the person who made it can see it.
--  * New reminder type "reminder" (Påmindelse), next to call/e-mail/quote/other.
--  * organizations.sales_12m_volume_m3: m³ the customer bought from us, rolling
--    12 months (like the sales amounts: typed in or imported now, ERP later).
-- =============================================================================

alter type public.task_type add value if not exists 'reminder';

-- ---- Reminders without a customer -------------------------------------------
alter table public.tasks alter column organization_id drop not null;
comment on table public.tasks is
  'Reminders (call, e-mail, quote ...). With a customer: visible to all users. Without a customer: private to the owner.';

drop policy tasks_select on public.tasks;
drop policy tasks_insert on public.tasks;
drop policy tasks_update on public.tasks;

create policy tasks_select on public.tasks for select to authenticated
  using (app.can_read() and (deleted_at is null or app.is_admin())
         and (organization_id is not null or owner_id = auth.uid()));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (app.can_write() and (organization_id is not null or owner_id = auth.uid()));
create policy tasks_update on public.tasks for update to authenticated
  using (app.can_write() and (deleted_at is null or app.is_admin())
         and (organization_id is not null or owner_id = auth.uid()))
  with check (app.can_write() and (organization_id is not null or owner_id = auth.uid()));

-- ---- m³ bought, rolling 12 months -------------------------------------------
alter table public.organizations
  add column sales_12m_volume_m3 numeric(14, 2) check (sales_12m_volume_m3 is null or sales_12m_volume_m3 >= 0);
comment on column public.organizations.sales_12m_volume_m3 is
  'm³ the customer bought from us, rolling 12 months, as of sales_as_of.';

-- The overview selects o.*, so it is recreated to include the new column.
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

grant select on public.organization_overview to authenticated;

-- Import can fill the new column too.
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
