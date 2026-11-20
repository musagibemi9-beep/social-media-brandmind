# Resume BrandMind work here

Updated 2026-11-20. **Do not begin a new social provider until WhatsApp Business is done or explicitly paused by the user.**

## Current task
Complete the **commercial multi-tenant WhatsApp Business module** in `feature/whatsapp-business-multitenant-20261120`. Current work is a gated foundation, **not** a working account connection. Do not merge into `main` and do not deploy the module until all checks pass and the user approves.

## First actions
1. Read `MASTER_DEVELOPMENT_PLAN.md`, `FEATURE_PROGRESS.md`, `ARCHITECTURE.md`, this file and `docs/WHATSAPP_BUSINESS_CONNECTOR_PLAN.md`.
2. Inspect branch tip and diff against main. Ensure development branch has not triggered unintended production deployments.
3. Continue implementing Meta Embedded Signup with signed state and per-brand access, durable tenant-to-phone onboarding, token encryption, revocation, webhook queue consumer, private inbox, consent/opt-out, template sending and CRM.
4. Validate migration **in non-production** first and run integration tests for replay, unknown WABA, mixed tenants, event signatures and RLS. No production SQL apply before review.
5. Maintain the existing visual design. Test focus/readability specifically in Add Channel and WhatsApp screens.
6. Prepare **one consolidated release** with exact Git SHA, build/test evidence and a rollback plan. Update deployment ledger after live verification.

## External requirements
Meta developer app/business authorization, eligible verified account, WhatsApp Business phone, policy review, credentials and customer consent. These must be supplied or approved by the rightful account owner through provider UI; never invent/test credentials. Current production WhatsApp messaging stays off.

## Last known production
GitHub main was `c356ec047d7ea7fcec991853718273a9de5a090f` when this branch was created. Vercel was QUEUED for that commit at the last check. Re-query before describing production as current.


## Latest development checkpoint
Commit this branch's draft WhatsApp inbox schema, normalization tests and read-only inbox. **Nothing is applied or enabled in production**. Next build the verified Embedded Signup state/callback and server-controlled connection lifecycle, then the idempotent inbox processor and consent-aware outbound messaging. Complete integration testing in a non-production environment before applying either migration.

### Current latest batch
New gated Meta Embedded Signup session, SDK button and completion endpoint committed. Before any release, confirm Meta code exchange, SDK event timing/response, database uniqueness/replay, token vault lifecycle and business authorization with a sandbox business. The receiver/outbound switches stay disabled.

### Verification gate found on 2026-11-20
- GitHub Actions did not run on this development branch. Added the branch to the existing checks workflow; inspect actual results before claiming tests pass.
- No Meta WhatsApp-specific app ID or Embedded Signup configuration is installed in Vercel production. The existing Facebook/Instagram Meta keys are not proof of WhatsApp authorization.
- Meta Cloud API signup must be tested against a real eligible Meta business app in a non-production environment. Never share app secrets or access tokens in chat. Keep `WHATSAPP_EMBEDDED_SIGNUP_ENABLED` off until the complete module is verified.
- Token exchange adjusted to POST form data to avoid placing app secrets in URL query logs.

### Next gate: webhook-only test environment
Inspect migration syntax, run database/RLS tests and GitHub Actions, verify successful Meta test number delivery, and audit message retention/privacy before enabling the webhook event receiver or inbox processor. Do not alter the user's production WhatsApp number or webhook verify token. GitHub CI failed with logs inaccessible; do not assert tests passed.

### 2026-11-20 verification checkpoint — do not claim production ready
Latest feature commit: `9616597e249e61b65d3b73619a4ae0fc5e6d329f`.
GitHub Actions `44825004246` failed around three seconds after start; zero job steps were available and fetching its logs failed. This may reflect CI infrastructure or a workflow problem; **cause unknown**. Inspect the GitHub Actions run page/check annotations, fix the cause, and run tests before release. No active separate BrandMind test Supabase project was available; do NOT apply draft migrations to the live `fidploilfrrrqidqrlod` database. Production branch and Meta settings are unchanged.
Next: obtain a usable CI run; validate migrations on an isolated test database; complete inbound processor privacy/RLS and provider webhook tests; resolve Embedded Signup and user-authorized tenant ownership; release only with verified evidence.
