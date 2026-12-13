-- Soft delete on finished focus sessions. Additive: the table, its row level security, its grant
-- and the limit on minutes are from the earlier migrations.
alter table public.focus_sessions
  add column updated_at timestamptz not null default now(),
  add column deleted_at timestamptz;

create trigger focus_sessions_set_updated_at before update on public.focus_sessions
  for each row execute function public.set_updated_at();
