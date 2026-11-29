# ARSTARCOM Consolidated PR & Release Readiness Brief (#117 / #84)

Date: 2026-11-29 (UTC)
Branch: `arena/b20789ab-social-media-brandmind` (branched from `main` @ `73676b0a0795263884c68859fc6ac941f35f475b`)
Decision: **CODE & UNIT VERIFICATION READY FOR PR REVIEW — HOLD LIVE PRODUCTION RELEASE UNTIL EXTERNAL GATES COMPLETE**

---

## 1. Live Production & Infrastructure Baseline (Observed Before Branch Changes)

Verified read-only against connected production services on 2026-11-29:
- **Vercel (`prj_4WyhrsyxIGx3XhPVKcR03RRNmqDt`):**
  - Active promoted production deployment: `dpl_fePJ9gtyWdrYSUjbbPHtXbx7HsMJ` (`73676b0a0795263884c68859fc6ac941f35f475b`, `READY`, Node `24.x`, Turbopack).
  - Aliases: `https://arstarcom.vercel.app`, `https://social-media-brandmind.vercel.app`.
  - No preview-only or automatic production deployment was triggered from this branch.
- **Supabase (`fidploilfrrrqidqrlod`, `ACTIVE_HEALTHY`, 74 applied migrations through `20261129093829`):**
  - Publishing targets snapshot: `53` `published`, `17` `failed`, `14` `needs_review`, `7` `queued`, `0` `publishing`.
  - Open operational incidents: `17` (`operational_events.resolved_at IS NULL`).
  - Connected social accounts: `12` (`social_accounts.status = 'connected'`).
  - Recovery SQL RPCs deployed in production prior to this PR: `reconcile_content_publishing_state`, `resolve_uncertain_publishing_target` (updated on this branch via additive migration for `needs_review` correctness).
  - Auth config snapshot: `mailer_autoconfirm: false`, `mfa_totp_enroll_enabled: true`, `security_update_password_require_current_password: true`, `security_update_password_require_reauthentication: true`, **`password_hibp_enabled: false`** (open `#84` item).

---

## 2. Consolidated Workstream Summary on This Branch

### A. Publishing Reliability & `needs_review` State Integrity (`#77` / S01)
**Root bug resolved:** Live production schema added the `'needs_review'` target status in prior database migrations (with local baseline definitions in `supabase/migrations/20261103073000_reconcile_multi_destination_status.sql` and `supabase/migrations/20261103092000_manual_publishing_recovery.sql`), but prior reconciliation/resolution RPCs, UI views, watchdog health, and MCP handlers omitted `'needs_review'` in critical branches—risking false `'draft'` rollbacks on content items, stuck recovery modals, suppressed watchdog critical alerts, and accidental rewriting/deletion of unverified publishing attempts.

- **Database migration & regression test (`supabase/migrations/20261129120000_fix_needs_review_recovery_and_privilege_hardening.sql`, `supabase/tests/20261129_needs_review_recovery_regression.sql`):**
  - Updates `reconcile_content_publishing_state(uuid)` so `'needs_review'` targets keep `v_pending` / `content_items.status` out of `'draft'` and preserve truthful review status.
  - Updates `resolve_uncertain_publishing_target(uuid, uuid, text, text, text)` to allow immediate manual resolution when status is `'needs_review'` (while retaining the 10-minute guard for `'publishing'`), validate provider evidence hosts across all 9 platforms (`facebook`, `instagram`, `linkedin`, `x`, `bluesky`, `threads`, `tiktok`, `youtube`, `pinterest`) including `/@handle` URLs while blocking authority `@`/credential injection, ports, whitespace, and non-post root paths, and raise structured SQLSTATE errors (`22023`, `42501`, `23514`).
  - Adds atomic `prepare_immediate_publishing_targets(uuid, uuid[], jsonb)` (with `claim_immediate_publishing_targets(uuid, uuid[])` updated to reject `'publishing'` and `'needs_review'`), `update_editable_content_item(uuid, uuid, uuid, jsonb)`, `delete_safe_content_item(uuid, uuid)`, `reset_content_draft_if_no_targets(uuid)`, and `BEFORE INSERT/UPDATE/DELETE` triggers (`brandmind_guard_content_targets_insert`, `brandmind_guard_content_targets_delete`, `brandmind_guard_content_items_delete`, `brandmind_guard_content_items_history`) to prevent TOCTOU races and direct-SQL history rewrites/active deletes.
  - Hardens `public` privileges by revoking `TRUNCATE`, `TRIGGER`, and `REFERENCES` from `anon` and `authenticated` across tables, views, and materialized views, revoking unneeded `anon` writes/reads on internal `arstar_*` objects, and updating `ALTER DEFAULT PRIVILEGES` for `postgres` (and `supabase_admin` when run with `supabase_admin` role privileges).
  - Self-contained synthetic `auth.users` fixtures inside `BEGIN ... ROLLBACK` in `20261129_needs_review_recovery_regression.sql`.
