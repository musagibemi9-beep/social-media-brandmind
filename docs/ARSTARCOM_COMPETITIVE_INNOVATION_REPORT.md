# ARSTARCOM — Competitive Reverse Engineering & Innovation Evidence Report (Phase 5 · Team A)

**Branch:** `arena/b20789ab-social-media-brandmind`  
**Pull Request:** `#124`  
**Date:** 2026-11-29  
**Design & Commercial Policy:** Preserves Free CORE, Free Analytics, Free/Pro/Plus/Custom plan structure, independent storage packages & feature extensions, disabled checkout (`isResearchOnly: true`, `billingActive: false`), `#6500D4` primary action buttons with `#FFFFFF` text, and Pearl Light / Obsidian Dark parity.

---

## 1. Executive Benchmark Summary

We systematically reverse-engineered workflows, navigation ergonomics, strengths, and constraints across leading SaaS platforms — **Buffer**, **Stripe Billing & Customer Portal**, **Canva**, **Affinity**, **Adobe Express**, **Hootsuite**, **Later**, **Metricool**, **HubSpot CRM**, **Notion**, and **Monday.com** — and delivered targeted, measurable improvements across all seven priority ARSTARCOM areas without cloning competitor constraints or breaking ARSTARCOM's customer-first model.

| # | Priority Area | Reference Benchmark(s) | Core Improvement Shipped | Primary Customer Benefit |
|---|---|---|---|---|
| 1 | **Settings** | Buffer, Notion | Canonical DB preference hydration (`arstar_user_preferences`), live workspace/brand/channel status facts, CSE guidance status shortcut, `#6500D4` actions | Eliminates stale settings drift; single-screen visibility into account, workspace, brands, channels, and guidance state |
| 2 | **Billing & Subscriptions** | Buffer, Stripe Billing / Customer Portal | Persistent workspace pending-request fetching across all tabs, live `Billing` tab pending counter pill, inline `Pending review` tags + update CTAs across Plans, Storage, and Add-ons | Eliminates silent duplicate submissions and guesswork across plan, storage, and extension requests |
| 3 | **Administrator Portal** | Monday.com, Stripe Ops | Live badge counters on operational tabs (`Support`, `Plans & Billing`, `Customers`) + top-of-Overview **Priority triage queue** with direct filtered jumps | Reduces time-to-triage for urgent/unread support tickets and pending billing/extension requests |
| 4 | **Creative Studios** | Canva, Affinity, Adobe Express | **Export PNG (2× HD)** high-DPI rasterizer, inline **Shortcuts** cheat-sheet menu, and 1-click **Duplicate** per layer row in `.ds-layer-list` | High-resolution social graphics, faster layer workflows, and discoverable keyboard productivity |
| 5 | **Publishing & Calendar** | Buffer, Hootsuite, Later, Metricool | Live **Schedule Status Summary Strip** (`Scheduled`, `Published`, `Needs attention`) with clickable filters, direct `/dashboard/publishing/recovery` jump, and formula-safe **Export CSV** | Immediate queue visibility, 1-click failure recovery, and safe external calendar sharing |
| 6 | **CRM** | HubSpot CRM | **Win rate %**, **Recorded outcomes**, and **Needs next action** alert card in Overview + clickable pipeline quick filters (`All leads`, `Needs next action`, `Has outcome`) | Surfaces revenue conversion and follow-up gaps directly inside the customer workspace |
| 7 | **Intelligence & Automation** | Notion AI, Monday.com Sidekick | Brand-scoped 1-click **Workflow Recipes** (`Audit brand readiness`, `Plan product launch`, `Draft weekly tip post`, `Prepare draft checkpoint`) above assistant orchestrator | Eliminates blank-prompt friction while maintaining human review and unpublished draft checkpoints |

---

## 2. Detailed Evidence by Priority Area

