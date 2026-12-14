# Phase 2K & Phase 2L — Civic Reports/Exports & Workspace Governance

## Summary
- **Phase 2K (Civic Reports, Audits & Multi-Format Exports):**
  - Adds RFC-4180 CSV export (`buildIssuesCsvExport`), structured JSON Governance & Intelligence bundle export (`buildCivicAuditJsonBundle`), and print-ready HTML/PDF Executive Civic Brief generation (`buildExecutiveBriefHtml`) in `src/lib/citypulse/model.ts` and `src/components/citypulse/shared.tsx`.
  - Integrates multi-format export buttons across `AnalyticsPage`, `IssuesPage`, and `SettingsPage` while strictly preserving role-scoped visibility and excluding personal reporter contact details.
- **Phase 2L (Workspace Governance, Audit Trail & System Operations):**
  - Adds additive SQL migration `supabase/migrations/20261214150000_citypulse_audit_logs_triggers.sql` with `SECURITY DEFINER` triggers (`trg_citypulse_issue_audit` and `trg_citypulse_assignment_audit`) that populate `public.audit_logs` on issue creation, status transitions, verification, department routing, and work-order assignments without granting client `INSERT` access.
  - Upgrades `SettingsPage` (`src/components/citypulse/settings-page.tsx`) with accurate Phase 2 connected-service status indicators, a 5-role PostgreSQL RLS Permission Matrix (`getRolePermissionMatrix`), multi-format governance exports, and a City Administrator **Immutable Governance Audit Trail** viewer backed by `audit_logs_admin_read`.

## Database Migration (Additive & RLS-Safe)
Apply `supabase/migrations/20261214150000_citypulse_audit_logs_triggers.sql` in the Supabase SQL Editor (or `supabase db push`):
- Preserves all existing tables, foreign keys, and RLS policies (`audit_logs_admin_read` remains restricted to `public.is_city_admin()`).

## Local Installation (Safe Merge into `D:\CityPulseAI`)
1. Extract `CityPulseAI_Phase2K_2L_Complete.zip` into `D:\CityPulseAI` (`.env.local`, `node_modules/`, and `.git/` are excluded and remain intact).
2. Run `supabase/migrations/20261214150000_citypulse_audit_logs_triggers.sql` on your Supabase project (`xyxyjziccgxgirctkivl`).
3. Run `npm run test` and `npm run build` to verify all unit tests and production bundling.
