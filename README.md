# CityPulse AI — Smart City Infrastructure Platform for Sahiwal

<p align="center">
  <strong>Turning community-reported civic issues into a transparent, human-supervised workflow.</strong><br/>
  A student-built smart-city prototype focused on Sahiwal, Punjab, Pakistan.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Project-Student%20Prototype-0F766E" alt="Student prototype"/>
  <img src="https://img.shields.io/badge/Frontend-React%2019-149ECA?logo=react&logoColor=white" alt="React 19"/>
  <img src="https://img.shields.io/badge/TypeScript-5.8%2B-3178C6?logo=typescript&logoColor=white" alt="TypeScript"/>
  <img src="https://img.shields.io/badge/Backend-Supabase-3ECF8E?logo=supabase&logoColor=white" alt="Supabase"/>
  <img src="https://img.shields.io/badge/AI-Gemini%20%7C%20Advisory-8E75B2" alt="Gemini advisory AI"/>
  <img src="https://img.shields.io/badge/Maps-OpenStreetMap-7EAA50?logo=openstreetmap&logoColor=white" alt="OpenStreetMap"/>
</p>

---

## Overview

**CityPulse AI** is a web-based civic infrastructure monitoring and issue-management prototype designed around the needs of **Sahiwal, Punjab, Pakistan**. It gives citizens a structured way to report local infrastructure problems and gives authorized staff a shared workspace to review evidence, coordinate maintenance, and track progress.

The project explores how a combination of role-based workflows, geotagged reports, map-based visibility, analytics, and carefully bounded AI assistance can support more organized civic issue handling.

> **Project status and scope:** CityPulse AI is an independent student prototype, not an official government or municipal platform. It is not connected to Sahiwal's municipal departments, emergency services, or government systems. Maps use OpenStreetMap basemap tiles; issue information comes from records stored in the configured Supabase project. The application does not claim to provide live city-wide traffic, infrastructure sensors, or official service status.

## Key capabilities

- **Citizen issue reporting** — submit a title, description, category, preliminary severity, location, GPS coordinates, and photographic evidence.
- **Issue review and verification** — staff review submitted reports and make human decisions before work proceeds.
- **Role-based workspaces** — provide separate experiences for citizens, field inspectors, maintenance workers, department administrators, and city administrators.
- **Department workflow** — route verified issues into department-level work management and track operational status through completion.
- **Geographic visibility** — display stored report coordinates on an OpenStreetMap-based map; map markers depend on real records and valid coordinates.
- **AI-assisted triage** — use secured Supabase Edge Functions for advisory text/image analysis and suggested classification where configured.
- **Civic assistant** — provide role-aware assistance through the configured server-side AI function.
- **Analytics and exports** — inspect issue trends and operational summaries and export available report/audit data.
- **Audit-aware operations** — preserve human responsibility for verification, assignment, maintenance, and final closure.
- **Language accessibility** — the interface is being extended with English and Roman Urdu support; check the current UI implementation for the exact translated coverage.

## User roles

| Role | Main responsibility |
|---|---|
| **Citizen** | Submit civic issue reports, attach evidence, and track own reports. |
| **Field Inspector** | Review incoming reports, inspect evidence, and make verification decisions. |
| **Maintenance Worker / Field Crew** | Work on department-routed maintenance tasks and record progress and completion evidence. |
| **Department Admin** | Manage work within the assigned department and oversee its maintenance queue. |
| **City Admin** | Oversee city-wide operations, manage staff accounts, and perform final administrative closure. |

The application also includes a City Admin role-simulation experience for reviewing role-specific workspaces. Role simulation is a UI convenience, **not an authentication bypass**: database permissions must continue to be enforced against the real authenticated account and Supabase policies.

## Issue lifecycle

The intended seven-stage civic workflow is:

1. **Reported** — a citizen or authorized user submits a report with details and evidence.
2. **Under Review** — an inspector begins the human review process.
3. **Verified** — an authorized inspector verifies the issue; AI output may inform the review but cannot make this decision.
4. **Assigned** — the verified issue is routed to the responsible department.
5. **In Progress** — department staff / field crew begin maintenance work.
6. **Resolved** — the responsible team records the work performed and required completion evidence.
7. **Verified Complete** — City Admin performs the final administrative closure.

