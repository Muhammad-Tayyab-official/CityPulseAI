-- CityPulse AI: remove individual Field Crew delegation from the active workflow.
-- Department Administrators now own work progress directly. Existing crew profiles,
-- assignment history, worker-head metadata, and audit records are intentionally retained.

-- Allow department-level work orders without an individual assignee.
drop policy if exists assignments_admin_insert on public.assignments;
create policy assignments_admin_insert
on public.assignments
for insert
to authenticated
with check (
  public.current_app_role() in ('department_admin', 'city_admin')
  and assigned_to is null
  and (
    public.is_city_admin()
    or exists (
      select 1
      from public.profiles actor
      where actor.id = (select auth.uid())
        and actor.department_id = assignments.department_id
    )
  )
);

-- Keep the existing RPC signature for compatibility, but reject person-level assignment.
-- The work order is recorded against the department with assigned_to = NULL.
create or replace function public.assign_citypulse_issue(
  p_issue_id uuid,
  p_department_id uuid,
  p_assigned_to uuid default null,
  p_instructions text default null,
  p_due_at timestamptz default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_actor_id uuid := (select auth.uid());
  v_actor_role public.app_role;
  v_actor_department uuid;
  v_issue_status public.issue_status;
  v_existing_department uuid;
  v_assignment_id uuid;
begin
  if v_actor_id is null then
    raise exception 'Authentication is required to assign an issue.';
  end if;

  if p_assigned_to is not null then
    raise exception 'Individual Field Crew assignment has been removed. Assign the issue to its department instead.';
  end if;

  select p.role, p.department_id
    into v_actor_role, v_actor_department
  from public.profiles p
  where p.id = v_actor_id;

  if v_actor_role not in ('department_admin', 'city_admin') then
    raise exception 'Only Department Administrators and City Administrators can assign issues to departments.';
  end if;

  if v_actor_role = 'department_admin' and v_actor_department is distinct from p_department_id then
    raise exception 'You can only manage issues within your own department.';
  end if;

  perform 1
  from public.departments d
  where d.id = p_department_id
    and d.is_active = true;
  if not found then
    raise exception 'The selected department does not exist or is inactive.';
  end if;

  select i.status, i.assigned_department_id
    into v_issue_status, v_existing_department
  from public.issues i
  where i.id = p_issue_id
  for update;

  if not found then
    raise exception 'The selected issue does not exist or is not accessible.';
  end if;

  if v_issue_status not in ('verified', 'assigned') then
    raise exception 'Only verified issues can be assigned or updated.';
  end if;

  if v_actor_role = 'department_admin'
     and v_existing_department is not null
     and v_existing_department is distinct from p_department_id then
    raise exception 'A Department Administrator cannot move an issue from another department.';
  end if;

  update public.assignments
     set status = 'cancelled', updated_at = now()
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
    p_issue_id, p_department_id, null, v_actor_id,
    nullif(btrim(p_instructions), ''), p_due_at, 'assigned'
  ) returning id into v_assignment_id;

  return v_assignment_id;
end;
$function$;

revoke all on function public.assign_citypulse_issue(uuid, uuid, uuid, text, timestamptz) from public, anon;
grant execute on function public.assign_citypulse_issue(uuid, uuid, uuid, text, timestamptz) to authenticated;

-- The delegation RPC is no longer part of the supported workflow.
drop function if exists public.delegate_assignment_to_crew(uuid, uuid, text);
drop function if exists public.set_department_worker_head(uuid, uuid);

