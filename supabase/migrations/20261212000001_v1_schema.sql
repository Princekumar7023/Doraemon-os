-- Doraemon V1 schema.
-- Rules: every user-owned table has user_id (default auth.uid()), RLS on, owner-only policies.
-- Clients reach the database as `authenticated` (signed in) or `anon` (no session).
-- `anon` gets nothing at all; `authenticated` gets only what the policies allow.

-- ============================================================================ helpers

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ============================================================================ tables

-- user_settings: one row per user, created by trigger on auth.users.
create table public.user_settings (
  user_id       uuid primary key default auth.uid() references auth.users on delete cascade,
  timezone      text not null default 'Asia/Kolkata'
                check (timezone <> '' and (now() at time zone timezone) is not null),
  currency      text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  water_goal_ml int  not null default 3000 check (water_goal_ml between 1 and 20000),
  calorie_goal  int  not null default 2000 check (calorie_goal between 1 and 20000),
  briefing_time text not null default '08:00' check (briefing_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  ai_daily_cap  int  not null default 100 check (ai_daily_cap >= 0),
  interests     text not null default 'technology, money, health, productivity'
                check (length(interests) <= 500),
  created_at    timestamptz not null default now()
);

create table public.tasks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  title      text not null check (length(btrim(title)) between 1 and 500),
  notes      text check (length(notes) <= 10000),
  due_at     timestamptz,
  priority   smallint not null default 2 check (priority between 1 and 3),
  done_at    timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id) -- target of same-owner foreign keys
);
create index tasks_user_due_idx on public.tasks (user_id, due_at) where deleted_at is null;

create table public.transactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  kind        text not null check (kind in ('expense', 'income')),
  amount      numeric(12, 2) not null check (amount > 0),
  category    text not null,
  note        text check (length(note) <= 1000),
  occurred_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  source      text not null default 'manual' check (source in ('manual', 'ai')),
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  constraint transactions_category_check check (
    (kind = 'expense' and category in ('Food', 'Transport', 'Bills', 'Shopping', 'Health',
                                       'Education', 'Entertainment', 'Rent', 'Savings', 'Other'))
    or (kind = 'income' and category in ('Salary', 'Freelance', 'Gift', 'Other'))
  )
);
create index transactions_user_day_idx on public.transactions (user_id, occurred_on) where deleted_at is null;

create table public.budgets (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  category      text not null check (category in ('Food', 'Transport', 'Bills', 'Shopping', 'Health',
                                                  'Education', 'Entertainment', 'Rent', 'Savings', 'Other')),
  monthly_limit numeric(12, 2) not null check (monthly_limit > 0),
  created_at    timestamptz not null default now(),
  unique (user_id, category)
);

create table public.savings_goals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null check (length(btrim(name)) between 1 and 200),
  target     numeric(12, 2) not null check (target > 0),
  saved      numeric(12, 2) not null default 0 check (saved >= 0),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index savings_goals_user_idx on public.savings_goals (user_id);

create table public.notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  title      text not null default '' check (length(title) <= 500),
  body       text not null default '' check (length(body) <= 100000),
  folder     text not null default 'Inbox' check (length(btrim(folder)) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index notes_user_updated_idx on public.notes (user_id, updated_at desc) where deleted_at is null;

create table public.water_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  ml         int not null check (ml > 0 and ml <= 5000),
  logged_at  timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index water_logs_user_logged_idx on public.water_logs (user_id, logged_at);

create table public.meal_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  description text not null check (length(btrim(description)) between 1 and 1000),
  calories    int not null check (calories >= 0 and calories <= 20000),
  estimated   boolean not null default true,
  logged_at   timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
create index meal_logs_user_logged_idx on public.meal_logs (user_id, logged_at);

create table public.habits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 200),
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (id, user_id) -- target of same-owner foreign keys
);
create index habits_user_idx on public.habits (user_id);

-- The composite foreign key makes a log reference only a habit of the same owner
-- (foreign-key checks ignore RLS, so a plain habit_id key would accept another user's habit).
create table public.habit_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  habit_id   uuid not null,
  day        date not null,
  created_at timestamptz not null default now(),
  unique (habit_id, day),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);
create index habit_logs_user_day_idx on public.habit_logs (user_id, day);

create table public.focus_sessions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  task_id    uuid,
  minutes    int not null check (minutes > 0 and minutes <= 600),
  started_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete set null (task_id)
);
create index focus_sessions_user_started_idx on public.focus_sessions (user_id, started_at);
create index focus_sessions_task_idx on public.focus_sessions (task_id);

