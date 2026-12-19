# CityPulse AI — Department-Managed Issue Workflow

## What changed

- Removed the **Delegate to Field Crew** panel and its crew-member dropdown.
- Removed the individual crew selector from the initial department assignment panel.
- Department-level assignments now create a normal work-order record with `assigned_to = NULL`; department, instructions, and optional due date are retained.
- Department Administrators manage the lifecycle directly: `Assigned → In Progress → Resolved`.
- A completion photograph and a maintenance note are still required before `Resolved`.
- City Administrators retain final closure: `Resolved → Verified Complete`.
- Worker Head designation controls and the delegation RPC are removed from the active application workflow.
- Existing Field Crew accounts, historical assignments, worker-head metadata, audit logs, and database relationships are preserved. The Field Crew role remains available for historical records and role-simulation compatibility, but new individual crew assignments are disabled.
- The City Admin role simulation remains intact. The backend continues to authorize using the real authenticated profile, not the simulated UI role.

## Required Supabase database update

The frontend calls the revised `assign_citypulse_issue` RPC and expects department-level assignments. **Apply the SQL migration before using the updated frontend.**

Migration file:

`supabase/migrations/20261222120000_citypulse_department_managed_workflow.sql`

Recommended method:

1. Open the Supabase Dashboard for the CityPulse project.
2. Open **SQL Editor** and create a new query.
3. Copy the complete contents of the migration file above into the editor.
4. Review the SQL, then run it once.
5. Refresh the application and test with a real Department Admin or City Admin account.

The migration changes the assignment insert policy, replaces the department-assignment RPC, removes the old delegation and Worker Head designation RPCs, and updates the issue status guard. It does **not** delete profiles, assignments, issues, media, or audit history.

## Expected workflow after migration

1. Citizen submits a report.
2. Field Inspector reviews and verifies it.
3. Existing automatic department routing assigns the responsible department.
4. Department Administrator opens the verified issue and selects **Assign to department**. No worker dropdown is shown or required.
5. Department Administrator moves the issue to **In Progress**, adds notes, uploads completion evidence, then moves it to **Resolved**.
6. City Administrator reviews and moves it to **Verified Complete**.
7. Citizen continues to track the issue status as before.

## Validation performed on the supplied source

- Automated tests: **25 passed**.
- The delegation component, crew dropdown, and client-side delegation RPC call were removed.
- A full production build could not be completed in the supplied runtime because the existing `lightningcss` package is missing its Linux native binary. This is an environment/dependency issue, not a reported source compilation failure.
- The Supabase migration is included but has not been applied to the live project from this ZIP preparation. Apply it in SQL Editor before testing the new workflow.
