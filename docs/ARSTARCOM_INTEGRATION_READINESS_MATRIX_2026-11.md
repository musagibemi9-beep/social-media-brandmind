# ARSTARCOM Integration Readiness Matrix (November 2026)

Authoritative readiness audit generated from live Supabase (`public.arstar_provider_capabilities`), Vercel production env checks (`prj_4WyhrsyxIGx3XhPVKcR03RRNmqDt`, verified env keys present without exposing secrets), and code-path inspection (`src/lib/integrations/integration-readiness-catalog.ts` + `src/lib/integrations/integration-readiness.ts`).

## Readiness Summary (17 Tracked Integrations)

| Classification | Count | Meaning |
| --- | ---: | --- |
| **Verified operational** | 1 | Code + server configuration active without external app review / paid API tier gates |
| **Operational with prerequisites** | 4 | OAuth & publishing/analytics live; requires customer-authorized page/account scopes |
| **Pilot / workspace-gated** | 7 | Server routes implemented; scoped to allowlisted workspaces or explicit pilot flags |
| **Blocked by provider prerequisite** | 5 | Blocked externally by Meta/TikTok/Google/Pinterest review, missing provider creds, or paid X API tier |

## Full Integration Matrix

| Key | Name | Category | Classification | Server Env Ready | DB Capability (`arstar_provider_capabilities`) | Blocker / Next Action |
| --- | --- | --- | --- | --- | --- | --- |
| `mcp` | External AI / MCP (OAuth 2.1) | External AI | Verified operational | Yes (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) | N/A | Workspace-scoped; `autoPublish=false` hard-enforced |
| `facebook` | Facebook Pages | Social publishing | Operational with prerequisites | Yes (`META_CLIENT_ID/SECRET`, `META_BUSINESS_LOGIN_CONFIG_ID`) | `live` (`publishing=true, analytics=true`) | Requires Page admin role during Meta Business Login |
| `instagram` | Instagram | Social publishing | Operational with prerequisites | Yes (`META_*` / `META_INSTAGRAM_CLIENT_*`) | `live` (`publishing=true, analytics=true`) | Requires Business/Creator IG account (linked to FB Page or direct IG login) |
| `linkedin` | LinkedIn | Social publishing | Operational with prerequisites | Yes (`LINKEDIN_CLIENT_*`) | `live` (`publishing=true, analytics=true`) | Organization page posting requires LinkedIn Community Management approval (`LINKEDIN_PAGE_CONNECTIONS_ENABLED`) |
| `bluesky` | Bluesky | Social publishing | Operational with prerequisites | Yes (`BLUESKY_OAUTH_PRIVATE_KEY`) | `live` (`publishing=true, analytics=true`) | User authorizes ATProto OAuth handle |
| `youtube` | YouTube | Social publishing | Pilot / workspace-gated | Yes (`YOUTUBE_CLIENT_*`, `YOUTUBE_PUBLISHING_ENABLED="false"`) | `pilot` (`publishing=false, analytics=true`) | Channel analytics available; Google OAuth verification & private upload certification needed before `YOUTUBE_PUBLISHING_ENABLED="true"` |
| `whatsapp_business` | WhatsApp Business | Messaging / CRM | Pilot / workspace-gated | Partial (`WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `META_WHATSAPP_APP_SECRET`, `META_WHATSAPP_APP_ID`; `META_WHATSAPP_SIGNUP_CONFIG_ID` held off) | N/A | Complete Meta Business verification & configure `META_WHATSAPP_SIGNUP_CONFIG_ID` before enabling embedded signup |
| `canva` | Canva | Cloud & creative | Pilot / workspace-gated | Yes (`ARSTAR_CANVA_CLIENT_*`) | N/A | Pilot-allowlisted (`ARSTAR_CANVA_PILOT` / `ARSTAR_CANVA_PILOT_WORKSPACE_ID`) |
| `adobe` | Adobe Express | Cloud & creative | Pilot / workspace-gated | Yes (`ARSTAR_ADOBE_EXPRESS_CLIENT_ID`) | N/A | Development preview (`ARSTAR_ADOBE_EXPRESS_PILOT`) — commercial approval required before GA |
| `drive` | Google Drive | Cloud & creative | Pilot / workspace-gated | Yes (`ARSTAR_DRIVE_PICKER_*`) | N/A | Pilot-allowlisted (`ARSTAR_DRIVE_PICKER_PILOT`); CASA security review required before general persistent Drive OAuth |
| `onedrive` | OneDrive | Cloud & creative | Pilot / workspace-gated | Partial (depends on `ARSTAR_ONEDRIVE_CLIENT_*`) | N/A | Pilot-allowlisted (`ARSTAR_ONEDRIVE_PILOT`) & Microsoft Entra verification |
| `dropbox` | Dropbox | Cloud & creative | Pilot / workspace-gated | Yes (`ARSTAR_DROPBOX_PICKER_*`) | N/A | Pilot-allowlisted (`ARSTAR_DROPBOX_PICKER_PILOT`) |
| `x` | X (Twitter) | Social publishing | Blocked by provider prerequisite | Yes (`X_CLIENT_ID/SECRET`) | `requires_payment` | X API returned 402; paid API tier required to restore publishing & analytics |
| `threads` | Threads | Social publishing | Blocked by provider prerequisite | Yes (`THREADS_APP_ID/SECRET`) | `requires_review` | Meta Threads API app review & publishing permissions pending |
| `tiktok` | TikTok | Social publishing | Blocked by provider prerequisite | Yes (`TIKTOK_CLIENT_KEY/SECRET`) | `requires_review` | TikTok Login Kit & Content Posting API audit pending |
| `pinterest` | Pinterest | Social publishing | Blocked by provider prerequisite | No (`PINTEREST_APP_ID/SECRET` missing; `PINTEREST_PUBLISHING_ENABLED` off) | `disabled` | Register Pinterest app credentials & obtain Pinterest Standard Access approval |
| `google_business` | Google Business Profile | Social publishing | Blocked by provider prerequisite | No (`GOOGLE_BUSINESS_CLIENT_ID/SECRET` missing) | `requires_review` | Obtain Google Business Profile API approval and configure OAuth credentials |

## Planned / Reference-Only UI Placeholders (Not Implemented)

- **SharePoint**, **Box**, **iCloud** (manual file transfer only), **Gmail** (CRM email draft composer only), and **Google Calendar** (internal publishing calendar only) are intentionally labeled as unavailable/planned in `/dashboard/integrations` and `/integrations` with zero broken OAuth stubs.

## Verification

- Authoritative runtime catalog & probe: `src/lib/integrations/integration-readiness-catalog.ts` & `src/lib/integrations/integration-readiness.ts`
- Unit & parity test suite: `src/lib/integrations/integration-readiness.test.ts`
- Dashboard & Social Accounts UI truthfulness enforced across `/dashboard/integrations`, `/integrations`, `/dashboard/social-accounts`, and `/dashboard/brands/[brandId]/social-accounts`.
