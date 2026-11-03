# BrandMind production upgrade: release gates (2026-11-03)

This checklist is a **release-quality acceptance contract**, not a percentage claim. Code presence, a green deployment and a provider success receipt are separate forms of evidence.

## Product scope and build order

| Phase | Existing foundation | Open release gate | Evidence required |
| --- | --- | --- | --- |
| 1. Experience | Shell, home, theme, workspace switcher | Real-device visual, keyboard, mobile and WCAG review | Recorded browser acceptance |
| 2. Content | Composer, drafts, media, library, calendar | Cross-provider content previews; safe edit/reschedule and asset tests | End-to-end content tests |
| 3. Publishing | Queues, receipt audit, verification, recovery | Provider live certification; proof of native visibility, account identity, timeout handling | Approved test accounts and native receipts |
| 4. Intelligence | Brand Brain, browser-local AI, learning | Real inference tests; cited source discovery; post-level feedback | Browser and data-quality tests |
| 5. Automation | Cron processors, watchdog, plans | Recurrence and annual plans with tenancy, DST, dedupe and simulation | Automated execution tests without unapproved posts |
| 6. SaaS | RLS, workspace scoping, operations | Member invitations/roles; billing boundaries; storage/API security audit | Two-tenant adversarial tests |
| 7. External AI | MCP tools, OAuth PKCE | Token revocation, audit, granular scopes, remove development-token production dependency | Independent OAuth/MCP security tests |

## Mandatory go/no-go gates

- No cross-tenant data disclosure or cross-tenant mutation from any API, RLS policy, storage object or MCP tool.
- No publishing without explicit user approval. Live provider certification uses separately approved test accounts.
- Provider receipt != public visibility. Failed or uncertain publication never auto-reposts.
- Every exposed control has a working action, valid disabled reason, or navigates to a real page.
- Accessible keyboard focus, responsive layouts, reduced-motion support and accurate data labels.
- Verified migrations, TypeScript, tests, clean CI, correct **social-media-brandmind** Vercel target and canonical domain.
- OAuth consent, scoped tokens, revocation and incident audit must pass before general SaaS launch.
- Billing cannot be claimed complete before provider integration and webhook/security tests.
- Product completeness is never computed from file count or UI decoration. The target of “98% built” is only reportable with a documented, agreed feature inventory and passed acceptance tests.

## Immediate implementation queue

1. **Settings route**: fill broken sidebar route with real workspace, membership, account and publishing information. No invented settings controls.
2. **Publishing integrity**: finish native visibility verification for 21 recorded published targets; investigate historical disconnected destinations and failed X attempts without retrying.
3. **Cross-tenant security**: tests of MCP, storage media, Content Studio and provider routes.
4. **Provider certification**: approve dedicated test accounts before outbound publishes; preserve existing accounts and history.
5. **Team and roles**: audited invitations, acceptance and least-privilege editing.
6. **Subscription boundaries**: data model, entitlement enforcement, provider implementation only after commercial decisions.
7. **Recurring automation**: timezone-safe recurring plans, failure alerts, queue simulation and throttling.
8. **Release acceptance**: real browser QA, accessibility, metrics audit, performance, backup/restore and clean rollback.

## Current change

Feature branch `feature/workspace-settings-readiness-20261103` adds a read-only Settings/operations hub on the existing, previously broken sidebar route. It changes neither provider accounts nor publishing data. Merge only after CI and preview review.

## Explicit limitations

Provider API restrictions, user reconnects, subscription credentials, test-account approval and visual acceptance require external checks. None are silently counted as complete.
