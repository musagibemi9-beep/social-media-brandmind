import { NextResponse } from "next/server";
import { getBlueskyClientMetadata } from "@/lib/social/bluesky-oauth";

export async function GET() {
  return NextResponse.json(getBlueskyClientMetadata(), {
    headers: { "cache-control": "public, max-age=300" },
  });
}
