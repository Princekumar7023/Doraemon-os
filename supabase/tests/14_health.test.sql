-- Health 2.0: the profile, weight and workout logs are owner only, bounded and never hard deleted;
-- meal macros are optional and cleared when the calories change without them.
begin;
create extension if not exists pgtap with schema extensions;

select plan(19);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000002a', 'health-a@example.com'),
       ('00000000-0000-0000-0000-00000000002b', 'health-b@example.com');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000002a","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.health_profiles (sex, birth_year, height_cm, weight_kg, activity, goal)
     values ('male', 2000, 175, 70, 'moderate', 'lose') $$,
  'a profile can be saved'
);
select throws_ok(
  $$ insert into public.health_profiles (sex, birth_year, height_cm, weight_kg, activity, goal)
     values ('female', 1990, 160, 55, 'light', 'maintain') $$,
  '23505', null, 'one profile per user'
);
select throws_ok(
  $$ update public.health_profiles set activity = 'superhuman' $$,
  '23514', null, 'only the five activity levels'
);
select throws_ok(
  $$ update public.health_profiles set height_cm = 20 $$,
  '23514', null, 'a height that cannot be is refused'
);
select lives_ok(
  $$ insert into public.weight_logs (id, kg) values ('60000000-0000-0000-0000-000000000001', 70.5) $$,
  'a weight can be logged, on the India day'
);
select is(
  (select logged_on from public.weight_logs),
  (now() at time zone 'Asia/Kolkata')::date,
  'logged on today in India'
);
select lives_ok(
  $$ insert into public.workout_logs (id, kind, minutes) values ('70000000-0000-0000-0000-000000000001', 'walk', 30) $$,
  'a workout can be logged without calories'
);
select throws_ok(
  $$ insert into public.workout_logs (kind, minutes) values ('swim', 30) $$,
  '23514', null, 'only the six kinds'
);
select throws_ok(
  $$ insert into public.workout_logs (kind, minutes) values ('run', 0) $$,
  '23514', null, 'a workout takes at least a minute'
);
select lives_ok(
  $$ update public.weight_logs set deleted_at = now() where id = '60000000-0000-0000-0000-000000000001' $$,
  'a weight is soft deleted'
);
select throws_ok($$ delete from public.weight_logs $$, '42501', null, 'weights are never hard deleted');
select throws_ok($$ delete from public.workout_logs $$, '42501', null, 'workouts are never hard deleted');
select throws_ok($$ delete from public.health_profiles $$, '42501', null, 'nor is the profile');

insert into public.meal_logs (id, description, calories, protein_g, carbs_g, fat_g, fibre_g)
values ('80000000-0000-0000-0000-000000000001', 'dal chawal', 400, 14, 70, 6, 5),
       ('80000000-0000-0000-0000-000000000002', 'samosa', 260, null, null, null, null);
update public.meal_logs set description = 'dal aur chawal' where id = '80000000-0000-0000-0000-000000000001';
select is(
  (select protein_g from public.meal_logs where id = '80000000-0000-0000-0000-000000000001'),
  14.0::numeric,
  'macros stay when only the words change'
);
update public.meal_logs set calories = 500 where id = '80000000-0000-0000-0000-000000000001';
select is(
  (select num_nulls(protein_g, carbs_g, fat_g, fibre_g) from public.meal_logs
   where id = '80000000-0000-0000-0000-000000000001'),
  4,
  'macros are cleared when the calories change without them'
);
select throws_ok(
  $$ update public.meal_logs set protein_g = -1 $$,
  '23514', null, 'a macro cannot be negative'
);

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000002b","role":"authenticated"}', true);
select is_empty(
  $$ select 1 from public.health_profiles
     union all select 1 from public.weight_logs
     union all select 1 from public.workout_logs $$,
  'another user sees nothing'
);
select throws_ok(
  $$ insert into public.weight_logs (user_id, kg) values ('00000000-0000-0000-0000-00000000002a', 80) $$,
  '42501', null, 'and cannot write as someone else'
);

reset role;
set local role anon;
select throws_ok($$ select 1 from public.health_profiles $$, '42501', null, 'signed out sees nothing');

select * from finish();
rollback;
