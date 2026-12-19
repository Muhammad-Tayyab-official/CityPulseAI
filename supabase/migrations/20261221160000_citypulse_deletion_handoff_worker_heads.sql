-- CityPulse AI v7: Permanent Admin Report Deletion, Strict Multi-Role Handoff & Department Worker Heads
-- Additive migration: run AFTER 20261220100000_citypulse_staff_account_rules.sql.
-- Preserves all existing tables, RLS protections, Phase 1-2L RPCs, Community Visibility, and Staff Account Rules.

-- ---------------------------------------------------------------------------
-- 1. Schema extensions for Department Worker Heads & delegation routing
-- ---------------------------------------------------------------------------
alter table public.departments
  add column if not exists worker_head_id uuid references public.profiles(id) on delete set null;

create index if not exists departments_worker_head_id_idx
  on public.departments(worker_head_id);

alter table public.assignments
  add column if not exists routed_via_head_id uuid references public.profiles(id) on delete set null;

create index if not exists assignments_routed_via_head_id_idx
  on public.assignments(routed_via_head_id);

grant select on table public.departments to authenticated;
grant delete on table public.issues to authenticated;
-- Grant delete on storage.objects safely across Supabase versions:
do $$ begin
  execute 'grant delete on table storage.objects to authenticated';
exception when others then null;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Helper: check whether caller is the Worker Head for a given department
-- ---------------------------------------------------------------------------
create or replace function public.is_department_worker_head(p_department_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.departments d
    join public.profiles p on p.id = d.worker_head_id
    where d.id = p_department_id
      and d.worker_head_id = (select auth.uid())
      and p.role = 'maintenance_worker'::public.app_role
  );
$function$;

