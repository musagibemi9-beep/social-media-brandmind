import "server-only";
import {getVerifiedBrandPerformance} from "@/lib/brand/brand-performance-context";
import { createAdminClient } from "@/lib/supabase/admin";

type WorkspaceRole = "owner" | "admin" | "member";

export type McpWorkspace = {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  role: WorkspaceRole;
  brands: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
    website_url: string | null;
    workspace_id: string;
  }>;
};

type PlanBoard = {
  id: string;
  name: string;
  cards: Array<Record<string, unknown>>;
  edges: Array<Record<string, unknown>>;
  [key: string]: unknown;
};

export async function loadMcpWorkspaceScope(userId: string): Promise<McpWorkspace[]> {
  const admin = createAdminClient();

  const [{ data: memberships, error: membershipError }, { data: owned, error: ownedError }] = await Promise.all([
    admin.from("workspace_members").select("workspace_id,role").eq("user_id", userId),
    admin.from("workspaces").select("id").eq("owner_id", userId),
  ]);

  if (membershipError) throw new Error(membershipError.message);
  if (ownedError) throw new Error(ownedError.message);

  const roleByWorkspace = new Map<string, WorkspaceRole>();
  for (const row of memberships ?? []) {
    if (typeof row.workspace_id !== "string") continue;
    const role: WorkspaceRole = row.role === "owner" || row.role === "admin" ? row.role : "member";
    roleByWorkspace.set(row.workspace_id, role);
  }
  for (const row of owned ?? []) {
    if (typeof row.id === "string") roleByWorkspace.set(row.id, "owner");
  }

  const workspaceIds = [...roleByWorkspace.keys()];
  if (!workspaceIds.length) return [];

  const { data: workspaces, error } = await admin
    .from("workspaces")
    .select("id,name,slug,owner_id,brands(id,name,slug,status,website_url,workspace_id)")
    .in("id", workspaceIds)
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);

  return (workspaces ?? []).map((workspace) => ({
    id: workspace.id,
    name: workspace.name,
    slug: workspace.slug,
    owner_id: workspace.owner_id,
    role: roleByWorkspace.get(workspace.id) ?? (workspace.owner_id === userId ? "owner" : "member"),
    brands: Array.isArray(workspace.brands) ? workspace.brands : [],
  }));
}

export async function getMcpBrandContext(userId: string, brandId: string) {
  const workspaces = await loadMcpWorkspaceScope(userId);
  const brands = workspaces.flatMap((workspace) => workspace.brands);
  const brand = brands.find((item) => item.id === brandId);
  if (!brand||brand.status==="archived") throw new Error("Brand is not in the connected BrandMind workspace.");

  const admin = createAdminClient();
  const [{ data: profile, error: profileError }, { data: identity, error: identityError }, { data: knowledge, error: knowledgeError }] = await Promise.all([
    admin
      .from("brands")
      .select("id,workspace_id,name,slug,status,website_url,mission,vision,audience,positioning,tone_of_voice,values,content_pillars,preferred_vocabulary,prohibited_vocabulary")
      .eq("id", brandId)
      .maybeSingle(),
    admin
      .from("brand_identity")
      .select("logo_url,primary_color,secondary_color,accent_color,background_color,text_color,heading_font,body_font,visual_style,imagery_rules,logo_rules")
      .eq("brand_id", brandId)
      .maybeSingle(),
    admin
      .from("brand_knowledge")
      .select("id,title,knowledge_type,content,source_url,source_type,review_status,created_at")
      .eq("brand_id", brandId)
      .eq("review_status", "approved")
      .order("created_at", { ascending: true }),
  ]);

  if (profileError || !profile) throw new Error(profileError?.message ?? "Unable to load brand profile.");
  if (identityError) throw new Error(identityError.message);
  if (knowledgeError) throw new Error(knowledgeError.message);

  return {
    brand: {
      id: profile.id,
      workspaceId: profile.workspace_id,
      name: profile.name,
      slug: profile.slug,
      status: profile.status,
      websiteUrl: profile.website_url,
      mission: profile.mission,
      vision: profile.vision,
      audience: profile.audience,
      positioning: profile.positioning,
      toneOfVoice: profile.tone_of_voice,
      values: profile.values ?? [],
      contentPillars: profile.content_pillars ?? [],
      preferredVocabulary: profile.preferred_vocabulary ?? [],
      prohibitedVocabulary: profile.prohibited_vocabulary ?? [],
    },
    identity: identity ? {
      logoUrl: identity.logo_url,
      primaryColor: identity.primary_color,
      secondaryColor: identity.secondary_color,
      accentColor: identity.accent_color,
      backgroundColor: identity.background_color,
      textColor: identity.text_color,
      headingFont: identity.heading_font,
      bodyFont: identity.body_font,
      visualStyle: identity.visual_style,
      imageryRules: identity.imagery_rules,
      logoRules: identity.logo_rules,
    } : null,
    knowledge: knowledge ?? [],
    performance: await getVerifiedBrandPerformance(brandId),
  };
}

