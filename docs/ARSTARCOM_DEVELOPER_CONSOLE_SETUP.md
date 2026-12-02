# ARSTARCOM Developer Console Setup Instructions

This document describes the external developer-console configuration required for each social provider OAuth integration in ARSTARCOM. These changes are made in each provider's developer portal (Meta, X, LinkedIn, TikTok, Bluesky, Google, Pinterest) and are NOT made in ARSTARCOM code.

## Production Domain

All OAuth redirect URIs must use the production domain:

```
https://arstarcom.vercel.app/
```

## Provider Configuration Summary

| Provider | OAuth Route | Callback URL | Secret Required | Client ID Required | App Review Required |
|----------|-------------|--------------|-----------------|-------------------|---------------------|
| Facebook | `/api/social/oauth/facebook/callback` | Yes | App Secret | App ID | Yes (Business verification) |
| Instagram | `/api/social/oauth/instagram/callback` | Yes | App Secret | App ID | Yes (via Meta) |
| LinkedIn | `/api/social/oauth/linkedin/callback` | Yes | Client Secret | Client ID | No (for personal profile) |
| LinkedIn Pages | `/api/social/oauth/linkedin/callback` (mode=pages) | Yes | Client Secret | Client ID | Yes |
| X | `/api/social/oauth/x/callback` | Yes | Client Secret | Client ID | Yes (for write access) |
| Threads | `/api/social/oauth/threads/callback` | Yes | App Secret | App ID | Yes |
| TikTok | `/api/social/oauth/tiktok/callback` | Yes | Client Secret | Client Key | Yes (Direct Post) |
| Bluesky | `/api/social/oauth/bluesky/callback` | Yes | No (ATProto) | No (DID-based) | No |
| YouTube | `/api/social/oauth/youtube/callback` | Yes | OAuth 2.0 Client Secret | OAuth 2.0 Client ID | Yes (for publishing) |
| Pinterest | `/api/social/oauth/pinterest/callback` | Yes | App Secret | App ID | Yes |
| Google Business | `/api/social/oauth/google_business/callback` | Yes | OAuth 2.0 Client Secret | OAuth 2.0 Client ID | Yes |

---

## 1. Meta (Facebook & Instagram)

### Developer Console
- Portal: https://developers.facebook.com/
- Create a **Facebook Login** app
- Add **Instagram Basic Display** or **Instagram Graph API** product
- Add **Facebook Login** product

### OAuth Settings
- **Client ID**: App ID from dashboard
- **Client Secret**: App Secret from dashboard
- **Config ID**: Facebook Login config ID (for token exchange)
- **Redirect URI**: `https://arstarcom.vercel.app/api/social/oauth/facebook/callback`
- **Redirect URI**: `https://arstarcom.vercel.app/api/social/oauth/instagram/callback`

### Scopes
- Facebook: `public_profile`, `email`, `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`
- Instagram: `instagram_business_basic`, `instagram_business_content_publish`

### Notes
- Instagram direct login mode uses a separate flow (`mode=direct`)
- Meta app review is required for `pages_manage_posts` and `instagram_business_content_publish`
- Do not mark accounts connected until actual API permissions are verified

---

## 2. X (Twitter)

### Developer Console
- Portal: https://developer.x.com/
- Create a **Developer App**
- Enable **OAuth 2.0** (not OAuth 1.0a)
- Set **App permissions** to Read and Write

### OAuth Settings
- **Client ID**: From Keys and Tokens tab
- **Client Secret**: From Keys and Tokens tab
- **Redirect URI**: `https://arstarcom.vercel.app/api/social/oauth/x/callback`
- **PKCE**: Enabled (S256 code challenge method)

### Scopes
- `tweet.read`, `tweet.write`, `users.read`, `offline.access`, `media.write`

### Notes
- X API v2 requires a paid tier for write access (`requires_payment` status until funded)
- PKCE is mandatory for public clients
- Do not claim X publishing works until the paid tier is active

---

## 3. LinkedIn

### Developer Console
- Portal: https://www.linkedin.com/developers/
- Create a **LinkedIn App**
- Enable **Sign in with LinkedIn** using OAuth 2.0

### OAuth Settings
- **Client ID**: From app credentials
- **Client Secret**: From app credentials
- **Redirect URI**: `https://arstarcom.vercel.app/api/social/oauth/linkedin/callback`

### Scopes
- `openid`, `profile`, `email`, `w_member_social`
- Optional: `r_member_postAnalytics` (if `LINKEDIN_ENABLE_POST_ANALYTICS=true`)

### LinkedIn Pages (Separate Mode)
- Requires `LINKEDIN_PAGE_CONNECTIONS_ENABLED=true`
- Additional page management scopes required
- App review may be required for Page access

---

## 4. Threads

### Developer Console
- Portal: https://developers.facebook.com/ (Meta)
- Create or use existing Meta app
- Add **Threads API** product

### OAuth Settings
- **Client ID**: Meta App ID
- **Client Secret**: Meta App Secret
- **Redirect URI**: `https://arstarcom.vercel.app/api/social/oauth/threads/callback`

### Scopes
- `threads_basic`, `threads_content_publish`

### Notes
- Meta app review required for Threads publishing
- Status shows `requires_review` until approved
- Do not claim Threads publishing works until actual API operations verified