The database workflow and role policies are authoritative. A status shown in the interface is not proof that an issue has been officially resolved by a municipal authority.

## Architecture

The architecture is organized into four layers:

1. **Client application** — React, TypeScript, TanStack Router, shared UI components, dashboards, maps, charts, and the CityPulse application store.
2. **Supabase client and security boundary** — the browser uses the Supabase URL and publishable/anon key; authenticated requests are evaluated by Supabase Auth, Row Level Security (RLS), and database workflow triggers.
3. **Supabase backend** — PostgreSQL tables and relationships, private object storage, Realtime, and server-side Edge Functions for privileged or AI-assisted operations.
4. **External services** — Google Gemini for configured AI assistance and OpenStreetMap for map tiles.

<p align="center">
  <a href="docs/architecture.svg">
    <img src="docs/architecture.svg" alt="CityPulse AI system architecture diagram" width="100%"/>
  </a>
</p>

**Separate architecture files**
- [Architecture diagram (SVG)](docs/architecture.svg) — open or download the visual diagram.
- [Architecture notes and editable Mermaid source](docs/architecture.md) — component responsibilities, data flow, trust boundaries, and workflow diagram.

### Security design principles

- Never expose Supabase `service_role` credentials or AI provider secrets in browser code.
- Use the publishable/anon key only in the client; rely on Auth, RLS, and server-side authorization for protected operations.
- Keep account creation and privileged administrative actions behind a server-side Edge Function.
- Treat AI output as an advisory suggestion with a human decision required.
- Do not let AI independently verify, reject, assign, resolve, or close civic issues.
- Keep demo/sample data clearly identified; do not present it as live municipal data.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript |
| Routing / app framework | TanStack Router, TanStack Start |
| Build tooling | Vite, Bun / npm |
| Styling and UI | Tailwind CSS, Radix UI, Lucide |
| Forms and validation | React Hook Form, Zod |
| Data visualization | Recharts |
| Maps | Leaflet, OpenStreetMap tiles, marker clustering |
| Backend and database | Supabase, PostgreSQL |
| Authentication | Supabase Auth |
| File storage | Supabase Storage |
| Realtime updates | Supabase Realtime |
| Server-side operations | Supabase Edge Functions (Deno) |
| AI integration | Google Gemini API through server-side functions |

## Repository structure

The main application code is organized approximately as follows:

```text
CityPulseAI/
├── src/
│   ├── components/
│   │   ├── citypulse/       # CityPulse pages, shell, dashboards and workflows
│   │   └── ui/              # Shared interface components
│   ├── lib/
│   │   ├── citypulse/       # Domain models and workflow helpers
│   │   └── supabase*        # Supabase client configuration
│   └── routes/              # TanStack application routes
├── public/                  # Static assets and branding
├── supabase/
│   ├── functions/           # Server-side Edge Functions
│   └── migrations/          # Database schema, RLS and workflow migrations
├── docs/
│   ├── architecture.svg     # Standalone architecture diagram
│   └── architecture.md      # Architecture documentation + Mermaid source
├── .env.example             # Safe environment-variable template
├── package.json
├── bun.lock
└── README.md
```

The exact set of files can evolve as the prototype develops. Supabase migrations and Edge Functions should be reviewed alongside the application code when deploying a new version.

## Getting started

### Prerequisites

