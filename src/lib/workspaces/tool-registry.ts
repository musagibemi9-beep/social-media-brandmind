import { profileGoals, profileRole, type ProfileRole } from "./experience-profile";

export type ToolCategory = "Create" | "Publish & measure" | "Grow your business" | "Connect & configure";

export type ToolDefinition = {
  id: string;
  title: string;
  href: string;
  icon: string;
  category: ToolCategory;
  description: string;
  tierLabel: "Free core" | "Pro+" | "Plus+" | "Free analytics";
  recommendedRoles?: readonly ProfileRole[];
  recommendedGoals?: readonly string[];
  keywords: string;
};

export const TOOL_REGISTRY: readonly ToolDefinition[] = [
  {
    id: "create_hub",
    title: "Ideas, templates & feeds",
    href: "/dashboard/create",
    icon: "book-open",
    category: "Create",
    description: "Find your next idea and starter template",
    tierLabel: "Free core",
    recommendedRoles: ["creator", "owner", "entrepreneur", "team"],
    recommendedGoals: ["creative", "audience"],
    keywords: "ideas templates feeds rss inspiration",
  },
  {
    id: "content_studio",
    title: "Content Studio",
    href: "/dashboard/content-studio",
    icon: "pencil",
    category: "Create",
    description: "Write, attach media, and schedule posts",
    tierLabel: "Free core",
    recommendedRoles: ["creator", "owner", "entrepreneur", "comms"],
    recommendedGoals: ["creative", "audience", "engagement"],
    keywords: "write draft caption schedule publish post",
  },
  {
    id: "design_studio",
    title: "Design Studio",
    href: "/dashboard/design-studio",
    icon: "palette",
    category: "Create",
    description: "Design editable graphics and templates",
    tierLabel: "Free core",
    recommendedRoles: ["designer", "creator", "freelancer"],
    recommendedGoals: ["creative"],
    keywords: "canvas poster carousel graphic design",
  },
  {
    id: "plan_studio",
    title: "Plan Studio",
    href: "/ideation-studio",
    icon: "layout-grid",
    category: "Create",
    description: "Organize ideas, boards, and campaigns",
    tierLabel: "Free core",
    recommendedRoles: ["team", "agency", "freelancer"],
    recommendedGoals: ["brands", "creative"],
    keywords: "ideation plan campaign calendar board",
  },
  {
    id: "calendar",
    title: "Calendar",
    href: "/dashboard/calendar",
    icon: "calendar-check",
    category: "Publish & measure",
    description: "Manage scheduled publishing slots",
    tierLabel: "Free core",
    recommendedGoals: ["audience", "automation"],
    keywords: "schedule queue calendar time slot",
  },
  {
    id: "library",
    title: "Library",
    href: "/dashboard/content",
    icon: "book-open",
    category: "Publish & measure",
    description: "Find saved posts, drafts, and media assets",
    tierLabel: "Free core",
    keywords: "media library assets drafts posts files",
  },
  {
    id: "social_history",
    title: "Social history",
    href: "/dashboard/social-history",
    icon: "calendar-check",
    category: "Publish & measure",
    description: "Audit published posts and receipts",
    tierLabel: "Free core",
    keywords: "receipts published posts permalink history",
  },
  {
    id: "insights",
    title: "Insights",
    href: "/dashboard/analytics",
    icon: "chart-no-axes-column",
    category: "Publish & measure",
    description: "All available social analytics & CSV export",
    tierLabel: "Free analytics",
    recommendedGoals: ["audience", "engagement", "visibility"],
    keywords: "analytics metrics reach engagement best time csv",
  },
  {
    id: "publishing_recovery",
    title: "Publishing recovery",
    href: "/dashboard/publishing/recovery",
    icon: "shield",
    category: "Publish & measure",
    description: "Resolve uncertain, failed, or overdue jobs",
    tierLabel: "Free core",
    keywords: "retry recovery uncertain failed operational",
  },
  {
    id: "brands",
    title: "Brands",
    href: "/dashboard/brands",
    icon: "users",
    category: "Grow your business",
    description: "Manage multi-brand profiles & slot caps",
    tierLabel: "Free core",
    recommendedRoles: ["agency", "freelancer", "owner"],
    recommendedGoals: ["brands"],
    keywords: "brand portfolio multi brand agency isolation",
  },
  {
    id: "brand_intelligence",
    title: "Brand Intelligence",
    href: "/dashboard/intelligence",
    icon: "brain",
    category: "Grow your business",
    description: "Manage approved voice, audience & knowledge",
    tierLabel: "Pro+",
    recommendedRoles: ["comms", "team", "owner"],
    recommendedGoals: ["visibility", "sales"],
    keywords: "brand brain knowledge guidelines governance",
  },
  {
    id: "ai_agents",
    title: "ARSTARCOM Assistant & Agents",
    href: "/dashboard/agents",
    icon: "bot",
    category: "Grow your business",
    description: "Controlled AI plans, approvals, and MCP",
    tierLabel: "Pro+",
    recommendedRoles: ["developer", "agency", "team"],
    recommendedGoals: ["automation", "connect"],
    keywords: "assistant orchestrator agent mcp oauth budget",
  },
  {
    id: "crm",
    title: "CRM & Outcomes",
    href: "/dashboard/crm",
    icon: "users",
    category: "Grow your business",
    description: "Enquiries, follow-ups, and verified outcomes",
    tierLabel: "Free core",
    recommendedRoles: ["owner", "entrepreneur", "agency"],
    recommendedGoals: ["sales"],
    keywords: "leads pipeline followups sales appointment quote",
  },
  {
    id: "customer_inbox",
    title: "Customer inbox",
    href: "/dashboard/crm/inbox",
    icon: "mail",
    category: "Grow your business",
    description: "Review WhatsApp, Messenger & IG threads",
    tierLabel: "Free core",
    recommendedGoals: ["sales", "engagement"],
    keywords: "inbox whatsapp messenger dm replies",
  },
  {
    id: "community",
    title: "Community",
    href: "/dashboard/community",
    icon: "message-circle",
    category: "Grow your business",
    description: "Review engagement and saved reply templates",
    tierLabel: "Free core",
    recommendedGoals: ["engagement"],
    keywords: "comments engagement moderation community",
  },
  {
    id: "growth_pages",
    title: "Growth Pages & Competitors",
    href: "/dashboard/growth",
    icon: "globe",
    category: "Grow your business",
    description: "Link-in-Bio, Brand Kit & competitor notes",
    tierLabel: "Free core",
    recommendedGoals: ["visibility"],
    keywords: "link in bio brand kit competitors",
  },
  {
    id: "social_accounts",
    title: "Social accounts",
    href: "/dashboard/social-accounts",
    icon: "user-round",
    category: "Connect & configure",
    description: "Connect and audit channel scopes",
    tierLabel: "Free core",
    keywords: "oauth connect channels tokens scopes",
  },
  {
    id: "integrations",
    title: "Integrations",
    href: "/dashboard/integrations",
    icon: "globe",
    category: "Connect & configure",
    description: "Cloud imports, readiness & API connectors",
    tierLabel: "Free core",
    recommendedGoals: ["connect"],
    keywords: "canva drive onedrive adobe cloud imports",
  },
  {
    id: "pilot_demos",
    title: "Pilot Demos",
    href: "/dashboard/pilot-demos",
    icon: "play",
    category: "Connect & configure",
    description: "Walk through 3 isolated synthetic demos",
    tierLabel: "Free core",
    keywords: "synthetic pilot demos salon bakery studio",
  },
  {
    id: "internal_admin",
    title: "Business Health (Admin)",
    href: "/dashboard/admin",
    icon: "trending-up",
    category: "Connect & configure",
    description: "Real vs synthetic cohorts, outcomes & quotas",
    tierLabel: "Free core",
    keywords: "admin telemetry activation retention cohorts",
  },
  {
    id: "plans",
    title: "Usage & extensions",
    href: "/dashboard/plans",
    icon: "chart-no-axes-column",
    category: "Connect & configure",
    description: "Review capacities, storage & optional grants",
    tierLabel: "Free core",
    keywords: "plans quotas storage usage extensions",
  },
  {
    id: "developer_settings",
    title: "Developer settings",
    href: "/dashboard/settings?view=developer",
    icon: "terminal",
    category: "Connect & configure",
    description: "OAuth developer and MCP configuration",
    tierLabel: "Free core",
    recommendedRoles: ["developer"],
    recommendedGoals: ["connect"],
    keywords: "developer oauth mcp api",
  },
  {
    id: "settings",
    title: "Settings",
    href: "/dashboard/settings",
    icon: "sliders-horizontal",
    category: "Connect & configure",
    description: "Account, preferences, MFA & team roles",
    tierLabel: "Free core",
    keywords: "settings profile mfa preferences team",
  },
];

