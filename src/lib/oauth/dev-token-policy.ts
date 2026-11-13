/**
 * A single shared guard for legacy developer-token shortcuts.
 *
 * Never authorize these credentials in a deployed Next.js server, even when
 * the operator accidentally carries test environment variables into Vercel.
 * Real remote agent integrations must use the per-user OAuth token flow.
 */
export function allowLocalMcpDevelopmentToken(env: {
  NODE_ENV?: string;
  BRANDMIND_MCP_DEV_TOKEN?: string;
  BRANDMIND_MCP_USER_ID?: string;
}) {
  return env.NODE_ENV === "development" &&
    Boolean(env.BRANDMIND_MCP_DEV_TOKEN) &&
    Boolean(env.BRANDMIND_MCP_USER_ID);
}
