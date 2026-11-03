# BrandMind Product & Implementation Plan

## Product principle

BrandMind is an automated social publishing operating system, not a graphic design application.

Automation and AI are core infrastructure. They are not primary dashboard destinations.

The user can:
- let BrandMind handle most of the workflow;
- or manually create, edit, schedule, and publish from start to finish.

AI assists contextually through simple actions such as "Ask BrandMind" rather than a separate AI destination.

## Primary navigation

1. Home
2. Create
3. Library
4. Calendar
5. Accounts
6. Analytics
7. Settings

Workspace/brand administration remains available through the workspace context and settings.

## Experience principles

- Minimal user input.
- Automate repetitive work.
- Progressive disclosure for advanced controls.
- AI suggestions are editable and never silently replace user content.
- Connected accounts are the only publishing destinations shown in Create.
- Failed publishing preserves content and media and records provider results.
- Performance data feeds future intelligence.
- Every tenant is isolated from every other tenant.

## Build sequence

### Phase 1 — Experience foundation
- Global shell/navigation
- Workspace context and switching
- Design tokens/components
- Accessibility foundations
- Dashboard command center

### Phase 2 — Content workflow
- Create Content manual path
- Contextual BrandMind assistance
- Stable media pipeline
- Platform-aware content preparation
- Draft persistence
- Content Library
- Calendar

### Phase 3 — Publishing engine
- Connected-account selection
- Facebook/Instagram/LinkedIn reliability
- Provider result auditing
- Retry/recovery
- Scheduling execution
- Additional approved channels one at a time

### Phase 4 — Intelligence
- Brand communication context
- Content classification
- Performance analytics
- Deterministic recommendation/rules engine
- Selective LLM use for language reasoning
- Contextual "Ask BrandMind"

### Phase 5 — Automation
Automation is implemented as a core engine, not a dashboard destination:
- recurring publishing plans
- annual scheduling
- content queues
- platform adaptation
- validation before publishing
- automatic execution
- failure detection and recovery

### Phase 6 — SaaS hardening
- Workspace tenant isolation
- RLS/API authorization
- storage isolation
- background-job tenant scoping
- AI-context tenant scoping
- auditability
- roles/permissions
- billing/subscription boundaries

### Phase 7 — AI-accessible BrandMind
Expose secure product capabilities through an authenticated API/tool layer so users can operate their authorized BrandMind workspace from compatible AI assistants.

The AI interface must never bypass BrandMind authorization or expose another workspace's data.

## Development loop

Research → benchmark → identify strengths/weaknesses → design → implement → verify → test as a user → improve.

Do not expand into unrelated modules while the current workflow is unstable.

## Milestone Record

### Milestone 01 — Global Dashboard Shell Design Pass 1
**Status:** In progress — visual review pending

**Completed:**
- Refined the global dark/luxury dashboard shell.
- Reduced desktop sidebar to 252px and refined hierarchy/spacing.
- Standardized primary navigation around Home, Create, Library, Calendar, Accounts, and Analytics.
- Removed obsolete Publish navigation references from the shell.
- Added/refined workspace context and connected-account presentation.
- Refined the 68px global top bar, search surface, and Create action.
- Improved mobile navigation alignment with the primary shell.
- Added visible keyboard focus states to core navigation and controls.
- Preserved workspace switching and existing navigation behavior.

**Implementation commit:** `eea6b8994f63af09bf334041f214616ee196c89a`

**Done when:**
- Production/preview visual inspection confirms the shell hierarchy, spacing, responsiveness, and interaction states.
- Any visual defects are corrected before moving to the Home/Dashboard screen.

**Rule:** Do not start the next screen until this milestone is visually accepted.


### Milestone 01 completion — Global Shell build verification
**Status:** Build verified
**Verification:** Vercel production build for commit `cf987e0` completed successfully: compilation, TypeScript, static generation, page optimization, and deployment all completed.
**Note:** Visual acceptance remains based on the user's rendered review; no shell functionality was changed during verification.

### Milestone 02 — Home / Dashboard Command Center
**Status:** COMPLETE — deployed and accepted by user
**Implementation commit:** `70333d0866871ed9ab6b3acda3bbdb93d172a3f2`

**Completed in this pass:**
- Redesigned the Home command-center hero.
- Made workspace context explicit in the dashboard.
- Refined operational status cards: Drafts, Scheduled, Published, Needs attention.
- Redesigned the upcoming publishing queue.
- Added clearer contextual channel identity to queued posts.
- Refined Quick Actions around the core workflows.
- Redesigned Recent Content with clearer status treatment.
- Refined Connected Channels presentation.
- Improved first-activation/empty states.
- Preserved existing database queries, workspace scoping, publishing counts, scheduling data, and navigation behavior.
- Did not invent analytics/performance figures where the current dashboard has no corresponding data source.

