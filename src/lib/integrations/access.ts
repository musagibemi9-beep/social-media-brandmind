import "server-only";
import { verifyAccessToken } from "@/lib/oauth/server";
import { loadMcpWorkspaceScope, type McpWorkspace } from "@/lib/mcp/ai-actions";
import { NextResponse } from "next/server";

export class IntegrationAuthError extends Error {
  constructor(public readonly status: 401 | 403, message: string) { super(message); }
}

export function parseBearerAuthorization(value: string | null): string | null {
  if (!value) return null;
  const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(value);
  return match?.[1] ?? null;
}

export function safeLimit(value: string | null, defaultLimit = 20, maxLimit = 50): number {
  if (value === null) return defaultLimit;
  if (!/^[0-9]{1,4}$/.test(value)) return defaultLimit;
  const parsed = Number(value);
  return Math.min(maxLimit, Math.max(1, parsed));
}

export function isAllowedBrand(workspaces: McpWorkspace[], brandId: string) {
  return workspaces.some(workspace => workspace.brands.some(brand => brand.id === brandId));
}

export const integrationResponseHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "Vary": "Authorization",
  "X-Content-Type-Options": "nosniff",
};

export async function requireIntegrationScope(request: Request, requiredScope: "brandmind:read" | "brandmind:drafts") {
  const bearer = parseBearerAuthorization(request.headers.get("authorization"));
  if (!bearer) throw new IntegrationAuthError(401, "Bearer access token is required.");
  // Verify the existing BrandMind per-user OAuth token; never authorize a development token here.
  const verified = verifyAccessToken(bearer, new URL(request.url).origin);
  if (!verified) throw new IntegrationAuthError(401, "Access token is invalid or expired.");
  if (!verified.scopes.has(requiredScope) &&
      !(requiredScope !== "brandmind:read" && verified.scopes.has("brandmind:write"))) {
    throw new IntegrationAuthError(403, requiredScope + " OAuth permission is required.");
  }
  const workspaces = await loadMcpWorkspaceScope(verified.userId);
  return { userId: verified.userId, workspaces };
}

export function requireIntegrationRead(request: Request) {
  return requireIntegrationScope(request, "brandmind:read");
}

export function integrationFailure(error: unknown) {
  const status = error instanceof IntegrationAuthError ? error.status : 500;
  const message = status === 500 ? "Unable to process BrandMind integration request." : (error as Error).message;
  return NextResponse.json({ error: message }, {
    status,
    headers: {
      ...integrationResponseHeaders,
      ...(status === 401 ? { "WWW-Authenticate": 'Bearer realm="brandmind", error="invalid_token"' } : {}),
    },
  });
}
