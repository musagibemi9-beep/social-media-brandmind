# Brand Brain Review Checklist

## Scope
- Brand-scoped overview added.
- Brand Profile editor added.
- Existing Brand Identity route remains available.
- Brand Knowledge review UI and service added.
- Approved-only Brand Context service added.
- Knowledge migration applied to Supabase.
- Duplicate authentication artifact removed from the feature branch.

## Security review
- Server-side Brand Brain services require authenticated Supabase claims.
- Brand queries use the brand ID and remain subject to Supabase RLS.
- Knowledge queries filter by brand ID.
- Context queries explicitly select only `review_status = approved`.
- No secrets or OAuth tokens were added to browser-visible code.

## Verification limitation
- Local `npm test`, `npm run lint`, and `npm run build` could not be executed in this connector-only execution environment.
- The repository branch is ready for CI/Vercel build verification before merge.
