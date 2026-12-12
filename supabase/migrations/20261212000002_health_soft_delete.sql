-- Water and meal entries are undone or deleted by setting deleted_at, never by removing the row.
-- The existing owner-only policies and table grants already cover the new column.
alter table public.water_logs add column deleted_at timestamptz;
alter table public.meal_logs add column deleted_at timestamptz;
