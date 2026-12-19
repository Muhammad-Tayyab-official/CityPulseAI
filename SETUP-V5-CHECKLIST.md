# CityPulse AI v6: setup checklist

1. **Migration** (SQL editor or `supabase db push`): `supabase/migrations/20261220100000_citypulse_staff_account_rules.sql`
   Only a city admin (or the service role) can change `profiles.role`. Self-signup always creates a citizen.
2. **Edge function**: `supabase functions deploy citypulse-admin-users`
   Uses the default secrets `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. No new secrets.
3. **First admin**: use the existing demo script `supabase/demo/assign-demo-roles.sql` (or set `profiles.role = 'city_admin'` once in SQL). After that, create Inspector and Field Crew accounts from Settings > Staff accounts.
4. **Backgrounds**: the three Sahiwal photos are in `public/backgrounds/` (highway, lawn, monument). To swap one, replace the file or edit `src/lib/citypulse/backgrounds.ts`.
5. `npm install` is not needed (no new packages), then `npm run dev`.

Notes
- Admin "Act as" (profile icon menu) changes what the interface shows. Database access stays the admin's own.
- Removing a staff account that already has inspections or work orders deactivates it (role removed, sign-in blocked) so the audit trail stays intact.
- "Forgot password" emails a reset link for citizens only; staff passwords are reset by the admin.