function normalizeBoards(value: unknown): PlanBoard[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item))
    .filter((item) => typeof item.id === "string" && typeof item.name === "string")
    .map((item) => ({
      ...item,
      id: item.id as string,
      name: item.name as string,
      cards: Array.isArray(item.cards) ? item.cards.filter((card): card is Record<string, unknown> => Boolean(card) && typeof card === "object" && !Array.isArray(card)) : [],
      edges: Array.isArray(item.edges) ? item.edges.filter((edge): edge is Record<string, unknown> => Boolean(edge) && typeof edge === "object" && !Array.isArray(edge)) : [],
    }));
}

async function planScope(userId: string, brandId: string) {
  const workspaces = await loadMcpWorkspaceScope(userId);
  for (const workspace of workspaces) {
    const brand = workspace.brands.find((candidate) => candidate.id === brandId);
    if (brand) return { workspace, brand };
  }
  throw new Error("Brand is not in the connected BrandMind workspace.");
}

export async function getMcpPlan(userId: string, input: { brandId: string; boardId?: string }) {
  const { workspace, brand } = await planScope(userId, input.brandId);
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("planning_workspace_canvas_states")
    .select("boards,updated_at,updated_by")
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (error) throw new Error(error.message);

  const boards = normalizeBoards(data?.boards);
  const filteredBoards = input.boardId ? boards.filter((board) => board.id === input.boardId) : boards;

  return {
    workspace: { id: workspace.id, name: workspace.name, role: workspace.role },
    brand: { id: brand.id, name: brand.name },
    boards: filteredBoards,
    updatedAt: data?.updated_at ?? null,
  };
}

function ideaCard(input: {
  brandId: string;
  title: string;
  body?: string;
  category?: string;
  platform?: string;
  priority?: string;
  date?: string;
  tags?: string[];
  x: number;
  y: number;
  parentId?: string | null;
}) {
  const now = new Date().toISOString();
  return {
    id: "ai-" + crypto.randomUUID(),
    brandId: input.brandId,
    parentId: input.parentId ?? null,
    title: input.title.slice(0, 240),
    body: (input.body ?? "").slice(0, 8000),
    category: (input.category ?? "Idea").slice(0, 120),
    date: (input.date ?? "").slice(0, 40),
    status: "Idea",
    platform: (input.platform ?? "Multi-platform").slice(0, 120),
    priority: (input.priority ?? "Normal").slice(0, 80),
    color: "#e9e7ff",
    x: input.x,
    y: input.y,
    tags: (input.tags ?? []).filter((tag) => typeof tag === "string").slice(0, 12).map((tag) => tag.slice(0, 80)),
    createdAt: now,
    updatedAt: now,
    objectType: "idea",
  };
}

export async function addMcpPlanIdeas(userId: string, input: {
  brandId: string;
  boardId?: string;
  boardName?: string;
  ideas: Array<{
    title: string;
    body?: string;
    category?: string;
    platform?: string;
    priority?: string;
    date?: string;
    tags?: string[];
  }>;
}) {
  if (!Array.isArray(input.ideas) || input.ideas.length < 1 || input.ideas.length > 50) {
    throw new Error("ideas must contain between 1 and 50 items.");
  }

  const { workspace, brand } = await planScope(userId, input.brandId);
  const admin = createAdminClient();
  const { data: state, error: loadError } = await admin
    .from("planning_workspace_canvas_states")
    .select("boards")
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (loadError) throw new Error(loadError.message);

  const boards = normalizeBoards(state?.boards);
  let board = input.boardId ? boards.find((candidate) => candidate.id === input.boardId) : boards[0];

  if (!board) {
    board = {
      id: input.boardId || "board-" + crypto.randomUUID(),
      name: (input.boardName || "AI Planning Board").slice(0, 160),
      cards: [],
      edges: [],
    };
    boards.push(board);
  }

  if (board.cards.length + input.ideas.length > 2500) throw new Error("This planning board would exceed the 2,500-card safety limit.");

  const startIndex = board.cards.length;
  const created = input.ideas.map((idea, index) => {
    const title = typeof idea?.title === "string" ? idea.title.trim() : "";
    if (!title) throw new Error("Every idea requires a title.");
    const position = startIndex + index;
    return ideaCard({
      brandId: brand.id,
      title,
      body: typeof idea.body === "string" ? idea.body : "",
      category: typeof idea.category === "string" ? idea.category : "Idea",
      platform: typeof idea.platform === "string" ? idea.platform : "Multi-platform",
      priority: typeof idea.priority === "string" ? idea.priority : "Normal",
      date: typeof idea.date === "string" ? idea.date : "",
      tags: Array.isArray(idea.tags) ? idea.tags : [],
      x: 120 + (position % 4) * 300,
      y: 120 + Math.floor(position / 4) * 220,
    });
  });

  board.cards.push(...created);

  const { data: saved, error: saveError } = await admin
    .from("planning_workspace_canvas_states")
    .upsert({
      workspace_id: workspace.id,
      boards,
      updated_by: userId,
    }, { onConflict: "workspace_id" })
    .select("updated_at")
    .single();
  if (saveError) throw new Error(saveError.message);

  return {
    workspace: { id: workspace.id, name: workspace.name },
    brand: { id: brand.id, name: brand.name },
    board: { id: board.id, name: board.name },
    createdIdeas: created.map((card) => ({ id: card.id, title: card.title })),
    updatedAt: saved.updated_at,
  };
}

