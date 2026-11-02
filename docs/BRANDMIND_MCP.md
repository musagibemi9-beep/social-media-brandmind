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

Workspace and brand intelligence:
- `brandmind_profile`
- `brandmind_get_brand_context`
- `brandmind_list_accounts`
- `brandmind_list_content`

Planning:
- `brandmind_get_plan`
- `brandmind_add_plan_ideas`
- `brandmind_create_campaign_plan`

Content and publishing:
- `brandmind_upload_media`
- `brandmind_create_draft`
- `brandmind_check_account`
- `brandmind_publish_now`

Brand Intelligence and Plan Studio are now first-class AI surfaces. A connected AI should read approved brand context before creating tailored content, and inspect existing planning before changing it.

Publishing is treated as an external side effect and is intentionally a separate tool. Planning writes save work but do not schedule or publish posts.

## Production authentication

The developer token is only a bridge for controlled testing. OAuth authorization-code + PKCE is implemented as the production connection path. Before broad release, complete consent UX, token revocation, finer-grained scopes/permissions, audit logs, and remove the developer-token fallback.

OpenAI's current MCP guidance expects authenticated MCP servers to publish protected-resource metadata, an OAuth authorization server, and enforce authorization on every request. Keep the MCP tool names and schemas backward-compatible as the integration evolves.

## Design rule

Do not create a separate AI dashboard. BrandMind remains a fast publishing application. ChatGPT is an external control surface that can operate authorized BrandMind capabilities.


## Product direction

BrandMind does not need to host a paid AI model. Users connect a compatible AI assistant they already use. BrandMind supplies the authorized tools, brand knowledge, planning state, publishing destinations, schedules, and analytics.

The long-term action surface should cover the full workflow:

Brand Intelligence → Plan Studio → Content Studio → Calendar → Publishing → Analytics.

Every action must remain tenant-bound and permission-controlled. Destructive or externally visible actions such as publishing require stricter authorization than reading or saving planning work.
