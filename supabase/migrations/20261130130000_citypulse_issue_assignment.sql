-- CityPulse AI Phase 2B.1: secure, department-scoped maintenance assignment.
-- RLS remains enabled. The RPC runs as the caller (SECURITY INVOKER).

grant select on public.profiles, public.departments, public.issues, public.assignments to authenticated;
grant insert, update, delete on public.assignments to authenticated;
grant update on public.issues to authenticated;

drop policy if exists assignments_staff_read on public.assignments;
create policy assignments_staff_read
on public.assignments
for select
to authenticated
using (
  public.current_app_role() = 'city_admin'
  or (
    public.current_app_role() in ('field_inspector','maintenance_worker')
    and assigned_to = (select auth.uid())
  )
  or (
    public.current_app_role() = 'department_admin'
    and exists (
      select 1 from public.profiles actor
      where actor.id = (select auth.uid())
        and actor.department_id = assignments.department_id
    )
  )
);

drop policy if exists assignments_admin_insert on public.assignments;
create policy assignments_admin_insert
on public.assignments
for insert
to authenticated
with check (
  public.current_app_role() in ('department_admin','city_admin')
  and assigned_to is not null
  and exists (
    select 1
    from public.profiles worker
    where worker.id = assigned_to
      and worker.role = 'maintenance_worker'
      and worker.department_id = assignments.department_id
  )
  and (
    public.is_city_admin()
    or exists (
      select 1 from public.profiles actor
      where actor.id = (select auth.uid())
        and actor.department_id = assignments.department_id
    )
  )
);

drop policy if exists assignments_admin_update on public.assignments;
create policy assignments_admin_update
on public.assignments
for update
to authenticated
using (
  public.is_city_admin()
  or (
    public.current_app_role() = 'department_admin'
    and exists (
      select 1 from public.profiles actor
      where actor.id = (select auth.uid())
        and actor.department_id = assignments.department_id
    )
  )
)
with check (
  public.is_city_admin()
  or (
    public.current_app_role() = 'department_admin'
    and exists (
      select 1 from public.profiles actor
      where actor.id = (select auth.uid())
        and actor.department_id = assignments.department_id
    )
  )
);

drop policy if exists assignments_admin_delete on public.assignments;
create policy assignments_admin_delete
on public.assignments
for delete
to authenticated
using (
  public.is_city_admin()
  or (
    public.current_app_role() = 'department_admin'
    and exists (
      select 1 from public.profiles actor
      where actor.id = (select auth.uid())
        and actor.department_id = assignments.department_id
    )
  )
);

create or replace function public.assign_citypulse_issue(
  p_issue_id uuid,
  p_department_id uuid,
  p_assigned_to uuid,
  p_instructions text default null,
  p_due_at timestamptz default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_actor_id uuid := auth.uid();
  v_actor_role public.app_role;
  v_actor_department uuid;
  v_worker_role public.app_role;
  v_worker_department uuid;
  v_issue_status public.issue_status;
  v_existing_department uuid;
  v_assignment_id uuid;
begin
  if v_actor_id is null then
    raise exception 'Authentication is required to assign an issue.';
  end if;

  select p.role, p.department_id
    into v_actor_role, v_actor_department
  from public.profiles p
  where p.id = v_actor_id;

  if v_actor_role not in ('department_admin','city_admin') then
    raise exception 'Only Department Administrators and City Administrators can assign work.';
  end if;

  if v_actor_role = 'department_admin' and v_actor_department is distinct from p_department_id then
    raise exception 'You can only assign work within your own department.';
  end if;

  select i.status, i.assigned_department_id
    into v_issue_status, v_existing_department
  from public.issues i
  where i.id = p_issue_id
  for update;

  if not found then
    raise exception 'The selected issue does not exist or is not accessible.';
  end if;

  if v_issue_status not in ('verified','assigned') then
    raise exception 'Only verified issues can be assigned or reassigned.';
  end if;

  if v_actor_role = 'department_admin'
     and v_existing_department is not null
     and v_existing_department is distinct from p_department_id then
    raise exception 'A Department Administrator cannot move an issue from another department.';
  end if;

  select p.role, p.department_id
    into v_worker_role, v_worker_department
  from public.profiles p
  where p.id = p_assigned_to;

  if not found or v_worker_role is distinct from 'maintenance_worker'::public.app_role then
    raise exception 'The selected account is not a provisioned Maintenance Worker.';
  end if;

  if v_worker_department is distinct from p_department_id then
    raise exception 'The selected worker does not belong to the chosen department.';
  end if;

  update public.assignments
  set status = 'cancelled'
  where issue_id = p_issue_id
    and status <> 'cancelled';

  update public.issues
  set assigned_department_id = p_department_id,
      status = 'assigned'
  where id = p_issue_id;

  insert into public.assignments (
    issue_id, department_id, assigned_to, assigned_by,
    instructions, due_at, status
  ) values (
    p_issue_id, p_department_id, p_assigned_to, v_actor_id,
    nullif(btrim(p_instructions), ''), p_due_at, 'assigned'
  ) returning id into v_assignment_id;

  return v_assignment_id;
end;
$function$;

revoke all on function public.assign_citypulse_issue(uuid, uuid, uuid, text, timestamptz) from public, anon;
grant execute on function public.assign_citypulse_issue(uuid, uuid, uuid, text, timestamptz) to authenticated;
