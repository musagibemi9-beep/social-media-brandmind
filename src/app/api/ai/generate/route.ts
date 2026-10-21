import { NextResponse } from "next/server";

/**
 * Hosted inference has been removed from BrandMind. Content generation runs
 * in the browser-local language-model worker instead of calling a provider API.
 */
export async function POST() {
  return NextResponse.json({
    error: "Server-side AI inference is disabled. Use the browser-local BrandMind Content Studio.",
  }, { status: 410 });
}
