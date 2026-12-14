# Phase 2I & Phase 2J — AI Civic Assistant & Geographic Hotspot Intelligence

## Summary
- **Phase 2I (AI Civic Assistant):**
  - Adds Supabase Edge Function `supabase/functions/citypulse-civic-assistant/index.ts` that authenticates the caller's JWT, queries `profiles`, `issues`, and `departments` strictly through the RLS-enforced user client (zero service-role bypass), builds a PII-free operational snapshot, and invokes Google Gemini (`gemini-3.5-flash-lite` / `gemini-3.6-flash` free-tier allowlist).
  - Upgrades `AssistantPage` (`src/components/citypulse/ai-pages.tsx`) with live Edge Function calls, role-tailored prompt suggestions, reference-code lookup (`CP-1001`), and a deterministic RLS-scoped local synthesis fallback (`buildLocalCivicAssistantReply`) so the assistant works immediately even before deploying the Edge Function.
- **Phase 2J (Geographic Intelligence & Hotspot Analysis):**
  - Adds Haversine distance calculation (`haversineDistanceMeters`), configurable-radius spatial clustering (`buildSpatialHotspots`), and GPS coverage metrics (`computeGeographicCoverage`) in `src/lib/citypulse/model.ts`.
  - Upgrades `CityMap` (`src/components/citypulse/city-map.tsx`) and `MapPage` (`src/components/citypulse/map-page.tsx`) with proportional hotspot density circles, a layer switcher (`Combined view`, `Markers & clusters`, `Hotspot density`), department and cluster-radius filters (`250m`–`1200m`), a Geographic Intelligence KPI strip, and a ranked **Hotspot zones** panel with one-click **Focus on map** navigation.

## Database & Edge Function Notes
- **No schema changes required:** Phase 2I and Phase 2J operate cleanly on your existing Phase 2H database schema and RLS policies.
- **Optional Edge Function deployment:** To enable live Gemini synthesis in `AssistantPage`, deploy `citypulse-civic-assistant` using your existing `GEMINI_API_KEY` secret:
  ```bash
  supabase functions deploy citypulse-civic-assistant
  ```
  (Even before deploying the function, `AssistantPage` automatically provides grounded answers from your RLS-scoped workspace records.)

## Local Installation (Safe Merge into `D:\CityPulseAI`)
1. Extract `CityPulseAI_Phase2I_2J_Complete.zip` into `D:\CityPulseAI` (`.env.local`, `node_modules/`, and `.git/` are excluded and remain intact).
2. Run `npm run test` and `npm run build` to verify all unit tests and production bundling.
