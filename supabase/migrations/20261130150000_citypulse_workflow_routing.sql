-- CityPulse AI Phase 2B.2: verification routing and operational tracking.
-- RLS stays enabled. This migration adds only the table privileges and policies
-- needed for the existing authenticated workflow.

grant select on table public.issues, public.profiles, public.departments,
  public.assignments, public.inspections, public.maintenance_updates to authenticated;
grant update on table public.issues, public.assignments to authenticated;
grant insert on table public.inspections, public.maintenance_updates to authenticated;

-- A worker may update only the assignment that belongs to their own account.
-- The application uses this to synchronize assigned -> in_progress -> completed.
drop policy if exists assignments_worker_update_own on public.assignments;
create policy assignments_worker_update_own
on public.assignments
for update
to authenticated
using (
  public.current_app_role() = 'maintenance_worker'
  and assigned_to = (select auth.uid())
)
with check (
  public.current_app_role() = 'maintenance_worker'
  and assigned_to = (select auth.uid())
  and status in ('assigned', 'accepted', 'in_progress', 'completed')
);

-- Verify an inspected issue and route it to the correct department in one
-- transaction. This prevents a report from becoming Verified but remaining
-- invisible in every department queue.
create or replace function public.verify_citypulse_issue(
  p_issue_id uuid,
  p_findings text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role;
  v_status public.issue_status;
  v_category public.issue_category;
  v_department_name text;
  v_department_id uuid;
begin
  if v_actor is null then
    raise exception 'Authentication is required to verify an issue.';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_actor;

  if v_role is distinct from 'field_inspector'::public.app_role
     and v_role is distinct from 'city_admin'::public.app_role then
    raise exception 'Only a Field Inspector or City Administrator can verify an issue.';
  end if;

  select i.status, i.category
    into v_status, v_category
  from public.issues i
  where i.id = p_issue_id
  for update;

  if not found then
    raise exception 'The selected issue does not exist or is not accessible.';
  end if;

  if v_status not in ('reported', 'under_review') then
    raise exception 'Only reported or under-review issues can be verified.';
  end if;

  v_department_name := case v_category
    when 'waste' then 'Sanitation'
    when 'streetlight' then 'Electrical Services'
    when 'water_leakage' then 'Water & Sewerage'
    when 'drainage' then 'Water & Sewerage'
    else 'Public Works'
  end;

  select d.id into v_department_id
  from public.departments d
  where d.name = v_department_name and d.is_active = true;

  if v_department_id is null then
    raise exception 'The responsible department (%) is missing or inactive. Ask the City Administrator to check the Departments table.', v_department_name;
  end if;

  update public.issues
  set status = 'verified',
      is_verified = true,
      verified_by = v_actor,
      verified_at = now(),
      assigned_department_id = v_department_id
  where id = p_issue_id;

  insert into public.inspections (issue_id, inspector_id, findings, is_genuine)
  values (p_issue_id, v_actor, nullif(btrim(p_findings), ''), true);
end;
$function$;

revoke all on function public.verify_citypulse_issue(uuid, text) from public, anon;
grant execute on function public.verify_citypulse_issue(uuid, text) to authenticated;

-- Make sure newly routed reports and their work-order state changes are
-- immediately available to connected dashboards.
do $$
begin
  alter publication supabase_realtime add table public.issues;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.assignments;
exception when duplicate_object then null;
end $$;
