-- CityPulse AI Phase 2D: privacy-preserving AI quality and review analytics.
-- Additive RPC only: reuses issue_ai_analyses and never modifies civic issue workflow.

create or replace function public.get_citypulse_ai_quality_metrics()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_department_id uuid;
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  select p.role::text, p.department_id
    into v_role, v_department_id
    from public.profiles p
   where p.id = auth.uid();

  if v_role is null or v_role not in ('city_admin', 'department_admin') then
    raise exception 'analytics_role_required' using errcode = '42501';
  end if;
  if v_role = 'department_admin' and v_department_id is null then
    raise exception 'department_scope_required' using errcode = '42501';
  end if;

  with scoped as (
    select a.*
      from public.issue_ai_analyses a
      join public.issues i on i.id = a.issue_id
     where v_role = 'city_admin'
        or (v_role = 'department_admin' and (
             a.suggested_department_id = v_department_id
             or a.reviewed_department_id = v_department_id
             or i.assigned_department_id = v_department_id
           ))
  ), metrics as (
    select
      count(*)::integer as total_analyses,
      count(*) filter (where status = 'processing')::integer as processing,
      count(*) filter (where status = 'pending_review')::integer as pending_review,
      count(*) filter (where status = 'accepted')::integer as accepted,
      count(*) filter (where status = 'rejected')::integer as rejected,
      count(*) filter (where status = 'failed')::integer as failed,
      count(*) filter (where status in ('accepted','rejected'))::integer as reviewed,
      count(*) filter (where status = 'accepted' and reviewed_category is distinct from suggested_category)::integer as category_corrections,
      count(*) filter (where status = 'accepted' and reviewed_severity is distinct from suggested_severity)::integer as severity_corrections,
      count(*) filter (where status = 'accepted' and reviewed_department_id is distinct from suggested_department_id)::integer as department_corrections,
      round(100.0 * count(*) filter (where status = 'accepted' and reviewed_category = suggested_category)
        / nullif(count(*) filter (where status = 'accepted'), 0), 1) as category_agreement_pct,
      round(100.0 * count(*) filter (where status = 'accepted' and reviewed_severity = suggested_severity)
        / nullif(count(*) filter (where status = 'accepted'), 0), 1) as severity_agreement_pct,
      round(100.0 * count(*) filter (where status = 'accepted' and reviewed_department_id = suggested_department_id)
        / nullif(count(*) filter (where status = 'accepted'), 0), 1) as department_agreement_pct,
      round((avg(confidence) filter (where status in ('accepted','rejected')))::numeric, 3) as avg_reviewed_confidence,
      count(*) filter (where created_at >= now() - interval '30 days')::integer as analyses_last_30_days
    from scoped
  )
  select jsonb_build_object(
    'scope', case when v_role = 'city_admin' then 'city' else 'department' end,
    'total_analyses', total_analyses,
    'processing', processing,
    'pending_review', pending_review,
    'accepted', accepted,
    'rejected', rejected,
    'failed', failed,
    'reviewed', reviewed,
    'category_corrections', category_corrections,
    'severity_corrections', severity_corrections,
    'department_corrections', department_corrections,
    'category_agreement_pct', category_agreement_pct,
    'severity_agreement_pct', severity_agreement_pct,
    'department_agreement_pct', department_agreement_pct,
    'avg_reviewed_confidence', avg_reviewed_confidence,
    'analyses_last_30_days', analyses_last_30_days,
    'by_category', coalesce((
      select jsonb_agg(jsonb_build_object(
        'category', category,
        'total', total,
        'accepted', accepted,
        'rejected', rejected,
        'corrections', corrections
      ) order by total desc, category asc)
      from (
        select coalesce(suggested_category::text, 'unclassified') as category,
               count(*)::integer as total,
               count(*) filter (where status = 'accepted')::integer as accepted,
               count(*) filter (where status = 'rejected')::integer as rejected,
               count(*) filter (where status = 'accepted' and reviewed_category is distinct from suggested_category)::integer as corrections
          from scoped
         group by 1
      ) category_stats
    ), '[]'::jsonb)
  ) into v_result
  from metrics;

  return v_result;
end;
$$;

revoke all on function public.get_citypulse_ai_quality_metrics() from public, anon;
grant execute on function public.get_citypulse_ai_quality_metrics() to authenticated;
