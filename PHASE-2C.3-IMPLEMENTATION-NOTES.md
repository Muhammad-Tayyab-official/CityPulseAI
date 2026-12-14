# CityPulse AI — Phase 2C.3 Human Review & Feedback

## Scope
- Adds an auditable human review workflow for existing `issue_ai_analyses` records.
- Reuses the Phase 2C.2 table; no second AI-history table is created.
- Adds reviewed category, severity, department recommendation and optional reviewer feedback columns.
- Adds `review_citypulse_ai_analysis(...)` as the only authenticated write path for human review.
- Adds Accept / Reject controls, editable recommendation fields, reviewer feedback and previous-analysis history to the AI Detection page.

## Critical workflow boundary
Accepting or rejecting an AI suggestion changes only the AI analysis record. It does **not** update `issues.category`, `issues.severity`, `issues.status`, `issues.assigned_department_id`, `issues.is_verified`, `issues.verified_by`, or `issues.verified_at`. Existing inspector verification and assignment workflows remain authoritative and separate.

## Authorization
- Only `field_inspector`, `department_admin`, and `city_admin` may review.
- Department Administrators can review only analyses suggested for their department (or reports already assigned to their department), and cannot change the reviewed department recommendation to another department.
- The RPC is narrowly scoped `SECURITY DEFINER` (with an empty search path), checks `auth.uid()`, role and department scope, locks the analysis row, and only permits records in `pending_review` state. Direct table writes remain revoked from authenticated users.
- Authenticated users retain SELECT only on the analysis table; direct INSERT/UPDATE/DELETE are revoked. RLS remains enabled.

## Apply the migration
After merging this ZIP, open Supabase SQL Editor and run only:
`supabase/migrations/20261208120000_citypulse_ai_human_review.sql`

Do not rerun earlier Phase 2B or Phase 2C migrations. This migration assumes the Phase 2C.2 `issue_ai_analyses` table is already present.

## Test sequence
1. Sign in as a Field Inspector and open AI Detection.
2. Select a synthetic report with a `pending_review` AI analysis.
3. Confirm suggested category/severity/department prefill the review fields.
4. Change at least one field and enter a short reviewer note.
5. Accept; verify the AI analysis shows `accepted`, reviewer and time, and the corrected values.
6. Confirm the original issue category, severity, status, verification fields and assigned department are unchanged.
7. Generate/select another pending analysis and reject it with feedback; verify `rejected` is recorded.
8. Sign in as a Department Administrator and verify out-of-department review is rejected by the RPC.
9. Confirm the previous AI analyses list displays older records.

## Validation performed for this package
- 85 TypeScript/TSX source files passed TypeScript transpile syntax validation with zero syntax diagnostics.
- Full `npm run build`, ESLint, live SQL execution and live role/RLS integration tests were not run in this packaging environment (dependencies and project credentials are not included).
