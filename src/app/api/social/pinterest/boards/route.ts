import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireVerifiedStepUp } from "@/lib/auth/require-step-up";
import { getValidSocialAccessToken } from "@/lib/social/social-token-lifecycle";
import { isPinterestBoardId, parsePinterestBoardList } from "@/lib/social/pinterest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const cacheHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

async function loadAccount(brandId: string, accountId: string, write = false) {
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(brandId) ||
      !/^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(accountId)) {
    return { error: "Invalid brand or account identifier.", status: 400 } as const;
  }
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { error: "Sign in to manage Pinterest boards.", status: 401 } as const;

  const { data: brand } = await supabase.from("brands").select("id,workspace_id").eq("id",brandId).maybeSingle();
  if (!brand) return { error: "Brand not found.", status: 404 } as const;
  const { data: membership } = await supabase.from("workspace_members")
    .select("role").eq("workspace_id",brand.workspace_id).eq("user_id",user.id).maybeSingle();
  if (!membership || (write && !["owner","admin"].includes(membership.role))) {
    return { error: "You do not have permission to manage this brand's Pinterest account.", status: 403 } as const;
  }
  if (write && !(await requireVerifiedStepUp())) {
    return { error: "Verify two-factor authentication before changing a publishing board.", status: 403 } as const;
  }

  // After membership verification, use a scoped server-only service query to
  // access the encrypted token; never expose tokens to the browser.
  const admin = createAdminClient();
  const { data: account } = await admin.from("social_accounts")
    .select("id,brand_id,platform,status,metadata,access_token_encrypted,refresh_token_encrypted,token_expires_at,refresh_token_expires_at")
    .eq("id", accountId).eq("brand_id", brandId).eq("platform","pinterest").maybeSingle();
  if (!account || account.status !== "connected") return {
    error: "Pinterest account is unavailable. Connect or reconnect it first.", status: 404,
  } as const;
  if ((account.metadata as Record<string, unknown> | null)?.brandmindArchived) {
    return { error: "Pinterest account is archived.", status: 403 } as const;
  }
  return { account, admin } as const;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const brandId = url.searchParams.get("brandId") ?? "";
    const accountId = url.searchParams.get("accountId") ?? "";
    const context = await loadAccount(brandId, accountId);
    if ("error" in context) return NextResponse.json({error:context.error},{status:context.status,headers:cacheHeaders});

    const bookmark = url.searchParams.get("bookmark");
    if (bookmark && bookmark.length > 800) return NextResponse.json({error:"Invalid pagination cursor."},{status:400,headers:cacheHeaders});
    const token = await getValidSocialAccessToken(context.account);
    const endpoint = new URL("https://api.pinterest.com/v5/boards");
    endpoint.searchParams.set("page_size","100");
    if (bookmark) endpoint.searchParams.set("bookmark",bookmark);
    const response = await fetch(endpoint,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:AbortSignal.timeout(12000)});
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return NextResponse.json({
      error:"Pinterest could not load boards. Check your app's approved scopes and reconnect if necessary.",
    },{status:502,headers:cacheHeaders});
    const parsed = parsePinterestBoardList(payload);
    const metadata = context.account.metadata as Record<string,unknown>|null;
    return NextResponse.json({boards:parsed.items,bookmark:parsed.bookmark,
      selected: isPinterestBoardId(metadata?.pinterestBoardId)
        ? {id:metadata.pinterestBoardId,name:typeof metadata?.pinterestBoardName==="string"?metadata.pinterestBoardName:null}
        : null,
    },{headers:cacheHeaders});
  } catch {
    return NextResponse.json({error:"Pinterest boards could not be loaded."},{status:503,headers:cacheHeaders});
  }
}

export async function POST(request: Request) {
  try {
    const url = new URL(request.url);
    if (request.headers.get("origin") !== url.origin || request.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json({error:"Invalid request origin."},{status:403,headers:cacheHeaders});
    }
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      return NextResponse.json({error:"Expected JSON."},{status:415,headers:cacheHeaders});
    }
    const raw = await request.text();
    if (raw.length > 2000) return NextResponse.json({error:"Request too large."},{status:413,headers:cacheHeaders});
    const input = JSON.parse(raw) as Record<string,unknown>;
    const brandId = typeof input.brandId === "string" ? input.brandId : "";
    const accountId = typeof input.accountId === "string" ? input.accountId : "";
    const boardId = input.boardId;
    if (!isPinterestBoardId(boardId)) return NextResponse.json({error:"Choose a valid Pinterest board."},{status:400,headers:cacheHeaders});
    const context = await loadAccount(brandId,accountId,true);
    if ("error" in context) return NextResponse.json({error:context.error},{status:context.status,headers:cacheHeaders});

    const token = await getValidSocialAccessToken(context.account);
    // Verify the destination exists and is accessible to THIS OAuth identity.
    const response = await fetch("https://api.pinterest.com/v5/boards/"+encodeURIComponent(boardId),{
      headers:{Authorization:"Bearer "+token},cache:"no-store",signal:AbortSignal.timeout(12000),
    });
    const board = await response.json().catch(()=>({})) as Record<string,unknown>;
    if (!response.ok || board.id !== boardId || typeof board.name !== "string") {
      return NextResponse.json({error:"Pinterest did not confirm access to this board. Choose a board from your account."},
        {status:422,headers:cacheHeaders});
    }
    const previous = context.account.metadata && typeof context.account.metadata === "object"
      ? context.account.metadata as Record<string,unknown> : {};
    const { error } = await context.admin.from("social_accounts").update({
      metadata:{...previous,pinterestBoardId:boardId,pinterestBoardName:board.name,pinterestBoardConfirmedAt:new Date().toISOString()},
      updated_at:new Date().toISOString(),
    }).eq("id",accountId).eq("brand_id",brandId).eq("platform","pinterest");
    if (error) throw error;
    return NextResponse.json({ok:true,board:{id:boardId,name:board.name}},
      {headers:cacheHeaders});
  } catch {
    return NextResponse.json({error:"Pinterest board selection could not be saved."},{status:503,headers:cacheHeaders});
  }
}
