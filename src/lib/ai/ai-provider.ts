import type { BrandContext } from "@/lib/brand/brand-context";

export type ContentPlatform = "facebook" | "instagram" | "linkedin" | "bluesky";

export interface ContentGenerationInput {
  sourceTitle?: string | null;
  sourceContent: string;
  sourceUrl?: string | null;
  platform?: ContentPlatform;
  objective?: string;
  format?: string;
}

export interface GeneratedContent {
  title: string;
  caption: string;
  hashtags: string[];
  rationale: string;
}

export interface AiProvider {
  generateContent(input: ContentGenerationInput, context: BrandContext): Promise<GeneratedContent>;
}

function compactContext(context: BrandContext): string {
  return JSON.stringify({
    brand: context.brand,
    identity: context.identity,
    knowledge: context.knowledge.map((item) => ({
      title: item.title,
      type: item.knowledgeType,
      content: item.content,
      sourceUrl: item.sourceUrl,
    })),
  });
}

export class OpenAICompatibleProvider implements AiProvider {
  constructor(private readonly apiKey: string, private readonly model = "gpt-5-mini") {}

  async generateContent(input: ContentGenerationInput, context: BrandContext): Promise<GeneratedContent> {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.7,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: [
              "You are BrandMind's brand-safe social content engine.",
              "Use only the supplied approved Brand Brain context and source material.",
              "Do not invent facts, claims, statistics, services, partnerships, or brand rules.",
              "Respect prohibited vocabulary and identity rules.",
              "Return valid JSON with title, caption, hashtags (array of strings), and rationale.",
              `Approved Brand Brain context: ${compactContext(context)}`,
            ].join("\n\n"),
          },
          {
            role: "user",
            content: JSON.stringify(input),
          },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`AI provider request failed (${response.status}).`);
    }

    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error("AI provider returned no content.");

    let parsed: Partial<GeneratedContent>;
    try {
      parsed = JSON.parse(content) as Partial<GeneratedContent>;
    } catch {
      throw new Error("AI provider returned invalid JSON.");
    }

    if (!parsed.title || !parsed.caption || !Array.isArray(parsed.hashtags) || !parsed.rationale) {
      throw new Error("AI provider returned an incomplete content result.");
    }

    return {
      title: parsed.title,
      caption: parsed.caption,
      hashtags: parsed.hashtags.filter((item): item is string => typeof item === "string"),
      rationale: parsed.rationale,
    };
  }
}

export function getAiProvider(): AiProvider {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("AI is not configured. Add OPENAI_API_KEY on the server.");
  return new OpenAICompatibleProvider(apiKey, process.env.OPENAI_MODEL || "gpt-5-mini");
}