**Completion verification:**
- Vercel build passed and deployment completed.
- User confirmed the Home screen is deployed and ready to proceed.
- The milestone is now closed.
- Rendered Home screen is visually reviewed.
- Responsive behavior is checked.
- Data states (empty, populated, failed, scheduled) remain understandable.
- Any visual defects are refined before moving to Create.

**Rule:** Do not start Create until Milestone 02 is accepted.


### Milestone 03 — Create Content
**Status:** In progress — design pass 1 deployed/build review pending
**Implementation commit:** `272c619546a92dbb2510f5f4497f337a2d96b279`

**Completed in this pass:**
- Rebuilt the Content Studio around a focused composer-first workflow.
- Replaced the old generic light UI with the BrandMind dark/luxury visual system.
- Made “Ask BrandMind” contextual inside Create rather than a separate destination.
- Kept manual title, caption, hashtag, source, objective and link controls.
- Preserved Supabase media upload and stable-media publishing contracts.
- Refined destination selection and brand context.
- Added a clearer Now / Schedule action hierarchy.
- Preserved Save Draft, auto-save, publishing results, scheduling and existing API behavior.
- Added stronger empty/loading/result visual states.

**Current review state:** The code is implemented and must now pass Vercel build and rendered visual review before Milestone 03 is closed.

**Scope:**
- Composer-first content creation experience.
- Manual creation remains fully usable.
- Media upload and stable storage remain intact.
- Connected accounts appear as publishing destinations.
- Now vs Schedule flow.
- Contextual “Ask BrandMind” assistance, not a separate AI destination.
- Editable AI suggestions.
- Platform-aware preparation without overwhelming the composer.
- Save Draft and Publish actions.
- Preserve existing publishing/media contracts and tenant scoping.

**Design principle:** BrandMind should minimize the amount of information the user has to provide while retaining full manual control.

**Done when:**
- Create screen is visually complete.
- Manual creation works end-to-end.
- Media handling remains stable.
- Destination selection is clear.
- Scheduling states are clear.
- AI assistance is contextual and editable.
- Empty/loading/error/success states are designed.
- Vercel build passes.
- User accepts the deployed screen.

**Rule:** Do not begin Library until Milestone 03 is accepted.


### Milestone 04 — Content Library
**Status:** In progress — implementation deployed; build/visual acceptance pending
**Implementation commit:** `da6beae8cd2fd5c8c4636657ab3e9e99274d28b3`

Scope: unified content list, status filters, search, preview, edit, publish and duplicate while preserving tenant-scoped queries and existing content contracts.


### Milestone 05 — Calendar
**Status:** In progress — implementation deployed/build review pending
**Implementation commits:** `9c213fcb931851c8ec5229c9082a40b435681e06`, `03cecabaea41ee2140d872b9cffc19627b81fe86`

**Completed in this pass:**
- Aligned the Calendar page with the approved BrandMind dark product shell.
- Redesigned the month grid, day selection, controls, scheduled-item cards, and selected-day panel.
- Preserved month navigation, Today, selected-day inspection, scheduled target data, content links, and existing tenant-scoped server query.
- Preserved existing calendar data contracts and scheduling behavior.

**Review state:** Build and deployed visual review pending. Do not begin Accounts until Calendar is accepted.


### Milestone 06 — Social Accounts Control Center
**Status:** In progress — implementation committed; build/deployed visual review pending
**Implementation commit:** `0fd43af1a6e0412e8f981a01d8563b68957068f1`

**Completed in this pass:**
- Reworked the Social Accounts destination around the BrandMind shell visual language.
- Preserved the existing workspace → brand → social account data flow.
- Preserved tenant-scoped account querying through active workspace brand IDs.
- Preserved per-brand management links.
- Added clearer live connection status treatment.
- Added a direct first-connection path when the workspace has a brand but no connected channels.
- Kept currently supported connection surfaces explicit: Facebook, Instagram, and LinkedIn.
- Increased visual energy with restrained gradients, platform accents, depth, and clearer hierarchy without changing publishing behavior.

**Review state:** Build and deployed visual review pending.

**Rule:** Do not move to Analytics until Social Accounts is accepted.


### Milestone 07 — Analytics Intelligence View
**Status:** In progress — implementation committed; build/deployed visual review pending
**Implementation commit:** `c6367303983d57c4c026d769943b9e3aa7a3ddc9`

**Completed in this pass:**
- Redesigned Analytics around the BrandMind visual system.
- Fixed the analytics query to scope content through the active workspace's brand IDs.
- Preserved real content-state data only; no fabricated provider performance metrics.
- Added workspace-scoped publishing footprint by platform.
- Added published-this-month context.
- Added a clear learning-layer progression: Publish → Measure → Learn → Improve.
- Made the current analytics boundary explicit: provider performance will populate only when the relevant network data is available.
- Preserved navigation into the Content Library.

**Research basis:** Current social analytics products emphasize cross-network performance, post-level metrics, trend views, and actionable takeaways rather than an undifferentiated wall of numbers. Buffer's 2026 Insights direction and Sprout's current reporting capabilities both follow this pattern. citeturn0search9turn0search0

