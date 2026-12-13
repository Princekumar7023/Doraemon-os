-- Budgets gain an optional whole-month ("Overall") budget and soft delete. The savings goal gains
-- an optional target date, and there is at most one live goal for each user.
-- Both tables already have RLS, owner-only policies and their grants (v1 schema and
-- client_grants); table-wide grants cover the new columns.

alter table public.budgets
  add column deleted_at timestamptz,
  drop constraint budgets_category_check,
  add constraint budgets_category_check check (
    category in ('Overall', 'Food', 'Transport', 'Bills', 'Shopping', 'Health',
                 'Education', 'Entertainment', 'Rent', 'Savings', 'Other')
  );

alter table public.savings_goals add column target_date date;

create unique index savings_goals_one_live_idx on public.savings_goals (user_id)
  where deleted_at is null;
