# BrandMind Social Platform Challenges

## Current status

### Meta (Facebook + Instagram)
- Working through Meta Business connection.
- Standalone Instagram account remains separate/not supported by the current Meta connection flow.
- Do not break the working Meta integration while addressing standalone Instagram later.

### Pinterest
- OAuth account connection, token refresh and per-brand board selection are implemented.
- Image Pin adapter supports one JPEG/PNG from the public BrandMind Media Library.
- PINTEREST_PUBLISHING_ENABLED defaults to disabled; API credentials, Pinterest permissions and a controlled first-post acceptance test are needed.
- Board selection is explicit and verified with Pinterest before it is stored.
- Do not claim live Pinterest publication or general approval until a provider response has been observed.

### X
- OAuth connection implemented.
- Text publishing path implemented.
- Image publishing currently blocked by an X API 402/entitlement issue.
- Need to verify X API plan/credits and current media API entitlement before further code changes.

### LinkedIn
- Personal/profile publishing works.
- LinkedIn Pages publishing is blocked by Community Management API access requirements/business email verification.
- Revisit when eligible business verification/contact requirements are available.

### Bluesky
- MVP connection added using a Bluesky app password.
- Session refresh added.
- Text and image publishing added.
- Future work: migrate to full AT Protocol OAuth for a cleaner user authorization flow, support richer embeds/alt text, and test multi-PDS accounts.

## Business / revenue
BrandMind can be monetized as a SaaS, but platform integrations do not themselves guarantee revenue. Revenue depends on customers, pricing, retention, and useful workflows. Possible models:
- Free tier with limits.
- Paid individual/pro plans.
- Team/agency plans with multiple brands and accounts.
- Usage-based limits for AI generation, scheduling, or media processing.
- White-label/agency plans later.

Platform API costs and commercial terms must be checked per provider before setting pricing.
