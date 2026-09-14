import { NextResponse } from "next/server";
import { listSocialAccounts } from "@/lib/social/social-account-persistence";

export async function GET(request: Request) {
  try {
    const brandId = new URL(request.url).searchParams.get("brandId");
    if (!brandId) return NextResponse.json({ error: "brandId is required." }, { status: 400 });
    const accounts = await listSocialAccounts(brandId);
    return NextResponse.json({ accounts });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load social accounts." }, { status: 403 });
  }
}
