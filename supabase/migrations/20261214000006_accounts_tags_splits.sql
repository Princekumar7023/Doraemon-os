-- Accounts (typed in by hand, no bank linking), and on each entry an optional account, up to five
-- tags and an optional split into parts. Everything here only adds: rows made before, and the app
-- already installed, keep working.

create table public.accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users on delete cascade,
  name            text not null check (name = btrim(name) and length(name) between 1 and 40),
  kind            text not null default 'other' check (kind in ('cash', 'bank', 'upi', 'wallet', 'other')),
  opening_balance numeric(12, 2) not null default 0
    check (opening_balance between -1000000000 and 1000000000),
  is_default      boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  constraint accounts_default_stays check (not is_default or deleted_at is null),
  -- Lets an entry name an account together with its owner.
  unique (id, user_id)
);
create unique index accounts_one_default_idx on public.accounts (user_id) where is_default;
create unique index accounts_name_idx on public.accounts (user_id, lower(name)) where deleted_at is null;

create trigger accounts_set_updated_at before update on public.accounts
  for each row execute function public.set_updated_at();

-- Which account is the default is settled when it is made: it cannot be handed on or dropped.
create function public.keep_default_account()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'the default account cannot be changed' using errcode = '23514';
end;
$$;
revoke execute on function public.keep_default_account() from public, anon, authenticated;

create trigger accounts_keep_default before update on public.accounts
  for each row when (old.is_default is distinct from new.is_default)
  execute function public.keep_default_account();

-- No delete: an account is only ever soft deleted.
alter table public.accounts enable row level security;
create policy accounts_select_own on public.accounts
  for select to authenticated using (user_id = (select auth.uid()));
create policy accounts_insert_own on public.accounts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy accounts_update_own on public.accounts
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.accounts from anon, authenticated;
grant select, insert, update on public.accounts to authenticated;

-- "Cash", for everyone there already is and everyone made from now on.
insert into public.accounts (user_id, name, kind, is_default)
select id, 'Cash', 'cash', true from auth.users
on conflict do nothing;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_settings (user_id) values (new.id)
  on conflict (user_id) do nothing;
  insert into public.accounts (user_id, name, kind, is_default)
  values (new.id, 'Cash', 'cash', true)
  on conflict do nothing;
  return new;
end;
$$;

-- At most five tags, each a single word without "#" or a comma, none twice whatever its capitals.
create function public.valid_tags(p_tags text[])
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if cardinality(p_tags) = 0 then
    return true;
  end if;
  if array_ndims(p_tags) <> 1 or cardinality(p_tags) > 5 or array_position(p_tags, null) is not null then
    return false;
  end if;
  return (
    select bool_and(length(t) between 1 and 30 and t !~ '[[:space:]#,]')
      and count(distinct lower(t)) = count(*)
    from unnest(p_tags) as u(t)
  );
end;
$$;

-- No split, or 2 to 5 parts, each with a category of the entry's kind and an amount above nothing,
-- in whole paise, adding up to the entry's amount exactly.
create function public.valid_splits(p_splits jsonb, p_kind text, p_total numeric)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  part    jsonb;
  amount  numeric;
  total   numeric := 0;
  allowed text[] := case p_kind
    when 'expense' then array['Food', 'Transport', 'Bills', 'Shopping', 'Health', 'Education',
                              'Entertainment', 'Rent', 'Savings', 'Other']
    else array['Salary', 'Freelance', 'Gift', 'Other']
  end;
begin
  if p_splits is null then
    return true;
  end if;
  -- One check at a time: SQL promises no order within one expression.
  if jsonb_typeof(p_splits) <> 'array' then
    return false;
  end if;
  if jsonb_array_length(p_splits) not between 2 and 5 then
    return false;
  end if;
  for part in select value from jsonb_array_elements(p_splits) loop
    if jsonb_typeof(part) <> 'object' then
      return false;
    end if;
    if jsonb_typeof(part -> 'amount') is distinct from 'number'
      or jsonb_typeof(part -> 'category') is distinct from 'string' then
      return false;
    end if;
    amount := (part ->> 'amount')::numeric;
    if amount <= 0 or amount <> round(amount, 2) or not (part ->> 'category') = any (allowed) then
      return false;
    end if;
    total := total + amount;
  end loop;
  return total = p_total;
end;
$$;

-- A check constraint runs its function as the one writing the row.
revoke execute on function public.valid_tags(text[]) from public, anon;
revoke execute on function public.valid_splits(jsonb, text, numeric) from public, anon;
grant execute on function public.valid_tags(text[]) to authenticated, service_role;
grant execute on function public.valid_splits(jsonb, text, numeric) to authenticated, service_role;

alter table public.transactions
  add column account_id uuid,
  add column tags       text[] not null default '{}',
  add column splits     jsonb,
  -- With the owner, so that an entry can never name someone else's account.
  add constraint transactions_account_fk
    foreign key (account_id, user_id) references public.accounts (id, user_id),
  add constraint transactions_tags_check check (public.valid_tags(tags)),
  add constraint transactions_splits_check check (public.valid_splits(splits, kind, amount));