export async function createMcpCampaignPlan(userId: string, input: {
  brandId: string;
  campaignName: string;
  objective?: string;
  audience?: string;
  startDate?: string;
  endDate?: string;
  ideas?: Array<{
    title: string;
    body?: string;
    platform?: string;
    date?: string;
  }>;
}) {
  const campaignName = typeof input.campaignName === "string" ? input.campaignName.trim() : "";
  if (!campaignName) throw new Error("campaignName is required.");
  if (Array.isArray(input.ideas) && input.ideas.length > 40) throw new Error("A campaign can create at most 40 idea cards at once.");

  const { workspace, brand } = await planScope(userId, input.brandId);
  const admin = createAdminClient();
  const { data: state, error: loadError } = await admin
    .from("planning_workspace_canvas_states")
    .select("boards")
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (loadError) throw new Error(loadError.message);

  const boards = normalizeBoards(state?.boards);
  if (boards.length >= 100) throw new Error("Plan Studio already contains the maximum of 100 boards.");

  const boardId = "campaign-" + crypto.randomUUID();
  const campaignId = "campaign-root-" + crypto.randomUUID();
  const now = new Date().toISOString();
  const details = [
    input.objective ? "Objective: " + input.objective : "",
    input.audience ? "Audience: " + input.audience : "",
    input.startDate || input.endDate ? "Dates: " + (input.startDate || "open") + " → " + (input.endDate || "open") : "",
  ].filter(Boolean).join("\n");

  const root = {
    id: campaignId,
    brandId: brand.id,
    parentId: null,
    title: campaignName.slice(0, 240),
    body: details.slice(0, 8000),
    category: "Campaign",
    date: (input.startDate ?? "").slice(0, 40),
    status: "Planned",
    platform: "Multi-platform",
    priority: "High",
    color: "#dcecff",
    x: 140,
    y: 120,
    tags: ["Campaign", brand.name].slice(0, 12),
    createdAt: now,
    updatedAt: now,
    objectType: "idea",
  };

  const childIdeas = (input.ideas ?? []).map((idea, index) => {
    const title = typeof idea?.title === "string" ? idea.title.trim() : "";
    if (!title) throw new Error("Every campaign idea requires a title.");
    return ideaCard({
      brandId: brand.id,
      parentId: campaignId,
      title,
      body: typeof idea.body === "string" ? idea.body : "",
      category: "Campaign idea",
      platform: typeof idea.platform === "string" ? idea.platform : "Multi-platform",
      priority: "Normal",
      date: typeof idea.date === "string" ? idea.date : "",
      tags: ["Campaign", campaignName],
      x: 500 + (index % 3) * 300,
      y: 120 + Math.floor(index / 3) * 220,
    });
  });

  const board: PlanBoard = {
    id: boardId,
    name: campaignName.slice(0, 160),
    cards: [root, ...childIdeas],
    edges: childIdeas.map((idea) => ({
      id: "edge-" + crypto.randomUUID(),
      from: campaignId,
      to: idea.id,
      label: "includes",
      relationship: "leads",
    })),
  };
  boards.push(board);

  const { data: saved, error: saveError } = await admin
    .from("planning_workspace_canvas_states")
    .upsert({
      workspace_id: workspace.id,
      boards,
      updated_by: userId,
    }, { onConflict: "workspace_id" })
    .select("updated_at")
    .single();
  if (saveError) throw new Error(saveError.message);

  return {
    workspace: { id: workspace.id, name: workspace.name },
    brand: { id: brand.id, name: brand.name },
    campaign: {
      boardId,
      campaignCardId: campaignId,
      name: campaignName,
      ideaIds: childIdeas.map((idea) => idea.id),
    },
    updatedAt: saved.updated_at,
  };
}
