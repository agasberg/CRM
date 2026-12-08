-- =============================================================================
-- Fase 12: language per user (Danish or English).
-- null = not chosen yet: the browser's language is used and saved at first login.
-- Users change their own language under "Min konto"; nothing else on their row.
-- =============================================================================
alter table public.app_users add column locale text check (locale in ('da', 'en'));
comment on column public.app_users.locale is 'UI language: da or en. Null until the user has logged in once.';

create function public.set_my_locale(p_locale text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_locale not in ('da', 'en') then
    raise exception 'Unsupported language %', p_locale using errcode = '22023';
  end if;
  update public.app_users set locale = p_locale where id = auth.uid();
end;
$$;
revoke all on function public.set_my_locale(text) from public, anon;
grant execute on function public.set_my_locale(text) to authenticated;
