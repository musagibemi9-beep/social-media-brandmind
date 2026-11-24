# ARSTARCOM continuation guide — start here
Last updated 2026-11-25. This is the living execution record, not a claim of completed features.

## How to resume
Read this file, docs/ARSTARCOM_FREEMIUM_ENTITLEMENTS.md and the latest main commit. Check actual Vercel production and database state before edits. Continue the first unchecked milestone; update this file in the same commit as each completed increment. Preserve earlier decisions. Never mark a milestone complete solely because code exists. Use main/production, no preview-only changes. No new paid infrastructure, merchant activation, or automatic publishing of uncertain posts. Keep credentials, private content, account IDs and tokens out of docs.

## Product direction (approved)
ARSTARCOM (formerly BrandMind) is a connected social media management and growth workspace: Create anywhere. Manage everything. Grow. Free software with paid capacity, intelligence, automation and business conversion. Personal and Business are onboarding segments, not separate tiers. Free manages 1 brand/100 MB/4 proposed social accounts; Pro grows 3 brands/10 GB/$9.99 monthly; Plus scales 15 brands/40 GB/$49.99 monthly; Custom converts with negotiated brand, storage, social, team, integration and AI limits. Existing accounts retain access pending migration. Paid social account capacity TBD. No public homepage/signup pricing. No campaign creation/management on Free; basic planning, calendar, drafts remain. Pro 15 campaigns/month, Plus 75. See shared offer configuration for other approved proposed quotas. $0.99 30-day external AI extension adds 200 actions to Free's initial 50, no premium permissions. No live checkout.
External tool leverage: free connection and manual import/export; free capped direct imports; pay for greater capacity and automation. Drive selected-file picker, Canva, MCP, Adobe Express, Docs/Sheets, Dropbox/OneDrive, analytics and Custom communication/commerce are candidates requiring provider validation. Do not claim unavailable integrations. All paths share workspace permissions and atomic durable consumption counters; deletion/reconnection/provider switching never resets them. Preserve customer-owned exports. No artificial friction.

## Design direction
White, sapphire #0F52BA, gold #D4A63A, black headings; Roboto bold hierarchy, Manrope wordmark. Simple, more workspace, less text, no gratuitous locks or upgrade banners. Public auth copy and artwork retained. Proposed navigation: Overview; Create (Content and Design); Manage (Brand Intelligence, Plan Studio, Calendar, Library, publishing); Grow (analytics); AI Agents; Integrations; Settings; Customers for Custom. Preserve routes and underlying features. First-time Personal/Business onboarding after sign-in; returning users skip. Verify mobile and desktop.

## Current architecture
Next.js, Supabase, Vercel; repo social-media-brandmind; production https://social-media-brandmind.vercel.app/. Legacy internal identities, OAuth and DB names remain until safe migration. Existing auth/MFA, workspace membership, publishing workers, RLS, social accounts, analytics, design editor, Plan Studio, CRM foundation, MCP. Commercial offers file is specification-only; old backend still free/creator/studio/legacy. Existing grandfathered subscriptions retain their capacity. Previous production baseline ac6f3bf was READY. No new paid services.

## Milestones
- [ ] S01 Stabilization (in progress): verify worker freshness; classify failure reasons; safely reconcile uncertain provider outcomes with evidence; repair provider-specific issues; test publishing without duplicates; verify user-visible recovery.
- [ ] S02 Central Access Controller: audit UI/API/MCP entrypoints; canonical entitlements; migrate conservatively; granular pull/create/update/execute/automate/delete, resource ownership, role and OAuth scopes, approval gates; explicit Custom grants; unknown tools denied. 
- [ ] S03 Usage ledger: atomic reservations, idempotency, expiry, reconciliation, separate capacity, period and pass counters; shared UI/MCP; concurrency and replay tests; show real usage.
- [ ] S04 Dashboard rebrand and navigation redesign; preserve deep links.
- [ ] S05 Personal/Business onboarding.
- [ ] S06 Brand Intelligence refinement.
- [ ] S07 Google Drive pilot.
- [ ] S08 Canva pilot.
- [ ] S09 Plan/Design Studio refinement and provider review.
- [ ] S10 Advanced AI workflow permissions and growth intelligence.
- [ ] S11 Custom CRM and business integration expansion.
- [ ] S12 Billing readiness only after verified merchant approval and security review.

## Session 2026-11-25 — S01
Read-only live audit identified 17 failed destinations (13 authorization-related by error text), 14 unconfirmed attempts (Bluesky 6, LinkedIn 6, X 2; no recorded provider post IDs), 10 queued (none past due at query time), 50 published. 44 open incidents: 14 watchdog critical stalled alerts, 14 processor warnings, 15 publishing errors and one TikTok OAuth error. Successful worker heartbeats do not establish delivery success. Do not automatically retry or mark outcomes resolved without provider evidence. Existing recovery API requires owner/admin and records an audited attestation.
Implemented first stabilization increment: workspace-wide recovery counts and direct recovery queries independent of last 30/300 recent posts; explicit error state; bounded lists disclosed. RLS session and existing recovery API retained. No changes to publishing state, credentials, schema or provider accounts. Deployment/build and authenticated browser verification remain pending; inspect current main and Vercel before proceeding.
Next: verify this release, then inspect provider error classes and existing retry/recovery implementations; verify uncertain outcomes through authorized provider evidence. Do not falsely resolve incidents. Only reconnect when account owner can authorize provider OAuth. 

## Session 2026-11-25 — S01 increment 2
Verified Vercel production deployment 3200b6b READY (authenticated browser not tested). Added shared recorded-publication retry guard to dashboard retry endpoint and MCP retry handler, including conditional update on unchanged timestamp and absent publication evidence. Recovery page distinguishes recorded failure from verification required. Added unit tests for existing evidence, ambiguous failures, definitive rejections and verified absence. Tests not yet executed; new deployment pending. This does not reconcile existing unconfirmed attempts or cover every alternative publish/schedule entrypoint; audit those before closing S01. No provider posts sent, no database mutation, no new spending. Next: verify release and test suite; obtain actual provider evidence for unresolved outcomes; audit publish-now and scheduling paths.

## Customer UX rule — approved 2026-11-25
Customers see concise labels, meaningful statuses and direct next actions, not API/provider error dumps, trace IDs, engineering thresholds, duplicate safety explanations, audit jargon or repetitive feature descriptions. Retain diagnostics and safety checks internally; disclose uncertainty simply and retain essential verification prompts when action requires them. Apply ARSTARCOM branding throughout customer UI, not only public pages. White/sapphire/black; no unnecessary gradients or arrows. Do not claim all screens are redesigned until verified.
Session increment: compact publishing recovery interface, action links, collapsible verification/history, internal errors no longer rendered, shared desktop/mobile ARSTARCOM wordmark and sapphire mark, concise publishing tabs; no changes to credentials, publishing state or safety checks. No live retry. Production verification pending. Full navigation and remaining screen refresh still S04.
