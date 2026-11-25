/** Permission classification for BrandMind integrations. Least-privilege defaults. */
export const BRANDMIND_OAUTH_SCOPES = [
  "brandmind:read",
  "brandmind:plan",
  "brandmind:drafts",
  "brandmind:schedule",
  "brandmind:publish",
  "brandmind:manage",
  "brandmind:write", // Legacy all-write scope. Prefer the narrower scopes in new clients.
] as const;

export type BrandMindScope = typeof BRANDMIND_OAUTH_SCOPES[number];

const READ_TOOLS = new Set([
  "brandmind_profile",
  "brandmind_get_brand_context",
  "brandmind_list_brand_knowledge",
  "brandmind_list_brand_assets",
  "brandmind_list_designs",
  "brandmind_list_workspace_members",
  "brandmind_get_plan",
  "brandmind_list_accounts",
  "brandmind_list_content",
  "brandmind_get_content",
  "brandmind_get_calendar",
  "brandmind_get_publishing_status",
  "brandmind_get_analytics",
  "brandmind_get_analytics_health",
  "brandmind_get_attention_items",
  "brandmind_get_account_connection_link",
  "brandmind_list_connection_candidates",
  "brandmind_check_account",
]);
const PLAN_TOOLS = new Set(["brandmind_add_plan_ideas","brandmind_create_campaign_plan"]);
const DRAFT_TOOLS = new Set(["brandmind_create_draft","brandmind_update_content","brandmind_upload_media","brandmind_generate_design"]);
const SCHEDULE_TOOLS = new Set([
  "brandmind_schedule_post","brandmind_reschedule_post","brandmind_cancel_schedule","brandmind_dismiss_failed_publish",
]);
const PUBLISH_TOOLS = new Set(["brandmind_publish_now","brandmind_retry_publish"]);
const MANAGE_TOOLS = new Set([
  "brandmind_get_system_health",
  "brandmind_update_brand_profile",
  "brandmind_update_brand_identity",
  "brandmind_add_brand_knowledge",
  "brandmind_review_brand_knowledge",
  "brandmind_delete_content",
  "brandmind_connect_candidates",
  "brandmind_disconnect_account",
  "brandmind_sync_social_performance",
]);

export function requiredToolScope(name: string): BrandMindScope {
  if (READ_TOOLS.has(name)) return "brandmind:read";
  if (PLAN_TOOLS.has(name)) return "brandmind:plan";
  if (DRAFT_TOOLS.has(name)) return "brandmind:drafts";
  if (SCHEDULE_TOOLS.has(name)) return "brandmind:schedule";
  if (PUBLISH_TOOLS.has(name)) return "brandmind:publish";
  // Any new or unclassified tool must never be available on a read or draft token.
  if (MANAGE_TOOLS.has(name)) return "brandmind:manage";
  return "brandmind:manage";
}

export function toolIsAuthorized(scopes: ReadonlySet<string>, name: string): boolean {
  if (![READ_TOOLS, PLAN_TOOLS, DRAFT_TOOLS, SCHEDULE_TOOLS, PUBLISH_TOOLS, MANAGE_TOOLS].some(group => group.has(name))) return false;
  const required = requiredToolScope(name);
  return scopes.has(required) || (required !== "brandmind:read" && scopes.has("brandmind:write"));
}

export function requestedScopesAreAllowed(scope: string): boolean {
  const parts = scope.split(/\s+/).filter(Boolean);
  return parts.length > 0 && parts.every(s => BRANDMIND_OAUTH_SCOPES.includes(s as BrandMindScope));
}
