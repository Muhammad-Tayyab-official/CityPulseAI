-- CityPulse AI Phase 2C.2: secure text-based AI classification history.
-- Additive only: does not alter the existing report workflow or human verification fields.

create table if not exists public.issue_ai_analyses (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  requested_by uuid not null references public.profiles(id),
  provider text not null default 'google_gemini',
  model text not null,
  prompt_version text not null default 'citypulse-text-classifier-v1',
  suggested_category public.issue_category,
  suggested_severity public.issue_severity,
  suggested_department_id uuid references public.departments(id),
  confidence numeric(5,4) check (confidence is null or (confidence >= 0 and confidence <= 1)),
  rationale text check (rationale is null or char_length(rationale) <= 600),
  status text not null default 'processing'
    check (status in ('processing','pending_review','failed','accepted','rejected')),
  rate_limit_bucket timestamptz not null,
  rate_limit_slot smallint not null check (rate_limit_slot between 1 and 5),
  failure_code text check (failure_code is null or failure_code in (
    'provider_quota_exceeded','provider_auth_error','provider_unavailable',
    'provider_timeout','invalid_model_response','database_write_failed','unknown_error'
  )),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint issue_ai_analyses_result_consistency check (
    status not in ('pending_review','accepted','rejected') or
    (suggested_category is not null and suggested_severity is not null
     and suggested_severity in ('low','medium','high','critical')
     and confidence is not null and rationale is not null)
  )
);

create index if not exists issue_ai_analyses_issue_created_idx
  on public.issue_ai_analyses (issue_id, created_at desc);
create index if not exists issue_ai_analyses_requester_created_idx
  on public.issue_ai_analyses (requested_by, created_at desc);
create unique index if not exists issue_ai_analyses_rate_limit_slot_uidx
  on public.issue_ai_analyses (requested_by, rate_limit_bucket, rate_limit_slot);

alter table public.issue_ai_analyses enable row level security;

drop policy if exists issue_ai_analyses_staff_read on public.issue_ai_analyses;
create policy issue_ai_analyses_staff_read
  on public.issue_ai_analyses for select to authenticated
  using (public.is_city_staff());

-- Writes are performed only by the authenticated Edge Function after it validates
-- the caller's JWT and staff role. The function's server-side key is never exposed.
revoke all on table public.issue_ai_analyses from anon, authenticated;
grant select on table public.issue_ai_analyses to authenticated;
grant all on table public.issue_ai_analyses to service_role;

