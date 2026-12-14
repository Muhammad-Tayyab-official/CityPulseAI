# CityPulse AI — Phase 2B.1: Issue Assignment

## Implemented

- Department Administrators and City Administrators can assign a verified issue to a real, existing Maintenance Worker profile.
- Department Administrators are limited to their own department; City Administrators can choose any active department.
- The worker selector only lists Maintenance Worker profiles whose `department_id` matches the selected department.
- Optional work instructions and target completion date are stored on the assignment row.
- Reassignment cancels the previous active assignment and creates a new assignment.
- The issue's department and status (`assigned`) are updated in the same database transaction as the assignment insert through `public.assign_citypulse_issue`.
- The worker dashboard refreshes when assignment rows change through Supabase Realtime.
- Issue lists now show the latest active assigned worker name where the signed-in staff role is allowed to read that assignment.
- The previous implicit assignment creation (which created unassigned assignment rows) has been removed. Department assignment is now handled by the explicit assignment action.
- RLS remains enabled. The RPC is `SECURITY INVOKER`, and assignment policies enforce department/worker matching.

## Required database migration

After merging the source files, run the complete contents of:

`supabase/migrations/20261130130000_citypulse_issue_assignment.sql`

in the Supabase SQL Editor for the CityPulse project. Do not disable RLS and do not use a service-role key in the browser.

## Test procedure

1. Sign in as a Citizen and submit a real issue report.
2. Sign in as the Field Inspector. Open the report and move it from `Reported` to `Under Review`, then to `Verified`.
3. Sign in as the City Administrator. Open the verified report, select `Public Works`, select the existing Public Works Maintenance Worker, optionally add instructions and a due date, then choose **Assign work order**.
4. Sign in as the Maintenance Worker. The assigned report should appear in **My maintenance workspace** after the assignment event or a page refresh.
5. Confirm the report shows `Assigned`, the department and assigned worker are visible, and the assignment exists in the Supabase `assignments` table.
6. Try to assign a worker from a different department. The UI filters them out, and the database rejects a mismatched worker even if a client request is manually attempted.

## Current demo-account limitation

The current demo Maintenance Worker belongs to **Public Works**, while the demo Department Administrator belongs to **Sanitation**. Therefore:

- City Administrator can test assignment to the existing Public Works worker.
- Department Administrator will see no selectable worker for Sanitation until a real Maintenance Worker profile is provisioned in Sanitation.
- The UI intentionally does not invent or fabricate staff accounts.

## Not included in this sub-step

Inspector verification records, worker accept/start/complete actions, citizen progress timeline, notifications and full audit events are later workflow tasks. This sub-step only implements the real assignment operation.
