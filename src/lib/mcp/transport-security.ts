/**
 * Pure helpers for Streamable HTTP MCP transport and OAuth discovery.
 * No provider credentials or personally identifiable data are exposed.
 */
export function isAllowedMcpOrigin(
  header: string | null, serverOrigin: string, allowLocalDevelopment = false,
): boolean {
  // OAuth clients and public-plugin scanners normally operate server-to-server.
  if (!header) return true;
  try {
    const origin = new URL(header);
    if (origin.origin !== header || !["http:", "https:"].includes(origin.protocol)) return false;
    if (origin.origin === serverOrigin) return true;
    // Only known OpenAI client origins can invoke this endpoint directly in a browser.
    if (["https://chatgpt.com", "https://platform.openai.com", "https://chat.openai.com"].includes(origin.origin)) return true;
    if (allowLocalDevelopment && ["localhost", "127.0.0.1"].includes(origin.hostname)) return true;
    return false;
  } catch {
    return false;
  }
}

export function mcpAuthChallengeHeader(
  requestUrl: string, error: "invalid_token" | "insufficient_scope" | null = null,
  scope?: string,
): string {
  const resource = new URL("/.well-known/oauth-protected-resource", requestUrl);
  const entries = [`resource_metadata="${resource.toString()}"`];
  if (error) entries.push(`error="${error}"`);
  if (scope) entries.push(`scope="${scope.replace(/[^a-zA-Z0-9:_ -]/g, "")}"`);
  return `Bearer ${entries.join(", ")}`;
}
