# Phase 2F — SLA Monitoring & Work-Order Escalation

## Summary
Phase 2F adds read-only SLA monitoring and work-order escalation visibility powered by existing Supabase `assignments.due_at`, `assignments.status`, `assignments.assigned_to`, `assignments.department_id`, and `issues` records.

## Database & Security Impact
- **Schema changes:** None. No new migrations required.
- **RLS policies:** Unchanged. All existing role boundaries and Supabase relationships are preserved.
- **Safety guardrails:** Escalation alerts are advisory only. CityPulse never fabricates deadlines, auto-reassigns workers, verifies reports, or mutates official workflow status.

## SLA Classification Rules
- **Overdue:** Active assignment with `due_at < now()`.
- **Due Soon (48h):** Active assignment with `now() <= due_at <= now() + 48 hours`.
- **On Track:** Active assignment with `due_at > now() + 48 hours`.
- **No Deadline:** Active assignment with `due_at IS NULL`.

## Updated Files
- `src/lib/citypulse/model.ts` — Read-only SLA evaluation, summary, timing formatter, and department comparison helpers.
- `src/components/citypulse/store.tsx` — Populates optional read-only assignment SLA fields (`assignmentId`, `assignmentStatus`, `assignedToId`, `departmentId`, `dueAt`) from `public.assignments` for non-citizen roles.
- `src/components/citypulse/maintenance-page.tsx` — Role-scoped SLA KPI strip, escalation alert banner, SLA status filter, work-order SLA badges, and City Admin department SLA comparison table.
- `src/components/citypulse/role-dashboard.tsx` — Role-scoped SLA monitoring panels for City Admin, Department Admin, and Maintenance Worker (hidden for Citizens and Field Inspectors).
- `src/styles.css` — Phase 2F SLA badge, KPI strip, alert banner, and comparison table styles.
- `src/test/citypulse-workflow.test.ts` — Unit tests covering SLA classification, summary counts, and department comparison.

## Local Installation (Safe Merge into `D:\CityPulseAI`)
1. Extract this ZIP into `D:\CityPulseAI` (your local `.env.local`, `node_modules/`, and `.git/` are not included in the ZIP and will remain intact).
2. Run `npm run test` to verify all workflow and Phase 2F SLA unit tests pass.
3. Run `npm run build` and `npm run dev` to verify role-scoped SLA views in the browser.
