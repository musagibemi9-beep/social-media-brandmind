import { describe, expect, it } from "vitest";

interface KnowledgeRecord { id: string; review_status: string; content: string }

function approvedKnowledge(records: KnowledgeRecord[]) {
  return records.filter((record) => record.review_status === "approved");
}

describe("approvedKnowledge", () => {
  it("excludes pending and rejected records", () => {
    const result = approvedKnowledge([
      { id: "approved", review_status: "approved", content: "Use this" },
      { id: "pending", review_status: "pending", content: "Review first" },
      { id: "rejected", review_status: "rejected", content: "Do not use" },
    ]);
    expect(result.map((item) => item.id)).toEqual(["approved"]);
  });
});
