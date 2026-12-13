-- Recently Deleted and folders: the purge and "delete forever" never touch another user's rows,
-- nor anything that is not deleted.
begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

insert into auth.users (id, email)
values ('00000000-0000-0000-0000-00000000000a', 'trash-a@example.com'),
       ('00000000-0000-0000-0000-00000000000b', 'trash-b@example.com');

-- The same set for each: deleted long ago, deleted recently, and live.
insert into public.notes (id, user_id, title, folder, deleted_at, updated_at)
select ('10000000-0000-0000-000' || u.n || '-00000000000' || r.n)::uuid, u.id, r.title, 'Work',
       now() - r.age, now() - interval '100 days'
from (values ('a', '00000000-0000-0000-0000-00000000000a'::uuid),
             ('b', '00000000-0000-0000-0000-00000000000b'::uuid)) as u(n, id),
     (values (1, 'old', interval '31 days'),
             (2, 'recent', interval '29 days'),
             (3, 'live', null::interval)) as r(n, title, age);
insert into public.tasks (user_id, title, deleted_at)
select id, t.title, now() - t.age
from auth.users,
     (values ('old', interval '31 days'), ('recent', interval '1 day'), ('live', null::interval)) as t(title, age)
where email like 'trash-%';

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select lives_ok($$ select public.purge_deleted() $$, 'the purge runs');
select results_eq(
  $$ select title from public.notes order by title $$,
  $$ values ('live'), ('recent') $$,
  'only the note deleted over 30 days ago is gone'
);
select results_eq(
  $$ select title from public.tasks order by title $$,
  $$ values ('live'), ('recent') $$,
  'and the same for tasks'
);

select lives_ok(
  $$ select public.delete_forever('note', '10000000-0000-0000-000a-000000000003') $$,
  'asking to delete a live note forever runs'
);
select is((select count(*)::int from public.notes where title = 'live'), 1, 'but a live note stays');
select lives_ok(
  $$ select public.delete_forever('note', '10000000-0000-0000-000b-000000000002') $$,
  'asking to delete another user''s note runs'
);
select lives_ok(
  $$ select public.delete_forever('note', '10000000-0000-0000-000a-000000000002') $$,
  'a deleted note of one''s own can go'
);
select is((select count(*)::int from public.notes where title = 'recent'), 0, 'and it is gone');

-- ---------------------------------------------------------------------------- folders
select lives_ok($$ insert into public.note_folders (name) values ('Ideas') $$, 'a folder can be made');
select throws_ok(
  $$ insert into public.note_folders (name) values ('ideas') $$,
  '23505', null, 'the same name in other letters is refused'
);
select lives_ok($$ select public.rename_note_folder('Work', 'Office') $$, 'a folder can be renamed');
select results_eq(
  $$ select folder, updated_at < now() - interval '99 days' from public.notes $$,
  $$ values ('Office'::text, true) $$,
  'its notes move with it and keep their saved time'
);
select throws_ok(
  $$ select public.rename_note_folder('Office', 'IDEAS') $$,
  '23505', null, 'a folder cannot take another''s name'
);
select lives_ok($$ select public.delete_note_folder('Office') $$, 'a folder can be deleted');
select results_eq(
  $$ select folder, deleted_at is null from public.notes $$,
  $$ values ('Inbox'::text, true) $$,
  'its notes are kept, without a folder'
);

-- ---------------------------------------------------------------------------- the other user
reset role;
select results_eq(
  $$ select title, folder from public.notes
     where user_id = '00000000-0000-0000-0000-00000000000b' order by title $$,
  $$ values ('live'::text, 'Work'::text), ('old', 'Work'), ('recent', 'Work') $$,
  'B''s notes were never touched'
);
select is(
  (select count(*)::int from public.tasks where user_id = '00000000-0000-0000-0000-00000000000b'),
  3, 'B''s tasks were never touched'
);

set local role anon;
select throws_ok($$ select public.purge_deleted() $$, '42501', null, 'signed out cannot purge');
select throws_ok(
  $$ select public.delete_forever('note', '10000000-0000-0000-000b-000000000001') $$,
  '42501', null, 'signed out cannot delete forever'
);
select throws_ok($$ select 1 from public.note_folders $$, '42501', null, 'signed out sees no folders');

select * from finish();
rollback;
