# Phase 2B.2 — Workflow Routing & Tracking

## What changed
- Inspector verification now calls `verify_citypulse_issue` instead of only changing the status field.
- The database records `verified_by`, `verified_at`, and `is_verified`.
- The verified issue is routed to the department mapped to its category.
- Department dashboards can now find newly verified reports in their queue.
- Inspector findings and maintenance notes have the required authenticated table grants.
- Maintenance workers can update only their own assignment status; issue and assignment states stay synchronized.
- RLS remains enabled.

## Department routing
| Category | Department |
|---|---|
| Waste accumulation | Sanitation |
| Streetlight failure | Electrical Services |
| Water & drainage | Water & Sewerage |
| Road damage, obstruction, infrastructure damage | Public Works |

Routing happens after human verification, not immediately when a citizen submits a report. This keeps unverified reports out of operational work queues.

## Important demo constraint
The existing Maintenance Worker demo profile belongs to Public Works. The Department Administrator demo profile belongs to Sanitation and there is currently no Sanitation Maintenance Worker. For an end-to-end assignment test with the existing accounts, use a Public Works-category report and City Administrator. Provision a real Sanitation worker before testing Sanitation allocation.
