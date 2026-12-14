# Safe merge notes — Phase 2C.3

- Back up the existing local project before merging.
- Keep the existing `.env.local`, `.git`, and `node_modules` untouched.
- Do not copy `dist` or real secrets from this archive.
- The archive excludes `.env.local`, real `.env` secrets, `.git`, `.lovable`, `node_modules`, and `dist`.
- This archive is based on the uploaded Phase 2C.2 source snapshot, not a fresh export of the user's current local folder. Preserve any local changes made after that snapshot.
- Run only the new Phase 2C.3 migration specified in `MERGE-INSTRUCTIONS.md`. Do not rerun earlier Phase 2B / Phase 2C migrations.
- 85 TypeScript/TSX files passed syntax transpilation with zero syntax diagnostics. Full build, lint and live Supabase integration tests were not run because dependencies and project credentials are not included.
