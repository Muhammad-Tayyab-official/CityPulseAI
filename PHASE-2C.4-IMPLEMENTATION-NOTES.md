# CityPulse AI — Phase 2C.4: Image-Based Infrastructure Analysis

## Scope

This phase adds a staff-triggered, image-only AI analysis path for an existing report photograph. It reuses the private `citypulse-issue-media` bucket, `issue_media` metadata, existing `issue_ai_analyses` history table, current Gemini secret, and existing human-review RPC/UI.

The AI result is advisory. It only updates the separate `issues.ai_*` suggestion fields and creates an AI analysis-history row. It does not change the official `category`, `severity`, `status`, `assigned_department_id`, `is_verified`, `verified_by`, or `verified_at` fields.

## Files changed / added

- `src/components/citypulse/ai-pages.tsx`
  - Replaces the old local preview-only image section with a real action against the report's existing private photo.
  - Reuses the existing privacy consent and human-review interface.
  - Labels text and image analyses in the result/history panel.
- `supabase/functions/citypulse-analyze-issue-image/index.ts`
  - New JWT-protected Edge Function.

## Database

**No new SQL migration is required.** The function reuses the Phase 2C.2 `public.issue_ai_analyses` table and existing rate-limit unique index. The human-review UI continues to rely on the Phase 2C.3 `review_citypulse_ai_analysis` RPC and columns. If Phase 2C.3 migration has not yet been applied, apply that previous migration once before using the human-review buttons; do not rerun it if it was already applied.

## Security and safeguards

- `verify_jwt` must be enabled when deploying the new Edge Function.
- Only `field_inspector`, `department_admin`, and `city_admin` can request analysis.
- The client sends only the issue UUID. The function retrieves the latest `report`-stage image through the caller's RLS-scoped `issue_media` query and downloads the private Storage object with the caller's JWT.
- Only JPEG, PNG, and WebP images are accepted; maximum image size for AI analysis is 8 MB.
- The Gemini API key and Supabase service-role key stay server-side.
- The existing five-attempt-per-staff-per-UTC-hour limit is shared with text classification.
- The existing two-minute duplicate-analysis guard is reused.
- Free-tier quota exhaustion returns an error. There is no paid-model fallback.
- Gemini free-tier content may be used by Google to improve its products. Use synthetic/demo photos only; do not analyze real citizen images containing people, license plates, personal documents, or sensitive information without an approved privacy basis.
- Image-only severity is uncertain and is not an on-site safety assessment.

## Merge and deployment

1. Back up the current project.
2. Merge the ZIP's `screenshot-to-screen-070-main` contents into the existing project. Preserve `.env.local`, `.git`, and `node_modules`.
3. Do not run any new SQL migration for Phase 2C.4.
4. Deploy only the new function with JWT verification enabled:

   ```bash
   supabase functions deploy citypulse-analyze-issue-image --project-ref xyxyjziccgxgirctkivl
   ```

   Or deploy the function source through the Supabase Dashboard Edge Functions editor with JWT verification enabled. Do not redeploy or modify the existing text-classification function as part of this phase.
5. Start the app with `npm run dev -- --host 127.0.0.1`.
6. Sign in as a Field Inspector, select a synthetic/demo report that has an uploaded report-stage image, accept the data-use notice, and click **Analyze report photograph**.
7. Confirm an AI analysis row is created with `prompt_version = citypulse-image-classifier-v1`, status `pending_review`, and the official issue workflow fields remain unchanged.
8. Use the existing human-review controls to accept/reject the suggestion if Phase 2C.3 is installed.

## Verification status

- TypeScript/TSX transpile syntax validation: zero syntax diagnostics for the two changed/new source files.
- ZIP contents checked for secrets and excluded folders.
- A full dependency-backed application build, Deno type-check, live Edge Function deployment, Gemini image call, and live Storage/RLS integration test have not been run in this package-preparation environment.
