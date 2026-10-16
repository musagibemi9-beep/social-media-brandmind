# Campaign Attribution Foundation — Implementation Contract

Status: proposed on `feat/campaign-attribution-foundation`. This document does not apply a database migration or change production.

## Goal

Connect BrandMind content to campaign outcomes without claiming that a click is a sale. The first release supports campaign organization, tracked destination links, optional discount codes, and verified conversion events supplied by an authorized integration or server-side event.

## Scope for the first increment

- Campaign CRUD scoped to a workspace and brand.
- Trackable links with opaque, unguessable public slugs and an allow-listed destination URL.
- Click event collection with rate limits, bot filtering, minimal metadata, and retention.
- Conversion ingestion with idempotency keys and source attribution.
- Reporting for link clicks and verified conversions; revenue and ROAS only when valid value and cost inputs exist.
- Audit events for changes to campaign configuration and conversion corrections.

Not in scope: pretending to directly read merchant orders without an integration, storing payment-card data, fingerprinting visitors, or silently changing live destinations.

## Proposed relational model

### campaigns
- `id uuid primary key`
- `workspace_id uuid not null`
- `brand_id uuid not null`
- `name text not null`
- `objective text null`
- `status text not null` constrained to draft/active/paused/completed/archived
- `starts_at timestamptz null`, `ends_at timestamptz null`
- `budget_amount numeric(14,2) null`, `budget_currency char(3) null`
- `created_by uuid not null`, timestamps

### campaign_links
- `id uuid primary key`
- `workspace_id uuid not null`, `campaign_id uuid not null`
- `slug text not null unique`
- `destination_url text not null`
- `utm_source text null`, `utm_medium text null`, `utm_campaign text null`, `utm_content text null`
- `discount_code_id uuid null`
- `is_active boolean not null default true`
- `created_by uuid not null`, timestamps

### discount_codes
- `id uuid primary key`
- `workspace_id uuid not null`, `campaign_id uuid not null`
- `code text not null`, `discount_type text null`, `discount_value numeric(14,2) null`
- `starts_at timestamptz null`, `ends_at timestamptz null`
- `redemption_limit integer null`, `status text not null`
- Unique normalized code within the relevant workspace/campaign; no assumption that BrandMind itself enforces redemption at the merchant.

### campaign_click_events
- `id uuid primary key`
- `workspace_id uuid not null`, `campaign_link_id uuid not null`
- `occurred_at timestamptz not null default now()`
- `referrer_host text null`, `user_agent_family text null`, `is_bot boolean not null default false`
- Optional coarse geography only if justified and privacy-reviewed; do not store full IP addresses by default.
- Event writes should be through a rate-limited server endpoint, not direct anonymous table inserts.

### campaign_conversions
- `id uuid primary key`
- `workspace_id uuid not null`, `campaign_id uuid not null`
- `campaign_link_id uuid null`, `discount_code_id uuid null`
- `source text not null` (for example webhook, merchant_import, manual_verified)
- `external_order_reference text null`
- `idempotency_key text not null`
- `occurred_at timestamptz not null`
- `value_amount numeric(14,2) null`, `currency char(3) null`
- `verification_status text not null` constrained to pending/verified/rejected
- Unique idempotency key scoped to workspace/source; never store sensitive checkout credentials.

All workspace/brand relationships require foreign keys that prevent cross-workspace references (prefer composite unique keys and composite foreign keys). Add indexes for workspace, campaign, date, status, and slug lookup.

## Authorization model

- Owner/Admin: create, update, archive campaigns and manage tracking settings.
- Editor: create and update campaign content and links, subject to workspace policy.
- Analyst: read campaign and aggregate reports.
- Viewer: read-only access permitted by workspace policy.
- Anonymous visitors may resolve active slugs and emit a minimal click event only through the public redirect endpoint; they cannot query campaign tables.
- Conversion ingestion requires a verified integration credential or an authenticated, authorized server action. Validate workspace scope from credentials, not from client-supplied workspace IDs.
- Every authenticated query must pass workspace membership checks and database RLS. Never expose service-role keys.

## Redirect and attribution behavior

1. Resolve an active opaque slug.
2. Validate the destination scheme and host against an explicit allow-list; block javascript:, data:, file:, localhost, private-network targets, and redirect loops.
3. Record a minimal click event asynchronously or through a bounded write path.
4. Redirect to the approved destination with configured UTM parameters.
5. Accept conversion events only from authenticated/verified sources; deduplicate by idempotency key.
6. Report attribution model and attribution window explicitly. A code redemption and a click are evidence of different strength and must not be silently conflated.

## Metrics definitions

- Clicks: total recorded redirect requests.
- Filtered clicks: recorded requests classified as likely bots or invalid traffic.
- Qualified clicks: clicks after the documented filtering rules.
- Verified conversions: conversion records with verification_status = verified.
- Conversion rate: verified conversions / qualified clicks, only when denominator is non-zero and attribution window is stated.
- Revenue: sum of verified conversion values for a consistent currency; never sum unlike currencies without an exchange-rate policy.
- ROAS: attributed verified revenue / campaign ad spend. If ad spend is absent, display “Not available,” not zero.

## Security and reliability requirements

- Random high-entropy slugs; rate-limit redirects and ingestion endpoints.
- Prevent open redirects and SSRF.
- Use idempotent conversion ingestion and immutable event timestamps.
- Separate raw events from aggregate reporting; define retention and deletion behavior.
- Avoid personal-data collection by default and document consent/retention obligations for each market.
- Do not allow client-side callers to assert conversion verification.
- Preserve audit history for campaign edits and conversion status changes.
- Add alerts for redirect errors, abnormal traffic, ingestion failures, and duplicate event spikes.

## Test acceptance criteria

- Tenant A cannot read or mutate Tenant B campaigns, links, codes, clicks, or conversions.
- Cross-workspace brand/campaign/link foreign-key combinations are rejected.
- Inactive, unknown, malformed, and expired links never redirect to unapproved destinations.
- Unsafe schemes, localhost, private IP targets, and redirect loops are rejected.
- Duplicate conversion webhooks with the same idempotency key create exactly one conversion.
- An unauthenticated caller cannot submit a verified conversion or access private event records.
- Currency mismatch does not produce misleading revenue or ROAS.
- Reporting handles zero denominators, bot filtering, timezone boundaries, and deleted/expired links.
- Integration tests use separate users/workspaces and a real test database, not only source-text assertions.

## Delivery gates

1. Review current schema and migration ledger; do not assume repository migrations equal production.
2. Implement additive migration on a development database/branch.
3. Add RLS and cross-tenant integration tests before any production rollout.
4. Build server-only redirect and conversion ingestion routes with rate limits.
5. Build campaign UI and analytics only after endpoint contracts pass.
6. Validate with a sandbox merchant/webhook fixture.
7. Apply to production only through a separately reviewed, approved migration and deployment.

## Known dependency

This phase must not be treated as complete until the existing tenant-security PR is reviewed and the live database migration history is reconciled. No SQL in this document has been applied.
