-- CityPulse AI: Citizen profile fields, notification preferences & safe self-update RLS.
-- Additive migration: preserves all existing tables, relationships, and RLS policies.

alter table public.profiles
  add column if not exists neighbourhood text,
  add column if not exists notify_status_updates boolean not null default true,
  add column if not exists notify_sla_alerts boolean not null default true;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    'citizen'::public.app_role
  )
  on conflict (id) do update
    set full_name = coalesce(excluded.full_name, public.profiles.full_name);
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop policy if exists profiles_insert_own_citizen on public.profiles;
create policy profiles_insert_own_citizen on public.profiles
for insert to authenticated
with check (
  id = (select auth.uid())
  and role = 'citizen'::public.app_role
  and department_id is null
);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (
  id = (select auth.uid())
  and role = (select p.role from public.profiles p where p.id = (select auth.uid()))
  and department_id is not distinct from (select p.department_id from public.profiles p where p.id = (select auth.uid()))
);
