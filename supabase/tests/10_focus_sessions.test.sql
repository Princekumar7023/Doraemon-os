-- Finished focus sessions: saved once, soft delete, and owner only.
begin;
create extension if not exists pgtap with schema extensions;

select plan(10);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000000a', 'focus-a@example.com'),
       ('00000000-0000-0000-0000-00000000000b', 'focus-b@example.com');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

insert into public.tasks (id, title) values ('10000000-0000-0000-0000-000000000001', 'linked');

-- What the app sends, and sends again when it did not hear the answer.
select lives_ok(
  $$ insert into public.focus_sessions (id, task_id, minutes, started_at)
     values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 25, now())
     on conflict (id) do nothing $$,
  'a session can be saved'
);
select lives_ok(
  $$ insert into public.focus_sessions (id, task_id, minutes, started_at)
     values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 25, now())
     on conflict (id) do nothing $$,
  'and sent again'
);
select results_eq(
  $$ select count(*)::int, bool_and(deleted_at is null) from public.focus_sessions $$,
  $$ values (1, true) $$,
  'it is there once'
);
select throws_ok(
  $$ insert into public.focus_sessions (minutes) values (0) $$, '23514', null, 'no empty sessions'
);
select lives_ok($$ update public.focus_sessions set deleted_at = now() $$, 'it can be soft deleted');

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is_empty($$ select 1 from public.focus_sessions $$, 'another user sees none');
select throws_ok(
  $$ insert into public.focus_sessions (task_id, minutes) values ('10000000-0000-0000-0000-000000000001', 25) $$,
  '23503', null, 'and cannot link to someone else''s task'
);
select is_empty(
  $$ update public.focus_sessions set minutes = 600 returning 1 $$, 'nor change anyone''s'
);

reset role;
set local role anon;
select throws_ok($$ select 1 from public.focus_sessions $$, '42501', null, 'signed out sees none');
reset role;
select results_eq($$ select minutes from public.focus_sessions $$, $$ values (25) $$, 'unchanged');

select * from finish();
rollback;
