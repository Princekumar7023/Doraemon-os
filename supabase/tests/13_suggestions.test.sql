-- Suggestions: owner only, one card per source item, bounded fields, no hard delete.
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000001a', 'sug-a@example.com'),
       ('00000000-0000-0000-0000-00000000001b', 'sug-b@example.com');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000001a","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.suggestions (id, source_kind, source_ref, title, why, steps, facts, resource, starts_on)
     values ('50000000-0000-0000-0000-000000000001', 'mail', 'msg-1', 'Fees bharo', 'Kal tak (15 Dec)',
             '["Portal kholo"]', '[{"text":"Last date 15 Dec","source":"Mail"}]',
             '{"label":"College","url":"https://mail.google.com/mail/u/0/#all/msg-1"}', '2026-12-15') $$,
  'a card can be added'
);
select throws_ok(
  $$ insert into public.suggestions (source_kind, source_ref, title) values ('mail', 'msg-1', 'Again') $$,
  '23505', null, 'the same mail cannot make a second card'
);
select throws_ok(
  $$ insert into public.suggestions (source_kind, source_ref, title) values ('sms', 'x', 'x') $$,
  '23514', null, 'only mail, share and calendar are sources'
);
select throws_ok(
  $$ insert into public.suggestions (source_kind, source_ref, title, steps)
     values ('share', 'h1', 'x', '["a","b","c","d"]') $$,
  '23514', null, 'at most three steps'
);
select throws_ok(
  $$ insert into public.suggestions (source_kind, source_ref, title, starts_on, ends_on)
     values ('calendar', 'e1', 'x', '2026-12-20', '2026-12-19') $$,
  '23514', null, 'a range cannot end before it starts'
);
select lives_ok(
  $$ update public.suggestions set status = 'done', deleted_at = now()
     where id = '50000000-0000-0000-0000-000000000001' $$,
  'a card is marked done and soft deleted'
);
select throws_ok(
  $$ delete from public.suggestions $$,
  '42501', null, 'but never hard deleted'
);

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000001b","role":"authenticated"}', true);
select is_empty($$ select 1 from public.suggestions $$, 'another user sees no cards');

reset role;
set local role anon;
select throws_ok($$ select 1 from public.suggestions $$, '42501', null, 'signed out sees no cards');

select * from finish();
rollback;
