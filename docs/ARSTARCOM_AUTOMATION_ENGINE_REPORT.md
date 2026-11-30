# ARSTARCOM Automation Engine Report (Phase 6)

**Date:** 2026-12-02  
**Branch:** `arena/b20789ab-social-media-brandmind` (PR `#126`)  
**Remote Supabase Project:** `fidploilfrrrqidqrlod`  
- `20261130210352` (`20261201000000_phase5_billing_requests_and_workflow_integrity.sql`)
- `20261130223511` (`20261202000000_phase6_automation_queues_and_crm_rules.sql`)
- `20261130233025` (`20261201010000_phase5_billing_authority_and_idempotency.sql`)
- `20261130233205` (`20261202010000_phase6_automation_concurrency_and_security.sql`)

---

## Executive Summary

ARSTARCOM delivers **few-click, event- and schedule-driven repeating automation loops** across Publishing, Design Studio, Content Studio, Calendar, Content Library, CRM, and Dashboard Home—hardened with transactional advisory-locked slot allocation, target-month publication quota serialization, strict `owner`/`admin` publisher RBAC, explicit destination enforcement, Evergreen cancellation controls, PR `#125` billing authority & admin pagination parity, and live `/dashboard` schema alignment.

---

## Implemented Automation & Hardening Loops

### Loop A: Atomic Recurring Queue Slots, 1-Click Queueing & Evergreen Auto-Cycle
- **Schema, Indexes & RLS (`20261202000000` + `20261202010000`):**
  - `public.arstar_brand_publishing_queues` restricts insert/update mutations strictly to active workspace `owner`/`admin` roles matching `publish-now` RBAC.
  - `content_items_one_active_evergreen_cycle_idx` partial unique index prevents duplicate active Evergreen cycles under concurrent background workers.
  - `content_targets_queued_slot_lookup_idx` partial index optimizes slot collision checks; `social_accounts.refresh_token_expires_at` schema drift resolved in repo parity.
- **Transactional RPCs (`service_role` only):**
  - `arstar_queue_content_atomic`: acquires `arstar_pub:<workspace_id>` advisory xact lock + `FOR UPDATE` brand lock, enforces `owner`/`admin` RBAC, checks connected/non-archived/non-expired accounts, picks first unoccupied slot (`+/-15m` guard), enforces target-UTC-month publication limits (`arstar_publication_usage` + active `arstar_publication_reservations` + `queued`/`publishing` targets), and creates draft + targets in one atomic transaction.
  - `arstar_clone_evergreen_cycle`: atomically claims eligible published Evergreen source rows, checks quota + active usable accounts, clones next cycle (`scheduled`) + targets, and zeroes consumed cycle counters on source.
  - `arstar_cancel_evergreen_automation`: disables Evergreen across the source/child chain and optionally cancels unstarted queued targets while resetting schedule status via `reset_content_draft_if_no_targets`.
- **Deterministic Slot Engine (`src/lib/publishing/queue-slots.ts`):** `Intl.DateTimeFormat` timezone computation across up to 48 candidate future slots (`180`-day horizon) handles DST transitions cleanly.
- **Hardened APIs (MFA step-up + same-origin/Sec-Fetch-Site + RBAC + account/media/quota preflight):**
  - `GET/PUT /api/publishing/queue-settings`
  - `POST /api/publishing/queue-next` (strict `EXPLICIT_DESTINATIONS_REQUIRED` — never falls back to all connected channels)
  - `POST/DELETE /api/publishing/evergreen`
  - `POST/DELETE /api/content-targets` (also enforces target-month quota on cross-month calendar moves and `refresh_token_expires_at` expiry via `validatePublishingAccountGuard`)
  - `GET/POST /api/publishing/process` (delegates Evergreen cloning to `arstar_clone_evergreen_cycle`)
  - `GET /api/social/oauth/[provider]/start` (blocks archived brands and validates `reconnectAccountId` UUID/same-brand ownership)
- **Live UI Wiring & Fix:**
  - Fixed live `/dashboard` crash (`src/app/dashboard/page.tsx`) caused by querying nonexistent `social_accounts.analytics_status`; now selects `refresh_token_encrypted,refresh_token_expires_at,metadata` and derives analytics attention from `metadata.analyticsStatus`.
  - **Dashboard Quick Capture (`workflow-launcher.tsx`)**, **Content Studio (`content-studio/studio.tsx`)**, **Calendar (`calendar/calendar-view.tsx`)**, and **Content Library (`content/{page.tsx,content-library-actions.tsx}`)**: explicit destination selection, atomic draft+queue scheduling, Evergreen status badges, and 1-click **Pause repeats / Stop Evergreen** controls.

### Loop B: 1-Click Brand Kit + 4-Channel Resize Pack in Design Studio
- Hydrates `brand_identity` colors and font pairings per active brand (`src/app/dashboard/design-studio/page.tsx`) with 1-click **Apply Brand Kit** and **4-Channel Pack** resizing (`editor.tsx`).

### Loop C: Event-Driven CRM Follow-Ups & Terminal Suppression
- Auto-schedules outreach on accepted website inquiries (`arstarcom_review_website_inquiry`) and new/qualified/proposal CRM leads, suppresses open tasks on `won`/`lost`, and provides 1-click `Call 24h` / `Proposal 3d` chips (`src/app/dashboard/crm/{actions,page}.ts`).

### Phase 5 Billing Authority, Idempotency & Quota Parity
- Integrated `20261201010000` (`brandmind_upgrade_requests` browser write revoke, `legacy` plan constraint, server package/quantity checks, and `UPGRADE_ALREADY_REVIEWED` idempotency guard) alongside `upgrade-request`, `admin/{billing,workspaces}`, `admin-console.tsx`, `workspace-usage.ts`, and `entitlements.ts` fail-closed quota updates.

---

## Verification Matrix
- `node --input-type=module --check < public/ai/local-reasoner.worker.js`: **Pass**
- `npx tsc --noEmit`: **Pass (0 errors)**
- `npx eslint src --quiet`: **Pass (0 errors)**
- `npx vitest run`: **111 files, 505 tests passing** (includes route/security/quota/concurrency suites for `queue-settings`, `queue-next`, `evergreen`, `content-targets`, `entitlements`, `queue-slots`, `publishing-target-account-guard`, `workspace-usage`, and `saas-contract`)
- `node supabase/tests/run-isolated-db-tests.mjs`: **78 migrations, 13 SQL regression suites, 100% RLS across public tables, 10 rollbacks + clean re-apply + 8 post-rollback suites passing**
- Remote Supabase `fidploilfrrrqidqrlod`: **`20261130233025` + `20261130233205` applied and verified live (`auth_can_insert_upgrade=false`, `has_idempotency_check=true`, `has_queue_rpc=true`, `has_clone_rpc=true`, `has_cancel_rpc=true`, `has_evergreen_unique_idx=true`, `has_refresh_expires_col=true`, 0 tables missing RLS)**
