-- The hosted project grants nothing on new tables, so the v1 schema, which only took away the
-- extra privileges, left signed-in users unable to read or write anything (42501).
-- Grants only open the table: row level security still limits every row to its owner.

grant select, insert, update, delete on
  public.tasks,
  public.transactions,
  public.budgets,
  public.savings_goals,
  public.notes,
  public.water_logs,
  public.meal_logs,
  public.habits,
  public.habit_logs,
  public.focus_sessions,
  public.daily_cache
to authenticated;

-- Read only. The v1 schema already grants UPDATE on the user_settings columns a user may change.
grant select on public.user_settings, public.ai_usage_daily, public.news_digests to authenticated;
