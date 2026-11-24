# ARSTARCOM approved freemium design
Status: specification and signed-in plans presentation only; no live billing or new quota enforcement.
- Core modules, manual transfer within storage limits, external connection and customer-owned exports remain free.
- Free/Pro/Plus/Custom: 1/3/15/negotiable brands; 100 MB/10 GB/40 GB/negotiable storage; USD 0/9.99/49.99/negotiable monthly.
- Free four social accounts proposed; paid account limits not settled. Preserve existing subscription keys, active slot checks and grandfathered access until migration approved and tested.
- External AI pass: $0.99, 30 days, 200 additional actions (50 + 200 = 250 for the first Free allowance); no premium feature grant. Other $0.99 extensions remain candidates with unassigned quantities.
- Usage counters must be durable, workspace-scoped, period-specific, atomically reserved and idempotent; deletion, export, reconnect and provider switching cannot reset consumption. Count successful logical work units; reserve before execution and release failed reservations safely. Batch publications count by destination, imports/exports by completed item. Active workflows are capacity not monthly actions.
- Next: audit every UI/API/MCP entrypoint; map read/create/update/execute/automate/delete individually; enforce OAuth scope, workspace membership, resource ownership, entitlement, consent, quota and approvals on server. Default deny unknown tool; Custom explicitly negotiated. Do not bypass existing authorization. Use a single ledger across UI/API/MCP, no raw database access, no fake usage counts.
- Integration priorities: Drive selected-file picker, Canva direct design import, MCP, Adobe Express, Docs/Sheets, Dropbox/OneDrive, analytics, Custom communication and commerce. Review provider OAuth, terms, cost, security and availability before connecting. No new paid service.
- Acceptance: concurrent requests cannot overspend; expired extensions fail closed; data export remains available; legacy users unaffected during migration; denied actions have clear explanations; prices and balances honest; billing stays disabled pending approved merchant and review.

## Approved revision: campaigns
Free includes basic individual post planning and calendar, but no campaign creation or campaign management allowance. Pro: 15 campaigns/month; Plus: 75/month; Custom: negotiated. Free access passes do not grant campaign permission. Existing data access/export remains available; no destructive migration.

## Next build phase: access foundation
1. Inventory existing workspace plans, subscription constraints, user roles, MCP tool handlers, and equivalent dashboard/API entrypoints. Verify production and legacy access first.
2. Define canonical entitlement resolver, account/brand boundaries, explicit action-level grants and read scopes; resolve existing tiers conservatively, never infer a paid grant from a client request. Keep billing disabled.
3. Design durable workspace usage ledger and separate capacity counters. Reserve work units atomically using stable idempotency keys; reconcile ambiguous external outcomes; release confirmed failures only. Persist usage independently of content deletion or provider disconnect. Separate 30-day pass expiry from monthly quota reset.
4. Apply authorization and metering in shadow mode to MCP and equivalent direct API paths; compare decisions and prevent side effects on denied requests. Preserve existing legitimate use while rollout is verified.
5. Test concurrency, replay, scope/tenant isolation, no campaign access on Free, downgrade and expiration, exports and legacy compatibility. Enable enforcement only after review and migration safety checks.
6. Show real usage and renewal dates in settings, with transparent limit notices and disabled checkout until merchant approval. Then proceed to Personal/Business onboarding and selected-file Drive/Canva pilots in accordance with workplan dependencies.
