-- Every row the app can edit records when it was last changed, set by the database itself.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000000a', 'edit@example.com');

-- A year old, so that a change made now is clearly later.
insert into public.transactions (id, user_id, kind, amount, category)
values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a',
        'expense', 120, 'Food');
insert into public.water_logs (id, user_id, ml)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 250);
insert into public.meal_logs (id, user_id, description, calories)
values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'dal', 150);

select has_column('public', 'transactions', 'updated_at', 'transactions has updated_at');
select has_column('public', 'water_logs', 'updated_at', 'water_logs has updated_at');
select has_column('public', 'meal_logs', 'updated_at', 'meal_logs has updated_at');
select has_column('public', 'user_settings', 'updated_at', 'user_settings has updated_at');

-- Edit as the app does: signed in, and never naming updated_at.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

-- now() is fixed inside a transaction, so "changed" means equal to it and not to a sent value.
select lives_ok(
  $$ update public.transactions set amount = 130, updated_at = '2000-01-01'
     where id = '10000000-0000-0000-0000-000000000001' $$,
  'the owner can edit a transaction'
);
select is(
  (select updated_at from public.transactions where id = '10000000-0000-0000-0000-000000000001'),
  now(), 'editing a transaction sets updated_at, whatever the client sends'
);

update public.water_logs set ml = 300, updated_at = '2000-01-01'
  where id = '20000000-0000-0000-0000-000000000001';
select is(
  (select updated_at from public.water_logs where id = '20000000-0000-0000-0000-000000000001'),
  now(), 'editing a water log sets updated_at'
);

update public.meal_logs set calories = 200, updated_at = '2000-01-01'
  where id = '30000000-0000-0000-0000-000000000001';
select is(
  (select updated_at from public.meal_logs where id = '30000000-0000-0000-0000-000000000001'),
  now(), 'editing a meal sets updated_at'
);

-- user_settings grants UPDATE on some columns only; the trigger still writes updated_at.
select lives_ok(
  $$ update public.user_settings set water_goal_ml = 2500, calorie_goal = 1800
     where user_id = '00000000-0000-0000-0000-00000000000a' $$,
  'the owner can edit their goals'
);
select is(
  (select updated_at from public.user_settings where user_id = '00000000-0000-0000-0000-00000000000a'),
  now(), 'editing goals sets updated_at'
);
select throws_ok(
  $$ update public.user_settings set water_goal_ml = 0
     where user_id = '00000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'a goal of 0 is refused'
);
select throws_ok(
  $$ update public.user_settings set ai_daily_cap = 1000
     where user_id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'the AI cap is still not editable by the user'
);

select * from finish();
rollback;
