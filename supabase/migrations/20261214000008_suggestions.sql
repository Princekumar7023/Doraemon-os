-- Suggestions: cards made from a mail, a shared text or a calendar event. The card only: never the
-- mail or the shared text itself. One card per source item, so nothing is suggested twice.

create table public.suggestions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  source_kind text not null check (source_kind in ('mail', 'share', 'calendar')),
  -- The mail's or event's id, or a hash of what was shared.
  source_ref  text not null check (length(source_ref) between 1 and 200),
  title       text not null check (title = btrim(title) and length(title) between 1 and 120),
  why         text not null default '' check (length(why) <= 200),
  noticed_at  timestamptz not null default now(),
  -- Up to three short steps, and up to three facts each with its source.
  steps       jsonb not null default '[]'::jsonb
                check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 3),
  facts       jsonb not null default '[]'::jsonb
                check (jsonb_typeof(facts) = 'array' and jsonb_array_length(facts) <= 3),
  -- Where it came from: a label and a link that opens it (no link for a shared text).
  resource    jsonb not null default '{}'::jsonb
                check (jsonb_typeof(resource) = 'object' and length(resource::text) <= 2000),
  -- The deadline, or the dates it is about, for the task's due date and the clash check.
  starts_on   date check (starts_on between '2000-01-01' and '2200-12-31'),
  ends_on     date check (ends_on between '2000-01-01' and '2200-12-31'),
  status      text not null default 'new' check (status in ('new', 'done', 'dismissed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  constraint suggestions_range check (ends_on is null or (starts_on is not null and ends_on >= starts_on)),
  -- Not partial: a dismissed or deleted card still stops the same item coming back.
  constraint suggestions_source_once unique (user_id, source_kind, source_ref)
);
create index suggestions_user_new_idx on public.suggestions (user_id, noticed_at desc)
  where deleted_at is null;

create trigger suggestions_set_updated_at before update on public.suggestions
  for each row execute function public.set_updated_at();

alter table public.suggestions enable row level security;
create policy suggestions_select_own on public.suggestions
  for select to authenticated using (user_id = (select auth.uid()));
create policy suggestions_insert_own on public.suggestions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy suggestions_update_own on public.suggestions
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.suggestions from anon, authenticated;
grant select, insert, update on public.suggestions to authenticated;
