-- CityPulse AI core schema. Provisioned in the linked Supabase project on 2026-11-26.
create extension if not exists pgcrypto;

do $$ begin create type public.app_role as enum
  ('citizen','field_inspector','maintenance_worker','department_admin','city_admin');
exception when duplicate_object then null; end $$;
do $$ begin create type public.issue_category as enum
  ('pothole','road_damage','waste','streetlight','water_leakage','drainage','road_obstruction','other');
exception when duplicate_object then null; end $$;
do $$ begin create type public.issue_status as enum
  ('reported','under_review','verified','assigned','in_progress','resolved','verified_complete','rejected');
exception when duplicate_object then null; end $$;
do $$ begin create type public.issue_severity as enum
  ('unassessed','low','medium','high','critical');
exception when duplicate_object then null; end $$;

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(), name text not null unique,
  description text, contact_email text, is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text, phone text, role public.app_role not null default 'citizen',
  department_id uuid references public.departments(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.issues (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique default ('CP-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))),
  reported_by uuid not null references public.profiles(id) on delete restrict,
  category public.issue_category not null, title text not null, description text not null,
  address text, latitude double precision, longitude double precision,
  severity public.issue_severity not null default 'unassessed',
  status public.issue_status not null default 'reported',
  ai_category text, ai_confidence numeric(5,4), ai_severity text, ai_model text, ai_analyzed_at timestamptz,
  assigned_department_id uuid references public.departments(id) on delete set null,
  priority_score numeric(8,3), is_verified boolean not null default false,
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz, resolved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint issues_latitude_range check (latitude is null or latitude between -90 and 90),
  constraint issues_longitude_range check (longitude is null or longitude between -180 and 180),
  constraint issues_ai_confidence_range check (ai_confidence is null or ai_confidence between 0 and 1)
);
create table if not exists public.issue_media (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  storage_path text not null, media_type text not null default 'image',
  media_stage text not null default 'report'
    check (media_stage in ('report','inspection','before_repair','after_repair')),
  created_at timestamptz not null default now()
);
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  department_id uuid not null references public.departments(id),
  assigned_to uuid references public.profiles(id) on delete set null,
  assigned_by uuid not null references public.profiles(id),
  instructions text, due_at timestamptz,
  status text not null default 'assigned'
    check (status in ('assigned','accepted','in_progress','completed','cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.inspections (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  inspector_id uuid not null references public.profiles(id),
  findings text, confirmed_category public.issue_category,
  confirmed_severity public.issue_severity, is_genuine boolean not null default true,
  inspected_at timestamptz not null default now()
);
create table if not exists public.maintenance_updates (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  assignment_id uuid references public.assignments(id) on delete set null,
  updated_by uuid not null references public.profiles(id),
  status public.issue_status not null, note text,
  created_at timestamptz not null default now()
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  issue_id uuid references public.issues(id) on delete cascade,
  title text not null, message text not null, read_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  entity_type text not null, entity_id uuid, action text not null,
  details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);

create index if not exists issues_reported_by_idx on public.issues(reported_by);
create index if not exists issues_status_created_idx on public.issues(status, created_at desc);
create index if not exists issues_category_idx on public.issues(category);
create index if not exists issues_location_idx on public.issues(latitude, longitude);
create index if not exists profiles_department_id_idx on public.profiles(department_id);
create index if not exists issues_assigned_department_id_fk_idx on public.issues(assigned_department_id);
create index if not exists issues_verified_by_idx on public.issues(verified_by);
create index if not exists issue_media_uploaded_by_idx on public.issue_media(uploaded_by);
create index if not exists assignments_issue_id_idx on public.assignments(issue_id);
create index if not exists assignments_department_id_idx on public.assignments(department_id);
create index if not exists assignments_assigned_by_idx on public.assignments(assigned_by);
create index if not exists inspections_issue_id_idx on public.inspections(issue_id);
create index if not exists inspections_inspector_id_idx on public.inspections(inspector_id);
create index if not exists maintenance_updates_issue_id_idx on public.maintenance_updates(issue_id);
create index if not exists maintenance_updates_assignment_id_idx on public.maintenance_updates(assignment_id);
create index if not exists maintenance_updates_updated_by_idx on public.maintenance_updates(updated_by);
create index if not exists notifications_issue_id_idx on public.notifications(issue_id);
create index if not exists audit_logs_actor_id_idx on public.audit_logs(actor_id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'))
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_citypulse on auth.users;
create trigger on_auth_user_created_citypulse after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute procedure public.set_updated_at();
drop trigger if exists issues_set_updated_at on public.issues;
create trigger issues_set_updated_at before update on public.issues
for each row execute procedure public.set_updated_at();
drop trigger if exists assignments_set_updated_at on public.assignments;
create trigger assignments_set_updated_at before update on public.assignments
for each row execute procedure public.set_updated_at();

create or replace function public.current_app_role()
returns public.app_role language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = (select auth.uid()) $$;
create or replace function public.is_city_staff()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(public.current_app_role() in
  ('field_inspector','maintenance_worker','department_admin','city_admin'), false) $$;
create or replace function public.is_city_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(public.current_app_role() = 'city_admin', false) $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.current_app_role() from public, anon;
revoke all on function public.is_city_staff() from public, anon;
revoke all on function public.is_city_admin() from public, anon;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.is_city_staff() to authenticated;
grant execute on function public.is_city_admin() to authenticated;

alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.issues enable row level security;
alter table public.issue_media enable row level security;
alter table public.assignments enable row level security;
alter table public.inspections enable row level security;
alter table public.maintenance_updates enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists profiles_read_self_or_staff on public.profiles;
create policy profiles_read_self_or_staff on public.profiles for select to authenticated
using (id = (select auth.uid()) or public.is_city_staff());
drop policy if exists departments_read_authenticated on public.departments;
create policy departments_read_authenticated on public.departments for select to authenticated
using (is_active or public.is_city_admin());
drop policy if exists departments_admin_insert on public.departments;
create policy departments_admin_insert on public.departments for insert to authenticated
with check (public.is_city_admin());
drop policy if exists departments_admin_update on public.departments;
create policy departments_admin_update on public.departments for update to authenticated
using (public.is_city_admin()) with check (public.is_city_admin());
drop policy if exists departments_admin_delete on public.departments;
create policy departments_admin_delete on public.departments for delete to authenticated
using (public.is_city_admin());

drop policy if exists issues_read_reporter_or_staff on public.issues;
create policy issues_read_reporter_or_staff on public.issues for select to authenticated
using (reported_by = (select auth.uid()) or public.is_city_staff());
drop policy if exists citizens_create_own_report on public.issues;
create policy citizens_create_own_report on public.issues for insert to authenticated
with check (reported_by = (select auth.uid()) and status = 'reported'
  and severity in ('unassessed','low','medium','high') and assigned_department_id is null
  and ai_category is null and ai_confidence is null and is_verified = false);
drop policy if exists staff_update_issues on public.issues;
create policy staff_update_issues on public.issues for update to authenticated
using (public.is_city_staff()) with check (public.is_city_staff());

drop policy if exists media_read_reporter_or_staff on public.issue_media;
create policy media_read_reporter_or_staff on public.issue_media for select to authenticated
using (uploaded_by = (select auth.uid()) or exists
  (select 1 from public.issues i where i.id = issue_id and i.reported_by = (select auth.uid()))
  or public.is_city_staff());
drop policy if exists media_upload_own_or_staff_repair on public.issue_media;
create policy media_upload_own_or_staff_repair on public.issue_media for insert to authenticated
with check (uploaded_by = (select auth.uid()) and (
  exists (select 1 from public.issues i where i.id = issue_id
    and i.reported_by = (select auth.uid()) and media_stage = 'report')
  or (public.is_city_staff() and media_stage in ('inspection','before_repair','after_repair'))
));

drop policy if exists assignments_staff_read on public.assignments;
create policy assignments_staff_read on public.assignments for select to authenticated
using (public.is_city_staff() and
  (public.current_app_role() <> 'maintenance_worker' or assigned_to = (select auth.uid())));
drop policy if exists assignments_admin_insert on public.assignments;
create policy assignments_admin_insert on public.assignments for insert to authenticated
with check (public.current_app_role() in ('department_admin','city_admin'));
drop policy if exists assignments_admin_update on public.assignments;
create policy assignments_admin_update on public.assignments for update to authenticated
using (public.current_app_role() in ('department_admin','city_admin'))
with check (public.current_app_role() in ('department_admin','city_admin'));
drop policy if exists assignments_admin_delete on public.assignments;
create policy assignments_admin_delete on public.assignments for delete to authenticated
using (public.current_app_role() in ('department_admin','city_admin'));

drop policy if exists inspections_staff_read on public.inspections;
create policy inspections_staff_read on public.inspections for select to authenticated
using (public.is_city_staff());
drop policy if exists inspectors_insert_inspections on public.inspections;
create policy inspectors_insert_inspections on public.inspections for insert to authenticated
with check (inspector_id = (select auth.uid()) and
  public.current_app_role() in ('field_inspector','department_admin','city_admin'));

drop policy if exists maintenance_updates_staff_read on public.maintenance_updates;
create policy maintenance_updates_staff_read on public.maintenance_updates for select to authenticated
using (public.is_city_staff());
drop policy if exists workers_insert_updates on public.maintenance_updates;
create policy workers_insert_updates on public.maintenance_updates for insert to authenticated
with check (updated_by = (select auth.uid()) and
  public.current_app_role() in ('maintenance_worker','department_admin','city_admin'));

drop policy if exists notifications_read_own on public.notifications;
create policy notifications_read_own on public.notifications for select to authenticated
using (user_id = (select auth.uid()));
drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists audit_logs_admin_read on public.audit_logs;
create policy audit_logs_admin_read on public.audit_logs for select to authenticated
using (public.is_city_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('citypulse-issue-media','citypulse-issue-media',false,10485760,
  array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists citypulse_upload_issue_media on storage.objects;
create policy citypulse_upload_issue_media on storage.objects for insert to authenticated
with check (bucket_id = 'citypulse-issue-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists citypulse_read_issue_media on storage.objects;
create policy citypulse_read_issue_media on storage.objects for select to authenticated
using (bucket_id = 'citypulse-issue-media' and (
  (storage.foldername(name))[1] = (select auth.uid())::text or
  (public.is_city_staff() and exists (select 1 from public.issue_media im
    join public.issues i on i.id = im.issue_id where im.storage_path = name))
));
drop policy if exists citypulse_delete_own_issue_media on storage.objects;
create policy citypulse_delete_own_issue_media on storage.objects for delete to authenticated
using (bucket_id = 'citypulse-issue-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

insert into public.departments (name, description) values
 ('Public Works','Roads, pavements, public infrastructure and street obstructions'),
 ('Sanitation','Waste collection, disposal and public cleanliness'),
 ('Electrical Services','Street lighting and electrical infrastructure'),
 ('Water & Sewerage','Water leakage, drainage and sewerage infrastructure')
on conflict (name) do nothing;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.issues; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.assignments; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.notifications; exception when duplicate_object then null; end;
  end if;
end $$;
