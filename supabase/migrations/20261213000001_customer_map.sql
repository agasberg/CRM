-- =============================================================================
-- Fase 13: customers on a map.
-- Each customer's address is turned into a point (latitude/longitude) once and
-- stored here. The point is kept apart from the customer row, so finding it
-- does not show up as a change in the change log or in "last updated".
--
-- address_key is the address the point was found for. When the address on the
-- customer changes, the key no longer matches and the customer is "pending"
-- again until the app or the nightly job (npm run geocode) finds the new point.
-- =============================================================================

create function app.address_key(p_street text, p_postal_code text, p_city text, p_country text) returns text
language sql immutable set search_path = '' as $$
  select lower(concat_ws('|',
    regexp_replace(btrim(coalesce(p_street, '')), '\s+', ' ', 'g'),
    regexp_replace(btrim(coalesce(p_postal_code, '')), '\s+', '', 'g'),
    regexp_replace(btrim(coalesce(p_city, '')), '\s+', ' ', 'g'),
    btrim(coalesce(p_country, ''))))
$$;
comment on function app.address_key(text, text, text, text) is
  'Normalised address used to tell whether a stored map point still fits the customer''s address.';

create table public.organization_locations (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  address_key     text not null check (char_length(address_key) <= 500),
  -- found: placed on the map. not_found: the address could not be found.
  status          text not null check (status in ('found', 'not_found')),
  -- address: the street address was found. area: only postcode/city was found (approximate).
  precision       text check (precision in ('address', 'area')),
  latitude        double precision check (latitude between -90 and 90),
  longitude       double precision check (longitude between -180 and 180),
  located_at      timestamptz not null default now(),
  check ((status = 'found') = (latitude is not null and longitude is not null and precision is not null))
);
comment on table public.organization_locations is
  'Map point for each customer, found from the address (geocoding). One row per customer; replaced when the address changes.';

alter table public.organization_locations enable row level security;

create policy organization_locations_select on public.organization_locations for select to authenticated
  using (app.can_read());
create policy organization_locations_insert on public.organization_locations for insert to authenticated
  with check (app.can_write());
create policy organization_locations_update on public.organization_locations for update to authenticated
  using (app.can_write()) with check (app.can_write());
grant select, insert, update on public.organization_locations to authenticated;

-- Customers with their map point. location_state:
--   found       on the map
--   not_found   the address could not be found
--   pending     not looked up yet, or the address changed since
--   no_address  no street, postcode or city to look up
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
grant execute on function app.address_key(text, text, text, text) to authenticated, service_role;
