-- Repeating tasks and the reminder's style. Additive: the app already installed keeps working.
-- A repeating task is one row: completing it moves due_at to the next occurrence, counted from
-- repeat_anchor (the first date chosen), so a task on the 31st returns to the 31st after February.
alter table public.tasks
  add column repeat_rule   text not null default 'none'
    check (repeat_rule in ('none', 'daily', 'weekly', 'weekdays', 'monthly')),
  add column repeat_anchor timestamptz,
  add column remind_style  text not null default 'alarm' check (remind_style in ('banner', 'alarm'));
