import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const CAMPAIGN_STATUSES = new Set(["draft", "active", "paused", "completed", "archived"]);
const CURRENCIES = /^[A-Z]{3}$/;
const MAX_NAME_LENGTH = 160;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

async function authenticatedClient() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || typeof userId !== "string" || !userId) return null;
  return { supabase, userId };
}

function parseBudget(amount: unknown, currency: unknown) {
  if (amount === null || amount === undefined || amount === "") {
    if (currency !== null && currency !== undefined && currency !== "") {
      throw new Error("budgetCurrency requires budgetAmount.");
    }
    return { budget_amount: null, budget_currency: null };
  }

  const numeric = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(numeric) || numeric < 0 || Math.round(numeric * 100) !== numeric * 100) {
    throw new Error("budgetAmount must be a non-negative amount with at most two decimal places.");
  }
  if (typeof currency !== "string" || !CURRENCIES.test(currency)) {
    throw new Error("budgetCurrency must be a three-letter uppercase currency code.");
  }
  return { budget_amount: numeric, budget_currency: currency };
}

export async function GET(request: Request) {
  const auth = await authenticatedClient();
  if (!auth) return jsonError("Authentication required.", 401);

  const url = new URL(request.url);
  const brandId = url.searchParams.get("brandId");
  const status = url.searchParams.get("status");
  if (status && !CAMPAIGN_STATUSES.has(status)) return jsonError("Invalid campaign status.", 400);

  let query = auth.supabase
    .from("campaigns")
    .select("id, workspace_id, brand_id, name, objective, status, starts_at, ends_at, budget_amount, budget_currency, created_by, created_at, updated_at")
    .order("updated_at", { ascending: false })
    .limit(100);

  if (brandId) query = query.eq("brand_id", brandId);
  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  if (error) {
    // Do not leak raw database errors or schema details to clients.
    return jsonError("Unable to load campaigns.", 500);
  }
  return NextResponse.json({ campaigns: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const auth = await authenticatedClient();
  if (!auth) return jsonError("Authentication required.", 401);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return jsonError("A JSON object is required.", 400);
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const brandId = typeof body.brandId === "string" ? body.brandId.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const objective = typeof body.objective === "string" ? body.objective.trim() : null;
  const status = body.status === undefined ? "draft" : body.status;
  const startsAt = body.startsAt === undefined || body.startsAt === null || body.startsAt === "" ? null : body.startsAt;
  const endsAt = body.endsAt === undefined || body.endsAt === null || body.endsAt === "" ? null : body.endsAt;

  if (!brandId) return jsonError("brandId is required.", 400);
  if (name.length < 1 || name.length > MAX_NAME_LENGTH) return jsonError("name must contain 1–160 characters.", 400);
  if (objective !== null && objective.length > 2000) return jsonError("objective must be 2,000 characters or fewer.", 400);
  if (typeof status !== "string" || !CAMPAIGN_STATUSES.has(status)) return jsonError("Invalid campaign status.", 400);

  const parseDate = (value: unknown, field: string): string | null => {
    if (value === null) return null;
    if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) throw new Error(field + " must be a valid ISO date.");
    return new Date(value).toISOString();
  };

  let normalizedStartsAt: string | null;
  let normalizedEndsAt: string | null;
  let budget: ReturnType<typeof parseBudget>;
  try {
    normalizedStartsAt = parseDate(startsAt, "startsAt");
    normalizedEndsAt = parseDate(endsAt, "endsAt");
    if (normalizedStartsAt && normalizedEndsAt && Date.parse(normalizedEndsAt) < Date.parse(normalizedStartsAt)) {
      return jsonError("endsAt must be on or after startsAt.", 400);
    }
    budget = parseBudget(body.budgetAmount, body.budgetCurrency);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Invalid campaign values.", 400);
  }

  // RLS is the authority for tenant membership. We never accept workspaceId
  // from the client; derive it from the authorized brand record.
  const { data: brand, error: brandError } = await auth.supabase
    .from("brands")
    .select("id, workspace_id")
    .eq("id", brandId)
    .maybeSingle();

  if (brandError) return jsonError("Unable to validate brand access.", 500);
  if (!brand) return jsonError("Brand not found or access denied.", 404);

  const { data: campaign, error } = await auth.supabase
    .from("campaigns")
    .insert({
      workspace_id: brand.workspace_id,
      brand_id: brand.id,
      name,
      objective,
      status,
      starts_at: normalizedStartsAt,
      ends_at: normalizedEndsAt,
      ...budget,
      created_by: auth.userId,
    })
    .select("id, workspace_id, brand_id, name, objective, status, starts_at, ends_at, budget_amount, budget_currency, created_by, created_at, updated_at")
    .single();

  if (error || !campaign) {
    return jsonError("Unable to create campaign. Confirm your workspace role and try again.", 403);
  }

  return NextResponse.json({ campaign }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}
