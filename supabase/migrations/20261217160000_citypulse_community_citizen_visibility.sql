-- CityPulse AI: Shared Citizen Community Visibility, Privacy Protection & Realtime Sync
-- Additive migration: preserves all existing tables, relationships, Phase 1-2L RPCs,
-- profile preferences, and staff/department/worker scoping.
-- Run after 20261215150000_citypulse_profile_preferences.sql.

grant usage on schema public to authenticated;
grant select on table public.issues to authenticated;
grant select on table public.issue_media to authenticated;

-- 1. Allow authenticated users (including Citizens) to read community civic reports
--    across Sahiwal. INSERT remains restricted to own reported_by via citizens_create_own_report;
--    UPDATE remains restricted to authorized staff via staff_update_issues.
drop policy if exists issues_read_reporter_or_staff on public.issues;
drop policy if exists issues_read_authenticated on public.issues;
create policy issues_read_authenticated
on public.issues
for select
to authenticated
using (true);

-- 2. Allow authenticated users to view 'report'-stage evidence photos on community reports,
--    while keeping 'inspection', 'before_repair', and 'after_repair' media strictly restricted
--    to the reporting citizen and authorized staff.
drop policy if exists media_read_reporter_or_staff on public.issue_media;
create policy media_read_reporter_or_staff
on public.issue_media
for select
to authenticated
using (
  media_stage = 'report'
  or uploaded_by = (select auth.uid())
  or exists (
    select 1 from public.issues i
    where i.id = issue_id
      and i.reported_by = (select auth.uid())
  )
  or public.is_city_staff()
);

-- 3. Allow signed URL access for 'report'-stage photos in the private bucket while keeping
--    all other stages/objects strictly scoped to the uploader or city staff.
drop policy if exists citypulse_read_issue_media on storage.objects;
create policy citypulse_read_issue_media
on storage.objects
for select
to authenticated
using (
  bucket_id = 'citypulse-issue-media'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1
      from public.issue_media im
      join public.issues i on i.id = im.issue_id
      where im.storage_path = name
        and im.media_stage = 'report'
    )
    or (
      public.is_city_staff()
      and exists (
        select 1
        from public.issue_media im
        join public.issues i on i.id = im.issue_id
        where im.storage_path = name
      )
    )
  )
);

-- 4. Privacy protection: public.profiles remains strictly locked to self or staff.
--    Citizens CANNOT read other citizens' names, emails, phones, or neighbourhoods.
--    (Re-asserting policy safely without altering staff access.)
drop policy if exists profiles_read_self_or_staff on public.profiles;
create policy profiles_read_self_or_staff
on public.profiles
for select
to authenticated
using (id = (select auth.uid()) or public.is_city_staff());

-- 5. Optional PII-free projection view for community reporting (omits reported_by UUID).
--    Uses security_invoker = true so caller RLS rules are always respected.
drop view if exists public.community_issues;
create view public.community_issues
with (security_invoker = true)
as
select
  i.id,
  i.reference_code,
  i.category,
  i.title,
  i.description,
  i.address,
  i.latitude,
  i.longitude,
  i.severity,
  i.status,
  i.assigned_department_id,
  i.is_verified,
  i.created_at,
  i.updated_at,
  (i.reported_by = (select auth.uid())) as is_own_report
from public.issues i;

grant select on public.community_issues to authenticated;

-- 6. Guarantee Realtime publication & complete UPDATE/DELETE row payloads for live counters.
alter table public.issues replica identity full;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.issues; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.assignments; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.notifications; exception when duplicate_object then null; end;
  end if;
end $$;
