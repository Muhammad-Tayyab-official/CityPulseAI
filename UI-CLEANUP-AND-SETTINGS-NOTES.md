# CityPulse AI — UI Cleanup, Navigation & Citizen Settings Upgrade

## Included Changes
- **Navigation & Shell (`src/components/citypulse/shell.tsx`):**
  - Added `{ to: '/report', title: 'Report issue', icon: PlusCircle }` directly after `Overview` in the sidebar navigation.
  - Shortened sidebar labels (`Issues` / `My reports` for Citizens, `City map`, `AI scan`).
  - Computed dynamic user initials (`getUserInitials`) from `profile?.full_name` or `user?.email` (fallback `CP`) in both sidebar and header avatars.
  - Replaced sidebar sign-out `<X />` with `<LogOut />`, removed non-functional `<ChevronDown />` on the Sahiwal badge, and removed redundant `<span>⌕</span>` inside `.global-search`.
  - Removed `.demo-top` banner and `.demo-sidebar` box, updated footer badge to `Sahiwal Smart City Pilot`, streamlined the Help dialog copy, and updated Notification Center subtitles/tags (`Live issue updates and deadline alerts.`, `SLA Alert`).
- **Meta Tags (`src/routes/__root.tsx` & route `<head>` descriptions):**
  - Updated `author` and `twitter:site` meta tags to `CityPulse AI` and cleaned leftover `sample`/`demonstration` descriptions.
- **Citizen Auth & Default Role (`src/components/citypulse/auth-page.tsx`, `src/components/citypulse/store.tsx`):**
  - Updated auth subtitle, signup toast (`Account created! Welcome to CityPulse AI.`), and footer copy (`Citizen accounts get instant issue reporting access.`).
  - Enforced automatic `'citizen'` role provisioning on signup with zero demo switchers exposed.
- **Workspace Settings (`src/components/citypulse/settings-page.tsx`, `supabase/migrations/20261215150000_citypulse_profile_preferences.sql`):**
  - Added Profile Management (Full Name, Phone Number, Sahiwal Neighbourhood/Area, read-only Email & Verified Role badge), Security (`supabase.auth.updateUser({ password })` + Sign out), and Notification Preferences (`Switch` toggles for Issue status updates and SLA & workflow alerts).
  - Preserved City Administrator governance exports and immutable audit trail viewer while hiding demo controls.
