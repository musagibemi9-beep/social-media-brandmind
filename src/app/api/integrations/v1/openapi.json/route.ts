import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  return NextResponse.json({
    openapi: "3.1.0",
    info: { title: "BrandMind Integration API", version: "1.0.0", description: "Authenticated read and draft endpoints for approved BrandMind clients. Scheduling and publishing are not exposed through this REST API." },
    servers: [{ url: origin }],
    components: {
      securitySchemes: {
        brandmindOAuth: {
          type: "oauth2",
          flows: { authorizationCode: {
            authorizationUrl: origin + "/oauth/authorize",
            tokenUrl: origin + "/oauth/token",
            scopes: { "brandmind:read": "Read accessible BrandMind workspaces, content, accounts and calendar.", "brandmind:drafts": "Create an editable content draft; never schedule or publish." },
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
      "/api/integrations/v1/accounts": { get: { operationId: "getBrandMindAccounts", summary: "List connected publishing destinations without secrets", parameters: [
        { name: "brandId", in: "query", schema: { type: "string" } },
      ], responses: { "200": { description: "Social account destinations" }, "401": { description: "Authentication required" }, "403": { description: "Brand access denied" } } } },
      "/api/integrations/v1/drafts": { post: { operationId: "createBrandMindDraft", summary: "Create a draft without scheduling or publishing", security: [{brandmindOAuth:["brandmind:drafts"]}], requestBody: { required:true, content:{ "application/json": { schema:{type:"object",required:["brandId","title","caption"],properties:{
        brandId:{type:"string",format:"uuid"}, title:{type:"string",maxLength:240}, caption:{type:"string",maxLength:10000}, hashtags:{type:"array",maxItems:30,items:{type:"string"}},objective:{type:"string"},mediaUrls:{type:"array",items:{type:"string",format:"uri"}},sourceUrl:{type:"string",format:"uri"}
      }}}}}, responses: { "201": { description: "Draft saved but not published" }, "400": { description: "Invalid input" }, "401": { description: "Authentication required" }, "403": { description: "Write scope or brand membership missing" } } } },
      "/api/integrations/v1/calendar": { get: { operationId: "getBrandMindCalendar", summary: "List publishing calendar entries", parameters: [
        { name: "brandId", in: "query", schema: { type: "string" } },
        { name: "start", in: "query", schema: { type: "string", format: "date-time" } },
        { name: "end", in: "query", schema: { type: "string", format: "date-time" } },
        { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 50 } },
      ], responses: { "200": { description: "Calendar entries" }, "401": { description: "Authorization required" }, "403": { description: "Brand access denied" } } } },
    },
  }, { headers: { "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" } });
}
