# BrandMind Architecture and Implementation Status

Last reviewed: 2026-10-16

## Product direction

BrandMind is a multi-tenant, multi-brand social media publishing SaaS. It is an automated social publishing operating system, not a graphic-design app or a separate AI dashboard.

Core experience: Home, Create, Library, Calendar, Accounts, Analytics and Settings. Brand Brain, AI assistance, automation, scheduling, analytics and external AI tools are shared capabilities. Manual authoring remains a first-class path. Generated copy stays editable and does not silently replace user work.

## Non-negotiable invariants

- Preserve working app subsystems; avoid a broad rewrite.
- Keep the existing Next.js, Supabase SSR, publishing adapters, stable media pipeline and approved Brand Brain context.
- One user may belong to several workspaces; each workspace may contain several brands.
- Authorization depends on workspace membership and role, not browser-supplied user or workspace IDs.
- Workspace-owned records, AI context, MCP calls and publishing destinations remain tenant scoped.
- OAuth tokens, service-role keys, provider secrets and worker tokens remain server-only.
- AI and research results are untrusted evidence; approved Brand Brain facts remain authoritative.
- Drafting, scheduling and publishing are separate operations. Publishing is an external side effect.
- Each publishing target keeps its own result. Reconcile ambiguous outcomes instead of blindly retrying.
- Database changes are reviewed migrations and are not deployed merely because SQL exists in Git.
- Production deploys come only from main. Work on focused branches and use PR checks.
- Prefer the existing free-first Vercel and Supabase stack until measurable load requires a different service.

## Existing systems verified in repository source

- Next.js 16, React 19, TypeScript, Supabase Auth/PostgreSQL/Storage and Supabase SSR.
- Workspaces, memberships, brands, brand identity, approved brand knowledge, assets, discovery and Brand Brain.
- OAuth flows and token lifecycle code for Meta/Facebook/Instagram, LinkedIn, X, TikTok and Bluesky.
- Encrypted social token handling, content drafts, publishing targets, attempt history and analytics-related migrations.
- Decision/research intelligence services and learning-event/profile code.
- MCP endpoint and its OAuth registration, authorize and token routes.
- Supabase Cron and GitHub Actions paths for scheduled publishing.
- GitHub Actions checks, `package-lock.json`, Vitest and TypeScript checks.

## Connected environment observations

- The Supabase project `social-media-brandmind` (project ref `fidploilfrrrqidqrlod`) reports ACTIVE_HEALTHY on PostgreSQL 17.
- Its live migration ledger currently ends at `20261013161525 enable_scheduled_publishing_cron`. Several learning migrations are present in Git but absent from this ledger. Reconcile schema and migration history before attempting any live migration.
- Supabase Cron has an active per-minute job `brandmind-publishing-worker` calling the production publishing route. A Vault secret with the expected name exists; its contents were not read.
- Supabase security advisors report exposed SECURITY DEFINER RPC access, server-only OAuth tables with RLS but no policies, mutable function search paths, leaked-password protection disabled, and RLS performance issues.
- Live workspace_members policies included self-comparisons resembling `wm.workspace_id = wm.workspace_id`, which do not correctly correlate an actor membership with the row being modified.
- The MCP workspace lookup originally selected only workspaces where `owner_id` matches the user, excluding legitimate collaborators.
- Vercel lists a `social-media-brandmind` project, but project inspection and runtime-error reads returned 403 scope-permission errors for `financial-os3`. Recent deployment listings show READY production builds; no deployment was initiated in this work.

## Work implemented on a non-production branch

Branch: `fix/tenant-rls-hardening`
Draft PR: https://github.com/musagibemi9-beep/social-media-brandmind/pull/10

Implemented, pending test and review:

