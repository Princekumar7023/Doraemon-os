-- Repeat and reminder style on tasks: their defaults and limits.
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000000a', 'repeat@example.com');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

insert into public.tasks (id, title) values ('10000000-0000-0000-0000-000000000001', 'plain');
select results_eq(
  $$ select repeat_rule, repeat_anchor is null, remind_style from public.tasks $$,
  $$ values ('none'::text, true, 'alarm'::text) $$,
  'a task does not repeat and rings as an alarm unless told otherwise'
);
select lives_ok(
  $$ update public.tasks set repeat_rule = 'monthly', repeat_anchor = '2027-01-31T03:30:00Z', remind_style = 'banner' $$,
  'the owner can make it repeat quietly'
);
select throws_ok($$ update public.tasks set repeat_rule = 'yearly' $$, '23514', null, 'an unknown repeat is refused');
select throws_ok($$ update public.tasks set remind_style = 'siren' $$, '23514', null, 'an unknown style is refused');
select throws_ok($$ update public.tasks set repeat_rule = null $$, '23502', null, 'repeat is never empty');

select * from finish();
rollback;
