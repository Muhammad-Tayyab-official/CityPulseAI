-- CityPulse AI Phase 2L: Automated immutable governance audit trail triggers.
-- Additive migration: preserves all existing tables, relationships, and RLS policies.
-- Client roles cannot insert into public.audit_logs directly; entries are written
-- exclusively by SECURITY DEFINER database triggers and readable only by City Administrators
-- via the existing audit_logs_admin_read RLS policy.

grant select on table public.audit_logs to authenticated;

create or replace function public.log_citypulse_issue_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_action text;
  v_details jsonb;
begin
  if tg_op = 'INSERT' then
    v_action := 'issue_reported';
    v_details := jsonb_build_object(
      'reference_code', new.reference_code,
      'category', new.category,
      'severity', new.severity,
      'status', new.status
    );
    insert into public.audit_logs (actor_id, entity_type, entity_id, action, details)
    values (coalesce(auth.uid(), new.reported_by), 'issue', new.id, v_action, v_details);
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.status is distinct from old.status
       or new.is_verified is distinct from old.is_verified
       or new.assigned_department_id is distinct from old.assigned_department_id then
      v_action := case
        when new.status is distinct from old.status then format('issue_status_%s', new.status::text)
        when new.is_verified is distinct from old.is_verified and new.is_verified then 'issue_verified'
        else 'issue_department_routed'
      end;

      v_details := jsonb_build_object(
        'reference_code', new.reference_code,
        'previous_status', old.status,
        'new_status', new.status,
        'is_verified', new.is_verified,
        'assigned_department_id', new.assigned_department_id
      );

      insert into public.audit_logs (actor_id, entity_type, entity_id, action, details)
      values (auth.uid(), 'issue', new.id, v_action, v_details);
    end if;
    return new;
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_citypulse_issue_audit on public.issues;
create trigger trg_citypulse_issue_audit
after insert or update on public.issues
for each row
execute procedure public.log_citypulse_issue_audit();

create or replace function public.log_citypulse_assignment_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_ref text;
  v_action text;
begin
  select i.reference_code into v_ref
  from public.issues i
  where i.id = new.issue_id;

  if tg_op = 'INSERT' then
    v_action := 'assignment_created';
  elsif new.status is distinct from old.status then
    v_action := format('assignment_%s', new.status);
  else
    return new;
  end if;

  insert into public.audit_logs (actor_id, entity_type, entity_id, action, details)
  values (
    coalesce(auth.uid(), new.assigned_by),
    'assignment',
    new.id,
    v_action,
    jsonb_build_object(
      'reference_code', coalesce(v_ref, 'Unknown'),
      'issue_id', new.issue_id,
      'department_id', new.department_id,
      'status', new.status,
      'due_at', new.due_at
    )
  );

  return new;
end;
$function$;

drop trigger if exists trg_citypulse_assignment_audit on public.assignments;
create trigger trg_citypulse_assignment_audit
after insert or update on public.assignments
for each row
execute procedure public.log_citypulse_assignment_audit();

revoke all on function public.log_citypulse_issue_audit() from public, anon, authenticated;
revoke all on function public.log_citypulse_assignment_audit() from public, anon, authenticated;
