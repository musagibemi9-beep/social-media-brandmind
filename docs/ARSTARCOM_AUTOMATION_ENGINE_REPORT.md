# ARSTARCOM Automation Engine Report (Phase 6)

**Date:** 2026-12-02  
**Branch:** `arena/b20789ab-social-media-brandmind` (PR `#124`)  
**Remote Supabase Project:** `fidploilfrrrqidqrlod` (migration `20261130223511` / local file `20261202000000_phase6_automation_queues_and_crm_rules.sql`)  

---

## Executive Summary

ARSTARCOM has been upgraded from manual per-task forms into a **few-click, event- and schedule-driven repeating automation system** across Publishing, Design Studio, Content Studio, Calendar, CRM, and Dashboard Home—without compromising tenant isolation, Free CORE/Analytics access, `billingActive: false` research protections, workspace publication quotas, or explicit human confirmation checkpoints before external social publishing.

---

## Implemented Automation Loops

### Loop A: Recurring Queue Slots + 1-Click "Add to Queue" + Evergreen Auto-Cycle
- **Schema & RLS:** `public.arstar_brand_publishing_queues` stores per-brand recurring timezone, weekly slot days (`1..7`), HH:MM slot times, evergreen cooldown days (`7..180`), and `auto_crm_followups` toggle with full workspace-member RLS policies.
- **Deterministic Slot Engine:** `src/lib/publishing/queue-slots.ts` (`computeNextOpenSlot`) uses `Intl.DateTimeFormat` timezone parts across a 180-day horizon and skips occupied slots within a 15-minute collision window.
- **APIs:**
  - `GET/PUT /api/publishing/queue-settings` reads and saves brand recurring schedule presets and previews the next available slot.
  - `POST /api/publishing/queue-next` validates brand ownership, destination `validatePublishingAccountGuard`, Bluesky grapheme limits, and `checkWorkspacePublicationAllowance`, then atomically reserves the next recurring slot into `content_items` + `content_targets`.
- **Evergreen Auto-Cycle (`src/app/api/publishing/process/route.ts`):** When a post with `evergreen_enabled = true` and `evergreen_remaining_cycles > 0` completes publishing, the background worker idempotently checks for active cycles, re-checks connected account guards and `checkWorkspacePublicationAllowance`, computes the next slot after `evergreen_repeat_days`, inserts the cloned `scheduled` cycle + `content_targets`, and zeroes the consumed cycle counter on the published source.
- **UI:**
  - **Content Studio** (`src/app/dashboard/content-studio/studio.tsx`): 1-click **Add to queue** + **Evergreen auto-repeat** (`14d` / `21d` / `30d`) + live `Next slot` preview.
  - **Calendar** (`src/app/dashboard/calendar/calendar-view.tsx`): **Queue rules** drawer for weekday/time/cooldown configuration plus **1-click Quick-queue draft** chips.
  - **Dashboard Home** (`src/app/dashboard/workflow-launcher.tsx`): **Queue next** + **Evergreen 21d** toggle directly inside Quick Capture.

### Loop B: 1-Click Brand Kit + 4-Channel Resize Pack in Design Studio
- **Server Hydration (`src/app/dashboard/design-studio/page.tsx`):** Loads structured `brand_identity` profiles (`primary_color`, `secondary_color`, `accent_color`, `background_color`, `text_color`, `heading_font`, `body_font`) per active brand.
- **1-Click Actions (`src/app/dashboard/design-studio/editor.tsx`):**
  - **Apply Brand Kit:** Applies background color, contrast-safe ink colors, brand palette shapes, and heading/body font pairing across all unlocked layers in one click (fully undoable).
  - **4-Channel Pack:** Generates resized multi-page variants (`Square post 1080×1080`, `Portrait post 1080×1350`, `Story / reel cover 1080×1920`, `Landscape 1200×628`) via `smartResize` in a single click.

### Loop C: Event-Driven CRM Follow-Ups, Terminal Suppression & 1-Click Next Actions
- **Website Intake Trigger (`public.arstarcom_review_website_inquiry`):** Accepting a website inquiry into CRM automatically populates `next_action` and schedules a 24-hour follow-up task in `brandmind_crm_followups` when `auto_crm_followups` is enabled.
- **CRM Actions (`src/app/dashboard/crm/actions.ts`):**
  - `createCrmLead`: Automatically creates an open next-day outreach task when `auto_crm_followups` is enabled.
  - `updateCrmLeadStage`: Schedules a 3-day check-in when advancing to `qualified` or `proposal` (if none open) and **dynamically suppresses** open follow-ups by closing them (`status = 'done'`) when deals reach `won` or `lost`.
  - `quickScheduleLeadAction`: 1-click **Call 24h** and **Proposal 3d** chips directly on active CRM lead cards missing a next action (`src/app/dashboard/crm/page.tsx`).

---

## Guardrails & Trust Guarantees Preserved
1. **Explicit User Confirmation Before External Publishing:** Every 1-click queue trigger (`Content Studio`, `Calendar`, `Dashboard Home`) presents exact destination account names/platforms in a confirmation dialog before scheduling any external target.
2. **Quota & Tenant Enforcement:** Both `POST /api/publishing/queue-next` and the Evergreen cron recycler check `checkWorkspacePublicationAllowance` and `validatePublishingAccountGuard` prior to creating targets.
3. **100% RLS & Privilege Hardening:** `arstar_brand_publishing_queues` enforces workspace-member RLS, `service_role`-only execution remains on `arstarcom_review_website_inquiry`, and PGlite rollback/re-apply suites confirm clean reversibility.

---

## Verification Matrix
- `npx tsc --noEmit`: **Pass (0 errors)**
- `npm run lint`: **Pass (0 errors; 0 warnings on all Phase 6 files)**
- `npx vitest run`: **107 files, 479 tests passing**
- `node supabase/tests/run-isolated-db-tests.mjs`: **76 migrations, 13 SQL suites (`20261202_automation_queues_and_crm_rules_regression.sql` verified), 100% RLS, 8 rollbacks + re-apply + post-rollback re-tests passing**
- Remote Supabase `fidploilfrrrqidqrlod`: **Migration `20261130223511` (`phase6_automation_queues_and_crm_rules`) applied and verified live**
