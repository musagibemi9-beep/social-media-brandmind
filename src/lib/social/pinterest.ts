/** Pure Pinterest v5 OAuth, board, and image-Pin validation helpers. */
export const PINTEREST_SCOPES = [
  "user_accounts:read", "boards:read", "pins:read", "pins:write",
] as const;

export function pinterestBasicAuthorization(clientId: string, clientSecret: string): string {
  return "Basic " + Buffer.from(clientId + ":" + clientSecret).toString("base64");
}

export function parsePinterestGrantedScopes(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((s): s is string => typeof s === "string");
  if (typeof raw === "string") return raw.split(/[\s,]+/).filter(Boolean);
  return [];
}

export function isPinterestBoardId(value: unknown): value is string {
  return typeof value === "string" && /^\d{1,32}$/.test(value);
}

export function parsePinterestBoardList(raw: unknown) {
  const record = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const items = Array.isArray(record.items) ? record.items : [];
  return {
    items: items.filter((value): value is Record<string, unknown> =>
      !!value && typeof value === "object" && !Array.isArray(value) &&
      isPinterestBoardId((value as Record<string, unknown>).id) &&
      typeof (value as Record<string, unknown>).name === "string",
    ).map(item => ({ id: item.id as string, name: String(item.name).slice(0,180) })),
    bookmark: typeof record.bookmark === "string" && record.bookmark.length > 0
      ? record.bookmark : null,
  };
}

export function buildPinterestImagePin(input: {
  boardId: string; title: string; description: string; imageUrl: string;
}) {
  if (!isPinterestBoardId(input.boardId)) throw new Error("Choose a valid Pinterest board.");
  if (input.title.trim().length > 100) throw new Error("Pinterest Pin titles must be 100 characters or shorter.");
  if (input.description.length > 500) throw new Error("Pinterest Pin descriptions must be 500 characters or shorter.");
  const url = new URL(input.imageUrl);
  if (url.protocol !== "https:" || url.username || url.password || !/\.(jpg|jpeg|png)$/i.test(url.pathname)) {
    throw new Error("Pinterest requires a public HTTPS JPEG or PNG image URL.");
  }
  return {
    board_id: input.boardId,
    title: input.title.trim() || input.description.slice(0, 80).trim() || "BrandMind visual",
    description: input.description,
    media_source: { source_type: "image_url", url: url.toString(), is_standard: true },
  };
}