-- Department Administrators manage Assigned -> In Progress -> Resolved directly.
-- City Administrators retain the ability to simulate this role while their real DB
-- identity remains city_admin. Final closure remains Resolved -> Verified Complete.
create or replace function public.enforce_citypulse_workflow_handoff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_jwt_role text := coalesce(auth.jwt() ->> 'role', '');
  v_role public.app_role;
  v_actor_dept uuid;
  v_is_assigned_or_head boolean := false;
  v_has_after_photo boolean := false;
  v_has_work_note boolean := false;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  -- Service-role jobs and migrations may update workflow records outside a user session.
  if v_actor is null or v_jwt_role = 'service_role' then
    return new;
  end if;

  select role, department_id
    into v_role, v_actor_dept
  from public.profiles
  where id = v_actor;

  if v_role = 'field_inspector'::public.app_role then
    if not (
      (old.status = 'reported' and new.status = 'under_review')
      or (old.status in ('reported', 'under_review') and new.status = 'verified')
      or (old.status = 'verified' and new.status = 'assigned')
    ) then
      raise exception 'Field Inspectors can only move reports through Reported -> Under Review -> Verified.';
    end if;
    return new;
  end if;

  if v_role in ('department_admin'::public.app_role, 'city_admin'::public.app_role) then
    if v_role = 'department_admin'::public.app_role
       and new.assigned_department_id is distinct from v_actor_dept then
      raise exception 'You can only manage issues assigned to your own department.';
    end if;

    if (old.status = 'verified' and new.status = 'assigned')
       or (old.status = 'assigned' and new.status = 'in_progress')
       or (old.status = 'in_progress' and new.status = 'resolved') then
      if new.assigned_department_id is null then
        raise exception 'Assign this issue to a department before managing its progress.';
      end if;

      if new.status = 'resolved' then
        select exists (
          select 1 from public.issue_media m
          where m.issue_id = old.id and m.media_stage = 'after_repair'
        ) into v_has_after_photo;

        select exists (
          select 1 from public.maintenance_updates u
          where u.issue_id = old.id
            and nullif(btrim(coalesce(u.note, '')), '') is not null
        ) into v_has_work_note;

        if not v_has_after_photo then
          raise exception 'Upload a completion photograph before marking this issue Resolved.';
        end if;
        if not v_has_work_note then
          raise exception 'Add a maintenance completion note before marking this issue Resolved.';
        end if;
        new.resolved_at := coalesce(new.resolved_at, now());
      end if;
      return new;
    end if;

    if v_role = 'city_admin'::public.app_role
       and old.status = 'resolved'
       and new.status = 'verified_complete' then
      return new;
    end if;

    raise exception 'Administrators can assign department work, manage Assigned -> In Progress -> Resolved, and close Resolved -> Verified Complete.';
  end if;

  if v_role = 'maintenance_worker'::public.app_role then
    if not (
      (old.status = 'assigned' and new.status = 'in_progress')
      or (old.status = 'in_progress' and new.status = 'resolved')
    ) then
      raise exception 'Field Crew can only move assigned work orders through Assigned -> In Progress -> Resolved.';
    end if;

    select exists (
      select 1 from public.assignments a
      where a.issue_id = old.id
        and a.status <> 'cancelled'
        and (a.assigned_to = v_actor or public.is_department_worker_head(a.department_id))
    ) into v_is_assigned_or_head;

    if not v_is_assigned_or_head then
      raise exception 'You can only update work orders assigned to you or routed through your department Worker Head queue.';
    end if;

    if new.status = 'resolved' then
      select exists (
        select 1 from public.issue_media m
        where m.issue_id = old.id and m.media_stage = 'after_repair'
      ) into v_has_after_photo;

      select exists (
        select 1 from public.maintenance_updates u
        where u.issue_id = old.id
          and nullif(btrim(coalesce(u.note, '')), '') is not null
      ) into v_has_work_note;

      if not v_has_after_photo then
        raise exception 'Upload a completion photograph (after_repair) before marking this work order Resolved.';
      end if;
      if not v_has_work_note then
        raise exception 'Record a maintenance completion note before marking this work order Resolved.';
      end if;
      new.resolved_at := coalesce(new.resolved_at, now());
    end if;
    return new;
  end if;

  raise exception 'Your role is not authorized to change issue workflow status.';
end;
$function$;

revoke all on function public.enforce_citypulse_workflow_handoff() from public, anon, authenticated;

-- Ensure the existing trigger continues to call the updated enforcement function.
drop trigger if exists trg_citypulse_enforce_handoff on public.issues;
create trigger trg_citypulse_enforce_handoff
before update of status on public.issues
for each row
execute procedure public.enforce_citypulse_workflow_handoff();
