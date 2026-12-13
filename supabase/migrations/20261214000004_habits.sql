-- Habits: an icon, an optional daily reminder, and soft delete on habits and their days.
-- Additive: the tables, their row level security and grants are from the earlier migrations.
alter table public.habits
  add column icon        text not null default 'barbell' check (length(icon) between 1 and 40),
  add column remind_time text check (remind_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  add column updated_at  timestamptz not null default now(),
  add column deleted_at  timestamptz;

create trigger habits_set_updated_at before update on public.habits
  for each row execute function public.set_updated_at();

-- One row per habit and India date, as before (unique habit_id, day). Unticking sets deleted_at;
-- ticking again clears it on the same row.
alter table public.habit_logs add column deleted_at timestamptz;
