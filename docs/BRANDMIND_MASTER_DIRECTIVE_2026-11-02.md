# BRANDMIND — MASTER PRODUCT DEVELOPMENT DIRECTIVE
Version 1.0 | 2026-11-02 | Source: verified audit of GitHub, Vercel, Supabase and BrandMind.
Status: execution roadmap, not a claim that features are finished.

## Mission
Build BrandMind into a trustworthy, elegant, automated, multi-brand social publishing operating system for individuals, marketing teams and agencies. Enable the continuous workflow: understand brand -> capture idea -> plan -> draft -> adapt -> approve -> schedule/publish -> monitor outcomes -> learn -> improve. Humans retain control over external publishing and sensitive changes. AI remains contextual, optional, explainable and editable; do not treat BrandMind as an image editing application.

## Hard project boundary
Authorized repository: musagibemi9-beep/social-media-brandmind.
Production branch: main.
Authorized production domain: https://social-media-brandmind.vercel.app/.
Vercel project ID: prj_4WyhrsyxIGx3XhPVKcR03RRNmqDt.
Supabase project ID: fidploilfrrrqidqrlod.
Do NOT inspect, modify, build, deploy or promote any other BrandMind duplicate or other Vercel project.
Never invent credentials, performance data, platform capabilities or success states.
Respect existing workspace data, plan boards, OAuth/token lifecycles and working publishing integrations.
Avoid unnecessary paid services, upgrades and new infrastructure.

## Operating rules for every change
1. Inspect source-of-truth files, existing UI, database schema, existing migrations, logs, product docs, last deployment and GitHub checks before acting.
2. Record observed behavior, confirmed facts, hypotheses, unknowns, dependencies and measurable acceptance criteria. Never conflate a Git commit with a working UI.
3. Prioritize blocker > reliability/security > usability > polish > new features.
4. Choose the smallest coherent vertical slice. Create feature branch off current main; change source rather than accumulate CSS overrides.
5. Preserve working channels and tenant scoping. Never run destructive SQL or publish an actual social post without explicit user approval.
6. Run full lint, unit tests, typecheck, production build, and relevant integration tests; check logs, real preview and representative desktop/mobile interaction; record evidence.
7. Merge only after acceptance criteria pass. Deploy main only to authorized Vercel project; verify READY, domain alias, actual route, and smoke-tested outcome.
8. Report precisely: what changed, commit/PR, tests and results, live status, known gaps and next step.
9. Do not declare milestone COMPLETE based on source appearance, screenshots alone or green CI.
10. Retain one living issue list and status board; don't restart planning each turn or promise asynchronous work.

## Product definition and UI
Primary nav: Home, Plan Studio, Create, Library, Calendar, Accounts, Analytics, Brands/Settings via workspace context.
Plan Studio is part of the authenticated product at /dashboard/ideas; preserve existing planning canvas and data. Retire the separate /plan-studio experience after verifying redirect/backlinks and persisted state.
Home: minimal summary of real publishing status, channel health, upcoming schedule, content thumbnails and next actions; not overloaded with long text. Display source/time range of metrics.
Create: focused modal/composer with caption, hashtags, media, supported destination selection and Publish Now/Save Draft/Schedule; platform previews and validation; confirm actual publish action.
Library: filter, search, reuse, edit, delete, failed retry and media preview; all actions persist.
Calendar: real week/month views and multiple posts/day; drag/drop reschedule persists and confirms only after server success.
Accounts: connection, reauthorization, token/permission status; distinguish provider connection from proven publication.
Analytics: actual platform metrics where available; clearly distinguish internal publish counts from provider insights. No invented numbers.
AI: brand-aware ideation, draft revision, platform adaptation and decision support, with editable outputs and tracked provenance; no silent publishing.
Multi-tenancy: workspace/brand membership RLS, properly scoped storage, background processing, per-workspace AI context and billing boundaries.

## Visual design system (foundation milestone)
One coherent token system and predictable CSS precedence, remove/reconcile legacy duplicate theme overrides after testing.
Fonts: Geist or other verified licensed UI font; use 14–16px body, 12–13px metadata, 18–24px section headings, 28–32px page heading as responsive guidance; minimum accessible sizes for essential content.
Use high text contrast, predictable spacing scale (4/8/12/16/24/32), restrained accent (indigo/violet), neutral surface hierarchy, meaningful status colors, visible focus indicators, reduced motion and responsive widths. Avoid low contrast labels, oversized empty cards, emoji icon inconsistency and decorative fake content. Establish visual tests at 1440, 768 and 390px.
Create a reusable component library: Button, Input, Card, Badge, EmptyState, Dialog, SidebarNav, SectionHeader, MetricCard, PostCard, ScheduleTile, FeedbackToast.

