-- Run once in Supabase Dashboard → SQL Editor.
-- This stores only public nicknames and daily step totals for the leaderboard.

create table if not exists public.leaderboard_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (display_name = btrim(display_name) and display_name ~ '^[A-Za-z0-9 _-]{3,18}$'),
  created_at timestamptz not null default now()
);

create unique index if not exists leaderboard_profiles_display_name_lower_idx
  on public.leaderboard_profiles (lower(display_name));

create table if not exists public.step_entries (
  user_id uuid not null references auth.users(id) on delete cascade,
  step_date date not null,
  step_count integer not null check (step_count between 0 and 100000),
  updated_at timestamptz not null default now(),
  primary key (user_id, step_date)
);

alter table public.leaderboard_profiles enable row level security;
alter table public.step_entries enable row level security;

grant select, insert, update, delete on public.leaderboard_profiles to authenticated;
grant select, insert, update, delete on public.step_entries to authenticated;

drop policy if exists "read own leaderboard profile" on public.leaderboard_profiles;
drop policy if exists "create own leaderboard profile" on public.leaderboard_profiles;
drop policy if exists "update own leaderboard profile" on public.leaderboard_profiles;
drop policy if exists "leave leaderboard" on public.leaderboard_profiles;
create policy "read own leaderboard profile" on public.leaderboard_profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "create own leaderboard profile" on public.leaderboard_profiles
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own leaderboard profile" on public.leaderboard_profiles
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "leave leaderboard" on public.leaderboard_profiles
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "read own step entries" on public.step_entries;
drop policy if exists "write own step entries" on public.step_entries;
drop policy if exists "update own step entries" on public.step_entries;
drop policy if exists "delete own step entries" on public.step_entries;
create policy "read own step entries" on public.step_entries
  for select to authenticated using (user_id = (select auth.uid()));
create policy "write own step entries" on public.step_entries
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and step_date <= current_date + 1
    and step_date >= current_date - 7
  );
create policy "update own step entries" on public.step_entries
  for update to authenticated using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and step_date <= current_date + 1
    and step_date >= current_date - 7
  );
create policy "delete own step entries" on public.step_entries
  for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.get_weekly_leaderboard(week_start date)
returns table (place bigint, display_name text, step_total bigint, is_you boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    row_number() over (order by sum(s.step_count) desc, p.display_name asc) as place,
    p.display_name,
    sum(s.step_count)::bigint as step_total,
    (p.user_id = (select auth.uid())) as is_you
  from public.leaderboard_profiles as p
  join public.step_entries as s on s.user_id = p.user_id
  where s.step_date >= week_start
    and s.step_date < week_start + 7
    and week_start >= date_trunc('week', current_date)::date - 1
    and week_start <= current_date + 1
  group by p.user_id, p.display_name
  order by sum(s.step_count) desc, p.display_name asc
  limit 50;
$$;

revoke all on function public.get_weekly_leaderboard(date) from public;
grant execute on function public.get_weekly_leaderboard(date) to authenticated;
