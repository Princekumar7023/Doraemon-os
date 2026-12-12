-- Guard: every table in the public schema must be locked down.
-- This test must keep passing after every future migration (V1 and V2).
begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

-- Not vacuous: the V1 schema is present.
select cmp_ok(
  (select count(*)::int from pg_tables where schemaname = 'public'),
  '>=', 13,
  'public schema contains the V1 tables'
);

-- RLS on, and at least one policy (a table with RLS but no policy is unreachable by mistake).
select is_empty(
  $$
  select c.relname
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and (
      not c.relrowsecurity
      or not exists (
        select 1 from pg_policies p
        where p.schemaname = 'public' and p.tablename = c.relname
      )
    )
  $$,
  'every public table has RLS enabled and at least one policy'
);

-- The anon role (anon key without a session) gets nothing from any public table.
select is_empty(
  $$
  select c.relname
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p', 'v', 'm')
    and has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
  $$,
  'anon has no privileges on any public table'
);

-- A policy is useless without the table privilege: the request fails with 42501 before RLS is
-- looked at. The hosted project grants nothing by itself, so each migration has to.
select is_empty(
  $$
  select p.tablename, p.cmd
  from pg_policies p
  join pg_class c on c.relname = p.tablename and c.relnamespace = 'public'::regnamespace
  where p.schemaname = 'public'
    and 'authenticated' = any (p.roles)
    and not case p.cmd
      when 'SELECT' then has_table_privilege('authenticated', c.oid, 'SELECT')
      when 'INSERT' then has_table_privilege('authenticated', c.oid, 'INSERT')
      -- user_settings grants UPDATE on some columns only.
      when 'UPDATE' then has_any_column_privilege('authenticated', c.oid, 'UPDATE')
      when 'DELETE' then has_table_privilege('authenticated', c.oid, 'DELETE')
      else false
    end
  $$,
  'authenticated holds the privilege behind every policy that names it'
);

-- TRUNCATE is not subject to RLS, so clients must never hold it.
select is_empty(
  $$
  select c.relname
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and has_table_privilege('authenticated', c.oid, 'TRUNCATE, REFERENCES, TRIGGER')
  $$,
  'authenticated cannot TRUNCATE (bypasses RLS), REFERENCE or add TRIGGERs on public tables'
);

-- Views and materialized views would bypass RLS unless they run as the invoker.
select is_empty(
  $$
  select c.relname
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and (
      c.relkind = 'm'
      or (c.relkind = 'v' and not coalesce(c.reloptions @> array['security_invoker=true'], false))
    )
  $$,
  'no public view or materialized view bypasses RLS'
);

-- Functions in public that anon can execute (SECURITY DEFINER ones would bypass RLS).
select is_empty(
  $$
  select p.proname
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and has_function_privilege('anon', p.oid, 'EXECUTE')
  $$,
  'anon cannot execute any public function'
);

select * from finish();
rollback;