create table public.daily_cache (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  kind       text not null check (length(kind) between 1 and 50),
  day        date not null,
  payload    jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, day)
);

-- Written only by consume_ai_quota()/refund_ai_quota(); clients may read their own row.
create table public.ai_usage_daily (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  day        date not null,
  calls      int not null default 0 check (calls >= 0),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- Shared per-day news cache. No user_id. Written only by the news-digest Edge Function
-- (service role); signed-in users may read it.
create table public.news_digests (
  day        date primary key,
  items      jsonb not null,
  created_at timestamptz not null default now()
);

-- ============================================================================ updated_at triggers

create trigger tasks_set_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();
create trigger notes_set_updated_at before update on public.notes
  for each row execute function public.set_updated_at();

-- ============================================================================ new-user trigger

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_settings (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================ RLS

alter table public.user_settings  enable row level security;
alter table public.tasks          enable row level security;
alter table public.transactions   enable row level security;
alter table public.budgets        enable row level security;
alter table public.savings_goals  enable row level security;
alter table public.notes          enable row level security;
alter table public.water_logs     enable row level security;
alter table public.meal_logs      enable row level security;
alter table public.habits         enable row level security;
alter table public.habit_logs     enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.daily_cache    enable row level security;
alter table public.ai_usage_daily enable row level security;
alter table public.news_digests   enable row level security;

-- Owner-only select/insert/update/delete for the ordinary user tables.
do $$
declare
  t text;
begin
  foreach t in array array[
    'tasks', 'transactions', 'budgets', 'savings_goals', 'notes', 'water_logs',
    'meal_logs', 'habits', 'habit_logs', 'focus_sessions', 'daily_cache'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
      t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))',
      t || '_delete_own', t);
  end loop;
end;
$$;

-- user_settings: the row is created by the trigger and removed with the user, so clients
-- may only read and update it (and ai_daily_cap is not client-writable, see grants below).
create policy user_settings_select_own on public.user_settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy user_settings_update_own on public.user_settings
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ai_usage_daily: read own only.
create policy ai_usage_daily_select_own on public.ai_usage_daily
  for select to authenticated using (user_id = (select auth.uid()));

-- news_digests: read only, for signed-in users.
create policy news_digests_select_authenticated on public.news_digests
  for select to authenticated using (true);

-- ============================================================================ grants
-- Supabase grants ALL on public tables to anon and authenticated by default. Narrow that:
-- anon gets nothing; authenticated never gets TRUNCATE (it ignores RLS), REFERENCES or TRIGGER.

revoke all on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- Future tables created by migrations (run as postgres) start the same way.
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon;

revoke insert, update, delete on public.user_settings from authenticated;
grant update (timezone, currency, water_goal_ml, calorie_goal, briefing_time, interests)
  on public.user_settings to authenticated;

revoke insert, update, delete on public.ai_usage_daily from authenticated;
revoke insert, update, delete on public.news_digests from authenticated;

-- ============================================================================ AI quota
-- Atomic per-user daily counter, keyed by the date in the user's own time zone.
-- Returns false (and does not increment) once calls >= ai_daily_cap.

create or replace function public.consume_ai_quota()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid   uuid := auth.uid();
  cap   int;
  tz    text;
  today date;
  n     int;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select s.ai_daily_cap, s.timezone into cap, tz
  from public.user_settings s
  where s.user_id = uid;

  cap := coalesce(cap, 100);
  tz  := coalesce(tz, 'Asia/Kolkata');

  if cap <= 0 then
    return false;
  end if;

  today := (now() at time zone tz)::date;

  insert into public.ai_usage_daily as u (user_id, day, calls)
  values (uid, today, 1)
  on conflict (user_id, day) do update
    set calls = u.calls + 1
    where u.calls < cap
  returning u.calls into n;

  return n is not null;
end;
$$;

-- Gives back one call, e.g. when the provider failed after the quota was consumed.
create or replace function public.refund_ai_quota()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  tz  text;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select s.timezone into tz from public.user_settings s where s.user_id = uid;
  tz := coalesce(tz, 'Asia/Kolkata');

  update public.ai_usage_daily u
  set calls = u.calls - 1
  where u.user_id = uid
    and u.day = (now() at time zone tz)::date
    and u.calls > 0;
end;
$$;

-- ============================================================================ function privileges
-- Functions are executable by PUBLIC by default. Only the quota functions are callable,
-- and only by signed-in users.

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.consume_ai_quota() to authenticated;
grant execute on function public.refund_ai_quota()  to authenticated;
