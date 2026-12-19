-- Staff accounts are created by a city admin. Self-signup always produces a citizen,
-- and only a city admin (or the service role / SQL editor) can change a profile's role.
create or replace function public.guard_profile_role_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and coalesce((select role::text from public.profiles where id = (select auth.uid())), '') <> 'city_admin'
     and coalesce(auth.role(), '') <> 'service_role'
     and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Only a city administrator can change account roles.';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_role_change on public.profiles;
create trigger profiles_guard_role_change before update of role on public.profiles
for each row execute procedure public.guard_profile_role_change();
