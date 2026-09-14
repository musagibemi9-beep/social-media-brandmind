import { NextResponse } from "next/server";
import { disconnectSocialAccount } from "@/lib/social/social-account-persistence";

export async function DELETE(request: Request, context: { params: Promise<{ accountId: string }> }) {
  try {
    const brandId = new URL(request.url).searchParams.get("brandId");
    const { accountId } = await context.params;
    if (!brandId) return NextResponse.json({ error: "brandId is required." }, { status: 400 });
    await disconnectSocialAccount(brandId, accountId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to disconnect social account." }, { status: 403 });
  }
}
