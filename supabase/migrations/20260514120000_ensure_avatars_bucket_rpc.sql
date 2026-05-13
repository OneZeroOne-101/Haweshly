-- Callable from the app (authenticated) to create the `avatars` storage bucket if migrations were never applied.
-- Runs with definer rights so inserts into storage.buckets succeed.

create or replace function public.ensure_avatars_bucket()
returns void
language plpgsql
security definer
set search_path = public, storage
as $$
begin
  insert into storage.buckets (id, name, public)
  values ('avatars', 'avatars', true)
  on conflict (id) do update set public = excluded.public;
end;
$$;

comment on function public.ensure_avatars_bucket() is 'Creates public Storage bucket avatars when missing (fixes client "Bucket not found").';

revoke all on function public.ensure_avatars_bucket() from public;
grant execute on function public.ensure_avatars_bucket() to authenticated;