---

## 5. TikTok

### Developer Console
- Portal: https://developers.tiktok.com/
- Create an app with **Login Kit**
- Request **Direct Post** access separately (requires app review)

### OAuth Settings
- **Client Key**: From app dashboard
- **Client Secret**: From app dashboard
- **Redirect URI**: `https://arstarcom.vercel.app/api/social/oauth/tiktok/callback`
- **Scopes**: `user.info.basic`, `video.publish`, `video.list`

### Notes
- Login Kit succeeds before Direct Post is approved — preserve connection even when `video.publish` is not granted
- `publishingPermissionVerified` is `false` until Direct Post access verified
- TikTok app review required for `video.publish` scope

---

## 6. Bluesky

### Developer Console
- Portal: https://bsky.app/settings/developer-tools
- Create an **OAuth Client**
- No client secret required (ATProto uses DID-based authentication)

### OAuth Settings
- **No Client ID/Secret**: ATProto uses DID identifier
- **Redirect URI**: `https://arstarcom.vercel.app/api/social/oauth/bluesky/callback`
- **Scopes**: `atproto` (generic OAuth scope)

### Notes
- Uses `handle` (e.g., `user.bsky.social`) as user identifier
- Access token is empty string (Bluesky uses JWT session via DID)
- No app review required

---

## 7. YouTube

### Developer Console
- Portal: https://console.cloud.google.com/
- Create a Google Cloud project
- Enable **YouTube Data API v3**
- Configure **OAuth consent screen**
- Create **OAuth 2.0 Client ID** (Web application)

### OAuth Settings
- **Client ID**: From OAuth 2.0 Client IDs
- **Client Secret**: From OAuth 2.0 Client IDs
- **Redirect URI**: `https://arstarcom.vercel.app/api/social/oauth/youtube/callback`
- **Scopes**: `https://www.googleapis.com/auth/youtube.readonly`, `https://www.googleapis.com/auth/youtube.upload`

### Notes
- YouTube publishing is in private pilot only (`pilot` status)
- Google app verification may be required for production use
- Offline access required for refresh tokens

---

## 8. Pinterest

### Developer Console
- Portal: https://developers.pinterest.com/
- Create a **Pinterest API app**
- Request **Read access** to user account and boards

### OAuth Settings
- **App ID**: From app dashboard
- **App Secret**: From app dashboard
- **Redirect URI**: `https://arstarcom.vercel.app/api/social/oauth/pinterest/callback`
- **Scopes**: `user_accounts:read`, `pins:read`, `pins:write`, `boards:read`

### Notes
- Pinterest schema only (`disabled` status) until app review completes
- Token exchange uses HTTP Basic auth with client credentials

---

## 9. Google Business Profile

### Developer Console
- Portal: https://console.cloud.google.com/
- Enable **Google Business Profile API**
- Configure **OAuth consent screen**
- Create **OAuth 2.0 Client ID**

### OAuth Settings
- **Client ID**: From OAuth 2.0 Client IDs
- **Client Secret**: From OAuth 2.0 Client IDs
- **Redirect URI**: `https://arstarcom.vercel.app/api/social/oauth/google_business/callback`
- **Scope**: `https://www.googleapis.com/auth/business.manage`

### Notes
- Requires offline access for refresh tokens
- Location selection happens after OAuth (candidate-based flow)
- Google API approval required for production use

---

## Environment Variables

Set these in your deployment environment (Vercel):

```
# Meta
FACEBOOK_APP_ID=<app_id>
FACEBOOK_APP_SECRET=<app_secret>
META_CONFIG_ID=<config_id>

# X
X_CLIENT_ID=<client_id>
X_CLIENT_SECRET=<client_secret>

# LinkedIn
LINKEDIN_CLIENT_ID=<client_id>
LINKEDIN_CLIENT_SECRET=<client_secret>
LINKEDIN_PAGE_CONNECTIONS_ENABLED=false
LINKEDIN_ENABLE_POST_ANALYTICS=false

# TikTok
TIKTOK_CLIENT_KEY=<client_key>
TIKTOK_CLIENT_SECRET=<client_secret>

# Google (YouTube + Business)
GOOGLE_OAUTH_CLIENT_ID=<client_id>
GOOGLE_OAUTH_CLIENT_SECRET=<client_secret>

# Pinterest
PINTEREST_APP_ID=<app_id>
PINTEREST_APP_SECRET=<app_secret>
```

## Verification Checklist

Before marking a provider as connected:

- [ ] OAuth callback completes without error
- [ ] Access token is stored (encrypted) in `social_accounts`
- [ ] Refresh token is present (for providers supporting offline access)
- [ ] Token expiry is recorded
- [ ] Provider profile is fetched and matched to `provider_account_id`
- [ ] Required scopes are granted (check `granted_scopes` / metadata)
- [ ] Publishing capability is verified via actual API call (not just OAuth success)
- [ ] Connection health check passes (token not expired, not revoked)

## Blockers

Provider approvals and credentials are documented blockers while independent work continues:
- Meta app review (Facebook Pages, Instagram publishing, Threads)
- X API paid tier for write access
- TikTok Direct Post app review
- YouTube publishing private pilot
- Pinterest app review
- Google Business Profile API approval
