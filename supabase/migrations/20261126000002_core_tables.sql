-- =============================================================================
-- 0002 Core business tables.
-- Every table: id, created_at/by, updated_at/by, deleted_at/by (soft delete).
-- =============================================================================

-- Import batches come first because organizations/contacts reference them.
create table public.import_batches (
  id             uuid primary key default gen_random_uuid(),
  file_name      text not null,
  status         public.import_status not null default 'completed',
  row_count      integer not null default 0,
  created_count  integer not null default 0,
  skipped_count  integer not null default 0,
  error_report   jsonb not null default '[]'::jsonb,
  rolled_back_at timestamptz,
  rolled_back_by uuid references public.app_users (id),
  created_at     timestamptz not null default now(),
  created_by     uuid references public.app_users (id),
  updated_at     timestamptz not null default now(),
  updated_by     uuid references public.app_users (id),
  deleted_at     timestamptz,
  deleted_by     uuid references public.app_users (id)
);

-- -----------------------------------------------------------------------------
-- Organizations (customer card)
-- -----------------------------------------------------------------------------
create table public.organizations (
  id                    uuid primary key default gen_random_uuid(),
  -- required
  name                  text not null check (char_length(btrim(name)) between 1 and 200),
  status                public.organization_status not null default 'prospect',
  customer_class        public.customer_class not null default 'C',
  account_manager_id    uuid not null references public.app_users (id),
  -- identification
  cvr                   text check (cvr ~ '^[0-9]{8}$'),
  customer_number       text check (char_length(customer_number) <= 50),
  website               text check (char_length(website) <= 300),
  -- address and market
  street                text check (char_length(street) <= 200),
  postal_code           text check (char_length(postal_code) <= 20),
  city                  text check (char_length(city) <= 100),
  country               text not null default 'DK' check (country ~ '^[A-Z]{2}$'),
  market                text check (char_length(market) <= 100),
  -- contact
  main_phone            text check (char_length(main_phone) <= 50),
  general_email         text check (char_length(general_email) <= 254),
  -- segmentation
  industry              public.industry,
  lead_source           public.lead_source,
  employee_count        integer check (employee_count >= 0),
  -- sales knowledge
  annual_potential_dkk  numeric(14, 2) check (annual_potential_dkk >= 0),
  current_suppliers     text check (char_length(current_suppliers) <= 2000),
  customer_since        date,
  -- highlighted "Vigtig info og aftaler"
  key_info              text check (char_length(key_info) <= 10000),
  -- technical
  import_batch_id       uuid references public.import_batches (id),
  created_at            timestamptz not null default now(),
  created_by            uuid references public.app_users (id),
  updated_at            timestamptz not null default now(),
  updated_by            uuid references public.app_users (id),
  deleted_at            timestamptz,
  deleted_by            uuid references public.app_users (id)
);
comment on column public.organizations.key_info is 'Highlighted "Vigtig info og aftaler" shown at the top of the customer card.';

create unique index organizations_cvr_unique on public.organizations (cvr)
  where deleted_at is null and cvr is not null;
create index organizations_name_trgm on public.organizations using gin (lower(name) extensions.gin_trgm_ops);
create index organizations_account_manager on public.organizations (account_manager_id);
create index organizations_import_batch on public.organizations (import_batch_id) where import_batch_id is not null;

-- -----------------------------------------------------------------------------
-- Contacts
-- -----------------------------------------------------------------------------
create table public.contacts (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id),
  full_name        text not null check (char_length(btrim(full_name)) between 1 and 200),
  title            text check (char_length(title) <= 200),
  department       text check (char_length(department) <= 200),
  email            text check (char_length(email) <= 254),
  phone            text check (char_length(phone) <= 50),
  mobile           text check (char_length(mobile) <= 50),
  buying_role      public.buying_role,
  is_primary       boolean not null default false,
  has_left         boolean not null default false,
  notes            text check (char_length(notes) <= 10000),
  anonymized_at    timestamptz,
  import_batch_id  uuid references public.import_batches (id),
  created_at       timestamptz not null default now(),
  created_by       uuid references public.app_users (id),
  updated_at       timestamptz not null default now(),
  updated_by       uuid references public.app_users (id),
  deleted_at       timestamptz,
  deleted_by       uuid references public.app_users (id)
);
create index contacts_organization on public.contacts (organization_id);
-- At most one primary contact per organization.
create unique index contacts_one_primary on public.contacts (organization_id)
  where is_primary and deleted_at is null;

-- Setting a new primary contact clears the flag on the others.
create function app.ensure_single_primary_contact() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.is_primary and new.deleted_at is null then
    update public.contacts
       set is_primary = false
     where organization_id = new.organization_id
       and id <> new.id
       and is_primary;
  end if;
  return new;
end;
$$;

create trigger contacts_single_primary before insert or update of is_primary on public.contacts
  for each row execute function app.ensure_single_primary_contact();

-- -----------------------------------------------------------------------------
-- Interactions (timeline). Only type = 'physical_visit' affects visit frequency.
-- -----------------------------------------------------------------------------
create table public.interactions (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id),
  type             public.interaction_type not null,
  occurred_on      date not null default app.today(),
  subject          text check (char_length(subject) <= 300),
  summary          text check (char_length(summary) <= 50000),
  source           public.interaction_source not null default 'manual',
  owner_id         uuid not null default auth.uid() references public.app_users (id),
  import_batch_id  uuid references public.import_batches (id),
  created_at       timestamptz not null default now(),
  created_by       uuid references public.app_users (id),
  updated_at       timestamptz not null default now(),
  updated_by       uuid references public.app_users (id),
  deleted_at       timestamptz,
  deleted_by       uuid references public.app_users (id)
);
create index interactions_org_date on public.interactions (organization_id, occurred_on desc);
create index interactions_physical on public.interactions (organization_id, occurred_on desc)
  where type = 'physical_visit' and deleted_at is null;

