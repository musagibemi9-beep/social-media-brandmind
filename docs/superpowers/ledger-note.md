# Brand Brain execution status

- Ruling: Keep production `main` unchanged until the feature branch is reviewed and verified — this protects the currently working live authentication and dashboard.
- Ruling: Apply the knowledge schema migration to the active Supabase project before using `review_status` in production — the Brand Brain context service depends on that column.
- Verification limitation: this session has no local checkout/subagent runtime for executing npm tests, lint, or build directly. GitHub branch contents were inspected and the Supabase DDL was applied successfully. Final build verification must come from Vercel's Git deployment or a local run.
