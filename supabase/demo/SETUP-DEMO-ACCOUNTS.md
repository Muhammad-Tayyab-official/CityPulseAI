# Set up the five CityPulse demo accounts

1. Open Supabase Dashboard → Authentication → Users.
2. Click **Add user** → **Create new user**.
3. Create each of the five users using the exact credentials in `demo-accounts.md`. Keep **Auto Confirm User** enabled for these controlled demo users because email confirmation is currently disabled for the project.
4. After all five users exist, open SQL Editor and run the complete contents of `assign-demo-roles.sql`.
5. Confirm the query returns five rows with the expected roles.
6. In the CityPulse app, sign out and sign in with each account to verify its workspace.

The SQL script does not create Auth users, store passwords, disable RLS, or change policies. Supabase Auth owns the passwords; the SQL script only maps the already-created users to their intended application roles.

If Supabase Dashboard does not accept the `.test` email domain in your project, use five email addresses you control instead, then replace the five email literals in `assign-demo-roles.sql` with those exact addresses before running it. Keep passwords private.
