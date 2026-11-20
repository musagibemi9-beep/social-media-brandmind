# BrandMind architecture — tenant-safe integration contract

## System boundary
Stack: Next.js 16 + Supabase/Postgres + Vercel + provider APIs. Workspace > brand > social connections, CRM contacts, conversations, incoming events, and messages. Internal service-role clients are server-only. Browser identity comes from verified Supabase auth claims, never user-submitted workspace IDs alone.

## WhatsApp Business tenant model
- Every customer authorizes a **separate business account** through Meta Embedded Signup, with an explicit brand selection and confirmed WABA and phone-number identifiers.
- `brandmind_whatsapp_connections` binds provider phone-number ID uniquely to a BrandMind brand. The mapping is server-created only, immutable for tenants, revocable and auditable.
- `brandmind_whatsapp_inbound_events` is a restricted, idempotent inbox staging queue; **no anonymous or authenticated direct writes**. Raw payload access is service-role only. Enforce retention/purge and access auditing before activation.
- Events route by phone ID **and** WABA ID. A mismatched or unknown mapping is not acknowledged as a successful delivery. Process each batch safely; database uniqueness protects retries.
- The webhook verifies Meta HMAC SHA-256 over the raw request and validates content size before any parsing. Never use client-supplied brand IDs, WhatsApp display names or phone numbers to select a tenant.
- Later: `whatsapp_conversations` and `whatsapp_messages` with RLS by workspace membership and immutable brand/connection IDs; opt-in, opt-out, template windows, delivery statuses and assignment.
- Outbound sending must be server-only, requested by a member authorized for the brand, linked to its explicitly authorized phone ID, rate limited and deduplicated. Consent and template eligibility are mandatory.
- Encrypt tokens and handle refresh/revocation/secret rotation with a documented vault/keys policy. Neither WABA ID nor test phone possession alone proves business authorization.
- Test isolation between two workspaces, two brands in one workspace, same webhook retries and mixed provider batches.

## API boundaries
- `/api/social/whatsapp/setup`: authenticated brand-scoped readiness only.
- `/api/social/whatsapp/webhook`: Meta challenge verification; signed inbound events; receiver **disabled until durable storage and tenant mapping are proven**.
- Future Embedded Signup callback: validate signed one-use state, brand admin authority and Meta account ownership; never accept plain user-provided connection IDs.
- Future CRM inbox API: access only through row-level policies, no service-role reads exposed without explicit tenant checks.

## Release and design
Use `feature/whatsapp-business-multitenant-20261120` for work; no direct production branch edits during module development. Preserve existing dashboard design. Run tests/schema checks and record build evidence before one release deployment. No public release while business onboarding, privacy policy or Meta approvals are pending.