create table public.interaction_contacts (
  interaction_id  uuid not null references public.interactions (id) on delete cascade,
  contact_id      uuid not null references public.contacts (id) on delete cascade,
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid() references public.app_users (id),
  primary key (interaction_id, contact_id)
);
create index interaction_contacts_contact on public.interaction_contacts (contact_id);

-- Extra data for interactions created from an uploaded .msg/.eml file.
create table public.interaction_emails (
  interaction_id  uuid primary key references public.interactions (id) on delete cascade,
  from_address    text,
  to_addresses    text,
  cc_addresses    text,
  sent_at         timestamptz,
  body_text       text check (char_length(body_text) <= 500000),
  parse_ok        boolean not null default true,
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid() references public.app_users (id)
);

-- -----------------------------------------------------------------------------
-- Planned visits
-- -----------------------------------------------------------------------------
create table public.planned_visits (
  id                          uuid primary key default gen_random_uuid(),
  organization_id             uuid not null references public.organizations (id),
  planned_on                  date not null,
  responsible_id              uuid not null default auth.uid() references public.app_users (id),
  status                      public.planned_visit_status not null default 'planned',
  completed_by_interaction_id uuid references public.interactions (id),
  note                        text check (char_length(note) <= 2000),
  created_at                  timestamptz not null default now(),
  created_by                  uuid references public.app_users (id),
  updated_at                  timestamptz not null default now(),
  updated_by                  uuid references public.app_users (id),
  deleted_at                  timestamptz,
  deleted_by                  uuid references public.app_users (id)
);
create index planned_visits_open on public.planned_visits (organization_id, planned_on)
  where status = 'planned' and deleted_at is null;

-- -----------------------------------------------------------------------------
-- Sales cases (pipeline). Business rules are enforced with CHECK constraints.
-- -----------------------------------------------------------------------------
create table public.sales_cases (
  id                   uuid primary key default gen_random_uuid(),
  title                text not null check (char_length(btrim(title)) between 1 and 200),
  organization_id      uuid not null references public.organizations (id),
  contact_id           uuid references public.contacts (id),
  stage                public.sales_stage not null default 'lead',
  outcome              public.sales_outcome,
  outcome_reason       text check (char_length(outcome_reason) <= 2000),
  amount               numeric(14, 2) check (amount >= 0),
  currency             text not null default 'DKK' check (currency in ('DKK', 'SEK', 'NOK', 'EUR', 'GBP')),
  quote_date           date,
  expected_close_date  date,
  closed_on            date,
  final_amount         numeric(14, 2) check (final_amount >= 0),
  owner_id             uuid not null default auth.uid() references public.app_users (id),
  notes                text check (char_length(notes) <= 10000),
  created_at           timestamptz not null default now(),
  created_by           uuid references public.app_users (id),
  updated_at           timestamptz not null default now(),
  updated_by           uuid references public.app_users (id),
  deleted_at           timestamptz,
  deleted_by           uuid references public.app_users (id),

  -- An opportunity has a real quote: amount, quote date and expected close date.
  constraint sales_opportunity_requires_quote check (
    stage <> 'opportunity'
    or (amount is not null and quote_date is not null and expected_close_date is not null)
  ),
  -- Outcome and close date exist exactly when the case is closed.
  constraint sales_closed_requires_outcome check (
    (stage = 'closed') = (outcome is not null)
    and (stage <> 'closed' or closed_on is not null)
  ),
  -- Lost and cancelled require a reason.
  constraint sales_reason_required check (
    outcome is null or outcome = 'won' or char_length(btrim(coalesce(outcome_reason, ''))) > 0
  ),
  -- Won requires the final amount.
  constraint sales_won_requires_final_amount check (
    outcome is distinct from 'won' or final_amount is not null
  )
);
create index sales_cases_org on public.sales_cases (organization_id);
create index sales_cases_stage on public.sales_cases (stage) where deleted_at is null;

-- -----------------------------------------------------------------------------
-- Documents (all stored files: customer documents and interaction attachments)
-- -----------------------------------------------------------------------------
create table public.documents (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id),
  interaction_id   uuid references public.interactions (id),
  category         public.document_category not null default 'other',
  file_name        text not null check (char_length(file_name) between 1 and 255),
  storage_path     text not null unique,
  mime_type        text not null,
  size_bytes       bigint not null check (size_bytes > 0),
  sha256           text check (sha256 ~ '^[0-9a-f]{64}$'),
  upload_status    public.upload_status not null default 'pending',
  created_at       timestamptz not null default now(),
  created_by       uuid references public.app_users (id),
  updated_at       timestamptz not null default now(),
  updated_by       uuid references public.app_users (id),
  deleted_at       timestamptz,
  deleted_by       uuid references public.app_users (id)
);
create index documents_org on public.documents (organization_id);
create index documents_interaction on public.documents (interaction_id) where interaction_id is not null;

-- -----------------------------------------------------------------------------
-- Attach the audit-fields trigger to every table that has the full set.
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['import_batches', 'organizations', 'contacts', 'interactions',
                           'planned_visits', 'sales_cases', 'documents']
  loop
    execute format(
      'create trigger %I_audit_fields before insert or update on public.%I
         for each row execute function app.set_audit_fields()', t, t);
  end loop;
end $$;
