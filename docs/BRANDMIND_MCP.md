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

Workspace and access:
- `brandmind_profile`
- `brandmind_list_workspace_members`

Brand Intelligence and Brand Manager:
- `brandmind_get_brand_context`
- `brandmind_update_brand_profile`
- `brandmind_update_brand_identity`
- `brandmind_list_brand_knowledge`
- `brandmind_add_brand_knowledge`
- `brandmind_review_brand_knowledge`
- `brandmind_list_brand_assets`

Plan Studio:
- `brandmind_get_plan`
- `brandmind_add_plan_ideas`
- `brandmind_create_campaign_plan`

Content Studio and library:
- `brandmind_list_content`
- `brandmind_get_content`
- `brandmind_create_draft`
- `brandmind_update_content`
- `brandmind_delete_content`
- `brandmind_upload_media`

Calendar and scheduling:
- `brandmind_get_calendar`
- `brandmind_schedule_post`
- `brandmind_reschedule_post`
- `brandmind_cancel_schedule`

Publishing and monitoring:
- `brandmind_publish_now`
- `brandmind_get_publishing_status`
- `brandmind_retry_publish`
- `brandmind_dismiss_failed_publish`
- `brandmind_get_attention_items`

Social accounts:
- `brandmind_list_accounts`
- `brandmind_check_account`
- `brandmind_get_account_connection_link`
- `brandmind_list_connection_candidates`
- `brandmind_connect_candidates`
- `brandmind_disconnect_account`

Analytics:
- `brandmind_get_analytics_health`
- `brandmind_sync_social_performance`
- `brandmind_get_system_health`
- `brandmind_get_analytics`

### Capability boundaries

The MCP server currently exposes 37 authenticated BrandMind tools across workspace access, Brand Intelligence, Plan Studio, Content Studio, Calendar, publishing, social accounts, monitoring, and analytics. It exposes every current BrandMind backend capability that can be safely represented as an authenticated tool. It does not fabricate capabilities that the product backend does not yet have.

Current gaps that still require product implementation:
- Provider performance ingestion is implemented for published posts on Facebook, Instagram, X, Bluesky, TikTok, and LinkedIn. TikTok analytics requires the `video.list` scope. LinkedIn member post analytics requires the restricted `r_member_postAnalytics` permission and remains unavailable until the LinkedIn app is approved and the account reconnects with that scope. Account-level follower growth and some provider-specific watch-time/click metrics remain incomplete.
- Team invitation lifecycle and role administration UX.
- Billing/subscription management.
- Brand asset upload/registration beyond the existing media uploader.
- Recurring AI-agent jobs inside BrandMind itself. Recurring AI work is currently expected to be initiated by a connected AI client that supports scheduled/automated tasks.

AI-added brand research is saved as `pending` knowledge. It does not become trusted Brand Intelligence until explicitly approved.

Publishing, deletion, scheduling, canceling, retrying, knowledge approval, and account disconnection are consequential actions and are marked accordingly in MCP annotations.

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


### Analytics health

BrandMind persists provider analytics health on each connected social account. Health is derived from actual sync results rather than hard-coded assumptions about provider permissions.

Possible states:
- `ready`: at least one supported post synced successfully.
- `permission_required`: the provider returned an authorization, scope, access, app-review, or feature restriction.
- `error`: the provider request failed for another reason.
- `unsupported`: BrandMind does not yet implement provider performance syncing for that platform.
- `unchecked`: no analytics sync has tested the connection yet.

Use `brandmind_get_analytics_health` when performance data is missing before assuming the account has no engagement.


## Operational monitoring

BrandMind stores structured production incidents in a service-role-only `operational_events` table. Publishing, analytics, and learning worker failures are deduplicated and retained beyond ephemeral runtime logs. Successful recovery resolves the corresponding incident automatically.

`brandmind_get_system_health` returns only incidents and account/publishing/learning health inside the authenticated user's BrandMind workspace. The internal incident table is not readable by anon or authenticated Supabase clients.

The public `/api/health` endpoint exposes only non-sensitive service status, component health booleans/errors, environment, response time, and deployed Git commit. It does not expose user content, social tokens, secrets, or account records.

A GitHub production smoke workflow waits for the canonical BrandMind production domain to serve the exact `main` commit, requires `/api/health` to report healthy, and verifies the canonical application route.


### Failed-publish recovery

Retries and reschedules require the destination social account to still be connected. BrandMind will not requeue a failed post to an expired, disconnected, or error-state account.

`brandmind_dismiss_failed_publish` safely cancels a stale failed destination without publishing or deleting the content item. A dismissed destination remains available to be scheduled again explicitly later.
