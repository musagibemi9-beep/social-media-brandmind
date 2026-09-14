export interface AiGenerationInput {
  systemInstruction: string;
  userPrompt: string;
}

export interface AiGenerationResult {
  text: string;
  model: string;
}

const DEFAULT_MODEL = "gemini-3.8-flash";

export async function generateWithGemini(input: AiGenerationInput): Promise<AiGenerationResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini API key is not configured.");

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: input.systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: input.userPrompt }] }],
        generationConfig: { temperature: 0.7 },
      }),
      cache: "no-store",
    },
  );

  if (!response.ok) throw new Error(`Gemini request failed (${response.status}).`);
  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
  if (!text) throw new Error("Gemini returned no generated content.");

  return { text, model };
}