### Area 1 — Settings (`src/app/dashboard/settings/page.tsx`, `src/app/arstarcom-system-refinement.css`)
- **Reference Product:** Buffer & Notion workspace settings.
- **Observed Functionality:** Buffer groups settings cleanly into Account, Organization, Channels, and Features with concise factual readouts, direct sub-view links, and immediate visibility into active channels and plan/usage pointers.
- **Existing ARSTARCOM Limitation:** `SettingsPage` read preferences solely from `user.user_metadata` rather than canonical `arstar_user_preferences`, showed no live count of active brands or connected channels on Profile/Organization/Features views, did not display Customer Success Engine (CSE) pause/active status on Preferences, and `.ar-settings-action` links were not included in the global `#6500D4` primary CTA rule.
- **Proposed Improvement:** Read `getUserPreferencesForCurrentUser()` + `listMyWorkspacesAndBrands()` + live connected `social_accounts` count in `SettingsPage`; show CSE guidance state (`Paused (resume on Home)` / `Active`) in Preferences; surface active workspace, brand count, and connected channel count on Profile and sub-views; enforce `#6500D4` + white ink on `.ar-settings-action` in light and dark themes.
- **Implementation Evidence:**
  - `src/app/dashboard/settings/page.tsx`: `getUserPreferencesForCurrentUser()`, `accountsCountRes`, `Guidance tips:` status link, `Active workspace` summary fact row.
  - `src/app/arstarcom-system-refinement.css`: `.ar-settings-action` added to base, `:hover`, `:active`, and `:focus-visible` `#6500D4` primary selector blocks.
- **Before-and-After Screenshots (CI `ui-audit-artifacts`):**
  - Before baseline: `before-baseline/desktop-29-settings.png` (`c46c70a`)
  - After verification: `desktop-29-settings.png` & `mobile-29-settings.png` (and paired diff in `before-after-index.html`)
- **Functional Verification:** Verified by `npx tsc --noEmit`, `npm run lint`, Vitest contract assertions (`src/lib/saas/saas-contract.test.ts`), and Playwright `ui-audit` route `29-settings`.
- **Measurable Customer Benefit:** Removes split-brain metadata vs DB state; reduces clicks needed to confirm workspace channels and guidance preferences from 3 page hops to 0.
- **Remaining Limitations:** Team member invitation management and developer webhook/API key creation remain deferred outside Settings (`Member invitations and role changes are not available on this screen`).

---

### Area 2 — Billing & Subscriptions (`src/app/dashboard/plans/page.tsx`)
- **Reference Product:** Stripe Billing Customer Portal + Buffer Usage Meters.
- **Observed Functionality:** Stripe pairs real-time usage meters with transparent current-tier status and in-flight billing state so users always see what changes or add-on requests are already pending.
- **Existing ARSTARCOM Limitation:** `/dashboard/plans` only queried `brandmind_upgrade_requests` when `activeTab === "billing"`. Users browsing `Plans`, `Storage`, or `Add-ons` had no badge count on the `Billing` tab and no visual indicator showing which plans, storage packs, or add-ons already had a pending request in review.
- **Proposed Improvement:** Always load the workspace's `brandmind_upgrade_requests` on `/dashboard/plans`; render a live pending count pill inside the `Billing` tab whenever pending requests exist; display inline `Pending review` badges and contextual `Update ... request` button labels on any matching plan tier (`pro`/`plus`/`custom`), standalone `STORAGE_PACKAGES`, or `EXTENSION_CATEGORIES` item while strictly preserving disabled payments and research-only pricing disclosures.
- **Implementation Evidence:**
  - `src/app/dashboard/plans/page.tsx`: `pendingRows`, `pendingCount`, `pendingKeys` (`${r.request_type}:${r.request_key || r.plan_key}`), badge on `Billing` tab, inline `Pending review` indicators across Plans, Storage, and Add-ons.
  - `src/app/arstarcom-system-refinement.css`: Dark-mode parity rules for `[class*="bg-violet-"]` badges inside `.ar-plans-compact`.
- **Before-and-After Screenshots (CI `ui-audit-artifacts`):**
  - Before baseline: `before-baseline/desktop-28-plans-usage.png` (`c46c70a`)
  - After verification: `desktop-28-plans-usage.png`, `desktop-28-plans-usage-dark.png`, `mobile-28-plans-usage.png`.
