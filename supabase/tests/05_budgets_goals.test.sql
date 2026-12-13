-- Budgets (with the whole-month "Overall" one and soft delete) and the one savings goal:
-- the columns the app writes, their limits, and that they stay their owner's.
begin;
create extension if not exists pgtap with schema extensions;

select plan(18);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000000a', 'money-a@example.com'),
       ('00000000-0000-0000-0000-00000000000b', 'money-b@example.com');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- ---------------------------------------------------------------------------- budgets

select lives_ok(
  $$ insert into public.budgets (category, monthly_limit) values ('Overall', 20000), ('Food', 5000) $$,
  'a user can set a whole-month budget and a category budget'
);
select throws_ok(
  $$ insert into public.budgets (category, monthly_limit) values ('Chai', 100) $$,
  '23514', null, 'a budget is for a known category or Overall'
);
select throws_ok(
  $$ insert into public.budgets (category, monthly_limit) values ('Rent', 0) $$,
  '23514', null, 'a budget of nothing is refused'
);
select lives_ok(
  $$ update public.budgets set deleted_at = now() where category = 'Food' $$,
  'a budget is removed softly'
);
-- What the app sends: one statement that sets the budget, or brings a removed one back.
select lives_ok(
  $$ insert into public.budgets (category, monthly_limit, deleted_at) values ('Food', 6000, null)
     on conflict (user_id, category)
     do update set monthly_limit = excluded.monthly_limit, deleted_at = excluded.deleted_at $$,
  'setting a removed budget again brings it back'
);
select results_eq(
  $$ select monthly_limit, deleted_at is null from public.budgets where category = 'Food' $$,
  $$ values (6000.00::numeric(12, 2), true) $$,
  'there is still one Food budget, with the new limit'
);

-- ---------------------------------------------------------------------------- savings goal

select lives_ok(
  $$ insert into public.savings_goals (id, name, target, target_date)
     values ('10000000-0000-0000-0000-000000000001', 'Phone', 30000, '2027-03-31') $$,
  'a user can make a goal with a target date'
);
select throws_ok(
  $$ insert into public.savings_goals (name, target) values ('Second', 100) $$,
  '23505', null, 'there is only one live goal'
);
select lives_ok(
  $$ update public.savings_goals set saved = saved + 500, target_date = null
     where id = '10000000-0000-0000-0000-000000000001' $$,
  'the amount saved and the date can change'
);
select throws_ok(
  $$ update public.savings_goals set saved = -1 $$,
  '23514', null, 'saved cannot be negative'
);
select lives_ok(
  $$ update public.savings_goals set deleted_at = now()
     where id = '10000000-0000-0000-0000-000000000001' $$,
  'a goal is removed softly'
);
select lives_ok(
  $$ insert into public.savings_goals (name, target) values ('Trip', 8000) $$,
  'after removing one, a new goal can be made'
);

-- ---------------------------------------------------------------------------- another user

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

select is_empty($$ select 1 from public.budgets $$, 'another user sees no budgets');
select is_empty($$ select 1 from public.savings_goals $$, 'another user sees no goals');
select lives_ok(
  $$ insert into public.savings_goals (name, target) values ('Own', 10) $$,
  'the one-goal rule is per user'
);
select throws_ok(
  $$ insert into public.budgets (user_id, category, monthly_limit)
     values ('00000000-0000-0000-0000-00000000000a', 'Rent', 1) $$,
  '42501', null, 'a budget cannot be written for someone else'
);

reset role;
set local role anon;
select throws_ok($$ select 1 from public.budgets $$, '42501', null, 'signed out sees no budgets');
select throws_ok(
  $$ update public.savings_goals set saved = 1 $$,
  '42501', null, 'signed out cannot change a goal'
);

select * from finish();
rollback;
