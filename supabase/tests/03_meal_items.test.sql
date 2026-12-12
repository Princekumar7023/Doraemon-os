-- A saved meal can keep what it was made of, and never keeps a breakdown that no longer adds up.
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000000a', 'items@example.com');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select lives_ok(
  $$ insert into public.meal_logs (id, description, calories, items)
     values ('30000000-0000-0000-0000-000000000001', '2 roti', 239,
             '[{"name":"roti","grams":80,"calories":239,"source":"table"}]') $$,
  'the owner can save a meal with its items'
);
select throws_ok(
  $$ insert into public.meal_logs (description, calories, items) values ('x', 1, '{}') $$,
  '23514', null, 'items must be a list'
);
select throws_ok(
  $$ insert into public.meal_logs (description, calories, items) values ('x', 1, '[]') $$,
  '23514', null, 'an empty list is refused'
);

update public.meal_logs set description = 'do roti'
  where id = '30000000-0000-0000-0000-000000000001';
select isnt(
  (select items from public.meal_logs where id = '30000000-0000-0000-0000-000000000001'),
  null, 'editing the description keeps the items'
);

update public.meal_logs set calories = 300
  where id = '30000000-0000-0000-0000-000000000001';
select is(
  (select items from public.meal_logs where id = '30000000-0000-0000-0000-000000000001'),
  null, 'changing the total clears the items'
);

reset role;
select ok(
  not has_function_privilege('authenticated', 'public.clear_stale_meal_items()', 'EXECUTE'),
  'the trigger function cannot be called by a user'
);

select * from finish();
rollback;
