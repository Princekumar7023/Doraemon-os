-- One switch for each kind of reminder, kept with the other settings (briefing_time is already
-- there). All on by default, as the V1 design says. The reminders themselves are local
-- notifications on the phone: nothing is sent from the server.
alter table public.user_settings
  add column task_reminders    boolean not null default true,
  add column briefing_reminder boolean not null default true,
  add column water_reminders   boolean not null default true,
  add column budget_alerts     boolean not null default true;

-- user_settings grants UPDATE column by column, so new columns have to be named.
grant update (task_reminders, briefing_reminder, water_reminders, budget_alerts)
  on public.user_settings to authenticated;