- Git
- [Bun](https://bun.sh/) (recommended; the repository includes `bun.lock`) or a compatible Node.js/npm installation
- A Supabase project that you control
- Google Gemini API key if you want to enable the AI Edge Functions

### 1. Clone the repository

```bash
git clone https://github.com/Muhammad-Tayyab-official/CityPulseAI.git
cd CityPulseAI
```

### 2. Install dependencies

**Bun (recommended)**

```bash
bun install
```

**npm alternative**

```bash
npm install
```

If you change dependencies while using Bun, regenerate and commit the lockfile before deploying with frozen-lockfile CI builds:

```bash
bun install
git add package.json bun.lock
git commit -m "Update dependencies and Bun lockfile"
```

### 3. Configure environment variables

Copy the example file:

**Windows PowerShell**
```powershell
Copy-Item .env.example .env.local
```

**macOS / Linux**
```bash
cp .env.example .env.local
```

Set the browser-safe Supabase values in `.env.local`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

Use the Supabase publishable key (or legacy anon key) for the browser client. **Never put a `service_role` key, database password, or Gemini API key in a `VITE_*` variable or commit secrets to Git.**

### 4. Configure Supabase

1. Create or select your Supabase project.
2. Review the SQL files under `supabase/migrations/`.
3. Apply the required migrations to the intended project in the correct order.
4. Confirm that Row Level Security is enabled and that the policies match the current application roles.
5. Create/configure the private storage bucket(s) required by the application and review their access policies.
6. Configure Supabase Auth settings and trusted staff accounts.
7. Deploy the Edge Functions required by the features you intend to use.

> Do not run an old migration blindly against a database that already contains later schema changes. Back up important data and compare the migration history before applying changes.

### 5. Configure AI Edge Functions (optional)

AI features require server-side configuration. Add the Gemini API key as a Supabase Edge Function secret, using the exact secret name referenced by the function source. Deploy only the functions you intend to enable.

Typical Supabase CLI workflow:

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase functions deploy citypulse-classify-issue
```

Other function directories are under `supabase/functions/`. Check each function's source and required secrets before deploying it. Never paste provider secrets into frontend source code or public repository files.

### 6. Run the development server

**Bun**
```bash
bun run dev
```

**npm**
```bash
npm run dev
```

Open the local URL printed by Vite (commonly `http://localhost:5173`).

### 7. Build and check the project

```bash
bun run build
bun run lint
bun run test
```

Use `npm run build`, `npm run lint`, and `npm run test` if you installed with npm. A successful frontend build does not by itself confirm that Supabase migrations, RLS policies, storage permissions, Edge Functions, or external API secrets are configured correctly.

## Data, maps, and AI boundaries

### Data integrity

- Reports and operational status should come from the configured Supabase database.
- An empty database should show empty/zero report states rather than invented live statistics.
- GPS coordinates are user-provided or browser-provided and should be reviewed for accuracy.
- Map tiles provide geographic context only; they do not supply civic incident records or live traffic feeds.

### AI is advisory

AI-assisted classification or image analysis may suggest a category, severity, department, confidence, or explanation. These suggestions are decision support only. A human staff member remains responsible for verification and every operational status change.

### Privacy and credentials

Issue photographs and location details can be sensitive. Configure storage as private where appropriate, enforce least-privilege access, avoid exposing personal information in public exports, and keep secrets out of source control.

## Current limitations

- This is a prototype and has not been established as an official municipal service.
- Live operational data depends on the Supabase project, its records, policies, and deployed functions.
- OpenStreetMap is used as a basemap; no live traffic sensor or municipal infrastructure feed is implied.
- AI features depend on valid server-side credentials, deployed functions, provider availability, and configured database policies.
- AI suggestions may be incorrect and require human review.
- Deployment readiness must be tested against the target Supabase project; local build success alone is insufficient.
- Roman Urdu localization coverage may vary by screen as translation work continues.

## Roadmap

- [ ] Complete and test English / Roman Urdu coverage across all screens and system messages.
- [ ] Add automated tests for critical role and issue-status transitions.
- [ ] Add a repeatable Supabase migration and deployment checklist.
- [ ] Improve accessibility and mobile usability across staff workflows.
- [ ] Document reproducible demo data separately from real user-submitted records.
- [ ] Validate security policies and storage access before any public deployment.

## Contributing

Contributions, bug reports, and suggestions are welcome. For a useful issue report, include:

1. The role/account type being used (never share passwords or tokens).
2. The screen and action that caused the problem.
3. The exact error message and relevant browser console/network response.
4. Whether the issue reproduces with a clean session.

For code changes, keep database migrations, RLS policies, Edge Function authorization, and frontend behavior consistent. Do not weaken security policies merely to make a UI action succeed.

## Author

**Muhammad Tayyab**  
Mathematics and Data Science Student

- GitHub: [@Muhammad-Tayyab-official](https://github.com/Muhammad-Tayyab-official)

---

<p align="center">
  <sub>Built as an independent student prototype exploring AI-assisted civic infrastructure management for Sahiwal, Pakistan.</sub>
</p>
