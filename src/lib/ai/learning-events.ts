import { createClient } from "@/lib/supabase/server";

export const USER_LEARNING_EVENT_TYPES = ["approved", "rejected", "edited", "feedback"] as const;
export type UserLearningEventType = (typeof USER_LEARNING_EVENT_TYPES)[number];

export interface LearningEventInput {
  brandId: string;
  eventType: UserLearningEventType;
  contentItemId?: string | null;
  feedbackText?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
}

export function validateLearningEventInput(value: unknown): LearningEventInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("A learning event object is required.");
  }

  const input = value as Record<string, unknown>;
  if (typeof input.brandId !== "string" || !input.brandId.trim()) {
    throw new Error("brandId is required.");
  }
  if (typeof input.eventType !== "string" ||
      !USER_LEARNING_EVENT_TYPES.includes(input.eventType as UserLearningEventType)) {
    throw new Error("Unsupported learning event type.");
  }
  if (input.contentItemId != null &&
      (typeof input.contentItemId !== "string" || !input.contentItemId.trim())) {
    throw new Error("contentItemId must be a non-empty string when provided.");
  }
  if (input.feedbackText != null &&
      (typeof input.feedbackText !== "string" || input.feedbackText.length > 2000)) {
    throw new Error("feedbackText must be 2,000 characters or fewer.");
  }

  const allowedMetadataKeys = new Set(["platform", "objective", "format", "feedbackCategory", "rating"]);
  const rawMetadata = input.metadata == null ? {} : input.metadata;
  if (typeof rawMetadata !== "object" || Array.isArray(rawMetadata)) {
    throw new Error("metadata must be an object.");
  }
  const metadata: Record<string, string | number | boolean | null> = {};
  for (const [key, item] of Object.entries(rawMetadata as Record<string, unknown>)) {
    if (!allowedMetadataKeys.has(key)) continue;
    if (typeof item === "string") metadata[key] = item.slice(0, 120);
    else if (typeof item === "number" && Number.isFinite(item)) metadata[key] = item;
    else if (typeof item === "boolean" || item === null) metadata[key] = item;
  }
  if (typeof metadata.rating === "number" &&
      (!Number.isInteger(metadata.rating) || metadata.rating < 1 || metadata.rating > 5)) {
    throw new Error("rating must be an integer between 1 and 5.");
  }

  return {
    brandId: input.brandId.trim(),
    eventType: input.eventType as UserLearningEventType,
    contentItemId: input.contentItemId as string | null | undefined,
    feedbackText: input.feedbackText as string | null | undefined,
    metadata,
  };
}

/**
 * Record a compact, non-blocking signal for the future learning pipeline.
 * Generation must remain available even if the learning table is temporarily unavailable.
 */
export async function recordLearningEvent(
  input: Omit<LearningEventInput, "eventType"> & { eventType: string; eventSource?: "ai_workflow" | "user_action" | "publishing" | "analytics" },
): Promise<boolean> {
  try {
    const supabase = await createClient();
    const { data, error: authError } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    if (authError || !userId) return false;

    const { error } = await supabase.from("brandmind_learning_events").insert({
      brand_id: input.brandId,
      content_item_id: input.contentItemId ?? null,
      created_by: userId,
      event_type: input.eventType,
      event_source: input.eventSource ?? "user_action",
      feedback_text: input.feedbackText ?? null,
      metadata: input.metadata ?? {},
    });
    if (error) {
      console.warn("BrandMind learning event could not be recorded.");
      return false;
    }
    return true;
  } catch {
    console.warn("BrandMind learning event could not be recorded.");
    return false;
  }
}
