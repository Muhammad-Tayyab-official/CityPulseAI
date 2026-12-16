# CityPulse AI — Phase 2A: Role-specific workspaces

## Included
- Citizen landing dashboard: own reports, review/in-progress/completed counts, report/map/assistant shortcuts.
- Field Inspector landing dashboard: assignments linked to the signed-in inspector account.
- Maintenance Worker landing dashboard: assignments linked to the signed-in worker account.
- Department Administrator landing dashboard: issue queue and metrics filtered to the department on the signed-in profile.
- City Administrator landing dashboard: citywide issue register and audit-log count.
- Role-aware sidebar navigation and client-side route redirection for routes not included in each role's workspace.
- Issue records now retain their database UUID and reporter UUID in the client model so role dashboards can match real Supabase records and assignments.
- Profile loading now blocks the workspace briefly after sign-in so staff users do not flash the Citizen dashboard while their database role is loading.

## Important data behavior
- Dashboard numbers are calculated from rows returned by Supabase; there are no seeded or invented metrics.
- Inspector/worker dashboards remain in a truthful empty state until a department administrator assigns work to those user accounts in `public.assignments`.
- The current demo department setup places the department administrator in Sanitation and the maintenance worker/inspector in Public Works. These are intentionally separate department memberships.
- No database schema or RLS policy was changed by this ZIP. Existing Supabase RLS remains active. The route restrictions in this milestone are frontend navigation/UX controls, not a substitute for server-side authorization. A separate, tested RLS-hardening migration is still required before treating role isolation as production security.
- Existing issue detail workflow controls are preserved. Review each workflow action with demo accounts before competition use.

## Verification status
- Source files and ZIP contents were inspected.
- A TypeScript check was attempted but could not run because dependencies are not present in this isolated build workspace (`vite/client` and `vitest/globals` type definitions were unavailable).
- `npm install --no-package-lock --no-audit --legacy-peer-deps` timed out in this environment; therefore a production build and automated tests are not claimed as passing.
