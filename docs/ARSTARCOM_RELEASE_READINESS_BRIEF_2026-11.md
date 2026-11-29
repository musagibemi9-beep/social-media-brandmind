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

---

## 3. Verification Evidence Ledger

| Check | Command | Result | Scope & Limitations |
|---|---|---|---|
| ESLint (full `src/`) | `npx eslint src --quiet` | **PASS (0 errors)** | Covers all TypeScript/TSX in `src/` after final edit; zero suppression comments added. |
| TypeScript check | `npx tsc --noEmit` | **PASS (0 errors)** | Full project typecheck after final edit. |
| Automated unit tests | `npm test --silent` (`vitest run`) | **PASS (90 files, 406 tests)** | Includes new `approved-origin`, `publish-now-authorization`, and `mcp/product-actions` tests plus updated publishing/operations/SaaS tests. Mocked unit scope; no live social API dispatch. |
| AI worker syntax | `node --check public/ai/local-reasoner.worker.js` | **PASS** | Verified baseline syntax; `local-reasoner.worker.js` unchanged on this branch. |
| Next.js production build | `npm run build` | **BLOCKED OFFLINE (sandbox firewall)** | Fails offline fetching `fonts.google.com` (`Roboto` / `Manrope`) due to sandbox outbound host restrictions. **Must run in GitHub Actions / Vercel online build before merge.** |
| SQL migration & regression | `supabase/tests/20261129_needs_review_recovery_regression.sql` | **WRITTEN — NOT YET APPLIED LIVE** | By decision (`pr_migrations`), DB schema migration ships in PR and must be applied + verified against live PostgreSQL before promoting production app code. |

---

## 4. Mandatory Pre-Merge & Release Gates (`#117` / `#84`)

Do **not** deploy directly to `social-media-brandmind.vercel.app` or `arstarcom.vercel.app` until every gate below is explicitly checked off:

1. **Apply & Verify PR Database Migration (Blocking)**
   - Apply `supabase/migrations/20261129120000_fix_needs_review_recovery_and_privilege_hardening.sql` to project `fidploilfrrrqidqrlod` (staging/branch or production maintenance window prior to app promotion).
   - Execute `supabase/tests/20261129_needs_review_recovery_regression.sql` (`BEGIN ... ROLLBACK`) and verify zero errors on `needs_review` preservation, immediate recovery, replay rejection, `<10m` `publishing` block, and evidence host checks.
2. **Online CI & Preview Build (Blocking)**
   - Confirm GitHub Actions CI passes `npm run lint`, `npx tsc --noEmit`, `npm test`, and online `npm run build` (Google Fonts accessible) on the PR branch.
   - Smoke-test signed-in preview routes on desktop & mobile: Overview, Brand portfolio, Brand-scoped Social Accounts, Content Studio, Design Studio, Plan Studio, Calendar, Library, Publishing Recovery (`/dashboard/publishing/recovery`), and Integrations.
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
