-- Reminder switches live on user_settings: on by default, editable by their owner only.
begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000000a', 'remind-a@example.com'),
       ('00000000-0000-0000-0000-00000000000b', 'remind-b@example.com');

select results_eq(
  $$ select task_reminders, briefing_reminder, water_reminders, budget_alerts, briefing_time
     from public.user_settings where user_id = '00000000-0000-0000-0000-00000000000a' $$,
  $$ values (true, true, true, true, '08:00') $$,
  'a new user has every reminder on, and the briefing at 08:00'
);

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select lives_ok(
  $$ update public.user_settings
     set task_reminders = false, briefing_reminder = false, water_reminders = false,
         budget_alerts = false, briefing_time = '06:45' $$,
  'a user can change every reminder setting'
);
select results_eq(
  $$ select task_reminders, briefing_reminder, water_reminders, budget_alerts, briefing_time
     from public.user_settings $$,
  $$ values (false, false, false, false, '06:45') $$,
  'the change is saved'
);
select throws_ok(
  $$ update public.user_settings set water_reminders = null $$,
  '23502', null, 'a switch cannot be empty'
);
select throws_ok(
  $$ update public.user_settings set briefing_time = '25:00' $$,
  '23514', null, 'the briefing time must be a clock time'
);
select throws_ok(
  $$ update public.user_settings set ai_daily_cap = 1000 $$,
  '42501', null, 'the AI cap is still not the user''s to change'
);

reset role;
select results_eq(
  $$ select task_reminders, briefing_reminder, water_reminders, budget_alerts
     from public.user_settings where user_id = '00000000-0000-0000-0000-00000000000b' $$,
  $$ values (true, true, true, true) $$,
  'another user''s settings are untouched'
);

set local role anon;
select throws_ok(
  $$ update public.user_settings set water_reminders = false $$,
  '42501', null, 'signed out cannot change them'
);

select * from finish();
rollback;
