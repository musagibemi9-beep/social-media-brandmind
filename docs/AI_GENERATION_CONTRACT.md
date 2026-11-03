# AI content generation acceptance — phase P2

Status: **contract + safety checks implemented; authenticated production generation still needs a real test**.

Source: `src/app/api/ai/decision/route.ts`.

## Supported operations

- `ideas`: concept list with optional creative directions.
- `draft`: one editable caption/title with supporting rationale.
- `rewrite`: editable rewritten caption based on existing draft/request.
- `campaign`: distinct content ideas and optional creative directions.

This endpoint **never saves content, changes brand knowledge, schedules a post or publishes**.

## Hardened response contract

- Reject missing/invalid task values and non-object request bodies.
- Bound user-supplied and generated fields; sanitize non-string output and list elements.
- Require meaningful ideas for ideation/campaign tasks or an editable caption for draft/rewrite tasks.
- Return safe, stable error codes for provider authorization, missing model permission, quota, malformed output and timeouts.
- Do not include full provider error descriptions (which may contain private data) in responses or logs.
- Continue to use only approved Brand Brain knowledge through the existing scoped brand-context service.
- Manual content creation remains usable when AI is unconfigured or unavailable.

## Completion gate — outstanding

A signed-in authorized test user must verify one *real provider-backed production response* per supported task, plus rejection of another tenant's brand and the configured provider's quota/missing-key cases. Do not use production user credentials or publish content for these tests. Record provider request status without logging content or tokens. Add per-workspace usage quotas before general SaaS release.

See issue #78 and `docs/BRANDMIND_PRODUCT_PLAN.md`.