export type UserToolPreferences = {
  pinnedIds: string[];
  hiddenIds: string[];
  orderIds: string[];
};

export const DEFAULT_TOOL_PREFERENCES: UserToolPreferences = {
  pinnedIds: [],
  hiddenIds: [],
  orderIds: [],
};

export function resolveOrderedTools(input: {
  prefs: UserToolPreferences;
  role?: unknown;
  goals?: unknown;
  query?: string;
  showHidden?: boolean;
}): Array<ToolDefinition & { pinned: boolean; hidden: boolean; score: number }> {
  const role = profileRole(input.role);
  const goals = new Set(profileGoals(input.goals));
  const pinnedSet = new Set(input.prefs.pinnedIds);
  const hiddenSet = new Set(input.prefs.hiddenIds);
  const orderMap = new Map(input.prefs.orderIds.map((id, idx) => [id, idx]));
  const term = (input.query ?? "").trim().toLowerCase();

  return TOOL_REGISTRY.filter((tool) => {
    if (!input.showHidden && hiddenSet.has(tool.id) && !term) return false;
    if (!term) return true;
    return `${tool.title} ${tool.description} ${tool.category} ${tool.keywords}`.toLowerCase().includes(term);
  })
    .map((tool, index) => {
      let score = 0;
      if (pinnedSet.has(tool.id)) score += 1000;
      if (role && tool.recommendedRoles?.includes(role)) score += 30;
      if (tool.recommendedGoals?.some((g) => (goals as Set<string>).has(g))) score += 20;
      const customIdx = orderMap.get(tool.id);
      return {
        ...tool,
        pinned: pinnedSet.has(tool.id),
        hidden: hiddenSet.has(tool.id),
        score,
        _customIdx: customIdx ?? 1000 + index,
      };
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (orderMap.size > 0 && (orderMap.has(a.id) || orderMap.has(b.id))) {
        return a._customIdx - b._customIdx;
      }
      if (a.score !== b.score) return b.score - a.score;
      return a._customIdx - b._customIdx;
    })
    .map(({ _customIdx, ...rest }) => {
      void _customIdx;
      return rest;
    });
}