- **Publishing validation, recovery & watchdog alerting:**
  - `src/lib/publishing/manual-recovery-validation.ts`, `src/lib/publishing/recovery-guidance.ts`, `src/lib/publishing/provider-receipt-verification.ts` (+ `.test.ts` suites): unify direct-provider URL validation (`validateProviderPostUrl` / `isAllowedProviderHost`) across all 9 platforms in exact parity with SQL, add explicit `'needs_review'` recovery guidance (`inspect_stuck_publish` requiring manual platform verification before retry), and validate manual recovery payloads.
  - `src/lib/operations/publishing-queue-health.ts` (+ `.test.ts`) and `src/app/api/operations/watchdog/process/route.ts`: count `queueNeedsReview` targets and surface critical operational alerts instead of silent passes.
- **Dashboard, API & MCP atomic protections (`src/app/...`, `src/lib/mcp/product-actions.ts`):**
  - Updated Recovery (`src/app/dashboard/publishing/recovery/page.tsx`), Library (`src/app/dashboard/content/page.tsx`), Calendar (`src/app/dashboard/calendar/calendar-view.tsx`), Content Studio (`src/app/dashboard/content-studio/studio.tsx`), API routes (`/api/content`, `/api/content/[contentId]`, `/api/content-targets`, `/api/publishing/publish-now`), and MCP handlers (`getMcpAttentionItems`, `updateMcpContent`, `deleteMcpContent`, `scheduleMcpContent`, `rescheduleMcpTarget`, `cancelMcpSchedule`) to surface `'needs_review'` clearly and execute copy updates, target cleanup, immediate claims, and deletions atomically via Postgres RPCs.

### B. Security, Tenant Isolation & Authorization Hardening (`#62` / `#82` / `#83`)
- **`publish-now` owner/admin & brand scope (`src/lib/publishing/publish-now-authorization.ts`, `src/app/api/publishing/publish-now/route.ts`, `publish-now-authorization.test.ts`):**
  - Restricts direct publishing (`publish-now`) to workspace `owner` or `admin` roles (`assertPublishNowWorkspaceRole`).
  - Scopes existing `contentId` lookups and updates strictly to `brand_id`, preserving original `created_by` and `publish_request_key` and preventing cross-brand `contentId` hijacking.
- **Content API history & metadata guards (`src/app/api/content/[contentId]/route.ts`, `src/app/api/content/route.ts`):**
  - Validates UUID format on `[contentId]`, blocks mutations on `needs_review` / historical posts (`CONTENT_HISTORY_LOCKED`), strips/blocks client overrides of `published_at` / `provider_post_id` / status spoofing, and blocks deleting content while any target is `'publishing'` or `'needs_review'`.
- **MCP parity tests (`src/lib/mcp/product-actions.test.ts`):**
  - Unit-tested `getMcpAttentionItems`, `updateMcpContent`, `deleteMcpContent`, and `cancelMcpSchedule` against `'needs_review'` targets and active-target locks.
- **OAuth origin allowlist & Adobe Express v4 lifecycle fixes (`src/lib/integrations/{approved-origin,adobe-express-config,adobe-express-sdk}.ts` + `.test.ts`, `src/components/adobe-express-picker.tsx`, `src/app/api/integrations/{canva,drive,onedrive}/route.ts`):**
  - Replaced ad-hoc `Host` / `X-Forwarded-Host` origin derivation in Canva, Google Drive, and OneDrive OAuth start/callback routes with shared strict allowlist resolution (`resolveApprovedIntegrationOrigin`) rejecting unapproved/spoofed redirect origins.
  - Corrected Adobe Express Embed SDK v4 `CCEverywhere.initialize` to pass `authOption: { mode: "delayed" }` as the third parameter (replacing v3 `loginMode` in `configParams`), added `multiPage: false`, explicit `outputType: "base64"`, modal `zIndex: 9999`, accurate `sdkStage` reporting, non-sticky transient error recovery (retaining single `CCEverywhere.initialize` instance per page), and hostname/domain diagnostics (`ARSTAR_ADOBE_EXPRESS_APP_NAME` optional override).