- An additive migration moves membership helpers into a restricted `private` schema and replaces exposed workspace/brand/knowledge/asset membership policies.
- Role lookup runs through narrow private SECURITY DEFINER helpers with an empty search path. Direct authenticated updates to workspace_members are disabled until a purpose-built invitation/role-management operation exists.
- Server-only OAuth clients, authorization codes, and Bluesky state/session tables are denied direct Data API privileges for `anon` and `authenticated`; `service_role` retains server-side access.
- Privileged helper RPCs have explicit client-role execution revocations.
- Scheduled worker fallback verifies the Vault token through a server-side service client to match the restricted RPC grant.
- MCP workspace discovery is membership-scoped, not owner-only.
- Internal MCP publishing uses a dedicated `BRANDMIND_MCP_INTERNAL_TOKEN` instead of reusing the developer token; publishing also checks workspace membership.
- AI decision responses use private/no-store cache headers.
- CI includes the hardening branch in its push checks. An attempted change to `npm ci` revealed that the checked-in lockfile omits the declared AT Protocol/Bluesky package dependency tree; that attempt was reverted to `npm install` so the existing test/type/lint gates can run while lockfile synchronization remains a separate open defect.
- A source-level SQL policy invariant test was added; it is not a substitute for authenticated database integration tests.

## Explicitly not done / remaining verification

- No live Supabase migration has been applied.
- The first PR CI runs failed at dependency installation before Vitest, TypeScript checking or ESLint ran. They identified existing lockfile drift (missing @atproto dependency nodes). The workflow install command was returned to `npm install` so the other gates can execute; lockfile synchronization remains unresolved and must be fixed in a follow-up with a clean npm-generated lockfile. A later run for commit `b3d06cd460a1da04522b3c40115353fdebcc1772` completed successfully across dependency installation, Vitest, TypeScript and the configured ESLint scope: https://github.com/musagibemi9-beep/social-media-brandmind/actions/runs/38932071606.
- PR #10 is a draft and has not been merged.
- No Vercel deployment has been created or promoted.
- `BRANDMIND_MCP_INTERNAL_TOKEN` has not been provisioned in Vercel because the project environment is not accessible through the current Vercel connection. The new MCP publish bridge will fail closed until the same strong secret is set in Production (and any desired Preview environment). Never place that value in source control.
- The updated membership policies require live integration tests across multiple authenticated users/workspaces before merge.
- OAuth 2.1 PKCE flow still needs a comprehensive security review, including refresh-token lifecycle, signature comparison, audience/scope enforcement and removal of the production developer-token fallback.
- Publishing still needs a recovery design for stale `publishing` targets and ambiguous provider timeouts.
- Storage visibility and all social account grants/policies still need a complete audit.

## Next work, in priority order

1. Fix remaining MCP authentication issues: separate OAuth signing secret from developer-token fallback, validate token expiry/audience and scopes on every call, compare signatures safely, and fail closed for the dev token in Production.
2. Add RLS integration tests for owner/admin/member across two workspaces (IDOR reads/writes, role escalation, cross-workspace row changes, self-delete, and owner protections).
3. Run Vitest, TypeScript, scoped ESLint and a production build for the branch; address failures without deleting existing coverage.
4. Reconcile committed migrations with live schema and remote migration ledger before preparing a safe ordered deployment.
5. Audit social_accounts policy overlap, Storage bucket privacy, provider callback URI validation and OAuth state lifecycle.
6. Harden scheduled publishing claims, stale-work recovery, idempotency, and reconciliation; retain current working cron path.
7. Configure the new internal token directly in the Vercel environment after project scope access is restored; do not paste secrets into chat.
8. Once CI and live integration tests pass, update PR to ready for review. Only release through the main production branch after review.

## Status vocabulary

- **Proposed**: design only.
- **Implemented, unverified**: source or migration added on a non-production branch, with tests not yet run.
- **Verified**: a test or read-only live check has actually executed and its output has been inspected.
- **Deployed**: the change is confirmed in the specified live environment.

Never call a change deployed because it exists in Git or a deployment record appears in Vercel.