# CityPulse AI — Architecture Notes

This document describes the intended architecture represented in [architecture.svg](./architecture.svg). It is a technical guide to the repository, not a claim that every external integration is deployed or enabled in every environment.

## 1. System context

CityPulse AI is a browser-based civic issue workflow prototype for Sahiwal. The client communicates with Supabase using an authenticated session. Supabase is the security and persistence boundary for profiles, issue records, media metadata, operational updates, assignments, audit records, and related data.

External services are deliberately limited:
- **Google Gemini** is called from server-side Edge Functions for configured AI-assisted tasks.
- **OpenStreetMap** supplies map tiles; issue pins are derived from CityPulse records, not from OSM.

## 2. Main components

| Component | Responsibility |
|---|---|
| React + TypeScript client | Renders citizen and staff workspaces, forms, dashboards, maps, analytics, and dialogs. |
| TanStack Router | Organizes application routes and navigation. |
| CityPulse store / domain model | Shapes application state and shared issue/workflow helpers. |
| Supabase JS client | Sends authenticated database, storage, realtime, and function requests. |
| Supabase Auth | Establishes the actual signed-in identity and session. |
| PostgreSQL | Stores profiles, civic reports, media metadata, department/assignment information, maintenance updates, and audit-related records according to the active migrations. |
| RLS and workflow triggers | Enforce row-level access and allowed status transitions at the database boundary. |
| Supabase Storage | Holds report and maintenance media under configured bucket and object policies. |
| Supabase Realtime | Notifies connected clients about subscribed database changes. |
| Edge Functions | Handle privileged account operations and configured AI workflows without exposing server secrets to the browser. |
| Gemini API | Returns model-generated suggestions to the calling server-side function. |
| OpenStreetMap tiles | Render geographic context behind stored report coordinates. |

## 3. Role and trust model

The application distinguishes five operational roles:

- **Citizen** — creates reports and follows own submissions.
- **Field Inspector** — reviews and verifies submitted reports.
- **Maintenance Worker / Field Crew** — carries out assigned department work and records progress.
- **Department Admin** — oversees work within the assigned department.
- **City Admin** — oversees staff and city-wide workflow, including final closure.

The City Admin may use a role-simulation interface to inspect other workspaces. Simulation changes the active UI perspective only; it must not change the authenticated Supabase identity or bypass database authorization. Sensitive operations must be authorized using the real session and server/database policy.

## 4. Seven-stage issue lifecycle

```mermaid
stateDiagram-v2
  [*] --> Reported
  Reported --> UnderReview: Staff begins review
  UnderReview --> Verified: Inspector verifies
  UnderReview --> Rejected: Human decision
  Verified --> Assigned: Department routing
  Assigned --> InProgress: Work begins
  InProgress --> Resolved: Work evidence recorded
  Resolved --> VerifiedComplete: City Admin closes
  Rejected --> [*]
  VerifiedComplete --> [*]
```

AI suggestions can assist triage but are not transitions in this state machine. Verification, rejection, assignment, resolution, and closure remain human-controlled actions subject to database rules.

## 5. Typical request flows

### Citizen report submission

1. Citizen signs in through Supabase Auth.
2. Client validates report fields and location information.
3. The browser uploads the selected photograph to the configured storage bucket using the user's session.
4. The client writes the report and associated metadata through the Supabase client.
5. RLS evaluates whether the signed-in user may create the record.
6. The issue appears in authorized staff views and realtime subscriptions where configured.

### Human review and department work

1. An inspector opens a report and reviews its details and evidence.
2. The inspector makes the verification decision.
3. Verified reports can proceed to department routing under the configured workflow.
4. Department staff / field crew record progress and maintenance evidence.
5. Completion requires the configured work note and after-repair evidence.
6. City Admin performs final administrative closure.

### AI-assisted triage

1. An authorized user requests an AI action from the client.
2. The client invokes the relevant Supabase Edge Function with the authenticated session.
3. The function validates the caller and request, reads permitted report data, and accesses the Gemini secret server-side.
4. Gemini returns a proposed analysis.
5. The function returns an advisory result to the application.
6. A human decides whether any operational action should follow.

## 6. Security boundaries

- Browser environment variables are public by design. Only the Supabase project URL and publishable/anon key belong in the client environment.
- Supabase service-role credentials, database passwords, and Gemini API keys must remain server-side.
- RLS is required on protected tables. UI role checks are not a substitute for database policies.
- Edge Functions performing privileged actions must independently validate the authenticated caller and requested operation.
- Private media requires suitable bucket policies and signed access where appropriate.
- Role simulation must never be treated as proof of a different authenticated identity.
- Do not expose report submitter details or private media in unrestricted exports.

## 7. Operational dependencies

| Dependency | Needed for |
|---|---|
| Supabase project URL + publishable/anon key | Browser client connection |
| Database schema and migrations | Tables, constraints, triggers, helper functions |
| RLS policies | User- and role-scoped access |
| Storage bucket and policies | Report photos and completion evidence |
| Supabase Auth configuration | Sign-in and session handling |
| Edge Function deployment | Server-side account and AI operations |
| Gemini secret | Gemini-backed analysis |
| Network access to OSM tile provider | Map basemap rendering |

## 8. Important non-goals

- No direct connection to Sahiwal municipal/government systems is implied.
- No live traffic sensor or city IoT feed is implied.
- OpenStreetMap tiles are not a civic issue data source.
- AI does not autonomously approve or reject reports or operate maintenance workflows.
- A demonstration dataset must not be presented as live city data.