### C. Truthful Product Copy & React / TypeScript / Lint Readiness (`#79` / `#83` / `#84`)
- **MCP client honesty (`src/app/dashboard/agents/page.tsx`):** Restored accurate `"Remote MCP server"` / `"developer-token"` / `"not certified"` disclosures rather than claiming broader connector certification.
- **SaaS contract tests (`src/lib/saas/{marketing-site,premium-design,saas-contract}.test.ts`):** Aligned test expectations with current implemented copy/layout and verified deterministic date-based grouping.
- **Zero-suppression ESLint & TypeScript hygiene across 26 files:** Resolved all `88` baseline `eslint` errors (React Compiler `react-hooks/set-state-in-effect`, `react-hooks/refs`, `react-hooks/immutability`, `@typescript-eslint/no-explicit-any`, `prefer-const`, `@next/next/no-html-link-for-pages`, unused vars) across dashboard studios (`content-studio/studio.tsx`, `design-studio/editor.tsx`, `components/ideas-studio.tsx`), social/analytics libraries, OAuth pickers, and legal pages without adding rule disables or `any` casts; resolved 4 strict TypeScript errors.

### D. Customer Validation & Pilot Preparation (`#117` / `#84`)
- Added `docs/ARSTARCOM_CUSTOMER_DISCOVERY_AND_PILOT_2026-11.md` containing the founder-approval gate, 25–30 minute consented discovery interview script, and empty 10-slot two-segment pilot tracker (`5` small business teams + `5` multi-brand managers, zero fabricated data).

### E. Live Migration Sync, Entitlements Hardening, Provider Truth, CRM & Growth Loops (Phases 2–7)
- **Live Migration Sync (`supabase/migrations/20261119094718`–`20261129093829`):**
  - Synced all `10` live-only production migrations (`brandmind_cloud_ai_quota_safeguards`, `arstar_publishing_recovery_v2`, `arstar_plans_catalogue`, `arstar_entitlements_usage_v2`, `arstar_provisioning_reseller_layer`, `arstar_growth_features`, `arstar_storage_hardening`, `arstar_drive_persistent_user_connections`, `arstar_onedrive_persistent_user_connections`, `arstar_canva_persistent_connections`) into `supabase/migrations/` with idempotent guards so local schema and Supabase migration history match cleanly.
- **Database Security, Entitlements & Growth Hardening (`supabase/migrations/20261129140000_entitlements_security_and_growth_hardening.sql`, `supabase/tests/20261129_entitlements_crm_growth_regression.sql`):**
  - Revoked implicit `PUBLIC` `EXECUTE` leaks from `anon`/`authenticated` on `arstar_assert_entitlement`, `arstar_consume`, `arstar_usage_increment`, `brandmind_flag_stale_publishing`, `brandmind_guard_brand_slots`, `set_brand_identity_updated_at`, and `set_content_items_updated_at`, and enforced `is_workspace_member(p_workspace_id)` inside `arstar_plan_for`, `arstar_plan_limit`, `arstar_usage_this_period`, and `arstar_entitlement`.
  - Validated `payment_status IN ('active','trialing','grandfathered')` for paid tiers (degrading unpaid paid keys safely to `'free'` while preserving `'legacy'`), integrated active `arstar_extension_grants` into `arstar_plan_limit`, `arstar_entitlement`, and `brandmind_guard_social_account_slots()`, excluded archived brands from `brandmind_guard_brand_slots()`, and added `pg_advisory_xact_lock` serialization in `arstar_consume`.
  - Tightened `arstar_ideas`, `arstar_brand_kit_pages`, `arstar_link_pages`, `arstar_competitors`, `arstar_competitor_snapshots`, and `brandmind_crm_leads_update` RLS policies against archived-brand edits and cross-workspace `brand_id`/`workspace_id` mismatches; granted column-scoped `UPDATE (state, updated_at)` on `brandmind_whatsapp_conversations`.
  - Added atomic RPCs: `arstar_increment_public_page_view`, `arstar_convert_whatsapp_to_lead`, `arstar_promote_idea_to_draft`, and `arstar_workspace_storage_bytes`.
- **Unified Server Usage & Metering (`src/lib/billing/{workspace-usage,workspace-usage-math}.ts`, `src/lib/workspaces/workspace-service.ts`, `/api/ai/{decision,cloudflare}`, `/api/content-media/**`):**
  - Automatically seeds `'free'` (`account_limit: 4`) rows in `brandmind_workspace_subscriptions` when workspaces are created.
  - Feeds all live meters (`accounts`, `brands`, `publications`, `ai_actions`, `storage_mb`, `reports`, `campaigns`) and active extension grants into `/dashboard` and `/dashboard/plans` while keeping on-device browser AI, Design Studio, Best-Time insights, Link-in-Bio, Brand Kit, and manual publishing free and unmetered.
  - Enforces workspace `ai_actions` metering via `arstar_consume` on paid/cloud AI routes (`/api/ai/decision` `mode=generate` and `/api/ai/cloudflare`, leaving `mode=context` unmetered) and checks `storage_mb` capacity before uploads on `/api/content-media` and `/api/content-media/large`.
