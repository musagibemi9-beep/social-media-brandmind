# BrandMind AI integration API (v1 foundation)

This is the API-first surface for future non-MCP integrations (AI platforms, automation tools, compatible agent adapters). It is not automatically connected to a skills-only plugin. No credentials are bundled with the plugin.

## Endpoints

- `GET /api/integrations/v1/openapi.json` — public OpenAPI 3.1 document
- `GET /api/integrations/v1/profile` — authenticated accessible workspaces and brands only
- `GET /api/integrations/v1/content?brandId=&status=&limit=` — authenticated tenant-scoped content summary
- `GET /api/integrations/v1/calendar?brandId=&start=&end=&limit=` — authenticated tenant-scoped calendar
- `GET /api/integrations/v1/accounts?brandId=` — safe, token-free connected account summaries
- `POST /api/integrations/v1/drafts` — create draft only with `brandmind:drafts` scope

## Authentication

Use BrandMind OAuth 2 authorization code + PKCE and request `brandmind:read` for reading, and `brandmind:drafts` for draft creation. Explicit consent is required before issuing authorization codes. The same per-user access tokens used by existing OAuth clients are accepted by the read-only API, scoped to the BrandMind deployment origin as token audience. Never send a social-platform token as a BrandMind token. Production developer-token shortcuts are not accepted. Send `Authorization: Bearer <user-access-token>`.

All endpoints restrict data to workspace membership and the accessible brands using `loadMcpWorkspaceScope`. They return `no-store` responses. No service-role credentials or provider tokens appear in responses.

## Current scope / limitations

This release exposes authenticated **read and draft-only** REST endpoints. `POST /drafts` saves a draft; it cannot schedule or publish. Scheduling, publication and connected-account changes still require the authorized BrandMind app integration and explicit confirmation.

Before public API availability:
1. Implement OAuth client/app registration UX suitable for third-party developers, token revocation, rate limits, request audit logs and fine-grained scopes.
2. Add authenticated draft creation with explicit ownership validation, then carefully gated scheduling/publishing endpoints.
3. Carry out cross-tenant and OAuth abuse tests, consent screen/security review, abuse controls and real end-to-end production smoke tests.
4. Submit each platform connector/plug-in separately as required by the platform.

The private **BrandMind AI** skills-only plugin guides drafting and planning even when no live integration is available. Live BrandMind operations require the separately connected BrandMind app and explicit user authorization.
