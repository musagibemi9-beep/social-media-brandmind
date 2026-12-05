/**
 * OpenAI public plugin scanning requires truthful MCP tool annotations.
 * Unknown/new tools fail closed: write-capable, externally visible, irreversible.
 */
const READ_TOOLS = new Set([
  "brandmind_profile", "brandmind_get_brand_context", "brandmind_list_brand_knowledge",
  "brandmind_list_brand_assets", "brandmind_list_workspace_members", "brandmind_list_designs",
  "brandmind_get_plan", "brandmind_list_accounts", "brandmind_list_content",
  "brandmind_get_content", "brandmind_get_calendar", "brandmind_get_publishing_status",
  "brandmind_get_analytics_health", "brandmind_get_system_health",
  "brandmind_get_analytics", "brandmind_get_attention_items",
  "brandmind_list_connection_candidates", "brandmind_get_account_connection_link",
  "brandmind_check_account",
]);

const INTERNAL_WRITES = new Set([
  "brandmind_update_brand_profile", "brandmind_update_brand_identity",
  "brandmind_add_brand_knowledge", "brandmind_review_brand_knowledge",
  "brandmind_add_plan_ideas", "brandmind_create_campaign_plan",
  "brandmind_update_content", "brandmind_dismiss_failed_publish",
  "brandmind_sync_social_performance", "brandmind_connect_candidates",
  "brandmind_create_draft", "brandmind_generate_design",
]);

const EXTERNAL_WRITES = new Set([
  "brandmind_schedule_post", "brandmind_reschedule_post",
  "brandmind_cancel_schedule", "brandmind_retry_publish",
  "brandmind_upload_media", "brandmind_publish_now",
]);

const DESTRUCTIVE = new Set([
  "brandmind_delete_content", "brandmind_disconnect_account",
  "brandmind_update_brand_profile", "brandmind_update_brand_identity",
  "brandmind_update_content", "brandmind_cancel_schedule", "brandmind_dismiss_failed_publish",
  "brandmind_schedule_post", "brandmind_reschedule_post",
  "brandmind_retry_publish", "brandmind_publish_now",
  "brandmind_upload_media",
]);

export function publicationAnnotations(name: string) {
  if (READ_TOOLS.has(name)) {
    return { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
  }
  if (INTERNAL_WRITES.has(name)) {
    return { readOnlyHint: false, destructiveHint: DESTRUCTIVE.has(name), openWorldHint: false };
  }
  if (EXTERNAL_WRITES.has(name)) {
    return {
      readOnlyHint: false,
      destructiveHint: DESTRUCTIVE.has(name),
      openWorldHint: true,
    };
  }
  if (DESTRUCTIVE.has(name)) {
    return { readOnlyHint: false, destructiveHint: true, openWorldHint: false };
  }
  return { readOnlyHint: false, destructiveHint: true, openWorldHint: true };
}
