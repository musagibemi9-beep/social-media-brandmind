# BrandMind AI Publish Now authentication fix (2026-11-16)

## Root cause
The `brandmind_publish_now` MCP tool previously delegated to
`/api/publishing/publish-now` using `x-brandmind-mcp-user-id` and
`x-brandmind-mcp-internal-token`. The publish route accepts those credentials
**only in local development**, correctly rejecting them on Vercel production.
The delegated request had no browser session and no OAuth bearer, so it returned
401 `Authentication required.`.

## Fix
- The MCP server forwards the *existing verified user OAuth bearer token* to the same-origin BrandMind publishing endpoint. It cannot forward credentials to an unknown host, even if an app URL variable is misconfigured.
- The publishing endpoint verifies the signed OAuth access token, its audience, its expiry and its explicit publish permission (or the legacy write permission); then authorizes the user and owner-scoped brand/destination before provider dispatch.
- Missing or insufficient bearer authorization fails **before any reservation or publication**. It never silently falls back to a session or an impersonation header.
- Production does **not** accept the local developer-token shortcut.
- New OAuth consent grants including publish/write require the existing MFA step-up when the account has enrolled MFA.
- The existing `claim_immediate_publishing_targets` function remains responsible for atomic duplicate-submission prevention; using an existing approved `contentId` does not create another post.

## Verification
- Run `vitest` for `src/lib/oauth/publishing-delegation.test.ts` and `src/lib/oauth/permissions.test.ts`.
- Verify production build and public endpoint rejects requests without cookies or OAuth.
- **Do not perform a real Publish Now test without the user's approval for the exact content and destinations.**
- For end-to-end validation, approve and publish a selected saved draft once; never retry blindly after an uncertain provider result.
