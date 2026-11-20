# BrandMind feature progress

Updated: 2026-11-20.
Statuses: **built** = code exists; **tested** = checks verified; **deployed** = production deployment confirmed; **verified** = end-to-end behavior proven. Neither build nor deployment implies provider approval.

| Area | Actual state | Evidence / next gate |
|---|---|---|
| Existing BrandMind social accounts | Existing OAuth and account UI, provider-specific status varies | Re-test per provider after release; never assume a universal connection |
| Video adapters (Facebook, Instagram, Threads, LinkedIn, TikTok, YouTube) | Built or pilot; several disabled behind certification flags | Provider permissions, native receipts and actual publishing tests outstanding |
| YouTube | OAuth and analytics foundation; upload pilot gated | `YOUTUBE_PUBLISHING_ENABLED=false` previously observed in production; supervised private-upload test pending |
| CRM | Lead table and screen built; migration applied previously | Create/update and cross-tenant permissions need comprehensive verification |
| WhatsApp Business catalog | Request option and setup screen built | Not customer-authorized; do not label as connected |
| WhatsApp webhook | Challenge/signature verification built on main | Deliberately returns 503 until durable tenant routing is reviewed |
| WhatsApp business data foundation | Draft migration + inbound parser, tenant mapping and idempotent event staging on `feature/whatsapp-business-multitenant-20261120` | Not applied in production; further development and testing required |
| WhatsApp Embedded Signup | **Not built** | Meta app setup, consent, callback, per-business mapping and encrypted tokens |
| WhatsApp inbox, delivery and templates | **Not built** | Complete before enabling receiver or outbound |
| Analytics | Missing values relabeled N/A in main | Test against real synced metrics; confirmed zero remains 0 |
| Connect Channel visual contrast | Targeted solid-surface correction deployed previously | Visual acceptance pending from signed-in user |

### Current blocker
**WhatsApp Business is NOT ready for public use.** Complete the multi-tenant integration and pass Meta tests before merging this feature branch. Record all further testing evidence here; never silently promote “built” to “verified”.


### 2026-11-20 development batch (not production)
- Created the draft conversation/message/CRM-link migration with separate brand and connection composite foreign keys, limited member read access, server-only writes and provider-message uniqueness.
- Added pure WhatsApp Cloud API inbound message/status normalization and source-level tests.
- Added read-only brand-isolated inbox route and a link from WhatsApp setup. This route requires the **unapplied** inbox tables and is not live; no automatic customer messaging exists yet.
- **Not executed:** no database migration, Meta onboarding, actual send/receive, integration tests, end-to-end build or release deployment. User interface is preserved using existing solid light surfaces.
- **Blocking dependencies:** actual Meta provider authorization, verified token storage, inbox event processor, policy-compliant outbound templates, customer consent and security tests.

### WhatsApp Embedded Signup development checkpoint
- Server-only one-use session model with verified workspace admin authorization, account-security step-up and 10-minute expiry.
- Meta SDK authorization UI with origin-checked business/phone finish response. Backend code exchange verifies the WABA ID and phone ID with Meta before storing an encrypted token.
- A phone ID cannot be silently reassigned to another tenant. No customer messaging is enabled by this flow.
- **Unverified:** Meta credentials/configuration, real customer app permissions, live signup, Graph API compatibility, database migrations, build, integration tests and production deployment. Remain on feature branch.

### 2026-11-20 webhook-only processor checkpoint
- Draft service-role-only PostgreSQL RPC processes one verified, mapped webhook event in a transaction, replays safely and deduplicates provider message IDs.
- Draft disabled-by-default worker API can drain pending queue events using a separate processor secret. It does **not send** replies or messages.
- The receiver and processor switches remain OFF. No migrations have been applied and no live message has been accepted through the new flow.
- GitHub Actions run `44811709461` failed; detailed job logs unavailable through the connector. Treat tests/build as **not passed**, investigate and correct before merge.
- Production Meta webhook verification can remain configured independently of inbound processing.

### 2026-11-20 latest verification checkpoint
- Last feature commit `9616597`: verified tenant routing guard plus isolated cross-business tests. Source is committed; **tests are not proven to pass**.
- GitHub Actions `44825004246` failed within approximately 3 seconds, with no populated job steps and no downloadable logs available from the connected GitHub API. Do **not** conclude that application tests ran, or diagnose a specific cause without a GitHub check annotation/account confirmation.
- Live production `main` stayed at `c356ec0`. No WhatsApp database migrations applied, no outbound messaging sent, no production number changed.
- Verified Meta callback setup is separate from the inbound receiver. The inbound receiver and inbox processor remain disabled: the required Meta app secret, tenant-to-phone mapping, database migration, and successful verification are outstanding.
- Current acceptance blockers: CI runner diagnosis, staging Postgres migration and RLS tests, webhook signature/tenant/replay integration checks, provider business authorization, privacy retention and review. The user requested no more Meta configuration until explicitly necessary.
