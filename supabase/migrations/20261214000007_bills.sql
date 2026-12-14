-- Bills and their due dates, and the one step that pays one.

create table public.bills (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  name         text not null check (name = btrim(name) and length(name) between 1 and 80),
  amount       numeric(12, 2) check (amount > 0),
  -- The next unpaid date, and the first one: a repeating bill's days are counted from the first, so
  -- that one due on the 31st comes back to the 31st after a short month.
  due_on       date not null check (due_on between '2000-01-01' and '2200-12-31'),
  first_due_on date not null check (first_due_on >= '2000-01-01'),
  repeat_rule  text not null default 'monthly' check (repeat_rule in ('none', 'weekly', 'monthly', 'yearly')),
  remind_days  smallint not null default 1 check (remind_days in (0, 1, 3)),
  remind_style text not null default 'alarm' check (remind_style in ('banner', 'alarm')),
  category     text not null default 'Bills' check (category in ('Food', 'Transport', 'Bills', 'Shopping',
                 'Health', 'Education', 'Entertainment', 'Rent', 'Savings', 'Other')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- A bill paid for the last time is archived; a removed one is deleted.
  archived_at  timestamptz,
  deleted_at   timestamptz,
  constraint bills_due_after_first check (due_on >= first_due_on)
);
create index bills_user_due_idx on public.bills (user_id, due_on)
  where deleted_at is null and archived_at is null;

create trigger bills_set_updated_at before update on public.bills
  for each row execute function public.set_updated_at();

alter table public.bills enable row level security;
create policy bills_select_own on public.bills
  for select to authenticated using (user_id = (select auth.uid()));
create policy bills_insert_own on public.bills
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy bills_update_own on public.bills
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.bills from anon, authenticated;
grant select, insert, update on public.bills to authenticated;

-- "Mark as paid": the expense and the bill's next date are saved together or not at all. The entry's
-- id is chosen on the phone, so a retry after a lost reply does nothing more. `p_due_on` is the date
-- being paid: a second tap from a list that is out of date is refused, not paid twice.
create function public.pay_bill(
  p_bill_id        uuid,
  p_due_on         date,
  p_next_due_on    date,
  p_transaction_id uuid,
  p_amount         numeric,
  p_category       text,
  p_note           text,
  p_account_id     uuid,
  p_occurred_on    date
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  bill public.bills%rowtype;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select * into bill from public.bills b where b.id = p_bill_id and b.user_id = uid for update;
  if not found then
    raise exception 'no such bill' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.transactions t where t.id = p_transaction_id and t.user_id = uid) then
    return;
  end if;
  if bill.deleted_at is not null or bill.archived_at is not null or bill.due_on <> p_due_on then
    raise exception 'this bill has already moved on' using errcode = '55000';
  end if;
  if bill.repeat_rule <> 'none' and (p_next_due_on is null or p_next_due_on <= bill.due_on) then
    raise exception 'the next date must be later' using errcode = '22023';
  end if;

  insert into public.transactions (id, kind, amount, category, note, account_id, occurred_on, source)
  values (p_transaction_id, 'expense', p_amount, p_category, p_note, p_account_id, p_occurred_on, 'manual');

  if bill.repeat_rule = 'none' then
    update public.bills b set archived_at = now() where b.id = bill.id;
  else
    update public.bills b set due_on = p_next_due_on where b.id = bill.id;
  end if;
end;
$$;

revoke execute on function public.pay_bill(uuid, date, date, uuid, numeric, text, text, uuid, date) from public, anon;
grant execute on function public.pay_bill(uuid, date, date, uuid, numeric, text, text, uuid, date) to authenticated;