## Milestones / exit gates
M0 INVENTORY & BLOCKERS — inventory source, cloud, data, logs, outstanding failure reports; create prioritized backlog. Exit: verified baseline and risks documented.
M1 PUBLISHING RELIABILITY — fix verified scheduled-worker failure, validate credentials existence without disclosing values, make idempotent safe schedule runs, verify retry and failed-state handling, add observable alarms. Exit: scheduled post test transitions correctly without duplicate posts, provider error recorded, recurring runner green.
M2 UI FOUNDATION — audit and consolidate global CSS and shell; accessible nav, typography, contrast, responsive components and theme behavior. Exit: rendered desktop/mobile screenshots pass review and core navigation functional.
M3 CORE CONTENT — Create, media storage, drafts, Library and platform selection. Exit: save -> reopen -> edit -> publish/schedule and failure recovery all succeed on authorized test account.
M4 PLAN STUDIO -> CONTENT — preserve workspace boards and connect selected idea to editable draft then calendar. Exit: reload persisted board, create linked draft, navigate back, isolate other workspace.
M5 CALENDAR & SCHEDULING — reliable day/week/month schedule; drag/drop, multi-post days, timezone; backend-confirmed updates. Exit: scheduled target appears in correct local time, moves safely, survives reload and executes once.
M6 SOCIAL CONNECTIONS — verify known working Facebook, Instagram-via-Facebook, LinkedIn profile, Bluesky; explain X entitlement, LinkedIn Pages and TikTok blockers; tackle only feasible channels. Exit: provider matrix with tested operations and clear unmet requirements.
M7 ANALYTICS — implement authorized provider metric ingestion and truthful reports; isolate unavailable provider data; brand dashboards. Exit: metrics match provider/recorded values and clarify date range.
M8 BRAND INTELLIGENCE — scan and approve brand context, reuse posts, classify and suggest; allow edit and control. Exit: outputs reflect selected brand only; test brand isolation.
M9 SAAS/SECURITY — audit RLS, SECURITY DEFINER, storage policy, roles, service tokens, OAuth, monitoring, backups, limits, accessibility and data privacy. Exit: documented test evidence and no unmitigated critical findings.
M10 RELEASE — full E2E regression, monitoring, onboarding, product documentation, site QA and staged production verification. Exit: one end-to-end test per essential customer journey and clear launch criteria.

## Audit facts as of 2026-11-02 (not all behaviors verified)
- GitHub main b073a7e15b054ce36163679753c64b649457b9d8; GitHub checks passed; Vercel production deployment READY for same commit.
- GitHub schedule workflow repeatedly failing: CRON_SECRET absent in GitHub Actions environment, per workflow job 125137376447 (run 41402568420). Determine if Supabase pg_cron duplicates processing before changing jobs. Never print secret values.
- Four global CSS imports: globals.css, brandmind-product-ui.css, brandmind-creative-home.css, brandmind-home-v4.css. Potential cascading conflicts with forced-light sidebar. Consolidation and rendered tests required.
- Home metrics query only 30 newest content items, so counts are partial, not totals.
- Supabase RLS enabled on existing public tables. Supabase security advisor warns about publicly callable SECURITY DEFINER public.is_workspace_member, pg_net in public, and leaked-password protection disabled. Four OAuth-state/client/session tables have RLS without policies; investigate intended backend-only access, don't blindly add public policies.
- Supabase social_post_metrics and content_learning_signals currently have 0 rows; avoid performance claims.
- Workspace-level planning canvas stored in planning_workspace_canvas_states, 1 row present; preserve.
- /dashboard/ideas hosts IdeasStudio; /ideas redirects there, but /plan-studio separately mounts IdeasStudio standalone. Unify without data loss.
- Connected BrandMind lists multiple brands/workspaces and connected social accounts, including accounts referenced in multiple brand contexts; audit correct provider and brand isolation.
- Current social integrations: existing Meta/Facebook/Instagram, LinkedIn profile and Bluesky; platform eligibility and real-time health need test. Do not equate connected with publish success.
- Repeated successful frontend build checks do not replace visual QA or E2E tests.
- Existing PRODUCT_PLAN and UI implementation contract remain reference docs; reconcile outdated milestone claims with evidence.

## Strategy and reporting
Work sequentially until all exit gates pass; when blocked, record blocker, safe workaround and priority rather than moving on silently.
At each milestone give: goal; baseline; design/architecture decision; changed paths; tests/results; screenshot if available; risk; status [not started/in progress/blocked/verified]; next milestone.
Measure: successful authenticated journeys, scheduler success, zero duplicate posts, failure recovery, user task completion, contrast/accessibility checks, no cross-tenant leaks, build/runtime stability and true analytics provenance.
