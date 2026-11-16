# BrandMind MCP transport compatibility correction

The MCP JSON-RPC endpoint is `POST /api/mcp`. It supports the
`2025-06-18` stateless Streamable HTTP JSON response profile.

- `GET /api/mcp` returns HTTP 405 instead of a health JSON object; health
  is available at `GET /api/mcp/health`.
- `initialize` and `ping` remain stateless.
- `tools/list` and `tools/call` require valid user OAuth and respond
  **HTTP 401** with `WWW-Authenticate: Bearer resource_metadata="..."`
  before any private tool or data access. When an OAuth access token has
  insufficient permission, they respond HTTP 403 with the required scope.
- Development tokens remain restricted to authorized local development.
- Requests with explicit unexpected browser `Origin` headers return 403.

## Verification
Run unit tests in `src/lib/mcp/transport-security.test.ts`, followed by a
Next.js production build. Then check `GET /api/mcp` returns 405,
`GET /api/mcp/health` returns 200 and anonymous `tools/list`
returns 401 with OAuth discovery. With a valid read token, confirm
`tools/list` returns 37 tools. Test only read-only calls before attempting
any explicitly authorized writes.

This does not modify any publishing contents, schedules, access tokens, or
the private plugin package. The OpenAI developer portal must separately
establish its own connection and domain verification.
