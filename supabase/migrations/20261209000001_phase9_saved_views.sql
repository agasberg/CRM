-- =============================================================================
-- Fase 9: saved filters ("Gemte visninger") for the customer list.
--
-- A view is a name plus the list's query string (search, filters, sort).
-- Private to its owner unless "shared", then everyone can use it.
-- Only the owner (or an admin, for shared views) can change or delete it.
-- =============================================================================

create table public.saved_views (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references public.app_users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  query       text not null default '' check (char_length(query) <= 1000),
  shared      boolean not null default false,
  created_at  timestamptz not null default now()
);
comment on table public.saved_views is 'Saved searches/filters for the customer list. Private unless shared.';
create unique index saved_views_owner_name_key on public.saved_views (owner_id, lower(btrim(name)));

alter table public.saved_views enable row level security;
create policy saved_views_select on public.saved_views for select to authenticated
  using (app.can_read() and (owner_id = auth.uid() or shared));
create policy saved_views_insert on public.saved_views for insert to authenticated
  with check (app.can_read() and owner_id = auth.uid());
create policy saved_views_update on public.saved_views for update to authenticated
  using (owner_id = auth.uid() or (shared and app.is_admin()))
  with check (owner_id = auth.uid() or (shared and app.is_admin()));
create policy saved_views_delete on public.saved_views for delete to authenticated
  using (owner_id = auth.uid() or (shared and app.is_admin()));
grant select, insert, update, delete on public.saved_views to authenticated;