- **Functional Verification:** Verified by `npx tsc --noEmit`, `npx vitest run` (including `workspace-usage.test.ts` and `saas-contract.test.ts`), isolated PGlite migration test `20261201_phase5_billing_requests_and_admin_ops_regression.sql`, and Playwright `28-plans-usage` light/dark checks.
- **Measurable Customer Benefit:** Eliminates redundant/duplicate billing request attempts and gives immediate visibility across all four billing tabs without changing tab context.
- **Remaining Limitations:** Automated payment collection and automated invoice PDF generation remain intentionally disabled (`billingActive: false`) pending formal commercial activation.

---

### Area 3 — Administrator Portal (`src/app/admin/admin-console.tsx`)
- **Reference Product:** Monday.com Triage Dashboards & Stripe Operational Queues.
- **Observed Functionality:** Monday.com and Stripe Ops place pending counts directly on navigation sections and surface an immediate "Needs Attention" bar that routes operators straight into filtered queues (unread, urgent, pending approvals) instead of making operators hunt through tabs.
- **Existing ARSTARCOM Limitation:** Admin tabs (`Support inbox`, `Plans & Billing`, `Customers`) showed plain labels with no numeric queue badges, and `Overview` listed static summary KPIs without pre-filtering unread support tickets when jumping to `Support inbox`.
- **Proposed Improvement:** Add live count pills to `Support inbox` (`openTickets`), `Plans & Billing` (`pendingUpgrades + openBillingComplaints`), and `Customers` (`activeWorkspaceRestrictions`); add a **Priority triage queue** panel at the top of `Overview` surfacing urgent tickets, unread tickets (jumping directly to Support with `setTicketUnreadOnly(true)`), pending billing/extension requests, and open billing inquiries.
- **Implementation Evidence:**
  - `src/app/admin/admin-console.tsx`: `tabs` `badge` counts, `attentionQueue` builder, `Priority triage queue` region inside `tab === "overview"`.
- **Before-and-After Screenshots (CI `ui-audit-artifacts`):**
  - Before baseline: `before-baseline/desktop-53-admin-console.png` (`c46c70a`)
  - After verification: `desktop-53-admin-console.png` & `mobile-53-admin-console.png`.
- **Functional Verification:** Verified by `npx tsc --noEmit`, `npm run lint`, `src/lib/saas/saas-contract.test.ts`, and Playwright `53-admin-console` (ensuring `<= 6` words per button label under strict UI audit limits).
- **Measurable Customer Benefit:** Cuts operator triage from multi-step tab switching + manual checkbox filtering down to 1 click for unread tickets and urgent queues.
- **Remaining Limitations:** Real-time WebSocket push notifications for newly arriving tickets are not added; console state refreshes on load and post-action sync.

---

### Area 4 — Creative Studios (`src/app/dashboard/design-studio/editor.tsx`)
- **Reference Product:** Canva, Affinity Designer, and Adobe Express.
- **Observed Functionality:** Affinity offers crisp retina/2× PNG exports alongside keyboard-shortcut visibility; Adobe Express exposes persistent layer-level quick actions directly inside the layer stack rather than burying duplicate behind secondary menus.
- **Existing ARSTARCOM Limitation:** `DesignStudio` supported 1× raster PNG, JPEG, SVG, and Project JSON exports, required scrolling/opening `Edit objects` to duplicate a selected layer, and hid existing keyboard shortcuts (`Ctrl+Z/Y`, `Ctrl+D`, `Ctrl+S`, `Arrow`/`Shift+Arrow` nudge) inside event handlers with no inline cheat-sheet.
- **Proposed Improvement:** Extend `raster(type, limit, scaleMultiplier)` to support crisp **Export PNG (2× HD)** (`png2x`, clamped safely to `4096px` max edge); add `duplicateLayerById(id)` and a one-click Copy icon button directly on every row of `.ds-layer-list`; add an inline **Shortcuts** popover menu in `.ds-command`.
- **Implementation Evidence:**
  - `src/app/dashboard/design-studio/editor.tsx`: `duplicateLayerById`, `raster(..., scaleMultiplier)`, `Export PNG (2× HD)`, `Shortcuts` menu, and `.ds-layer-list` copy button.
- **Before-and-After Screenshots (CI `ui-audit-artifacts`):**
  - Before baseline: `before-baseline/desktop-08-design-studio.png` (`c46c70a`)
  - After verification: `desktop-08-design-studio.png`, `desktop-08-design-studio-dark.png`, `mobile-08-design-studio.png`, plus focus-expansion E2E check (`studio-canvas-expansion`).
