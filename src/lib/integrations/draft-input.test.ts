import { describe, expect, it } from "vitest";
import { parseDraftInput } from "./draft-input";

const valid = { brandId:"9d9a904f-26e5-45ac-9212-150b567550d2", title:"Launch", caption:"Our announcement" };
describe("BrandMind external draft input", () => {
  it("always accepts a legitimate draft shape", () => {
    const result = parseDraftInput(valid);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.mediaUrls).toEqual([]);
  });
  it("rejects unsafe or malformed media paths", () => {
    expect(parseDraftInput({...valid, mediaUrls:["javascript:alert(1)"]}).ok).toBe(false);
    expect(parseDraftInput({...valid, mediaUrls:["http://insecure.example/image.png"]}).ok).toBe(false);
  });
  it("rejects an empty brand or unbounded text", () => {
    expect(parseDraftInput({...valid, brandId:""}).ok).toBe(false);
    expect(parseDraftInput({...valid, caption:"a".repeat(10001)}).ok).toBe(false);
  });
  it("ignores attempts to force published status", () => {
    const result = parseDraftInput({...valid, status:"published", scheduledAt:"2026-12-01T00:00:00Z"});
    expect(result.ok).toBe(true);
    if(result.ok) expect("status" in result.value).toBe(false);
  });
});
