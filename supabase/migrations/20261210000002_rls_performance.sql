-- =============================================================================
-- Performance: evaluate the role checks once per query instead of once per row.
--
-- Row-level security policies call app.can_read() / can_write() / is_admin() /
-- user_role(). Written as plain calls, Postgres runs them for every row (each one
-- looks up the user and their two-factor status), which made the customer list
-- take seconds. Wrapped in "(select ...)" Postgres runs them once per query.
-- The rules themselves do not change.
-- =============================================================================
do $$
declare
  p record;
  pattern constant text := '(?<!SELECT )app\.(can_read|can_write|is_admin|user_role)\(\)';
  new_qual text;
  new_check text;
  stmt text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname in ('public', 'storage')
      and (qual ~ 'app\.(can_read|can_write|is_admin|user_role)\(\)' or with_check ~ 'app\.(can_read|can_write|is_admin|user_role)\(\)')
  loop
    new_qual := regexp_replace(p.qual, pattern, '(SELECT app.\1())', 'g');
    new_check := regexp_replace(p.with_check, pattern, '(SELECT app.\1())', 'g');
    stmt := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if new_qual is not null then stmt := stmt || format(' using (%s)', new_qual); end if;
    if new_check is not null then stmt := stmt || format(' with check (%s)', new_check); end if;
    execute stmt;
  end loop;
end;
$$;
