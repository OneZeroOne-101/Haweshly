-- Daily savings (goal contributions), spend diary, savings graph cycle, avatar URL, storage bucket.

alter table public.profiles
  add column if not exists savings_cycle_start date not null default (timezone('utc', now()))::date;

alter table public.profiles
  add column if not exists avatar_url text;

comment on column public.profiles.savings_cycle_start is 'First calendar day of current 31-day savings graph (day 0); advance when cycle completes.';

-- ---------------------------------------------------------------------------
-- daily_savings: total JOD moved into goals on a calendar day (device-local date string stored as date)
-- ---------------------------------------------------------------------------
create table if not exists public.daily_savings (
  user_id uuid not null references auth.users (id) on delete cascade,
  saved_on date not null,
  amount_jod numeric(14, 2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, saved_on)
);

create index if not exists daily_savings_user_saved_idx on public.daily_savings (user_id, saved_on desc);

alter table public.daily_savings enable row level security;

drop policy if exists "daily_savings_select_own" on public.daily_savings;
create policy "daily_savings_select_own"
  on public.daily_savings for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "daily_savings_insert_own" on public.daily_savings;
create policy "daily_savings_insert_own"
  on public.daily_savings for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "daily_savings_update_own" on public.daily_savings;
create policy "daily_savings_update_own"
  on public.daily_savings for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update on public.daily_savings to authenticated;

-- ---------------------------------------------------------------------------
-- daily_spend_logs: optional daily purchase entries (from 17:00 prompt)
-- ---------------------------------------------------------------------------
create table if not exists public.daily_spend_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  logged_on date not null,
  item_description text not null,
  amount_jod numeric(14, 2) not null check (amount_jod >= 0),
  created_at timestamptz not null default now()
);

create index if not exists daily_spend_logs_user_logged_idx on public.daily_spend_logs (user_id, logged_on desc);

alter table public.daily_spend_logs enable row level security;

drop policy if exists "daily_spend_logs_select_own" on public.daily_spend_logs;
create policy "daily_spend_logs_select_own"
  on public.daily_spend_logs for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "daily_spend_logs_insert_own" on public.daily_spend_logs;
create policy "daily_spend_logs_insert_own"
  on public.daily_spend_logs for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "daily_spend_logs_delete_own" on public.daily_spend_logs;
create policy "daily_spend_logs_delete_own"
  on public.daily_spend_logs for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, delete on public.daily_spend_logs to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: public avatars bucket (path: {user_id}/avatar.jpg)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "avatars_select_public" on storage.objects;
create policy "avatars_select_public"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "avatars_insert_own" on storage.objects;
create policy "avatars_insert_own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and split_part(name, '/', 1) = auth.uid()::text
  );

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and split_part(name, '/', 1) = auth.uid()::text
  );

drop policy if exists "avatars_delete_own" on storage.objects;
create policy "avatars_delete_own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and split_part(name, '/', 1) = auth.uid()::text
  );
