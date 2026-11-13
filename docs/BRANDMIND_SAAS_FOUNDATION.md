# BrandMind SaaS Foundation — Photex Edition
Reviewed: 13 November 2026. Work branch `feature/brandmind-saas-foundation-20261113`. No public release until multi-user security and payment/provider testing pass.

## Integration rollout
The production adapters remain Facebook, Instagram, LinkedIn, X, Bluesky, and TikTok (each subject to permissions and provider availability). An active OAuth flow does **not** prove a provider has approved live commercial publishing. TikTok unaudited posting is private-only and rate-limited, and X may require developer billing. Do not bypass provider business verification, audit or age requirements. Account selection now includes requests for Pinterest, Threads, YouTube, Reddit, Snapchat, Mastodon, Telegram and Google Business Profile. These **do not connect accounts**; they record demand in an owner-scoped table. Implement each official connector only after app access is approved and native provider receipts pass end-to-end tests.

## Multi-tenant SaaS account plans
Proposed, unapproved introductory pricing (subject to real API and merchant costs):
- Free: 3 account slots, UGX 0/month
- Creator: 8 account slots, UGX 19,000/month
- Studio: 25 account slots, UGX 49,000/month

Existing workspaces are explicitly grandfathered with enough slots to preserve current connections and allow a small headroom. A PostgreSQL trigger locks the workspace when reserving new account slots to guard against concurrent OAuth callbacks and enforces the paid/free plan account limit. No direct client permissions to update subscription entitlements. The table holds future provider subscription IDs privately; members can only read plan/slot status. The pricing page includes an **upgrade-interest request only**; it does not charge money or issue paid entitlements. The merchant identity, payment provider, verified webhook signatures, idempotent subscription lifecycle, refunds, cancellations and receipts must be completed before any paid checkout is enabled. No billing keys are used or embedded in client code.

## Authentication
Existing email/password authentication remains. Google OAuth, email link, and phone OTP flows have been added in preview. Google sign-in requires the Supabase Google provider, OAuth consent configuration and production/preview redirect allowlist. Phone OTP requires a supported SMS/WhatsApp provider, rate limits and anti-abuse protection before it can send. An optional authenticator TOTP enrollment screen and post-sign-in challenge screen use Supabase Auth MFA methods. The dashboard, standalone Ideation Studio, and social OAuth start routes require AAL2 if the user has enrolled a second factor. Broader API-level and database-level MFA step-up for all consequential routes is still to be audited before launch.

## Design and navigation
BrandMind remains the SaaS product with a Photex-inspired blue #1B3764 and orange #F39530 design system, restrained animation and `prefers-reduced-motion` support. The daily sidebar has five primary items; advanced tools are in a collapsible "More tools" area. Ideation Studio is standalone at `/ideation-studio`. The old `/dashboard/ideas`, `/ideas`, and `/plan-studio` links redirect to it. "Back to BrandMind" goes directly to `/dashboard`, fixing the prior redirect loop. BrandMind Settings and Agent Hub have actual working routes.

## AI agent bridge
The preexisting BrandMind remote MCP server is `/api/mcp`; an Agent Hub explains how compatible ChatGPT/Claude/Gemini clients can access it via secure authenticated remote MCP when those clients provide such capability. ChatGPT already has a connected BrandMind app in this workspace. Do **not** claim one-click login using a Claude/Gemini subscription, cross-platform support or full multi-tenant authorization certification. The legacy developer-token fallback now only accepts local development runtime credentials; it is disabled in deployed preview/production builds. Remote OAuth still requires multi-tenant, per-user grant and consequential tool-approval certification before broad public SaaS access. OAuth-connected agents must be tenant-scoped and ask for confirmation before publication, deletion or scheduling.

## Public beta release blockers
1. Apply/review database migrations; test existing connected accounts and all six OAuth reconnect flows as owner/admin/member.
2. Confirm no cross-workspace data or token disclosure, verify least-privilege RLS and address Supabase leaked-password protection.
3. Configure and manually test Google callback and SMS provider; add CAPTCHA/rate limits, recovery and end-to-end 2FA verification.
4. Complete merchant KYC, webhook lifecycle, chargeback/cancellation policies and reliable payment entitlements before billing.
5. Verify per-user MCP OAuth grants, credential rotation and audit logs. The legacy developer token is disabled in deployed environments, and browser Publish Now, Schedule and Retry require MFA step-up when the user has enrolled a factor.
6. Test mobile/desktop responsiveness, Ideation link navigation, BrandMind scheduling and publish feedback with dedicated provider test accounts.
7. Confirm canonical production site, privacy/terms, support workflow and monitored incident reporting before opening beta to the public.

Do not promote or autoassign this review commit to the public BrandMind production alias while these items remain.
\n## Preview safety hardening (13 November 2026)\n- MCP legacy developer credentials are now accepted only when the server runs in local development mode. Vercel preview and production do not bypass the per-user OAuth flow, even if legacy environment variables were carried over.\n- Publish Now, scheduling and retry API routes require successful step-up verification for accounts with an enrolled second factor; read-only operations remain accessible without requiring enrollment.\n- This is not a full third-party agent certification or provider authorization. Broad public beta remains blocked pending an end-to-end multi-tenant review.\n
## Analytics navigation and visual contrast repair (13 November 2026)

**Confirmed preview failure:** Vercel preview runtime logs showed `SUPABASE_SERVICE_ROLE_KEY is not configured` when requesting `/dashboard/analytics` and `/dashboard/publishing/visibility`. This credential is server-only and was deliberately configured on production but not preview. **Never place a service-role key in client code or copy it to an untrusted deployment simply to make a dashboard load.**

- Analytics now loads signed-in workspace content, posting totals, drafts, scheduled and queued destinations even without the optional privileged analytics/metrics service. Provider reach, impressions, follower snapshots and permission status remain explicitly **unavailable**, not fake zeros, until the backend is safely available. Failure of an individual provider metrics query no longer crashes the entire page.
- Provider sync button is disabled with an explanation when preview server credentials are absent; it does not initiate requests guaranteed to fail.
- Publishing Visibility now shows the legitimate workspace's provider-accepted post records and destination identities without requiring the privileged verification history service. Its verification controls are paused and clearly marked unavailable when that backend cannot be used. No uncertain publication is retried.
- Added route-level error UI for Analytics and Publishing Visibility with retry and safe navigation.
- Analytics now links directly back to Dashboard, Calendar, centralized Accounts and Publishing Visibility; health actions select the exact brand in the central Accounts screen.
- Sidebar navigation now marks the current route with `aria-current=page`, uses distinct and accessible functional accents, and keeps advanced navigation expanded when its route is active.
- Contrast system: Photex navy #1B3764 and orange #F39530 remain core; analytics uses teal, creation purple, scheduled amber, success green and failure red, with dark readable top navigation, clearer headings, card borders and reduced-motion support.

**Verification:** CI tests/typecheck/lint and manual preview access checks required; authenticated, multi-user provider analytics and cross-workspace data isolation still require explicit release QA. Preview deployment must remain separate from the public production alias.
