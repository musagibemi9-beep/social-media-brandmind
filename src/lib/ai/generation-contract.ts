export const CONTENT_TASKS = ["ideas", "draft", "rewrite", "campaign"] as const;
export type ContentTask = typeof CONTENT_TASKS[number];

export type GeneratedBrandContent = {
  title: string;
  ideas: string[];
  caption: string;
  hashtags: string[];
  rationale: string;
  creativeDirections: string[];
  suggestedPlatforms: string[];
};

export type GeneratedContentValidation =
  | { valid: true; generated: GeneratedBrandContent }
  | { valid: false; reason: string };

export function boundedText(value: unknown, max: number, fallback = ""): string {
  return typeof value === "string" ? value.trim().slice(0, max) : fallback;
}

function boundedList(value: unknown, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string")
    .map((value) => boundedText(value, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

// Validate the model response before presenting it as usable BrandMind content.
// This never saves, schedules, or publishes the generated draft.
export function validateGeneratedBrandContent(
  payload: unknown,
  task: ContentTask,
): GeneratedContentValidation {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { valid: false, reason: "AI returned an invalid content structure." };
  }
  const data = payload as Record<string, unknown>;
  const generated: GeneratedBrandContent = {
    title: boundedText(data.title, 220),
    ideas: boundedList(data.ideas, 10, 1000),
    caption: boundedText(data.caption, 12000),
    hashtags: boundedList(data.hashtags, 30, 100),
    rationale: boundedText(data.rationale, 2500),
    creativeDirections: boundedList(data.creativeDirections, 12, 700),
    suggestedPlatforms: boundedList(data.suggestedPlatforms, 12, 100),
  };
  if (task === "ideas" || task === "campaign") {
    if (!generated.ideas.length && !generated.creativeDirections.length) {
      return { valid: false, reason: "AI did not return usable ideas. Please revise the brief." };
    }
  } else if (!generated.caption) {
    return { valid: false, reason: "AI did not return an editable caption. Please try again." };
  }
  return { valid: true, generated };
}

export function classifyAiProviderFailure(status: number): {
  status: number;
  code: string;
  error: string;
} {
  if (status === 429) return {
    status: 429, code: "AI_RATE_LIMITED",
    error: "AI usage is temporarily limited. Check the connected AI provider quota or try again later.",
  };
  if (status === 401) return {
    status: 503, code: "AI_PROVIDER_AUTH",
    error: "AI content generation is not configured correctly. The workspace administrator should check the provider connection.",
  };
  if (status === 403) return {
    status: 503, code: "AI_PROVIDER_PERMISSION",
    error: "The AI provider has not granted access to the configured model or feature.",
  };
  if (status === 400) return {
    status: 502, code: "AI_PROVIDER_REQUEST",
    error: "The hosted AI provider rejected the request. The exact reason is not verified; the administrator should check the configured model and request parameters. Use the local Content Studio writer instead.",
  };
  return {
    status: 502, code: "AI_PROVIDER_ERROR",
    error: "AI content generation is temporarily unavailable. Your draft has not been changed.",
  };
}
