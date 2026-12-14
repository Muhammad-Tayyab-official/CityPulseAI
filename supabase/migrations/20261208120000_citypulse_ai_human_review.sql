-- CityPulse AI Phase 2C.3: auditable human review of AI suggestions.
-- SECURITY DEFINER is limited to this RPC; it performs explicit auth, role, row-state and department checks.
-- AI review records are kept separate from official issue fields and workflow.

alter table public.issue_ai_analyses
  add column if not exists reviewed_category public.issue_category,
  add column if not exists reviewed_severity public.issue_severity,
  add column if not exists reviewed_department_id uuid references public.departments(id),
  add column if not exists reviewer_feedback text;

alter table public.issue_ai_analyses
  drop constraint if exists issue_ai_analyses_reviewer_feedback_length;
alter table public.issue_ai_analyses
  add constraint issue_ai_analyses_reviewer_feedback_length
  check (reviewer_feedback is null or char_length(reviewer_feedback) <= 600);

create or replace function public.review_citypulse_ai_analysis(
  p_analysis_id uuid,
  p_decision text,
  p_reviewed_category public.issue_category default null,
  p_reviewed_severity public.issue_severity default null,
  p_reviewed_department_id uuid default null,
  p_feedback text default null
)
returns public.issue_ai_analyses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_analysis public.issue_ai_analyses;
  v_issue_department uuid;
  v_reviewer_role public.app_role;
  v_reviewer_department uuid;
  v_feedback text;
begin
  if auth.uid() is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if p_decision is null or p_decision not in ('accepted', 'rejected') then
    raise exception 'invalid_review_decision' using errcode = '22023';
  end if;

  v_feedback := nullif(left(btrim(coalesce(p_feedback, '')), 600), '');
  select p.role, p.department_id
    into v_reviewer_role, v_reviewer_department
    from public.profiles p
   where p.id = auth.uid();

  if v_reviewer_role is null or v_reviewer_role not in ('field_inspector', 'department_admin', 'city_admin') then
    raise exception 'staff_role_required' using errcode = '42501';
  end if;

  select a.* into v_analysis
    from public.issue_ai_analyses a
   where a.id = p_analysis_id
   for update;
  if not found then
    raise exception 'ai_analysis_not_found' using errcode = 'P0002';
  end if;

  if v_analysis.status <> 'pending_review' then
    raise exception 'ai_analysis_already_reviewed_or_not_ready' using errcode = '55000';
  end if;

  if v_reviewer_role = 'department_admin' then
    select i.assigned_department_id into v_issue_department
      from public.issues i where i.id = v_analysis.issue_id;
    if v_reviewer_department is null or not (
      v_analysis.suggested_department_id = v_reviewer_department
      or v_issue_department = v_reviewer_department
    ) then
      raise exception 'department_scope_violation' using errcode = '42501';
    end if;
  end if;

  if p_decision = 'accepted' then
    if coalesce(p_reviewed_category, v_analysis.suggested_category) is null
       or coalesce(p_reviewed_severity, v_analysis.suggested_severity) is null then
      raise exception 'review_category_and_severity_required' using errcode = '22023';
    end if;
    if p_reviewed_department_id is not null and not exists (
      select 1 from public.departments d where d.id = p_reviewed_department_id and d.is_active
    ) then
      raise exception 'review_department_invalid' using errcode = '22023';
    end if;
    if v_reviewer_role = 'department_admin' and coalesce(p_reviewed_department_id, v_analysis.suggested_department_id) is distinct from v_reviewer_department then
      raise exception 'department_scope_violation' using errcode = '42501';
    end if;
  end if;

  update public.issue_ai_analyses
     set status = p_decision,
         reviewed_category = case when p_decision = 'accepted' then coalesce(p_reviewed_category, suggested_category) else null end,
         reviewed_severity = case when p_decision = 'accepted' then coalesce(p_reviewed_severity, suggested_severity) else null end,
         reviewed_department_id = case when p_decision = 'accepted' then coalesce(p_reviewed_department_id, suggested_department_id) else null end,
         reviewer_feedback = v_feedback,
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         updated_at = now()
   where id = p_analysis_id
   returning * into v_analysis;

  return v_analysis;
end;
$$;

revoke all on function public.review_citypulse_ai_analysis(uuid, text, public.issue_category, public.issue_severity, uuid, text) from public, anon;
grant execute on function public.review_citypulse_ai_analysis(uuid, text, public.issue_category, public.issue_severity, uuid, text) to authenticated;

-- No direct table writes are granted to authenticated users. The RPC is the only review path.
revoke insert, update, delete on table public.issue_ai_analyses from anon, authenticated;