- **Provider Capability Truth (`src/lib/social/provider-capabilities.ts`, `src/lib/social/provider-capabilities-server.ts`):**
  - Wires `arstar_provider_capabilities` via server-only loader into `SocialAccountsControl`, `BrandSocialAccounts`, and `ContentStudio` while keeping client helpers free of `next/headers`, disclosing accurate operational status (`x` API tier paused, `threads`/`tiktok`/`google_business` review pending, `youtube` private pilot) alongside live platforms (`facebook`, `instagram`, `linkedin`, `bluesky`).
- **CRM, WhatsApp, Community & Growth Product Loops (`src/app/dashboard/{crm/**,community/page.tsx,create/**,content-studio/**,analytics/page.tsx,growth/**}`, `src/app/{l,kit}/[slug]/page.tsx`):**
  - Wired WhatsApp Inbox thread triage (`open`/`pending`/`resolved`/`archived`), atomic `Convert to CRM lead` (`arstar_convert_whatsapp_to_lead`), clickable CRM follow-up contact navigation, and Community social-responder lead capture (`createCrmLead` with `source='social'`).
  - Wired `arstar_ideas` Idea Bank in `/dashboard/create` with one-click promotion to `ContentStudio` (`arstar_promote_idea_to_draft` on `POST /api/content`), `arstar_best_times` into `/dashboard/analytics` and `ContentStudio` schedule recommendations, `/dashboard/growth` (Competitors + snapshots + Link-in-Bio + Brand Kit editor), and safe public `/l/[slug]` + `/kit/[slug]` pages.

---

## 3. Verification Evidence Ledger

| Check | Command | Result | Scope & Limitations |
|---|---|---|---|
| ESLint (full tree) | `npm run lint` | **PASS (0 errors)** | Full repository check via `eslint .`; zero suppression comments added. |
| TypeScript check | `npx tsc --noEmit` | **PASS (0 errors)** | Full project typecheck after final edit. |
| Automated unit tests | `npm test` (`vitest run`) | **PASS (94 files, 416 tests)** | Includes `workspace-usage`, `provider-capabilities`, `growth-validation`, `approved-origin`, `publish-now-authorization`, `adobe-express-sdk`, `mcp/product-actions`, and `saas-contract` suites. Mocked unit scope; no live social API dispatch. |
| AI worker syntax | `node --check public/ai/local-reasoner.worker.js` | **PASS** | Verified baseline syntax; `local-reasoner.worker.js` unchanged on this branch. |
| Next.js production build | `npm run build` (GitHub Actions `brandmind-checks.yml`, run `46309096445`) | **PASS (online CI)** | Verified full Turbopack Next.js production bundle + all checks online in GitHub Actions PR `#118` (sandbox offline builds block only `fonts.googleapis.com` after passing client/server boundary compilation). |
| SQL migration & regression | `supabase/tests/20261129_*.sql` | **WRITTEN & SCHEMA-CHECKED — NOT YET APPLIED LIVE** | Verified column types, nullability, and FKs against live `fidploilfrrrqidqrlod` metadata; apply `20261129120000` + `20261129140000` and execute both `BEGIN ... ROLLBACK` regression scripts when authorized. |

---

## 4. Mandatory Pre-Merge & Release Gates (`#117` / `#84`)

Do **not** deploy directly to `social-media-brandmind.vercel.app` or `arstarcom.vercel.app` until every gate below is explicitly checked off:

1. **Apply & Verify PR Database Migrations (Blocking)**
   - Confirm `supabase_migrations.schema_migrations` on `fidploilfrrrqidqrlod` already includes `20261119094718`, `20261127103812`, `20261127103847`, `20261127103904`, `20261127103910`, `20261127103923`, `20261127103934`, `20261128184403`, `20261129074421`, and `20261129093829` (if linking via CLI against a fresh environment, run `supabase migration repair --status applied` for already-applied versions only if needed before `supabase db push`, or inspect `supabase migration list` first).
   - Apply `supabase/migrations/20261129120000_fix_needs_review_recovery_and_privilege_hardening.sql` and `supabase/migrations/20261129140000_entitlements_security_and_growth_hardening.sql` to project `fidploilfrrrqidqrlod`.
   - Execute `supabase/tests/20261129_needs_review_recovery_regression.sql` and `supabase/tests/20261129_entitlements_crm_growth_regression.sql` (`BEGIN ... ROLLBACK`) and verify zero errors.
