-- Habits and their ticked days: one row per day, soft delete, and owner only.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000000a', 'habit-a@example.com'),
       ('00000000-0000-0000-0000-00000000000b', 'habit-b@example.com');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.habits (id, name) values ('10000000-0000-0000-0000-000000000001', 'Paani') $$,
  'a user can make a habit'
);
select results_eq(
  $$ select icon, remind_time, deleted_at is null from public.habits $$,
  $$ values ('barbell'::text, null::text, true) $$,
  'with an icon and no reminder unless told otherwise'
);
select throws_ok(
  $$ update public.habits set remind_time = '25:00' $$, '23514', null, 'a reminder time must be a time'
);
-- What the app sends to tick a day, and again after an untick.
select lives_ok(
  $$ insert into public.habit_logs (habit_id, day, deleted_at)
     values ('10000000-0000-0000-0000-000000000001', '2026-12-14', null)
     on conflict (habit_id, day) do update set deleted_at = excluded.deleted_at $$,
  'a day can be ticked'
);
select lives_ok($$ update public.habit_logs set deleted_at = now() $$, 'and unticked softly');
select lives_ok(
  $$ insert into public.habit_logs (habit_id, day, deleted_at)
     values ('10000000-0000-0000-0000-000000000001', '2026-12-14', null)
     on conflict (habit_id, day) do update set deleted_at = excluded.deleted_at $$,
  'and ticked again'
);
select results_eq(
  $$ select count(*)::int, bool_and(deleted_at is null) from public.habit_logs $$,
  $$ values (1, true) $$,
  'still one row for that day'
);

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is_empty($$ select 1 from public.habits $$, 'another user sees no habits');
select is_empty($$ select 1 from public.habit_logs $$, 'nor ticked days');
select throws_ok(
  $$ insert into public.habit_logs (habit_id, day)
     values ('10000000-0000-0000-0000-000000000001', '2026-12-13') $$,
  '23503', null, 'and cannot tick someone else''s habit'
);

reset role;
set local role anon;
select throws_ok($$ select 1 from public.habits $$, '42501', null, 'signed out sees no habits');
select throws_ok($$ select 1 from public.habit_logs $$, '42501', null, 'nor ticked days');

select * from finish();
rollback;
