-- Health 2.0: the health profile, weight and workout logs, and macros on meals.

-- One row per user. The phone computes BMI and targets from it; nothing here is derived.
create table public.health_profiles (
  user_id       uuid primary key default auth.uid() references auth.users on delete cascade,
  sex           text not null check (sex in ('male', 'female')),
  birth_year    int not null check (birth_year between 1900 and 2100),
  height_cm     numeric(4, 1) not null check (height_cm between 50 and 272),
  weight_kg     numeric(4, 1) not null check (weight_kg between 2 and 500),
  activity      text not null check (activity in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  goal          text not null check (goal in ('lose', 'maintain', 'gain')),
  -- A calorie target the user typed over the computed one; null means "use the computed one".
  kcal_override int check (kcal_override between 1 and 20000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

create table public.weight_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  kg         numeric(4, 1) not null check (kg between 2 and 500),
  -- The India day it was weighed.
  logged_on  date not null default (now() at time zone 'Asia/Kolkata')::date
             check (logged_on between '2000-01-01' and '2200-12-31'),
  note       text check (length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index weight_logs_user_day_idx on public.weight_logs (user_id, logged_on desc)
  where deleted_at is null;

create table public.workout_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  kind        text not null check (kind in ('walk', 'run', 'gym', 'yoga', 'cycle', 'other')),
  minutes     int not null check (minutes between 1 and 1440),
  -- Typed by the user; the app never works it out.
  kcal_burned int check (kcal_burned between 0 and 10000),
  logged_on   date not null default (now() at time zone 'Asia/Kolkata')::date
              check (logged_on between '2000-01-01' and '2200-12-31'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index workout_logs_user_day_idx on public.workout_logs (user_id, logged_on desc)
  where deleted_at is null;

create trigger health_profiles_set_updated_at before update on public.health_profiles
  for each row execute function public.set_updated_at();
create trigger weight_logs_set_updated_at before update on public.weight_logs
  for each row execute function public.set_updated_at();
create trigger workout_logs_set_updated_at before update on public.workout_logs
  for each row execute function public.set_updated_at();

alter table public.health_profiles enable row level security;
alter table public.weight_logs     enable row level security;
alter table public.workout_logs    enable row level security;

-- Owner only. No delete policy or grant: rows are removed by setting deleted_at.
do $$
declare
  t text;
begin
  foreach t in array array['health_profiles', 'weight_logs', 'workout_logs'] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
      t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update_own', t);
  end loop;
end;
$$;

revoke all on public.health_profiles, public.weight_logs, public.workout_logs from anon, authenticated;
grant select, insert, update on public.health_profiles, public.weight_logs, public.workout_logs
  to authenticated;

-- Macros of a meal, in grams. Null means not known: older meals, and calories typed by hand
-- without them. Table grants already cover new columns.
alter table public.meal_logs
  add column protein_g numeric(6, 1) check (protein_g between 0 and 2000),
  add column carbs_g   numeric(6, 1) check (carbs_g between 0 and 2000),
  add column fat_g     numeric(6, 1) check (fat_g between 0 and 2000),
  add column fibre_g   numeric(6, 1) check (fibre_g between 0 and 2000);

-- As for `items`: when the calories change and the macros were not sent with them, they no longer
-- describe the meal, so they are cleared rather than left wrong.
create or replace function public.clear_stale_meal_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.calories is distinct from old.calories then
    if new.items is not distinct from old.items then
      new.items := null;
    end if;
    if new.protein_g is not distinct from old.protein_g
       and new.carbs_g is not distinct from old.carbs_g
       and new.fat_g is not distinct from old.fat_g
       and new.fibre_g is not distinct from old.fibre_g then
      new.protein_g := null;
      new.carbs_g := null;
      new.fat_g := null;
      new.fibre_g := null;
    end if;
  end if;
  return new;
end;
$$;
