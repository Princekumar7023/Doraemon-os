-- V1 schema behaviour: defaults, owner-only RLS, validation, AI quota, news digests.
begin;
create extension if not exists pgtap with schema extensions;

select plan(34);

-- ---------------------------------------------------------------- fixtures
-- Two users, created the way GoTrue creates them (the signup trigger must fire).
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'a@test.local', '', '{}', '{}', now(), now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'b@test.local', '', '{}', '{}', now(), now());

-- Rows owned by B, written as the table owner (bypasses RLS).
insert into public.tasks (id, user_id, title)
values ('b0000000-0000-0000-0000-00000000000b', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'B secret task');
insert into public.transactions (user_id, kind, amount, category)
values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'expense', 100, 'Food');
insert into public.habits (id, user_id, name)
values ('b1000000-0000-0000-0000-00000000000b', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'B habit');
insert into public.notes (user_id, title, body)
values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'B note', 'private');

-- ---------------------------------------------------------------- signup trigger
select results_eq(
  $$ select timezone, currency, water_goal_ml, calorie_goal, ai_daily_cap
     from public.user_settings where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  $$ values ('Asia/Kolkata'::text, 'INR'::text, 3000, 2000, 100) $$,
  'new user gets user_settings with V1 defaults'
);

-- ---------------------------------------------------------------- as user A
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.tasks (id, title) values ('a0000000-0000-0000-0000-00000000000a', 'A task') $$,
  'A can insert a task (user_id defaults to auth.uid())'
);
select is(
  (select user_id from public.tasks where id = 'a0000000-0000-0000-0000-00000000000a'),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
  'user_id defaults to the caller'
);
select is((select count(*)::int from public.tasks), 1, 'A sees only their own task');
select is((select count(*)::int from public.transactions), 0, 'A cannot see B''s transactions');
select is((select count(*)::int from public.notes), 0, 'A cannot see B''s notes');
select is((select count(*)::int from public.user_settings), 1, 'A sees only their own settings row');

select throws_ok(
  $$ insert into public.tasks (user_id, title) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'forged') $$,
  '42501', null,
  'A cannot insert a task with B''s user_id'
);
select throws_ok(
  $$ update public.tasks set user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
     where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '42501', null,
  'A cannot hand their task over to B'
);
select lives_ok(
  $$ update public.tasks set title = 'A task edited', done_at = now()
     where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  'A can update their own task'
);
select lives_ok(
  $$ update public.tasks set title = 'hacked' where id = 'b0000000-0000-0000-0000-00000000000b' $$,
  'A updating B''s task runs but matches no row'
);
select lives_ok(
  $$ delete from public.tasks where id = 'b0000000-0000-0000-0000-00000000000b' $$,
  'A deleting B''s task runs but matches no row'
);

-- validation
select throws_ok(
  $$ insert into public.transactions (kind, amount, category) values ('expense', -5, 'Food') $$,
  '23514', null,
  'a transaction with amount -5 is rejected'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category) values ('expense', 0, 'Food') $$,
  '23514', null,
  'a transaction with amount 0 is rejected'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category) values ('expense', 10, 'Salary') $$,
  '23514', null,
  'an expense with an income category is rejected'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category) values ('refund', 10, 'Other') $$,
  '23514', null,
  'an unknown transaction kind is rejected'
);
select lives_ok(
  $$ insert into public.transactions (kind, amount, category) values ('expense', 250.50, 'Food') $$,
  'a valid expense is accepted'
);
select throws_ok(
  $$ insert into public.habit_logs (habit_id, day) values ('b1000000-0000-0000-0000-00000000000b', current_date) $$,
  '23503', null,
  'A cannot log against B''s habit'
);

-- quota and settings are not client-writable
select throws_ok(
  $$ update public.user_settings set ai_daily_cap = 100000 $$,
  '42501', null,
  'A cannot raise their own AI cap'
);
select throws_ok(
  $$ insert into public.ai_usage_daily (day, calls) values (current_date, 0) $$,
  '42501', null,
  'A cannot write ai_usage_daily directly'
);
select lives_ok(
  $$ update public.user_settings set water_goal_ml = 2500 $$,
  'A can change editable settings'
);

-- news digests: readable, not writable
select lives_ok($$ select * from public.news_digests $$, 'authenticated can read news_digests');
select throws_ok(
  $$ insert into public.news_digests (day, items) values (current_date, '[]') $$,
  '42501', null,
  'authenticated cannot insert into news_digests'
);

-- ---------------------------------------------------------------- as owner: check B's rows survived
reset role;
select is(
  (select title from public.tasks where id = 'b0000000-0000-0000-0000-00000000000b'),
  'B secret task',
  'B''s task is unchanged and not deleted after A''s attempts'
);

-- ---------------------------------------------------------------- anon
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok($$ select count(*) from public.tasks $$, '42501', null,
  'anon cannot read tasks (sees no rows)');
select throws_ok($$ select public.consume_ai_quota() $$, '42501', null,
  'anon cannot call consume_ai_quota');

-- ---------------------------------------------------------------- AI quota
reset role;
update public.user_settings set ai_daily_cap = 2 where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);

select is(public.consume_ai_quota(), true,  'quota call 1 of 2 allowed');
select is(public.consume_ai_quota(), true,  'quota call 2 of 2 allowed');
select is(public.consume_ai_quota(), false, 'quota call 3 refused at cap 2');
select results_eq(
  $$ select day, calls from public.ai_usage_daily $$,
  $$ values ((now() at time zone 'Asia/Kolkata')::date, 2) $$,
  'refused call does not increment; day is the IST date'
);

select lives_ok($$ select public.refund_ai_quota() $$, 'refund runs');
select is(public.consume_ai_quota(), true, 'after a refund one more call is allowed');

-- B's counter is independent of A's.
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select is(public.consume_ai_quota(), true, 'B''s first call is allowed although A is at cap');
select is((select calls from public.ai_usage_daily), 1, 'B sees only their own counter, at 1');

select * from finish();
rollback;
