/** Bluesky app.bsky.feed.post text limits (graphemes and UTF-8 bytes). */
export const BLUESKY_MAX_GRAPHEMES = 300;
export const BLUESKY_MAX_BYTES = 3000;

export function countBlueskyGraphemes(value: string): number {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(value)).length;
  }
  // Conservative fallback: may overcount some emoji, but cannot exceed-limit posts.
  return Array.from(value).length;
}

export function inspectBlueskyText(text: string) {
  const graphemes = countBlueskyGraphemes(text);
  const bytes = new TextEncoder().encode(text).length;
  const error = graphemes > BLUESKY_MAX_GRAPHEMES
    ? `Bluesky allows up to ${BLUESKY_MAX_GRAPHEMES} characters per post (including hashtags and links). This post has ${graphemes}.`
    : bytes > BLUESKY_MAX_BYTES
      ? `Bluesky allows up to ${BLUESKY_MAX_BYTES} UTF-8 bytes per post. This post uses ${bytes} bytes.`
      : null;
  return { graphemes, bytes, valid: error === null, error };
}
