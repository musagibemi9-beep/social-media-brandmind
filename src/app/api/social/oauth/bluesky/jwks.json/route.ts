import { NextResponse } from "next/server";
import { getBlueskyOAuthClient } from "@/lib/social/bluesky-oauth";

export async function GET() {
  const client = await getBlueskyOAuthClient();
  return NextResponse.json(client.jwks, {
    headers: { "cache-control": "public, max-age=300" },
  });
}
