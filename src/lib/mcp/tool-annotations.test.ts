import { describe, expect, it } from "vitest";
import { publicationAnnotations } from "./tool-annotations";

describe("MCP public listing tool hints", () => {
  it("marks all genuine reads as read-only", () => {
    for (const name of ["brandmind_profile", "brandmind_get_content", "brandmind_get_system_health"]) {
      expect(publicationAnnotations(name)).toEqual({
        readOnlyHint: true, destructiveHint: false, openWorldHint: false,
      });
    }
  });

  it("never labels content creation or administrative changes read-only", () => {
    for (const name of ["brandmind_create_draft", "brandmind_update_brand_profile", "brandmind_sync_social_performance"]) {
      expect(publicationAnnotations(name).readOnlyHint).toBe(false);
      expect(publicationAnnotations(name).openWorldHint).toBe(false);
    }
  });

  it("marks public social publishing and media uploads open-world and potentially irreversible", () => {
    for (const name of ["brandmind_publish_now", "brandmind_retry_publish", "brandmind_schedule_post", "brandmind_upload_media", "brandmind_cancel_schedule"]) {
      expect(publicationAnnotations(name)).toEqual({
        readOnlyHint: false, destructiveHint: true, openWorldHint: true,
      });
    }
  });

  it("marks destructive internal changes as destructive", () => {
    for (const name of ["brandmind_delete_content", "brandmind_disconnect_account", "brandmind_update_brand_profile", "brandmind_update_brand_identity", "brandmind_update_content", "brandmind_dismiss_failed_publish"]) {
      expect(publicationAnnotations(name)).toEqual({
        readOnlyHint: false, destructiveHint: true, openWorldHint: false,
      });
    }
  });

  it("does not treat unknown tools as safe reads", () => {
    expect(publicationAnnotations("brandmind_future_action")).toEqual({
      readOnlyHint: false, destructiveHint: true, openWorldHint: true,
    });
  });
});
