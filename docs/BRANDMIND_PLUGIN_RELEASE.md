# BrandMind AI Plugin 0.2 — security and release gate

The private personal plugin includes `mcp.json` that configures the BrandMind remote connection automatically. Users do not paste server URLs, but the underlying ChatGPT/Codex live connector uses MCP and OAuth. The REST API remains an independent integration surface for other platforms.

## Least privilege
- `brandmind:read`: workspace, content, accounts, calendar and analytics read
- `brandmind:plan`: planning board mutations
- `brandmind:drafts`: create or update drafts and upload media
- `brandmind:schedule`: schedule, move, cancel; this can cause future publication
- `brandmind:publish`: publish now or retry failed publication
- `brandmind:manage`: brand administration, knowledge, social connections, syncs and deletion
- `brandmind:write`: backwards-compatible legacy broad write permission; **do not** request for new integrations

The OAuth authorization URL now displays an explicit permission consent form with origin-bound form submission and CSRF protection, after successful login and PKCE redirect validation.

## Tests before public listing
1. Install plugin version 0.2 or later and verify the host shows BrandMind authorization.
2. Connect with read scope and run profile, content and calendar tools; verify private data is only for the user's workspaces.
3. Try to create a draft and publish with a read-only token; both must report insufficient scopes.
4. Grant drafts only, save an unposted test draft, then confirm scheduling and publishing are still blocked.
5. Grant schedule/publish separately and review exact content/accounts/permissions before test actions; do not publish to real social accounts without an explicit user action.
6. Verify account disconnect/revocation, multi-tenant denial, OAuth callback validation, expired tokens, logging and rate limits before public submission.
7. Review terms, privacy policy, usage limits, plugin description, screenshots, test account credentials managed outside source control, and App Directory eligibility.

The plugin currently remains PRIVATE. Submission to public directory is not automatic. OAuth token revocation, rate limiting and third-party full integration testing require additional work before general release.
