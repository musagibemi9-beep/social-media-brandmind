# BrandMind — Commercial SaaS master development plan

Updated: 2026-11-20. Repository: `musagibemi9-beep/social-media-brandmind`.
**Production branch:** `main`. **Current development branch:** `feature/whatsapp-business-multitenant-20261120`.
**Rule:** one complete, verified feature module per release. No piecemeal production commits; do not merge until acceptance checks pass. Do not disclose a provider's readiness merely because UI or OAuth code exists.

## Customer contract
BrandMind is a multi-tenant social media, publishing, analytics, CRM and messaging SaaS for **independent businesses**, not a single operator's private tools. Users may belong to several workspaces; workspaces own brands; brands own account connections, content, leads, conversations, tokens and analytics. Cross-workspace/brand access must be denied in every API, job, webhook, query and file store. Role-based permissions, account ownership verification, consent, auditability, safe retries, and data deletion are release requirements.

## Delivery order
1. **WhatsApp Business (current release candidate)**: Embedded Signup, Meta authorization, independent WABA and phone ID mapping, secure secrets, verified webhooks, durable message storage, inbox and contact sync, CRM assignment/history, approved templates, consent/service-window rules, tenant access controls, admin verification, recovery, and acceptance tests.
2. **YouTube publishing**: complete private upload acceptance against a real Google account, error/permission handling, publishing receipt and visibility verification. Feature is currently disabled; do not claim public publishing. Resolve before expanding another video service.
3. **Existing network reliability**: certify previously built Facebook, Instagram, Threads, TikTok, LinkedIn, Pinterest and other supported publishing paths. Provider app reviews remain external dependencies. Do not disrupt connected accounts.
4. **CRM and analytics**: measurable data coverage, correct unknown-versus-zero states, lead follow-up automation with consent, multi-business inbox and support.
5. **Paid SaaS operations**: self-service onboarding, billing and entitlements, quotas, team membership, isolation tests, monitoring, rollback, backups and customer support readiness.

## Release quality gates
- Approved existing UI preserved (colors/typography/layout). Accessibility review of contrast, focus states and forms.
- No customer data leaks across tenants. No token exposure to browsers or logs. No production messaging without user consent and provider approval.
- Unit and integration tests plus schema/RLS and webhook replay/idempotency tests pass.
- Live provider onboarding, send/receive, failures, revocation and permissions demonstrated.
- Record evidence in `FEATURE_PROGRESS.md` and `DEPLOYMENT_HISTORY.md` and update `NEXT_SESSION.md`.
- Merge reviewed batch to `main`; deploy once; verify the production URL and state. Roll back on failures.

## External dependencies and no-guess policy
Meta Embedded Signup, WhatsApp Cloud API access and business verification cannot be simulated as complete. Configure owner-provided credentials in server-side secret storage only, never in source files or chat. If approval is pending, the module remains **blocked**, not **completed**.
