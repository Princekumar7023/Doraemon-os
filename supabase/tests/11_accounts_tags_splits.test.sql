-- Accounts, and each entry's account, tags and split.
begin;
create extension if not exists pgtap with schema extensions;

select plan(29);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000000a', 'acc-a@example.com'),
       ('00000000-0000-0000-0000-00000000000b', 'acc-b@example.com');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select results_eq(
  $$ select name, kind, is_default, opening_balance from public.accounts $$,
  $$ values ('Cash'::text, 'cash'::text, true, 0.00::numeric) $$,
  'a new user has a default Cash account'
);
select lives_ok(
  $$ insert into public.accounts (id, name, kind, opening_balance)
     values ('20000000-0000-0000-0000-000000000001', 'SBI', 'bank', 5000) $$,
  'and can add another'
);
select throws_ok(
  $$ insert into public.accounts (name, kind) values ('sbi', 'bank') $$,
  '23505', null, 'but not the same name twice'
);
select throws_ok(
  $$ insert into public.accounts (name, is_default) values ('Two', true) $$,
  '23505', null, 'nor a second default'
);
select throws_ok(
  $$ update public.accounts set deleted_at = now() where is_default $$,
  '23514', null, 'the default cannot be removed'
);
select throws_ok(
  $$ update public.accounts set is_default = false where is_default $$,
  '23514', null, 'nor stop being the default'
);
select throws_ok(
  $$ delete from public.accounts $$, '42501', null, 'an account is never hard deleted'
);

-- Entries.
select lives_ok(
  $$ insert into public.transactions (kind, amount, category) values ('expense', 100, 'Food') $$,
  'an entry needs no account, tags or split'
);
select results_eq(
  $$ select account_id is null, tags, splits is null from public.transactions $$,
  $$ values (true, '{}'::text[], true) $$,
  'as every old row is'
);
select lives_ok(
  $$ insert into public.transactions (kind, amount, category, account_id, tags)
     values ('expense', 50, 'Food', '20000000-0000-0000-0000-000000000001', '{trip,office}') $$,
  'an entry can name its account and its tags'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category, tags)
     values ('expense', 1, 'Food', '{a,b,c,d,e,f}') $$,
  '23514', null, 'at most five tags'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category, tags)
     values ('expense', 1, 'Food', '{Trip,trip}') $$,
  '23514', null, 'no tag twice, whatever its capitals'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category, tags)
     values ('expense', 1, 'Food', '{"two words"}') $$,
  '23514', null, 'a tag is one word'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category, tags)
     values ('expense', 1, 'Food', '{"#trip"}') $$,
  '23514', null, 'without the hash'
);

select lives_ok(
  $$ insert into public.transactions (kind, amount, category, splits)
     values ('expense', 100.30, 'Food',
       '[{"category":"Food","amount":100.10},{"category":"Health","amount":0.20}]') $$,
  'parts that add up to the total, to the paisa'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category, splits)
     values ('expense', 100, 'Food',
       '[{"category":"Food","amount":60},{"category":"Health","amount":39.99}]') $$,
  '23514', null, 'parts short by a paisa are refused'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category, splits)
     values ('expense', 100, 'Food', '[{"category":"Food","amount":100}]') $$,
  '23514', null, 'one part is not a split'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category, splits)
     values ('expense', 6, 'Food',
       '[{"category":"Food","amount":1},{"category":"Food","amount":1},{"category":"Food","amount":1},
         {"category":"Food","amount":1},{"category":"Food","amount":1},{"category":"Food","amount":1}]') $$,
  '23514', null, 'nor are six'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category, splits)
     values ('expense', 100, 'Food',
       '[{"category":"Food","amount":110},{"category":"Health","amount":-10}]') $$,
  '23514', null, 'no part below nothing'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category, splits)
     values ('expense', 100, 'Food',
       '[{"category":"Food","amount":50},{"category":"Salary","amount":50}]') $$,
  '23514', null, 'an expense splits into expense categories'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category, splits)
     values ('expense', 100, 'Food',
       '[{"category":"Food","amount":"50"},{"category":"Health","amount":50}]') $$,
  '23514', null, 'an amount is a number'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category, splits)
     values ('expense', 100, 'Food', '{"category":"Food","amount":100}') $$,
  '23514', null, 'and the split is a list'
);
select throws_ok(
  $$ update public.transactions set amount = 200 where splits is not null $$,
  '23514', null, 'changing the total alone breaks the sum and is refused'
);

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select results_eq(
  $$ select name from public.accounts $$, $$ values ('Cash'::text) $$,
  'another user sees only their own account'
);
select throws_ok(
  $$ insert into public.transactions (kind, amount, category, account_id)
     values ('expense', 1, 'Food', '20000000-0000-0000-0000-000000000001') $$,
  '23503', null, 'and cannot put an entry on someone else''s'
);
select is_empty(
  $$ update public.accounts set name = 'x' where id = '20000000-0000-0000-0000-000000000001' returning 1 $$,
  'nor rename it'
);

reset role;
set local role anon;
select throws_ok($$ select 1 from public.accounts $$, '42501', null, 'signed out sees no accounts');

reset role;
select lives_ok(
  $$ delete from auth.users where id = '00000000-0000-0000-0000-00000000000a' $$,
  'removing a user takes their entries and accounts with them'
);
select is_empty(
  $$ select 1 from public.accounts where user_id = '00000000-0000-0000-0000-00000000000a' $$,
  'leaving none behind'
);

select * from finish();
rollback;
