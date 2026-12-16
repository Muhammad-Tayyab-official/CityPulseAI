-- CityPulse AI demo role provisioning.
-- Run only after creating the five demo users in Supabase Auth.
-- This updates existing profiles; it does not create Auth users or change RLS.

do $$
declare
  missing_emails text;
  public_works_id uuid;
  sanitation_id uuid;
begin
  select string_agg(required.email, ', ') into missing_emails
  from (values
    ('citizen@citypulse-demo.test'),
    ('inspector@citypulse-demo.test'),
    ('worker@citypulse-demo.test'),
    ('deptadmin@citypulse-demo.test'),
    ('cityadmin@citypulse-demo.test')
  ) as required(email)
  where not exists (
    select 1 from auth.users u where lower(u.email) = required.email
  );

  if missing_emails is not null then
    raise exception 'Create these demo users in Supabase Auth first: %', missing_emails;
  end if;

  select id into public_works_id from public.departments where name = 'Public Works';
  select id into sanitation_id from public.departments where name = 'Sanitation';

  if public_works_id is null or sanitation_id is null then
    raise exception 'Expected departments Public Works and Sanitation were not found. No role assignments were made.';
  end if;

  update public.profiles p
  set role = 'citizen'::public.app_role, department_id = null
  from auth.users u
  where p.id = u.id and lower(u.email) = 'citizen@citypulse-demo.test';

  update public.profiles p
  set role = 'field_inspector'::public.app_role, department_id = public_works_id
  from auth.users u
  where p.id = u.id and lower(u.email) = 'inspector@citypulse-demo.test';

  update public.profiles p
  set role = 'maintenance_worker'::public.app_role, department_id = public_works_id
  from auth.users u
  where p.id = u.id and lower(u.email) = 'worker@citypulse-demo.test';

  update public.profiles p
  set role = 'department_admin'::public.app_role, department_id = sanitation_id
  from auth.users u
  where p.id = u.id and lower(u.email) = 'deptadmin@citypulse-demo.test';

  update public.profiles p
  set role = 'city_admin'::public.app_role, department_id = null
  from auth.users u
  where p.id = u.id and lower(u.email) = 'cityadmin@citypulse-demo.test';

  if (select count(*) from public.profiles p join auth.users u on u.id = p.id
      where lower(u.email) in (
        'citizen@citypulse-demo.test', 'inspector@citypulse-demo.test',
        'worker@citypulse-demo.test', 'deptadmin@citypulse-demo.test',
        'cityadmin@citypulse-demo.test'
      )) <> 5 then
    raise exception 'One or more demo profiles are missing. Check the auth user trigger and profiles table.';
  end if;
end $$;

-- Verification: expected five rows with the roles shown below.
select u.email, p.full_name, p.role, d.name as department
from auth.users u
join public.profiles p on p.id = u.id
left join public.departments d on d.id = p.department_id
where lower(u.email) in (
  'citizen@citypulse-demo.test', 'inspector@citypulse-demo.test',
  'worker@citypulse-demo.test', 'deptadmin@citypulse-demo.test',
  'cityadmin@citypulse-demo.test'
)
order by case p.role
  when 'citizen' then 1
  when 'field_inspector' then 2
  when 'maintenance_worker' then 3
  when 'department_admin' then 4
  when 'city_admin' then 5
end;
