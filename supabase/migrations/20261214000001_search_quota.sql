-- Web search (Tavily): a monthly cap, counted by India's month.
-- One row per user and month, written only by the two functions below, as with ai_usage_daily.
-- No deleted_at: nobody can delete a row, and a count is never removed.

create table public.search_usage_monthly (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  month      date not null check (extract(day from month) = 1),
  calls      int not null default 0 check (calls >= 0),
  created_at timestamptz not null default now(),
  primary key (user_id, month)
);

alter table public.search_usage_monthly enable row level security;

create policy search_usage_monthly_select_own on public.search_usage_monthly
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.search_usage_monthly from anon, authenticated;
grant select on public.search_usage_monthly to authenticated;

-- The cap is for the whole app, not per user: every search comes out of the one Tavily account.
-- The lock makes "count, then add" safe when two requests arrive together.
create function public.consume_search_quota()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid        uuid := auth.uid();
  this_month date := date_trunc('month', now() at time zone 'Asia/Kolkata')::date;
  used       bigint;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('doraemon.search_quota'));

  select coalesce(sum(s.calls), 0) into used
  from public.search_usage_monthly s
  where s.month = this_month;

  if used >= 900 then
    return false;
  end if;

  insert into public.search_usage_monthly as s (user_id, month, calls)
  values (uid, this_month, 1)
  on conflict (user_id, month) do update set calls = s.calls + 1;

  return true;
end;
$$;

-- Gives back one search that failed.
create function public.refund_search_quota()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  update public.search_usage_monthly s
  set calls = s.calls - 1
  where s.user_id = uid
    and s.month = date_trunc('month', now() at time zone 'Asia/Kolkata')::date
    and s.calls > 0;
end;
$$;

revoke execute on function public.consume_search_quota() from public, anon;
revoke execute on function public.refund_search_quota() from public, anon;
grant execute on function public.consume_search_quota() to authenticated;
grant execute on function public.refund_search_quota() to authenticated;
