-- The monthly web search cap: counted and given back only through the two functions, 900 at most
-- for the whole app, and each user sees only their own row.
begin;
create extension if not exists pgtap with schema extensions;

select plan(11);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000000a', 'search-a@example.com'),
       ('00000000-0000-0000-0000-00000000000b', 'search-b@example.com');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select ok(public.consume_search_quota(), 'a search is counted');
select results_eq(
  $$ select calls, month = date_trunc('month', now() at time zone 'Asia/Kolkata')::date
     from public.search_usage_monthly $$,
  $$ values (1, true) $$,
  'once, in this month of India'
);
select lives_ok($$ select public.refund_search_quota() $$, 'a failed search is given back');
select lives_ok($$ select public.refund_search_quota() $$, 'giving back twice is harmless');
select results_eq(
  $$ select calls from public.search_usage_monthly $$,
  $$ values (0) $$,
  'the count never goes below zero'
);
select throws_ok(
  $$ update public.search_usage_monthly set calls = 0 $$,
  '42501', null, 'a user cannot write the count'
);

reset role;
update public.search_usage_monthly set calls = 899;
set local role authenticated;

select ok(public.consume_search_quota(), 'the 900th search is allowed');
select ok(not public.consume_search_quota(), 'the 901st is not');
select results_eq(
  $$ select calls from public.search_usage_monthly $$,
  $$ values (900) $$,
  'and is not counted'
);

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select ok(not public.consume_search_quota(), 'the cap is for the whole app');
select is_empty(
  $$ select 1 from public.search_usage_monthly $$,
  'another user''s count is not visible'
);

select * from finish();
rollback;
