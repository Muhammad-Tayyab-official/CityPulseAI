# Phase 2C.3 safe merge

1. Stop the Vite server with Ctrl+C.
2. Back up your current `D:\CityPulseAI` folder.
3. Extract this ZIP and copy the contents of `screenshot-to-screen-070-main` into `D:\CityPulseAI`, choosing Replace when prompted.
4. Keep your existing `.env.local`, `.git`, and `node_modules`; do not replace them.
5. Do not run `supabase db reset`, `supabase db push`, or any earlier Phase 2B / Phase 2C migration.
6. In Supabase SQL Editor, run only `supabase/migrations/20261208120000_citypulse_ai_human_review.sql` from this package.
7. Start the app with `npm run dev -- --host 127.0.0.1`.
8. Follow the test sequence in `PHASE-2C.3-IMPLEMENTATION-NOTES.md`.

The SQL migration is additive and keeps RLS enabled. If SQL Editor reports any error, stop and share the exact error; do not partially edit the SQL or retry a modified script.
