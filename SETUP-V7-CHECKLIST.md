# CityPulse AI v7: Setup & Upgrade Checklist

1. **Apply the new migration** (Supabase SQL Editor or `supabase db push`):
   - `supabase/migrations/20261221160000_citypulse_deletion_handoff_worker_heads.sql`
   - Run **after** `20261220100000_citypulse_staff_account_rules.sql`.
   - Adds permanent City Administrator report deletion (`delete_citypulse_issue` RPC + `issues_city_admin_delete` RLS + `citypulse_admin_delete_issue_media` Storage policy + immutable `BEFORE DELETE` audit trigger).
   - Adds department Worker Heads (`departments.worker_head_id`, `assignments.routed_via_head_id`, `set_department_worker_head`, `delegate_assignment_to_crew`).
   - Enforces the strict multi-role handoff (`enforce_citypulse_workflow_handoff` trigger):
     - **Field Inspector**: `Reported -> Under Review -> Verified -> Assigned` (defaults to department Worker Head)
     - **Department Administrator**: `Verified -> Assigned` (own department only)
     - **Field Crew / Worker Head**: `Assigned -> In Progress -> Resolved` (requires `after_repair` photo + maintenance note)
     - **City Administrator**: `Resolved -> Verified Complete` + permanent deletion
   - Enhances `notify_citypulse_issue_lifecycle` to notify Worker Heads on routing and City Administrators on resolution.

2. **Edge function**: No new edge function required; keep `citypulse-admin-users` deployed from v6.

3. **Configure Worker Heads**:
   - Sign in as City Administrator -> **Settings -> Staff accounts & Worker Heads**.
   - Ensure each Field Crew member belongs to a department, then click **Set as head** (one Worker Head per department).

4. **Local verification** (Node/Bun tools were not installed in the packaging sandbox):
   ```bash
   npm run lint
   npm test
   npm run build
   ```

5. **No new npm packages** were added—`npm install` is not required if upgrading from v6.

Notes
- Admin "Act as" switches the UI preview role only; permanent delete, Staff Accounts, Worker Head assignment, and Audit Logs always check `profile.role === 'city_admin'`.
- Deleting a report removes the DB record, attached media metadata, storage objects, assignments, and AI analyses permanently while preserving the `issue_deleted` (and optional reason) rows in `public.audit_logs`.
- Realtime listeners are debounced (350ms) and coalesced with a 60s fallback poll, 45-minute signed URL cache, and staff name cache. Citizens skip querying `inspections` and `maintenance_updates`.
- RLS policies in the v7 migration wrap row-independent helpers (`auth.uid()`, `current_app_role()`, `is_city_admin()`) in `(select ...)` and index foreign-key columns (`worker_head_id`, `routed_via_head_id`) per current Supabase performance guidance.
- If your Supabase project still uses legacy `anon` / `service_role` JWT keys, plan to rotate to publishable (`sb_publishable_...`) and secret (`sb_secret_...`) keys as Supabase is deprecating the legacy pair in early 2027.