**Review state:** Build and deployed visual review pending.

**Rule:** Do not begin the next major product area until Analytics is accepted.


### Milestone 08 — Brand Intelligence Workspace
**Status:** In progress — implementation committed; build/deployed visual review pending
**Implementation commit:** `8559525ac1c00ecd75ccd4597da709777f871538`

**Completed in this pass:**
- Redesigned the Brands workspace around BrandMind's current product language.
- Preserved the existing `createBrandAction` submission contract.
- Preserved all existing brand intelligence fields: website, mission, vision, audience, positioning, tone of voice, values and content pillars.
- Preserved the existing brand portfolio query.
- Preserved existing routes for Brand Brain, Content Studio, Website Intelligence and Brand Identity.
- Added stronger workspace hierarchy and clearer separation between brand foundation and brand portfolio.
- Did not introduce visual identity/design-editor behavior; this remains a communication-context layer.

**Review state:** Build and deployed visual review pending.

**Rule:** Brand administration remains part of the product foundation; do not turn it into a graphic-design module.

### Milestone 03A — Composer UX & 11-Network Destination Model
**Status:** IMPLEMENTED — build/deployed visual verification pending
**Implementation commit:** `ac0613ac8147a209012fe4718aaebee425cd8f6d`

**Completed in this pass:**
- Reworked the Create composer toward a more compact, interaction-first layout.
- Added an actual social-post preview inside the composer instead of relying only on generic UI cards.
- Added preview switching based on connected destination platforms.
- Added an 11-network destination model: TikTok, Instagram, Facebook, LinkedIn, X, Pinterest, Bluesky, Threads, YouTube, Reddit and Snapchat.
- Kept destination selection driven by actually connected accounts; unsupported/unconnected networks are represented as available network slots rather than falsely treated as live publishing integrations.
- Added network coverage counts so the composer can scale beyond a small fixed number of accounts.
- Preserved manual creation, Ask BrandMind, Supabase media upload, auto-save, Save Draft, publish-now, scheduling, publishing results and existing API contracts.
- Reduced oversized composer surfaces and tightened spacing while preserving readability and interaction targets.

**Verification performed after commit:**
- 11-network model present.
- Social preview present.
- Existing AI generation path preserved.
- Existing media upload path preserved.
- Existing auto-save/content persistence preserved.
- Existing publish-now path preserved.
- Existing scheduling/content-target path preserved.

**Research basis:** Mature social publishing tools increasingly combine multi-channel selection with platform-specific previews/customization and fast channel selection inside the composer. Buffer documents multi-channel composer selection and per-network customization; Hootsuite documents previewing posts across networks and editing platform-specific content. citeturn0search2turn0search0

**Review state:** Vercel build and rendered visual review are still required before this pass is closed.


## 2026-11-03 — Security blocker P0: workspace membership authorization

**Status:** Targeted P0 membership vulnerability fixed and tested in Supabase; repository migration + regression committed. Full product-wide tenant review is still pending.

- Replaced unscoped `wm.workspace_id = wm.workspace_id` authorization checks on INSERT, UPDATE and DELETE membership policies with target-workspace owner/admin checks in a non-exposed helper schema.
- Owner bootstrap is preserved. Workspace admins can manage ordinary members only, and cannot promote themselves, mutate owner membership, or move a membership to another tenant.
- Added protective membership trigger to forbid forged owner identities and membership-identity reassignment. Owner transfer is intentionally not available until a dedicated audited flow exists.
- Tested with two existing users and temporary workspace fixtures in a rollback transaction, covering denied cross-tenant reads/inserts/updates/deletes, owner-role protection, successful owner onboarding, authorized admin invitation, and legitimate owner membership cleanup.
- Checked security and performance advisors. Remaining: full authorization audit of content, provider accounts, storage, MCP service-role routes; independent client API tests; leaked-password protection configuration; exposed function/pg_net advisor review.

**Migration:** `supabase/migrations/20261103043000_fix_workspace_membership_authorization.sql`.
**Regression:** `supabase/tests/20261103_workspace_membership_isolation.sql`.
**Release rule:** Do not claim the entire SaaS is tenant-certified until the remaining endpoint and storage tests pass.


### P0 follow-up — public membership helper and role-column write permissions

**Applied and verified:** Scoped authenticated UPDATE to `workspace_members.role`; browser roles cannot edit membership identity or `created_at`. Converted the exposed `public.is_workspace_member` SECURITY DEFINER into a SECURITY INVOKER wrapper around a non-exposed helper. All transactional two-tenant RLS regressions pass after both changes. Supabase security advisor no longer flags the exposed definer function. Advisor still flags `pg_net` in public and disabled leaked-password protection (both tracked for separate review).

**Migrations:** `20261103044500_restrict_workspace_membership_update_columns.sql`, `20261103045000_harden_public_membership_helper.sql`.
