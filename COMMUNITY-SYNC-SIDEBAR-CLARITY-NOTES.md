# CityPulse AI — Complete Upgrade Notes (Glass Theme v3 + Community Sync + Sidebar & Clarity Fixes)

## What Was Merged & Upgraded
- **Preserved Full Codebase & Glass Theme v3 (`#27524B` / `#112822` + `#D8B16B` gold):**
  - Merged all 140 files from `CityPulseAI_Phase2_Complete_CleanUI.zip` (Phase 1–2L features, Supabase Edge Functions, tests, all migrations including `20261215150000_citypulse_profile_preferences.sql`) with `CityPulseAI-final (1).zip` (`public/bg-sahiwal.jpg`, `public/logo-mark.svg`, `public/logo-full.svg`, `public/favicon.svg`, `src/routes/__root.tsx`, `src/styles.css`, and refreshed UI copy).
- **1. Shared Citizen Visibility, Sync & Live Dashboard Counters:**
  - Added `supabase/migrations/20261217160000_citypulse_community_citizen_visibility.sql` enabling authenticated Citizens to read community reports (`public.issues`) and `'report'`-stage photos (`public.issue_media` & `storage.objects`) while keeping `public.profiles` strictly private (self/staff only) and keeping INSERT/UPDATE/staff/department/worker RLS locked down.
  - Added PII-free `public.community_issues` view (`security_invoker = true`) and `replica identity full` on `public.issues` for complete Realtime sync payloads.
  - Updated `store.tsx`, `role-dashboard.tsx`, `issues-page.tsx`, `shared.tsx`, and `model.ts` (`summarizeCitizenDashboard`) with live counters for **My reports**, **In progress**, **Completed**, and **Community reports**, Realtime listeners on `issues` + `issue_media` + `assignments` + `notifications`, visibility-aware refresh fallback, and ownership pills (`My report` / `Community`) with zero PII exposed.
- **2. Sidebar Scrolling & Hide/Collapse Behavior:**
  - Bounded `.app-sidebar` to `100dvh` with a scrollable `.sidebar-nav-scroll` region so bottom controls never clip on shorter viewports.
  - Added desktop **Compact (icon rail)** + **Hide** controls (`localStorage`-persisted) and header **Show/Hide/Expand** toggle, plus mobile slide-over drawer close (`X`), backdrop tap, and `Escape` key support.
- **3. Text Fields & Visual Clarity / Consistency Fixes:**
  - Fixed input/select/textarea contrast, padding, font sizing (`14px`), native select chevrons, centered search icons, checkbox styling, read-only field backgrounds, `/detection` (AI scan) card padding and textarea class, `.form-section` glass cards, dark-glass Leaflet zoom/map overlays, badge/table legibility, and replaced hardcoded light-mode Tailwind colors (`text-red-700`, `text-amber-700`, `text-emerald-700`, `text-slate-600`, etc.) with high-contrast dark-glass tokens.

## Patch v4-v2 Hardening
- Fixed `exactOptionalPropertyTypes: true` compatibility for `IssuesTable` `currentUserId` prop (`shared.tsx`, `role-dashboard.tsx`, `issues-page.tsx`).
- Moved sidebar `localStorage` state hydration (`cp-sidebar-collapsed`, `cp-sidebar-hidden`) into `useEffect` in `shell.tsx` to avoid TanStack Start SSR/client hydration mismatches.
