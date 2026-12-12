-- What a meal was made of: for each item its grams and where its calories came from
-- ('table', 'ai' or 'manual'). Null for calories typed by hand and for meals saved before this.
-- No grants change: the table's grants cover the new column.
alter table public.meal_logs
  add column items jsonb
  constraint meal_logs_items_check check (
    items is null
    or case
      when jsonb_typeof(items) = 'array'
        then jsonb_array_length(items) between 1 and 30 and pg_column_size(items) <= 32768
      else false
    end
  );

-- The app changes a saved meal's total without sending items, so the old breakdown would no
-- longer add up to it. It is cleared rather than left wrong.
create or replace function public.clear_stale_meal_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.calories is distinct from old.calories and new.items is not distinct from old.items then
    new.items := null;
  end if;
  return new;
end;
$$;

-- New functions are executable by everyone by default; this one is only ever run by the trigger.
revoke execute on function public.clear_stale_meal_items() from public, anon, authenticated;

create trigger meal_logs_clear_stale_items before update on public.meal_logs
  for each row execute function public.clear_stale_meal_items();
