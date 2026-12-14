# Phase 2G & Phase 2H — Notification Center & Advanced City Intelligence

## Summary
- **Phase 2G (Advanced Notifications & Alerts):** Connects the header Notification Center to `public.notifications` with real-time Supabase subscriptions, unread badges, read-state persistence (`read_at`), category filters (`All`, `Unread`, `Workflow`, `SLA Alerts`), and automated database triggers for workflow status changes and worker assignments.
- **Phase 2H (Advanced City Intelligence Dashboard):** Upgrades the Analytics workspace with dynamic timeframe filters (`All recorded reports`, `Last 7 days`, `Last 30 days`, `Last 90 days`), dynamic chronological 6-month trend grouping, an Executive Operational Intelligence panel (Verification Rate, Open Backlog, High-Severity Resolution Rate, SLA On-Time Compliance, Severity Breakdown), and a Department Operational & SLA Scorecard.

## Database Migration (Additive & RLS-Safe)
Apply `supabase/migrations/20261214120000_citypulse_notifications_triggers.sql` in the Supabase SQL Editor (or `supabase db push`):
- Preserves all existing tables, foreign keys, and RLS policies.
- Adds `SECURITY DEFINER` triggers `trg_citypulse_issue_notifications` and `trg_citypulse_assignment_notifications` so notifications are generated server-side without granting client `INSERT` privileges on `public.notifications`.

## Local Installation (Safe Merge into `D:\CityPulseAI`)
1. Extract `CityPulseAI_Phase2G_2H_Complete.zip` into `D:\CityPulseAI` (`.env.local`, `node_modules/`, and `.git/` are excluded and remain untouched).
2. Run `supabase/migrations/20261214120000_citypulse_notifications_triggers.sql` on your Supabase project (`xyxyjziccgxgirctkivl`).
3. Run `npm run test` and `npm run build` to verify all unit tests and production bundling.
