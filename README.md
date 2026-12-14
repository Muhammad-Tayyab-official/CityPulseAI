# Screenshot to Screen

Implement exactly the screenshot and nothing else

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/6c08317f-6d1f-4ec4-a389-2c5dbd7616a2).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```


## CityPulse AI — Supabase setup

This repository is configured to use the existing CityPulse Supabase project.

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the Supabase publishable key or legacy anon key). Never use a `service_role` key in browser code.
3. Install dependencies with `bun install` (or `npm install`) and start with `bun run dev` (or `npm run dev`).
4. Create an account using the sign-up screen. Supabase Auth may require email confirmation depending on the project's Auth settings.
5. New accounts receive the `citizen` role by default. Staff roles must be assigned by a trusted project administrator through the Supabase SQL Editor, never through the client UI. Example:

```sql
update public.profiles
set role = 'city_admin'
where id = (select id from auth.users where email = 'YOUR_ADMIN_EMAIL');
```

Use `field_inspector`, `maintenance_worker`, `department_admin`, or `city_admin` as appropriate. Only promote a trusted account after verifying its identity.

The application reads only actual rows permitted by Row Level Security. An empty database therefore displays empty metrics and an empty issue map. OpenStreetMap supplies the basemap only; it does not provide live traffic or civic issue data.

## Current integration scope

- Supabase email/password authentication and profile-based role display.
- Database-backed issue listing and reporting.
- Private issue-photo upload and signed URL display.
- Realtime refresh when issue rows change.
- Real Sahiwal OpenStreetMap basemap; issue markers require actual stored coordinates.

Phase 2C.2 adds staff-triggered text classification suggestions through a secured Supabase Edge Function after its migration, Gemini secret, and deployment steps are completed. Image analysis and the conversational LLM assistant remain unconnected. AI suggestions never replace human verification or operational issue fields.
