import { describe, expect, it } from "vitest";
import {
  buildDetailLayoutCandidates,
  detailLayoutKey,
  fieldLayoutItemId,
  normalizeDetailLayoutItems,
  type DetailLayoutItemDraft,
} from "./projectDetailLayout";

describe("project detail layout", () => {
  it("builds candidates from visible inputs, timing, and custom fields", () => {
    expect(
      buildDetailLayoutCandidates({
        hasInputs: true,
        hasTiming: true,
        fields: [
          { id: "field-a", order: 90 },
          { id: "field-b" },
        ],
      }),
    ).toEqual([
      { id: "inputs", kind: "inputs", order: 10 },
      { id: "timing", kind: "timing", order: 20 },
      { id: "field:field-a", kind: "field", targetId: "field-a", order: 90 },
      { id: "field:field-b", kind: "field", targetId: "field-b", order: 40 },
    ]);
  });

  it("keeps submitted ordering, removes stale layout rows, and appends new candidates", () => {
    const source: DetailLayoutItemDraft[] = [
      { id: "field:stale", kind: "field", targetId: "stale", order: 1 },
      { id: "timing", kind: "timing", order: 2 },
      { id: "field:field-a", kind: "field", targetId: "field-a", order: 3 },
    ];
    const candidates = buildDetailLayoutCandidates({
      hasInputs: true,
      hasTiming: true,
      fields: [{ id: "field-a" }, { id: "field-b" }],
    });

    expect(normalizeDetailLayoutItems(source, candidates)).toEqual([
      { id: "timing", kind: "timing", order: 1 },
      { id: "field:field-a", kind: "field", targetId: "field-a", order: 2 },
      { id: "inputs", kind: "inputs", order: 3 },
      { id: "field:field-b", kind: "field", targetId: "field-b", order: 4 },
    ]);
  });

  it("uses stable keys for field layout items", () => {
    expect(fieldLayoutItemId("abc")).toBe("field:abc");
    expect(detailLayoutKey({ id: "field:abc", kind: "field", order: 1 })).toBe("field:abc");
    expect(detailLayoutKey({ id: "field:row", kind: "field", targetId: "abc", order: 1 })).toBe("field:abc");
  });
});
