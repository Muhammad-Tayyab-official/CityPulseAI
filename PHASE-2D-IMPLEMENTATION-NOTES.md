# CityPulse AI — Phase 2D: AI Performance & Accuracy Analytics

## Scope
- Adds a privacy-preserving aggregate dashboard to the existing Infrastructure Analytics page.
- Reuses `public.issue_ai_analyses`; no new tables or provider calls are introduced.
- Shows total, pending, accepted, rejected and failed analyses; review agreement indicators; correction counts; reviewed confidence; and category-level outcome counts.
- City Administrators see city-wide aggregates. Department Administrators see only analyses associated with their department.

## Metric definitions
- Category / severity / department agreement is calculated only among `accepted` analyses, where the reviewer retained the AI suggestion unchanged.
- Rejected suggestions are not classified as correct or incorrect.
- These are human-review agreement indicators, not independently validated model accuracy scores.
- No report-level personal data, reviewer names, report descriptions, or images are returned by the aggregate RPC.

## Database migration
Run only `supabase/migrations/20261211140000_citypulse_ai_quality_analytics.sql` once in the Supabase SQL Editor after merging this ZIP. It creates `get_citypulse_ai_quality_metrics()` with explicit role and department scope checks. It does not change RLS, issue records, verification, assignment, or review records.
Do not rerun previous Phase 2B / 2C migrations.

## Access
- City Admin: city-wide aggregate metrics.
- Department Admin: department-scoped aggregate metrics.
- Other roles do not see the AI performance panel and cannot execute the RPC.

## Merge
1. Back up `D:\CityPulseAI`.
2. Merge the contents of `screenshot-to-screen-070-main` into the project.
3. Preserve `.env.local`, `.git`, and `node_modules`.
4. Run the new SQL migration once.
5. Start the app: `npm run dev -- --host 127.0.0.1`.

## Validation
- Source files were reviewed against the Phase 2C.4 archive.
- No new AI provider request, Edge Function, API key, or storage permission is needed.
- A full application build and live RPC / RLS integration test have not been run in this package-preparation environment.
