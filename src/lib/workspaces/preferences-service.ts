import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface UserPreferencesRecord {
  userId: string;
  workspaceId: string | null;
  role: string | null;
  businessCategory: string | null;
  objectives: string[];
  challenges: string[];
  existingTools: string[];
  targetPlatforms: string[];
  experienceLevel: string | null;
  preferredWorkflows: string[];
  automationPreference: string | null;
  pinnedToolIds: string[];
  hiddenToolIds: string[];
  toolOrderIds: string[];
  cseOptOut: boolean;
  dismissedRecKeys: string[];
  updatedAt: string | null;
}

const cleanStringArray = (val: unknown, max = 50): string[] =>
  Array.isArray(val)
    ? [...new Set(val.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((s) => s.trim().slice(0, 80)))].slice(0, max)
    : [];

const cleanOptionalString = (val: unknown, max = 80): string | null =>
  typeof val === "string" && val.trim() ? val.trim().slice(0, max) : null;

export async function getUserPreferencesForCurrentUser(): Promise<UserPreferencesRecord | null> {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  const { data: row } = await supabase
    .from("arstar_user_preferences")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  const meta = user.user_metadata ?? {};
  return {
    userId: user.id,
    workspaceId: row?.workspace_id ?? null,
    role: row?.role ?? cleanOptionalString(meta.arstar_profile_role),
    businessCategory: row?.business_category ?? cleanOptionalString(meta.arstar_business_category),
    objectives: Array.isArray(row?.objectives) ? row.objectives : cleanStringArray(meta.arstar_profile_goals),
    challenges: Array.isArray(row?.challenges) ? row.challenges : cleanStringArray(meta.arstar_current_challenges),
    existingTools: Array.isArray(row?.existing_tools) ? row.existing_tools : cleanStringArray(meta.arstar_profile_tools),
    targetPlatforms: Array.isArray(row?.target_platforms) ? row.target_platforms : cleanStringArray(meta.arstar_profile_channels),
    experienceLevel: row?.experience_level ?? cleanOptionalString(meta.arstar_experience_level),
    preferredWorkflows: Array.isArray(row?.preferred_workflows) ? row.preferred_workflows : cleanStringArray(meta.arstar_preferred_workflows),
    automationPreference: row?.automation_preference ?? cleanOptionalString(meta.arstar_automation_preference),
    pinnedToolIds: Array.isArray(row?.pinned_tool_ids) ? row.pinned_tool_ids : [],
    hiddenToolIds: Array.isArray(row?.hidden_tool_ids) ? row.hidden_tool_ids : [],
    toolOrderIds: Array.isArray(row?.tool_order_ids) ? row.tool_order_ids : [],
    cseOptOut: Boolean(row?.cse_opt_out),
    dismissedRecKeys: Array.isArray(row?.dismissed_rec_keys) ? row.dismissed_rec_keys : [],
    updatedAt: row?.updated_at ?? null,
  };
}

export async function upsertUserPreferences(
  userId: string,
  patch: Partial<{
    workspaceId: string | null;
    role: string | null;
    businessCategory: string | null;
    objectives: string[];
    challenges: string[];
    existingTools: string[];
    targetPlatforms: string[];
    experienceLevel: string | null;
    preferredWorkflows: string[];
    automationPreference: string | null;
    pinnedToolIds: string[];
    hiddenToolIds: string[];
    toolOrderIds: string[];
    cseOptOut: boolean;
    dismissedRecKeys: string[];
  }>,
): Promise<UserPreferencesRecord> {
  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("arstar_user_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  const nextRow = {
    user_id: userId,
    workspace_id: patch.workspaceId !== undefined ? patch.workspaceId : (existing?.workspace_id ?? null),
    role: patch.role !== undefined ? cleanOptionalString(patch.role) : (existing?.role ?? null),
    business_category: patch.businessCategory !== undefined ? cleanOptionalString(patch.businessCategory) : (existing?.business_category ?? null),
    objectives: patch.objectives !== undefined ? cleanStringArray(patch.objectives) : (existing?.objectives ?? []),
    challenges: patch.challenges !== undefined ? cleanStringArray(patch.challenges) : (existing?.challenges ?? []),
    existing_tools: patch.existingTools !== undefined ? cleanStringArray(patch.existingTools) : (existing?.existing_tools ?? []),
    target_platforms: patch.targetPlatforms !== undefined ? cleanStringArray(patch.targetPlatforms) : (existing?.target_platforms ?? []),
    experience_level: patch.experienceLevel !== undefined ? cleanOptionalString(patch.experienceLevel) : (existing?.experience_level ?? null),
    preferred_workflows: patch.preferredWorkflows !== undefined ? cleanStringArray(patch.preferredWorkflows) : (existing?.preferred_workflows ?? []),
    automation_preference: patch.automationPreference !== undefined ? cleanOptionalString(patch.automationPreference) : (existing?.automation_preference ?? null),
    pinned_tool_ids: patch.pinnedToolIds !== undefined ? cleanStringArray(patch.pinnedToolIds) : (existing?.pinned_tool_ids ?? []),
    hidden_tool_ids: patch.hiddenToolIds !== undefined ? cleanStringArray(patch.hiddenToolIds) : (existing?.hidden_tool_ids ?? []),
    tool_order_ids: patch.toolOrderIds !== undefined ? cleanStringArray(patch.toolOrderIds) : (existing?.tool_order_ids ?? []),
    cse_opt_out: patch.cseOptOut !== undefined ? Boolean(patch.cseOptOut) : Boolean(existing?.cse_opt_out),
    dismissed_rec_keys: patch.dismissedRecKeys !== undefined ? cleanStringArray(patch.dismissedRecKeys, 100) : (existing?.dismissed_rec_keys ?? []),
    updated_at: new Date().toISOString(),
  };

  const { data: saved, error } = await admin
    .from("arstar_user_preferences")
    .upsert(nextRow, { onConflict: "user_id" })
    .select("*")
    .single();

  if (error || !saved) {
    throw new Error(error?.message || "Unable to persist user preferences.");
  }

  return {
    userId: saved.user_id,
    workspaceId: saved.workspace_id ?? null,
    role: saved.role ?? null,
    businessCategory: saved.business_category ?? null,
    objectives: saved.objectives ?? [],
    challenges: saved.challenges ?? [],
    existingTools: saved.existing_tools ?? [],
    targetPlatforms: saved.target_platforms ?? [],
    experienceLevel: saved.experience_level ?? null,
    preferredWorkflows: saved.preferred_workflows ?? [],
    automationPreference: saved.automation_preference ?? null,
    pinnedToolIds: saved.pinned_tool_ids ?? [],
    hiddenToolIds: saved.hidden_tool_ids ?? [],
    toolOrderIds: saved.tool_order_ids ?? [],
    cseOptOut: Boolean(saved.cse_opt_out),
    dismissedRecKeys: saved.dismissed_rec_keys ?? [],
    updatedAt: saved.updated_at ?? null,
  };
}
