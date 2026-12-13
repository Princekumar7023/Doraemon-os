-- Notes: lock flag and reminders, folders that can exist while empty, and the Recently Deleted
-- screen (for notes and tasks). Everything here only adds, so the app already installed keeps working.

alter table public.notes
  add column locked        boolean not null default false,
  add column remind_at     timestamptz,
  add column remind_repeat text not null default 'none'
    check (remind_repeat in ('none', 'daily', 'weekly', 'weekdays', 'monthly')),
  add column remind_style  text not null default 'alarm' check (remind_style in ('banner', 'alarm'));

-- A note's updated_at is when its words were last saved: moving it to another folder, locking,
-- deleting or restoring it does not change its place in the "latest" order.
drop trigger notes_set_updated_at on public.notes;
create trigger notes_set_updated_at before update on public.notes
  for each row
  when (old.title is distinct from new.title or old.body is distinct from new.body)
  execute function public.set_updated_at();

-- A note's folder stays the name in notes.folder ('Inbox' means none). This table only remembers
-- the folders that were made, so that an empty one does not vanish.
create table public.note_folders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null check (name = btrim(name) and length(name) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index note_folders_name_idx on public.note_folders (user_id, lower(name))
  where deleted_at is null;
create trigger note_folders_set_updated_at before update on public.note_folders
  for each row execute function public.set_updated_at();

alter table public.note_folders enable row level security;
create policy note_folders_select_own on public.note_folders
  for select to authenticated using (user_id = (select auth.uid()));
create policy note_folders_insert_own on public.note_folders
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy note_folders_update_own on public.note_folders
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy note_folders_delete_own on public.note_folders
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.note_folders from anon, authenticated;
grant select, insert, update, delete on public.note_folders to authenticated;

-- All four functions run as the caller: row level security applies, and each also names the user.

-- Renaming moves the folder's notes with it, deleted ones too, in one step.
create function public.rename_note_folder(p_old text, p_new text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid      uuid := auth.uid();
  new_name text := btrim(p_new);
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if lower(p_old) = 'inbox' or lower(new_name) = 'inbox' then
    raise exception 'that folder name is reserved' using errcode = '22023';
  end if;
  if lower(new_name) <> lower(p_old) and (
    exists (select 1 from public.note_folders f
            where f.user_id = uid and f.deleted_at is null and lower(f.name) = lower(new_name))
    or exists (select 1 from public.notes n
               where n.user_id = uid and n.deleted_at is null and lower(n.folder) = lower(new_name))
  ) then
    raise exception 'a folder with that name exists' using errcode = '23505';
  end if;

  update public.notes n set folder = new_name
    where n.user_id = uid and lower(n.folder) = lower(p_old);
  update public.note_folders f set name = new_name
    where f.user_id = uid and f.deleted_at is null and lower(f.name) = lower(p_old);
  if not found then
    insert into public.note_folders (name) values (new_name);
  end if;
end;
$$;

-- The notes are kept: they go back to having no folder.
create function public.delete_note_folder(p_name text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  update public.notes n set folder = 'Inbox'
    where n.user_id = uid and lower(n.folder) = lower(p_name);
  update public.note_folders f set deleted_at = now()
    where f.user_id = uid and f.deleted_at is null and lower(f.name) = lower(p_name);
end;
$$;

-- "Delete forever": only something already in Recently Deleted can go.
create function public.delete_forever(p_kind text, p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_kind = 'note' then
    delete from public.notes n where n.id = p_id and n.user_id = uid and n.deleted_at is not null;
  elsif p_kind = 'task' then
    delete from public.tasks t where t.id = p_id and t.user_id = uid and t.deleted_at is not null;
  else
    raise exception 'unknown kind' using errcode = '22023';
  end if;
end;
$$;

-- Called by the app as it opens: the caller's rows deleted more than 30 days ago go for good.
create function public.purge_deleted()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid    uuid := auth.uid();
  cutoff timestamptz := now() - interval '30 days';
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  delete from public.notes n where n.user_id = uid and n.deleted_at < cutoff;
  delete from public.tasks t where t.user_id = uid and t.deleted_at < cutoff;
  delete from public.note_folders f where f.user_id = uid and f.deleted_at < cutoff;
end;
$$;

revoke execute on function public.rename_note_folder(text, text) from public, anon;
revoke execute on function public.delete_note_folder(text) from public, anon;
revoke execute on function public.delete_forever(text, uuid) from public, anon;
revoke execute on function public.purge_deleted() from public, anon;
grant execute on function public.rename_note_folder(text, text) to authenticated;
grant execute on function public.delete_note_folder(text) to authenticated;
grant execute on function public.delete_forever(text, uuid) to authenticated;
grant execute on function public.purge_deleted() to authenticated;
