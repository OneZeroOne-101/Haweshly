-- Haweshly: login by email, username, or member_id; signup stores username + member_id on profiles.

alter table public.profiles
  add column if not exists username text;

alter table public.profiles
  add column if not exists member_id text;

create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username))
  where username is not null;

create unique index if not exists profiles_member_id_uidx
  on public.profiles (member_id)
  where member_id is not null;

-- ---------------------------------------------------------------------------
-- New user: fill profile from auth metadata (set by app on signUp)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := nullif(trim(new.raw_user_meta_data->>'name'), '');
  v_username text := nullif(lower(trim(new.raw_user_meta_data->>'username')), '');
  v_member text := nullif(trim(new.raw_user_meta_data->>'member_id'), '');
  v_salary_raw text := nullif(trim(new.raw_user_meta_data->>'monthly_salary'), '');
  v_salary numeric(14, 2);
begin
  if v_salary_raw is null or v_salary_raw = '' then
    v_salary := null;
  else
    begin
      v_salary := v_salary_raw::numeric(14, 2);
    exception
      when others then
        v_salary := null;
    end;
  end if;

  insert into public.profiles (id, display_name, monthly_salary, username, member_id)
  values (
    new.id,
    coalesce(v_name, split_part(new.email, '@', 1)),
    v_salary,
    v_username,
    v_member
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Resolve "email or username" to canonical email for signInWithPassword
-- (username = profiles.username; also allow exact member_id match)
-- ---------------------------------------------------------------------------
create or replace function public.resolve_login_identifier(identifier text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v text := trim(identifier);
  r text;
begin
  if v is null or v = '' then
    return null;
  end if;

  select u.email::text into r
  from auth.users u
  where lower(u.email) = lower(v)
  limit 1;

  if r is not null then
    return r;
  end if;

  select u.email::text into r
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.username is not null
    and lower(p.username) = lower(v)
  limit 1;

  if r is not null then
    return r;
  end if;

  select u.email::text into r
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.member_id is not null
    and p.member_id = v
  limit 1;

  return r;
end;
$$;

grant execute on function public.resolve_login_identifier(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Pre-signup: ensure username and member_id are not already used on profiles
-- ---------------------------------------------------------------------------
create or replace function public.signup_identifiers_available(p_username text, p_member_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1
    from public.profiles p
    where p.username is not null
      and lower(p.username) = lower(trim(p_username))
  )
  and not exists (
    select 1
    from public.profiles p2
    where p2.member_id is not null
      and p2.member_id = trim(p_member_id)
  );
$$;

grant execute on function public.signup_identifiers_available(text, text) to anon, authenticated;