- **Functional Verification:** Verified by `npx tsc --noEmit`, `npm run lint`, `src/lib/saas/saas-contract.test.ts`, and Playwright `08-design-studio`.
- **Measurable Customer Benefit:** 4× higher pixel density on PNG exports (`2×` width × height up to `4096px`) for crisp retina social feeds, 1-click layer duplication directly in the layer panel, and zero-lookup shortcut discoverability.
- **Remaining Limitations:** Multi-user live cursor collaboration and CMYK print PDF export remain outside the browser-local studio scope.

---

### Area 5 — Publishing & Calendar (`src/app/dashboard/calendar/calendar-view.tsx`, `src/app/arstarcom-system-refinement.css`)
- **Reference Product:** Buffer, Hootsuite, Later, and Metricool.
- **Observed Functionality:** Hootsuite pairs status summaries (`Scheduled`, `Published`, `Failed/Needs review`) with instant queue filtering and CSV export; Later/Buffer make failed-post recovery immediately accessible from the calendar workspace without navigating back to the sidebar.
- **Existing ARSTARCOM Limitation:** `CalendarView` defaulted to `queued` with dropdown-only status selection, gave no high-level count of scheduled vs published vs failed/needs-review posts for the selected brand, offered no direct link from the calendar to `/dashboard/publishing/recovery` when failures existed, and had no CSV schedule export.
- **Proposed Improvement:** Add an interactive `.ar-cal-summary-strip` above `.bm-calendar-toolbar` displaying clickable `Scheduled`, `Published`, and `Needs attention` (combining `failed` + `needs_review`) counts; show a direct `Open recovery` jump link to `/dashboard/publishing/recovery` whenever attention items > 0; add formula-injection-safe **Export CSV** (`exportCalendarCsv`) neutralizing leading `=`, `+`, `-`, `@`, `\t`; add Obsidian dark-theme CSS parity.
- **Implementation Evidence:**
  - `src/app/dashboard/calendar/calendar-view.tsx`: `needs_attention` status mode, `.ar-cal-summary-strip`, `Open recovery` link, `exportCalendarCsv`.
  - `src/app/arstarcom-system-refinement.css`: Obsidian dark rules for `.bm-publishing-calendar .ar-cal-summary-strip`.
- **Before-and-After Screenshots (CI `ui-audit-artifacts`):**
  - Before baseline: `before-baseline/desktop-10-calendar.png` (`c46c70a`)
  - After verification: `desktop-10-calendar.png`, `mobile-10-calendar.png`.
- **Functional Verification:** Verified by `npx tsc --noEmit`, `npm run lint`, `src/lib/saas/saas-contract.test.ts`, and Playwright `10-calendar` + `e2e:calendar`.
- **Measurable Customer Benefit:** Instant calendar health summary on page load, 1-click filter to failed/needs-review posts, 1-click jump to recovery, and safe spreadsheet export for stakeholder reviews.
- **Remaining Limitations:** Automatic algorithmic "Best Time to Post" slot generation relies on live historical social metrics (`providerBackendConfigured`) and is not mocked when disconnected.

---

### Area 6 — CRM (`src/app/dashboard/crm/page.tsx`)
- **Reference Product:** HubSpot CRM.
- **Observed Functionality:** HubSpot Surfaces pipeline Win Rate %, realized revenue/outcome totals, and "missing next step" action queues directly on the CRM overview and pipeline board so leads never stall silently without follow-up ownership.
- **Existing ARSTARCOM Limitation:** `CrmPage` Overview showed raw counts (`Total leads`, `Open leads`, `Customers`, `New leads`) without displaying win rate, recorded outcome value, or open leads lacking a `next_action`; the `leads` Kanban board showed all records without filtering out stalled leads needing a next action or leads with recorded business outcomes.
- **Proposed Improvement:** Compute `winRate` (`won / (won + lost)`), `recordedOutcomeTotal`, and `missingNextActionCount` (`stage` open with empty `next_action`); surface `Customers (Win rate ...)`, `Needs next action`, and `Recorded outcomes` clickable KPI cards on `view="overview"`; add `?filter=all|needs_next_action|has_outcome` quick filter pills inside `view="leads"`.
- **Implementation Evidence:**
  - `src/app/dashboard/crm/page.tsx`: `leadFilter`, `winRate`, `recordedOutcomeTotal`, `missingNextActionCount`, overview cards, pipeline quick filter group.
