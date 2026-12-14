# CityPulse AI — Phase 2C.2 Text Classification

## Scope

This phase adds **staff-triggered, text-only AI suggestions** for existing reports in `Reported` or `Under Review` status. It does not implement image analysis or the CityPulse conversational assistant.

The AI result is advisory. It does not modify the report's human-entered `category`, `severity`, `status`, `assigned_department_id`, `is_verified`, `verified_by`, or `verified_at` fields. The latest suggestion is also mirrored into the existing `issues.ai_*` fields, which remain separate from operational fields.

## Cost and privacy safeguards

- Gemini model allowlist is restricted to `gemini-3.5-flash-lite` and `gemini-3.6-flash`, which are listed with free-tier standard inference on Google's current pricing page at the time this package was prepared. Availability and quotas can change.
- Do not attach a billing account or upgrade the Google AI Studio project. If free quota is exhausted, the function returns an error and does not switch to a paid model or paid endpoint.
- Gemini free-tier prompts may be used by Google to improve its products. Use synthetic/demo report text only in this phase. Do not submit personal or sensitive citizen information.
- The browser never receives `GEMINI_API_KEY` or a Supabase service-role/secret key.
- The Edge Function requires a valid Supabase user JWT and restricts requests to `field_inspector`, `department_admin`, and `city_admin`.
- The function reads report text from Supabase using the caller's RLS-scoped client. The client can send only an issue UUID, not arbitrary prompt text.
- Rate limit: maximum 5 AI analysis attempts per staff account per UTC clock-hour (enforced by a unique database index); duplicate recent requests for the same issue are rejected.
- Provider timeout: 22 seconds. Invalid model output is rejected by strict enum/range validation.

## Files added/changed

- `supabase/migrations/20261203160000_citypulse_ai_text_classification.sql`
- `supabase/functions/citypulse-classify-issue/index.ts`
- `src/components/citypulse/ai-pages.tsx`

## Merge procedure

1. Back up the project ZIP and keep `.env.local` untouched.
2. Merge the ZIP contents into the existing project. Do not replace `.env.local`, `.git`, or `node_modules`.
3. The Phase 2C.2 migration has already been applied to the linked Supabase project and verified. The included migration file uses the matching remote version `20261203102928`; do not run it again in that project. Do not rerun earlier Phase 2B migrations.
4. In Supabase Dashboard → Edge Functions → Secrets, add `GEMINI_API_KEY` using a key from Google AI Studio. Never paste the key into ChatGPT, source code, `.env.local`, or a `VITE_` variable.
5. Keep Google Cloud billing disabled / do not upgrade the AI Studio project. The function allowlist blocks non-free model IDs, but account billing configuration remains under the account owner's control.
6. Deploy the function `citypulse-classify-issue` with `verify_jwt = true`. The function source is in `supabase/functions/citypulse-classify-issue/index.ts`. If using the Supabase CLI, deploy only this function; do not reset or push all migrations.
7. Start the app with `npm run dev -- --host 127.0.0.1`.
8. Sign in as a Field Inspector, Department Administrator, or City Administrator. Select a synthetic/demo report in `Reported` or `Under Review`, accept the privacy notice, and run one test analysis.
9. Verify that a row appears in `public.issue_ai_analyses` and the `issues.ai_*` fields update, while the official `category`, `severity`, `status`, `assigned_department_id`, and verification fields remain unchanged.

## Deploy command (only after the migration and secret are ready)

```bash
supabase functions deploy citypulse-classify-issue --project-ref xyxyjziccgxgirctkivl
```

If the CLI asks to link the project, use the existing project ref above. Do not run `supabase db reset` or a full migration push as a workaround.

## Verification checklist

- Citizen cannot invoke the function (403).
- Staff can classify only an existing report they can read under RLS.
- Only `Reported` and `Under Review` reports are eligible.
- A quota error returns 429; there is no paid fallback.
- Missing API secret returns 503 without exposing any key.
- Invalid JSON/model output is rejected and recorded as failed.
- Repeated rapid requests are rejected.
- AI results remain suggestions; official issue fields do not change.
- Existing report submission, assignment, verification, and maintenance tracking still work.

## Known limitation

The Supabase project currently has no deployed Edge Functions. The project itself is `ACTIVE_HEALTHY` and the organization is on the Free plan. The database migration is already applied. The function must be deployed after the secret is configured. The database migration history also does not list the later Phase 2B workflow migrations even though their RPCs exist in the live database; this package deliberately does not rewrite that history.
