-- CityPulse AI Phase 2G: Automated workflow and assignment notifications.
-- Additive migration: preserves all existing tables, relationships, and RLS policies.
-- Client roles can only SELECT and UPDATE read_at on their own notifications;
-- notifications are inserted exclusively by SECURITY DEFINER database triggers.

grant select on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;

create or replace function public.notify_citypulse_issue_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_status_label text;
  v_dept_name text;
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

    -- Notify the reporting citizen of official workflow progress
    if new.reported_by is not null then
      insert into public.notifications (user_id, issue_id, title, message)
      values (
        new.reported_by,
        new.id,
        format('%s · Status updated to %s', new.reference_code, v_status_label),
        format('Your report "%s" is now %s.', new.title, v_status_label)
      );
    end if;

    -- Notify Department Administrators when an issue is verified and routed to their department
    if new.status::text = 'verified' and new.assigned_department_id is not null then
      select d.name into v_dept_name
      from public.departments d
      where d.id = new.assigned_department_id;

      insert into public.notifications (user_id, issue_id, title, message)
      select
        p.id,
        new.id,
        format('%s · Verified report routed to %s', new.reference_code, coalesce(v_dept_name, 'your department')),
        format('"%s" (%s) is verified and awaiting worker assignment.', new.title, coalesce(new.address, 'Sahiwal'))
      from public.profiles p
      where p.role = 'department_admin'
        and p.department_id = new.assigned_department_id
        and p.id is distinct from auth.uid();
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_citypulse_issue_notifications on public.issues;
create trigger trg_citypulse_issue_notifications
after update on public.issues
for each row
execute procedure public.notify_citypulse_issue_lifecycle();

create or replace function public.notify_citypulse_assignment_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_ref text;
  v_title text;
  v_due_note text;
begin
  if new.assigned_to is null or new.status = 'cancelled' then
    return new;
  end if;

  select i.reference_code, i.title
    into v_ref, v_title
  from public.issues i
  where i.id = new.issue_id;

  v_due_note := case
    when new.due_at is not null then format(' Target due date: %s.', to_char(new.due_at at time zone 'UTC', 'Mon DD, YYYY'))
    else ''
  end;

  insert into public.notifications (user_id, issue_id, title, message)
  values (
    new.assigned_to,
    new.issue_id,
    format('%s · New work order assigned', coalesce(v_ref, 'CityPulse')),
    format('You have been assigned "%s".%s', coalesce(v_title, 'Civic maintenance task'), v_due_note)
  );

  return new;
end;
$function$;

drop trigger if exists trg_citypulse_assignment_notifications on public.assignments;
create trigger trg_citypulse_assignment_notifications
after insert on public.assignments
for each row
execute procedure public.notify_citypulse_assignment_created();

revoke all on function public.notify_citypulse_issue_lifecycle() from public, anon, authenticated;
revoke all on function public.notify_citypulse_assignment_created() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.notifications;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
