# BrandMind MCP / ChatGPT Integration

BrandMind is designed as an external tool surface for AI assistants, not as a chatbot embedded inside the publishing dashboard.

## Architecture

ChatGPT / another compatible AI client
→ BrandMind MCP endpoint
→ BrandMind core services
→ Supabase / social publishing providers

The web app and AI tools should eventually call the same domain services.

## Current endpoint

- MCP endpoint: `/api/mcp`
- Discovery/health: `GET /api/mcp`
- Protected resource metadata: `/.well-known/oauth-protected-resource`

The current dogfood implementation uses a temporary developer bearer token and a configured BrandMind user ID. This is intentionally not the final multi-tenant authentication model.

Required Vercel variables for dogfooding:

- `BRANDMIND_MCP_DEV_TOKEN`
- `BRANDMIND_MCP_USER_ID`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_APP_URL`

## Exposed tools

- `brandmind_profile`
- `brandmind_list_accounts`
- `brandmind_list_content`
- `brandmind_create_draft`
- `brandmind_publish_now`

Publishing is treated as an external side effect and is intentionally a separate tool.

## Production authentication

The developer token is only a bridge for controlled testing. Before exposing this to other BrandMind users, replace it with OAuth 2.1 authorization-code + PKCE, per-user scopes, token validation, refresh/revocation, and tenant-bound authorization.

OpenAI's current MCP guidance expects authenticated MCP servers to publish protected-resource metadata, an OAuth authorization server, and enforce authorization on every request. Keep the MCP tool names and schemas backward-compatible as the integration evolves.

## Design rule

Do not create a separate AI dashboard. BrandMind remains a fast publishing application. ChatGPT is an external control surface that can operate authorized BrandMind capabilities.