2. **Online CI & Preview Build (Blocking — CI Passing)**
   - GitHub Actions `BrandMind checks` run `46309096445` passed `node --check`, `npm test`, `tsc --noEmit`, `npm run lint`, and online `npm run build` on PR `#118`.
   - Smoke-test signed-in preview routes on desktop & mobile: Overview, Brand portfolio, Brand-scoped Social Accounts, Content Studio, Design Studio, Plan Studio, Calendar, Library, Publishing Recovery (`/dashboard/publishing/recovery`), Growth (`/dashboard/growth`), CRM Inbox (`/dashboard/crm/inbox`), Public `/l/[slug]`, `/kit/[slug]`, and Integrations.
3. **Human Triage of Live `14` Open `needs_review` Targets & `17` Open Incidents (Operational)**
   - With the workspace owner, verify each of the `14` historical unconfirmed targets (`Bluesky 6`, `LinkedIn 6`, `X 2` observed in prior live audits) on native platform feeds and record verified receipts or non-delivery outcomes via `/dashboard/publishing/recovery`. Never auto-retry without evidence.
4. **Supabase Security & Auth Hardening (`#84`)**
   - Enable leaked-password protection (`password_hibp_enabled = true`) in Supabase Auth settings.
   - Audit `pg_net` extension placement in `public` without breaking `cron.job` production publishing triggers, then re-run Supabase Security Advisors.
   - Periodically verify `anon`/`authenticated` remain blocked from server-only OAuth/operations/profile-snapshot tables.
5. **Live Provider Test-Account Certification (`#77` / P1)**
   - Run real approved test-account publish & receipt verification across Facebook Pages, Instagram (FB-linked + Instagram Direct), LinkedIn (personal + approved organization scope), X (after resolving API billing `402` and `media.write`), Bluesky, and TikTok (sandbox/review approval).
   - Keep unconfigured/unapproved cloud pickers truthfully disabled until OAuth app credentials and consent screens are verified.
6. **Founder-Approved Customer Validation & Pilot (`#117` / `#84`)**
   - Founder signs off on `docs/ARSTARCOM_CUSTOMER_DISCOVERY_AND_PILOT_2026-11.md`.
   - Complete 5–10 consented interviews + supervised pilots (`5` small business teams, `5` multi-brand managers), record baseline-vs-pilot hours and real failure/recovery feedback, and log per-workspace resource consumption before finalizing standalone extension quantities (`#84`) or activating billing (`S12`).

---

## 5. Rollback Plan

- **Application changes:** Revert PR commit or re-promote prior `READY` Vercel deployment `dpl_fePJ9gtyWdrYSUjbbPHtXbx7HsMJ` (`73676b0a0795263884c68859fc6ac941f35f475b`). Zero environment variables or third-party credentials were mutated on this branch.
- **Database migration:** `20261129120000_fix_needs_review_recovery_and_privilege_hardening.sql` drops no tables/columns and destroys no rows. Capture `pg_get_functiondef` for `public.reconcile_content_publishing_state(uuid)`, `public.resolve_uncertain_publishing_target(uuid, uuid, text, text, text)`, and `public.claim_immediate_publishing_targets(uuid, uuid[])` prior to applying. If rollback is required: drop the four new content/target guard triggers (`DROP TRIGGER IF EXISTS brandmind_guard_content_targets_delete ON public.content_targets; DROP TRIGGER IF EXISTS brandmind_guard_content_targets_insert ON public.content_targets; DROP TRIGGER IF EXISTS brandmind_guard_content_items_delete ON public.content_items; DROP TRIGGER IF EXISTS brandmind_guard_content_items_history ON public.content_items;`), drop the new helper/trigger functions (`prepare_immediate_publishing_targets(uuid, uuid[], jsonb)`, `update_editable_content_item(uuid, uuid, uuid, jsonb)`, `delete_safe_content_item(uuid, uuid)`, `reset_content_draft_if_no_targets(uuid)`, and the four `brandmind_guard_*` trigger functions), and restore the three captured prior RPC definitions (baseline versions in `supabase/migrations/20261103073000_reconcile_multi_destination_status.sql`, `20261103085000_claim_immediate_publishing_targets.sql`, and `20261103092000_manual_publishing_recovery.sql`). `TRUNCATE`/`TRIGGER`/`REFERENCES` and `anon` write revocations remain safe to keep.
- **Billing & publishing safety:** Live billing checkout remains disabled (`arstarcom-offers.ts` specification-only), and zero scheduled posts or social credentials were modified during preparation of this branch.
