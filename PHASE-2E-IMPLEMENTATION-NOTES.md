# CityPulse AI — Phase 2E: Interactive Sahiwal Map Enhancements

## Scope
- Improved the existing Leaflet/OpenStreetMap map rather than introducing a second map implementation.
- Added category, severity, and workflow-status filters, plus active-only filtering.
- Added visible counts for reports in view, reports with saved GPS coordinates, and reports without coordinates.
- Reports without valid saved coordinates remain visible in the list and are explicitly not plotted.
- Selecting a report from the list focuses its marker on the map; selecting a marker opens the report detail panel.
- Added a fit-visible-reports control and preserved the Sahiwal default map center when no report coordinates are available.
- Kept the report form's map click/GPS location selection interface compatible with the existing MapView props.

## Data and privacy rules
- Map markers are sourced only from the signed-in user's database-visible issue records through the existing Supabase/RLS-backed store.
- No fabricated issue markers, generated GPS coordinates, live traffic feed, or government API is used.
- OpenStreetMap is the basemap provider only.
- No database schema changes or Supabase migration are required.

## Files changed
- `src/components/citypulse/map-page.tsx`
- `src/components/citypulse/city-map.tsx`
- `src/styles.css`
- `src/routes/map.tsx`

## Merge and test
1. Back up the current project folder.
2. Merge the ZIP contents into the project root; replace only files included in this package.
3. Keep `.env.local`, `.git`, and `node_modules` unchanged.
4. Run `npm.cmd run dev -- --host 127.0.0.1` from the project root.
5. Sign in with the existing demo roles and open **City intelligence map**.
6. Confirm filters update both markers and the report list; select a list item and confirm its marker is focused; click a marker and confirm the report detail opens.
7. Confirm reports without coordinates appear in the list with a clear note and are not plotted.
8. Open Report an Issue and confirm map clicks still update the selected latitude/longitude.

No SQL migration is included or needed for this phase.
