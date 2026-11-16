import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  return NextResponse.json({
    openapi: "3.1.0",
    info: { title: "BrandMind Integration API", version: "1.0.0", description: "Read-only authenticated integration endpoints for approved BrandMind clients. This is not an automated social publishing authorization." },
    servers: [{ url: origin }],
    components: {
      securitySchemes: {
        brandmindOAuth: {
          type: "oauth2",
          flows: { authorizationCode: {
            authorizationUrl: origin + "/oauth/authorize",
            tokenUrl: origin + "/oauth/token",
            scopes: { "brandmind:read": "Read accessible BrandMind workspaces, content and calendar." },
          } },
        },
      },
    },
    security: [{ brandmindOAuth: ["brandmind:read"] }],
    paths: {
      "/api/integrations/v1/profile": { get: { operationId: "getBrandMindProfile", summary: "List accessible brands and workspaces", responses: { "200": { description: "Accessible workspaces" }, "401": { description: "Authorization required" }, "403": { description: "Insufficient scope" } } } },
      "/api/integrations/v1/content": { get: { operationId: "listBrandMindContent", summary: "List content in accessible brands", parameters: [
        { name: "brandId", in: "query", schema: { type: "string" } },
        { name: "status", in: "query", schema: { type: "string", enum: ["draft", "approved", "scheduled", "published", "failed", "archived"] } },
        { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 50, default: 20 } },
      ], responses: { "200": { description: "Content items" }, "401": { description: "Authorization required" }, "403": { description: "Brand access denied" } } } },
      "/api/integrations/v1/calendar": { get: { operationId: "getBrandMindCalendar", summary: "List publishing calendar entries", parameters: [
        { name: "brandId", in: "query", schema: { type: "string" } },
        { name: "start", in: "query", schema: { type: "string", format: "date-time" } },
        { name: "end", in: "query", schema: { type: "string", format: "date-time" } },
        { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 50 } },
      ], responses: { "200": { description: "Calendar entries" }, "401": { description: "Authorization required" }, "403": { description: "Brand access denied" } } } },
    },
  }, { headers: { "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" } });
}
