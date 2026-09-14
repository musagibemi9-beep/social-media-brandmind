# BrandMind Social Platform Architecture

## Goal
Create an extensible social-platform layer for BrandMind so supported networks are represented by platform capabilities rather than hard-coded UI lists. Existing Facebook, Instagram, LinkedIn, and Bluesky account work remains compatible.

## Relationship to the Original BrandMind Structure
The platform layer sits between Social Accounts and later Publishing/Analytics capabilities. It does not replace Brand Brain, Content Studio, Calendar, or Dashboard. Brand Brain remains the source of approved brand context; Content Studio remains responsible for creating content; this layer defines where content/accounts can be connected and what each provider can support.

## Design
### Platform Registry
Create a server-safe platform registry containing a stable platform key, display name, connection status, OAuth support, publishing support, analytics support, media capabilities, and future capability flags.

Initial registry entries may include Facebook, Instagram, LinkedIn, Bluesky, TikTok, X, YouTube, Pinterest, Threads, Reddit, Google Business Profile, Telegram, and WhatsApp Channels. Registry presence does not imply an implemented provider integration.

### Provider Capability Contract
Define a provider-neutral contract for:
- account connection
- account discovery
- token handling/refresh
- disconnect/revoke
- publishing capability
- media/content constraints
- analytics capability

Providers implement only capabilities actually supported by their integration. Unsupported operations must be represented explicitly rather than silently failing.

### Existing Social Accounts
Keep `social_accounts` as the persisted connected-account model. Platform identity is normalized through the registry/provider key. Do not duplicate account tables per network.

### UI
Replace hard-coded platform assumptions in the social-account experience with registry-driven platform cards. Clearly distinguish:
- Available to connect
- Connected
- Integration coming soon
- Unsupported capability

Existing working Facebook/Instagram/LinkedIn flows must not be broken. Bluesky remains visibly unavailable until its provider is implemented.

### Security
OAuth secrets and access/refresh tokens remain server-side. The platform registry contains no secrets. Provider implementations validate authenticated brand/workspace access through existing boundaries.

## Non-Goals
- Implementing every listed social network now.
- Publishing posts in this layer.
- Building analytics in this layer.
- Replacing the existing Social Accounts persistence model.
- Automatically enabling providers merely because they appear in the registry.

## Success Criteria
1. Social platform choices come from a central registry.
2. Adding a new platform does not require redesigning the social-account data model.
3. Provider capabilities are explicit and testable.
4. Existing OAuth account flows continue to work.
5. Unsupported platforms/capabilities are presented honestly.
6. The architecture is ready for the later Publishing and Analytics layers.
