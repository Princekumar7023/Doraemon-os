-- These rows can now be edited, so each records when it last changed (tasks and notes already do).
-- The database sets it with a trigger and the app never sends it, so the app works with or without
-- this migration. No grants change: a trigger may set a column the role cannot update itself.
alter table public.transactions  add column updated_at timestamptz not null default now();
alter table public.water_logs    add column updated_at timestamptz not null default now();
alter table public.meal_logs     add column updated_at timestamptz not null default now();
alter table public.user_settings add column updated_at timestamptz not null default now();

-- Rows that already exist have not been edited.
update public.transactions  set updated_at = created_at;
update public.water_logs    set updated_at = created_at;
update public.meal_logs     set updated_at = created_at;
update public.user_settings set updated_at = created_at;

create trigger transactions_set_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();
create trigger water_logs_set_updated_at before update on public.water_logs
  for each row execute function public.set_updated_at();
create trigger meal_logs_set_updated_at before update on public.meal_logs
  for each row execute function public.set_updated_at();
create trigger user_settings_set_updated_at before update on public.user_settings
  for each row execute function public.set_updated_at();