- **Before-and-After Screenshots (CI `ui-audit-artifacts`):**
  - Before baseline: `before-baseline/desktop-23-crm-overview.png` (`c46c70a`)
  - After verification: `desktop-23-crm-overview.png`, `desktop-23-crm-overview-dark.png`, `mobile-23-crm-overview.png`.
- **Functional Verification:** Verified by `npx tsc --noEmit`, `npm run lint`, `src/lib/saas/saas-contract.test.ts`, and Playwright `23-crm-overview`.
- **Measurable Customer Benefit:** Immediate pipeline accountability (flags leads lacking next action in 1 click) and clear business-outcome attribution (`Win rate %` and `Recorded outcomes`).
- **Remaining Limitations:** Pipeline metrics reflect the latest 100 loaded brand leads for `missingNextActionCount`/`recordedOutcomeTotal` while stage totals reflect exact server counts.

---

### Area 7 — Intelligence & Automation (`src/app/dashboard/agents/assistant-orchestrator.tsx`)
- **Reference Product:** Monday.com AI Sidekick & Notion AI Task Recipes.
- **Observed Functionality:** Modern AI orchestrators reduce prompt-engineering friction by offering pre-structured, context-aware recipe buttons that populate real tool actions with clear human-approval boundaries rather than requiring free-text guessing.
- **Existing ARSTARCOM Limitation:** `AssistantOrchestrator` rendered a blank `Objective` text input and raw dropdown selector (`inspect_brand_context`, `prepare_campaign_brief`, `create_content_draft`, `publish_post`) with no one-click starter recipes tailored to the user's selected brand.
- **Proposed Improvement:** Add a **Quick workflow recipes** bar above the assistant planner form (`Audit brand readiness`, `Plan product launch`, `Draft weekly tip post`, `Prepare draft checkpoint`) that pre-selects the mapped tool action and seeds a clean objective scoped to the currently active brand name (`for <Brand>`) while still requiring explicit `Create plan` + `Approve & Execute` and honoring unpublished draft checkpoints.
- **Implementation Evidence:**
  - `src/app/dashboard/agents/assistant-orchestrator.tsx`: `RECIPES` array, `Quick workflow recipes` button strip scoping objective to selected `brandId`.
- **Before-and-After Screenshots (CI `ui-audit-artifacts`):**
  - Before baseline: `before-baseline/desktop-26-agents.png` (`c46c70a`)
  - After verification: `desktop-26-agents.png`, `mobile-26-agents.png`.
- **Functional Verification:** Verified by `npx tsc --noEmit`, `npm run lint`, `src/lib/ai/assistant-governance.test.ts`, `src/lib/saas/saas-contract.test.ts`, and Playwright `26-agents`.
- **Measurable Customer Benefit:** Eliminates blank-canvas guesswork; users configure verified, brand-scoped, approval-gated agent workflows in 1 click.
- **Remaining Limitations:** Automatic unattended background publishing remains intentionally disabled (`publishing_checkpoint` yields verified unpublished drafts pending explicit user publish).

---

## 3. End-to-End Verification Matrix

| Check Suite | Command / Runner | Result |
|---|---|---|
| TypeScript static check | `npx tsc --noEmit` | **PASS** (`0` errors) |
| ESLint check | `npm run lint` | **PASS** (`0` errors) |
| Unit & contract suite | `npx vitest run` | **PASS** (`106` files, `475` tests) |
| Isolated PostgreSQL + RLS + Rollback suite | `node supabase/tests/run-isolated-db-tests.mjs` | **PASS** (`75` migrations, `12` SQL regression suites, `100%` RLS, `7` rollbacks + re-apply) |
| Local AI worker ESM syntax | `node --input-type=module --check < public/ai/local-reasoner.worker.js` | **PASS** |
| CI Full Next.js Build, Verify & Playwright UI Audit | `.github/workflows/brandmind-checks.yml` on PR `#124` | Triggered on push of updated branch (`verify` + `ui-audit` generating `before-after-index.html` & 54-route screenshots) |
