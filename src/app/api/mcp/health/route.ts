import { NextResponse } from "next/server";

// The diagnostic health endpoint is intentionally separate from the
// MCP Streamable HTTP endpoint. It never discloses tokens or account data.
export async function GET() {
  return NextResponse.json({
    name: "brandmind",
    endpoint: "/api/mcp",
    protocol: "2025-06-18",
    transport: "streamable-http",
    status: "ready",
  }, { headers: { "Cache-Control": "no-store" } });
}
