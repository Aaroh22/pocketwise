create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  description text not null check(length(trim(description)) between 1 and 160),
  amount numeric(12,2) not null check(amount>0 and amount<=10000000),
  category text not null check(category in ('Food','Transport','Shopping','Bills','Study','Health','Entertainment','Other')),
  date date not null,
  created_at timestamptz not null default now()
);
create index if not exists expenses_user_date on public.expenses(user_id,date desc,id desc);

create table if not exists public.budgets (
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check(month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount numeric(12,2) not null check(amount>0 and amount<=10000000),
  primary key(user_id,month)
);
create table if not exists public.chat_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  calls integer not null default 0,
  primary key(user_id,day)
);

alter table public.expenses enable row level security;
alter table public.budgets enable row level security;
alter table public.chat_usage enable row level security;

revoke all on public.expenses,public.budgets,public.chat_usage from public,anon,authenticated;
grant select,insert,update,delete on public.expenses,public.budgets to authenticated;

create policy "Own expenses" on public.expenses for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "Own budgets" on public.budgets for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

-- Only this function may change usage counts on behalf of a signed-in account.
create or replace function public.consume_chat_quota() returns boolean
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
  if auth.uid() is null then return false;end if;
  insert into public.chat_usage(user_id,day,calls)
    values(auth.uid(),(now() at time zone 'Asia/Kolkata')::date,1)
    on conflict(user_id,day) do update set calls=chat_usage.calls+1
      where chat_usage.calls<30 returning calls into n;
  return n is not null;
end;
$$;
revoke all on function public.consume_chat_quota() from public,anon;
grant execute on function public.consume_chat_quota() to authenticated;