revoke all on function public.is_department_worker_head(uuid) from public, anon;
grant execute on function public.is_department_worker_head(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Admin-only Worker Head designation RPC
-- ---------------------------------------------------------------------------
create or replace function public.set_department_worker_head(
  p_department_id uuid,
  p_worker_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_actor_role public.app_role;
  v_worker_role public.app_role;
  v_worker_dept uuid;
  v_dept_name text;
begin
  if v_actor is null then
    raise exception 'Authentication is required.';
  end if;

  select role into v_actor_role from public.profiles where id = v_actor;
  if v_actor_role is distinct from 'city_admin'::public.app_role then
    raise exception 'Only a City Administrator can designate a department Worker Head.';
  end if;

  select name into v_dept_name from public.departments where id = p_department_id;
  if not found then
    raise exception 'Department not found.';
  end if;

  if p_worker_id is not null then
    select role, department_id into v_worker_role, v_worker_dept
    from public.profiles
    where id = p_worker_id;

    if not found or v_worker_role is distinct from 'maintenance_worker'::public.app_role then
      raise exception 'Worker Head must be an active Field Crew (maintenance_worker) account.';
    end if;

    if v_worker_dept is distinct from p_department_id then
      raise exception 'The selected worker must belong to % before becoming Worker Head.', v_dept_name;
    end if;
  end if;

  update public.departments
     set worker_head_id = p_worker_id
   where id = p_department_id;

  insert into public.audit_logs (actor_id, entity_type, entity_id, action, details)
  values (
    v_actor,
    'department',
    p_department_id,
    case when p_worker_id is null then 'department_worker_head_cleared' else 'department_worker_head_set' end,
    jsonb_build_object('department_name', v_dept_name, 'worker_head_id', p_worker_id)
  );
end;
$function$;

revoke all on function public.set_department_worker_head(uuid, uuid) from public, anon;
grant execute on function public.set_department_worker_head(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Permanent Report Deletion (RLS + Storage policy + BEFORE DELETE audit + RPC)
-- ---------------------------------------------------------------------------
drop policy if exists issues_city_admin_delete on public.issues;
create policy issues_city_admin_delete
on public.issues
for delete
to authenticated
using ((select public.is_city_admin()));

drop policy if exists citypulse_admin_delete_issue_media on storage.objects;
create policy citypulse_admin_delete_issue_media
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'citypulse-issue-media'
  and (select public.is_city_admin())
);

create or replace function public.log_citypulse_issue_delete_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.audit_logs (actor_id, entity_type, entity_id, action, details)
  values (
    (select auth.uid()),
    'issue',
    old.id,
    'issue_deleted',
    jsonb_build_object(
      'reference_code', old.reference_code,
      'title', old.title,
      'category', old.category,
      'severity', old.severity,
      'previous_status', old.status,
      'assigned_department_id', old.assigned_department_id,
      'reported_by', old.reported_by
    )
  );
  return old;
end;
$function$;

drop trigger if exists trg_citypulse_issue_delete_audit on public.issues;
create trigger trg_citypulse_issue_delete_audit
before delete on public.issues
for each row
execute procedure public.log_citypulse_issue_delete_audit();

revoke all on function public.log_citypulse_issue_delete_audit() from public, anon, authenticated;

create or replace function public.delete_citypulse_issue(
  p_issue_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_role public.app_role;
  v_ref text;
  v_paths text[];
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 400), '');
begin
  if v_actor is null then
    raise exception 'Authentication is required to delete a report.';
  end if;

  select role into v_role from public.profiles where id = v_actor;
  if v_role is distinct from 'city_admin'::public.app_role then
    raise exception 'Only a City Administrator can permanently delete a report.';
  end if;

  select reference_code into v_ref from public.issues where id = p_issue_id for update;
  if not found then
    raise exception 'Report not found.';
  end if;

  select coalesce(array_agg(storage_path), array[]::text[])
    into v_paths
    from public.issue_media
   where issue_id = p_issue_id;

  -- Record deletion reason before removing the row; trg_citypulse_issue_delete_audit writes the core snapshot.
  if v_reason is not null then
    insert into public.audit_logs (actor_id, entity_type, entity_id, action, details)
    values (
      v_actor,
      'issue',
      p_issue_id,
      'issue_delete_reason',
      jsonb_build_object('reference_code', v_ref, 'reason', v_reason)
    );
  end if;

  delete from public.issues where id = p_issue_id;

  return jsonb_build_object(
    'deleted', true,
    'issue_id', p_issue_id,
    'reference_code', v_ref,
    'storage_paths', to_jsonb(v_paths)
  );
end;
$function$;

revoke all on function public.delete_citypulse_issue(uuid, text) from public, anon;
grant execute on function public.delete_citypulse_issue(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Updated Assignments RLS (Worker Head queue visibility + Inspector handoff)
-- ---------------------------------------------------------------------------
drop policy if exists assignments_staff_read on public.assignments;
create policy assignments_staff_read
on public.assignments
for select
to authenticated
using (
  (select public.current_app_role()) in ('city_admin', 'field_inspector')
  or (
    (select public.current_app_role()) = 'maintenance_worker'
    and (
      assigned_to = (select auth.uid())
      or public.is_department_worker_head(assignments.department_id)
    )
  )
  or (
    (select public.current_app_role()) = 'department_admin'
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
  (select public.current_app_role()) in ('field_inspector', 'department_admin', 'city_admin')
  and assigned_to is not null
  and exists (
    select 1
    from public.profiles worker
    where worker.id = assigned_to
      and worker.role = 'maintenance_worker'::public.app_role
      and worker.department_id = assignments.department_id
  )
  and (
    (select public.current_app_role()) in ('field_inspector', 'city_admin')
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
  (select public.current_app_role()) in ('field_inspector', 'city_admin')
  or (
    (select public.current_app_role()) = 'department_admin'
    and exists (
      select 1 from public.profiles actor
      where actor.id = (select auth.uid())
        and actor.department_id = assignments.department_id
    )
  )
)
with check (
  (select public.current_app_role()) in ('field_inspector', 'city_admin')
  or (
    (select public.current_app_role()) = 'department_admin'
    and exists (
      select 1 from public.profiles actor
      where actor.id = (select auth.uid())
        and actor.department_id = assignments.department_id
    )
  )
);

drop policy if exists assignments_worker_update_own on public.assignments;
create policy assignments_worker_update_own
on public.assignments
for update
to authenticated
using (
  (select public.current_app_role()) = 'maintenance_worker'
  and (
    assigned_to = (select auth.uid())
    or public.is_department_worker_head(assignments.department_id)
  )
)
with check (
  (select public.current_app_role()) = 'maintenance_worker'
  and (
    assigned_to = (select auth.uid())
    or public.is_department_worker_head(assignments.department_id)
  )
  and status in ('assigned', 'accepted', 'in_progress', 'completed')
);

-- ---------------------------------------------------------------------------
-- 6. Assignment & Worker Head Delegation RPCs
-- ---------------------------------------------------------------------------
drop function if exists public.assign_citypulse_issue(uuid, uuid, uuid, text, timestamptz);
create or replace function public.assign_citypulse_issue(
  p_issue_id uuid,
  p_department_id uuid,
  p_assigned_to uuid default null,
  p_instructions text default null,
  p_due_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid := (select auth.uid());
  v_actor_role public.app_role;
  v_actor_department uuid;
  v_worker_id uuid := p_assigned_to;
  v_head_id uuid;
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

  if v_actor_role not in ('field_inspector', 'department_admin', 'city_admin') then
    raise exception 'Only a Field Inspector, Department Administrator, or City Administrator can hand off verified work.';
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

  if v_issue_status not in ('verified', 'assigned') then
    raise exception 'Only verified or currently assigned issues can be handed off.';
  end if;

  if v_actor_role = 'department_admin'
     and v_existing_department is not null
     and v_existing_department is distinct from p_department_id then
    raise exception 'A Department Administrator cannot move an issue from another department.';
  end if;

  select d.worker_head_id into v_head_id
    from public.departments d
   where d.id = p_department_id and d.is_active = true;

  if not found then
    raise exception 'The chosen department does not exist or is inactive.';
  end if;

  if v_worker_id is null then
    v_worker_id := v_head_id;
  end if;

  if v_worker_id is null then
    raise exception 'Select a Field Crew member or configure a Worker Head for this department in Settings.';
  end if;

  select p.role, p.department_id
    into v_worker_role, v_worker_department
    from public.profiles p
   where p.id = v_worker_id;

  if not found or v_worker_role is distinct from 'maintenance_worker'::public.app_role then
    raise exception 'The selected account is not a provisioned Field Crew (maintenance_worker) account.';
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
    routed_via_head_id, instructions, due_at, status
  ) values (
    p_issue_id, p_department_id, v_worker_id, v_actor_id,
    v_head_id, nullif(btrim(p_instructions), ''), p_due_at, 'assigned'
  ) returning id into v_assignment_id;

  return v_assignment_id;
end;
$function$;

revoke all on function public.assign_citypulse_issue(uuid, uuid, uuid, text, timestamptz) from public, anon;
grant execute on function public.assign_citypulse_issue(uuid, uuid, uuid, text, timestamptz) to authenticated;

create or replace function public.delegate_assignment_to_crew(
  p_assignment_id uuid,
  p_new_worker_id uuid,
  p_instructions text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_role public.app_role;
  v_actor_dept uuid;
  v_a public.assignments;
  v_head_id uuid;
  v_new_role public.app_role;
  v_new_dept uuid;
begin
  if v_actor is null then
    raise exception 'Authentication is required.';
  end if;

  select role, department_id into v_role, v_actor_dept
    from public.profiles where id = v_actor;

  select * into v_a from public.assignments where id = p_assignment_id for update;
  if not found then
    raise exception 'Assignment not found.';
  end if;

  if v_a.status not in ('assigned', 'accepted', 'in_progress') then
    raise exception 'Only active work orders can be delegated to another crew member.';
  end if;

  select worker_head_id into v_head_id from public.departments where id = v_a.department_id;

  if not (
    v_role = 'city_admin'::public.app_role
    or (v_role = 'department_admin'::public.app_role and v_actor_dept = v_a.department_id)
    or (v_role = 'maintenance_worker'::public.app_role and v_head_id = v_actor)
  ) then
    raise exception 'Only the department Worker Head or an administrator can delegate this work order.';
  end if;

  select role, department_id into v_new_role, v_new_dept
    from public.profiles where id = p_new_worker_id;

  if not found or v_new_role is distinct from 'maintenance_worker'::public.app_role then
    raise exception 'Target account must be a Field Crew (maintenance_worker) member.';
  end if;

  if v_new_dept is distinct from v_a.department_id then
    raise exception 'Target worker must belong to the same department.';
  end if;

  update public.assignments
     set assigned_to = p_new_worker_id,
         routed_via_head_id = coalesce(routed_via_head_id, v_head_id, case when v_role = 'maintenance_worker' then v_actor else null end),
         instructions = coalesce(nullif(btrim(p_instructions), ''), instructions),
         updated_at = now()
   where id = p_assignment_id;

  insert into public.audit_logs (actor_id, entity_type, entity_id, action, details)
  values (
    v_actor,
    'assignment',
    p_assignment_id,
    'assignment_delegated',
    jsonb_build_object(
      'issue_id', v_a.issue_id,
      'department_id', v_a.department_id,
      'previous_worker_id', v_a.assigned_to,
      'new_worker_id', p_new_worker_id
    )
  );

  return p_assignment_id;
end;
$function$;

revoke all on function public.delegate_assignment_to_crew(uuid, uuid, text) from public, anon;
grant execute on function public.delegate_assignment_to_crew(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Strict Multi-Role Workflow Handoff Enforcement Trigger on public.issues
-- ---------------------------------------------------------------------------
create or replace function public.enforce_citypulse_workflow_handoff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_role public.app_role;
  v_actor_dept uuid;
  v_is_assigned_or_head boolean := false;
  v_has_after_photo boolean := false;
  v_has_work_note boolean := false;
begin
  -- Allow server/service_role/migration updates and no-op status saves.
  if new.status is not distinct from old.status then
    return new;
  end if;

  if v_actor is null
     or coalesce(auth.role(), '') = 'service_role'
     or current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  select role, department_id into v_role, v_actor_dept
    from public.profiles where id = v_actor;

  if v_role = 'field_inspector'::public.app_role then
    if not (
      (old.status = 'reported' and new.status = 'under_review')
      or (old.status in ('reported', 'under_review') and new.status = 'verified')
      or (old.status = 'verified' and new.status = 'assigned')
    ) then
      raise exception 'Field Inspectors can only move reports through Reported -> Under Review -> Verified -> Assigned.';
    end if;
    return new;
  end if;

  if v_role = 'department_admin'::public.app_role then
    if not (
      old.status = 'verified'
      and new.status = 'assigned'
      and (old.assigned_department_id is null or old.assigned_department_id = v_actor_dept)
    ) then
      raise exception 'Department Administrators can only hand off verified reports in their department to Field Crew.';
    end if;
    return new;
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
        where u.issue_id = old.id and nullif(btrim(coalesce(u.note, '')), '') is not null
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

  if v_role = 'city_admin'::public.app_role then
    if not (
      (old.status = 'resolved' and new.status = 'verified_complete')
      or (old.status = 'verified' and new.status = 'assigned')
    ) then
      raise exception 'City Administrators perform final closure (Resolved -> Verified Complete) after inspector verification and field crew resolution.';
    end if;
    return new;
  end if;

  raise exception 'Your role is not authorized to change issue workflow status.';
end;
$function$;

drop trigger if exists trg_citypulse_enforce_handoff on public.issues;
create trigger trg_citypulse_enforce_handoff
before update of status on public.issues
for each row
execute procedure public.enforce_citypulse_workflow_handoff();

revoke all on function public.enforce_citypulse_workflow_handoff() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8. Enhanced Lifecycle Notifications (notify Worker Head on verify, City Admin on resolve)
-- ---------------------------------------------------------------------------
create or replace function public.notify_citypulse_issue_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_status_label text;
  v_dept_name text;
  v_head_id uuid;
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if new.status is distinct from old.status then
    v_status_label := case new.status::text
      when 'under_review' then 'Under Review'
      when 'verified' then 'Verified'
      when 'assigned' then 'Assigned'
      when 'in_progress' then 'In Progress'
      when 'resolved' then 'Resolved'
      when 'verified_complete' then 'Verified Complete'
      when 'rejected' then 'Returned for Review'
      else initcap(replace(new.status::text, '_', ' '))
    end;

    -- Notify reporting citizen
    if new.reported_by is not null then
      insert into public.notifications (user_id, issue_id, title, message)
      values (
        new.reported_by,
        new.id,
        format('%s · Status updated to %s', new.reference_code, v_status_label),
        format('Your report "%s" is now %s.', new.title, v_status_label)
      );
    end if;

    -- Notify Department Admins and Worker Head on verification routing
    if new.status::text = 'verified' and new.assigned_department_id is not null then
      select d.name, d.worker_head_id into v_dept_name, v_head_id
      from public.departments d
      where d.id = new.assigned_department_id;

      insert into public.notifications (user_id, issue_id, title, message)
      select
        p.id,
        new.id,
        format('%s · Verified report routed to %s', new.reference_code, coalesce(v_dept_name, 'your department')),
        format('"%s" (%s) is verified and ready for crew handoff.', new.title, coalesce(new.address, 'Sahiwal'))
      from public.profiles p
      where (
        (p.role = 'department_admin' and p.department_id = new.assigned_department_id)
        or (v_head_id is not null and p.id = v_head_id)
      )
      and p.id is distinct from (select auth.uid());
    end if;

    -- Notify City Administrators when field crew marks a work order Resolved
    if new.status::text = 'resolved' then
      insert into public.notifications (user_id, issue_id, title, message)
      select
        p.id,
        new.id,
        format('%s · Ready for final closure', new.reference_code),
        format('"%s" has been resolved by Field Crew with proof and is awaiting Verified Complete sign-off.', new.title)
      from public.profiles p
      where p.role = 'city_admin'
        and p.id is distinct from (select auth.uid());
    end if;
  end if;

  return new;
end;
$function$;

