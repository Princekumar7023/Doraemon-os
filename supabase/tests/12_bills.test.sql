-- Bills, and paying one: the entry and the next date together, once.
begin;
create extension if not exists pgtap with schema extensions;

select plan(18);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000000a', 'bill-a@example.com'),
       ('00000000-0000-0000-0000-00000000000b', 'bill-b@example.com');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.bills (id, name, amount, due_on, first_due_on)
     values ('30000000-0000-0000-0000-000000000001', 'Bijli', 850, '2026-12-31', '2026-12-31') $$,
  'a bill can be added'
);
select lives_ok(
  $$ insert into public.bills (id, name, due_on, first_due_on, repeat_rule)
     values ('30000000-0000-0000-0000-000000000002', 'Fees', '2026-12-20', '2026-12-20', 'none') $$,
  'an amount is optional'
);
select throws_ok(
  $$ insert into public.bills (name, amount, due_on, first_due_on)
     values ('x', 0, '2026-12-20', '2026-12-20') $$,
  '23514', null, 'but not nothing'
);
select throws_ok(
  $$ insert into public.bills (name, due_on, first_due_on, remind_days)
     values ('x', '2026-12-20', '2026-12-20', 2) $$,
  '23514', null, 'a reminder is the same day, 1 day or 3 days before'
);

select lives_ok(
  $$ select public.pay_bill('30000000-0000-0000-0000-000000000001', '2026-12-31', '2027-01-31',
       '40000000-0000-0000-0000-000000000001', 850, 'Bills', 'Bijli', null, '2026-12-14') $$,
  'a repeating bill is paid'
);
select results_eq(
  $$ select amount, category, note, source, kind from public.transactions $$,
  $$ values (850.00::numeric, 'Bills'::text, 'Bijli'::text, 'manual'::text, 'expense'::text) $$,
  'as a hand-entered expense'
);
select results_eq(
  $$ select due_on, first_due_on, archived_at is null from public.bills where name = 'Bijli' $$,
  $$ values ('2027-01-31'::date, '2026-12-31'::date, true) $$,
  'and moves to its next date'
);
select lives_ok(
  $$ select public.pay_bill('30000000-0000-0000-0000-000000000001', '2026-12-31', '2027-01-31',
       '40000000-0000-0000-0000-000000000001', 850, 'Bills', 'Bijli', null, '2026-12-14') $$,
  'a retry of the same payment is accepted'
);
select results_eq(
  $$ select (select count(*)::int from public.transactions), (select due_on from public.bills where name = 'Bijli') $$,
  $$ values (1, '2027-01-31'::date) $$,
  'and pays nothing twice'
);
select throws_ok(
  $$ select public.pay_bill('30000000-0000-0000-0000-000000000001', '2026-12-31', '2027-01-31',
       '40000000-0000-0000-0000-000000000002', 850, 'Bills', 'Bijli', null, '2026-12-14') $$,
  '55000', null, 'a second payment of a date already paid is refused'
);
select throws_ok(
  $$ select public.pay_bill('30000000-0000-0000-0000-000000000001', '2027-01-31', '2027-01-31',
       '40000000-0000-0000-0000-000000000003', 850, 'Bills', 'Bijli', null, '2026-12-14') $$,
  '22023', null, 'the next date must be later'
);
select throws_ok(
  $$ select public.pay_bill('30000000-0000-0000-0000-000000000002', '2026-12-20', null,
       '40000000-0000-0000-0000-000000000004', -5, 'Bills', 'Fees', null, '2026-12-14') $$,
  '23514', null, 'a bad amount saves no entry'
);
select results_eq(
  $$ select archived_at is null from public.bills where name = 'Fees' $$,
  $$ values (true) $$,
  'and leaves the bill as it was'
);
select lives_ok(
  $$ select public.pay_bill('30000000-0000-0000-0000-000000000002', '2026-12-20', null,
       '40000000-0000-0000-0000-000000000004', 1200, 'Education', 'Fees', null, '2026-12-14') $$,
  'a bill that does not repeat is paid'
);
select results_eq(
  $$ select archived_at is not null from public.bills where name = 'Fees' $$,
  $$ values (true) $$,
  'and archived'
);

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is_empty($$ select 1 from public.bills $$, 'another user sees no bills');
select throws_ok(
  $$ select public.pay_bill('30000000-0000-0000-0000-000000000001', '2027-01-31', '2027-02-28',
       '40000000-0000-0000-0000-000000000005', 1, 'Bills', 'x', null, '2026-12-14') $$,
  'P0002', null, 'and cannot pay one'
);

reset role;
set local role anon;
select throws_ok($$ select 1 from public.bills $$, '42501', null, 'signed out sees no bills');

select * from finish();
rollback;
