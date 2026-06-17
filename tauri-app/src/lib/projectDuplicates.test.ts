import { describe, expect, it } from "vitest";
import type { AddProjectSubmitPayload } from "../types/appUi";
import { buildProjectDuplicateIndex, duplicateProjectFromPayload, findExactDuplicateMatches } from "./projectDuplicates";

function draft(overrides: Partial<AddProjectSubmitPayload> = {}): AddProjectSubmitPayload {
  return {
    title: "Project",
    icon: "",
    createdAt: "2026-05-05T00:00:00.000Z",
    requestId: "",
    prompt: "same prompt",
    duration: "",
    model: "model-a",
    platform: "fal.ai",
    generationElapsed: "",
    sourceAccount: "",
    jsonPayload: "",
    resultAssets: [
      {
        id: "asset-1",
        name: "result.png",
        kind: "image",
        source: "https://example.com/result-a.png",
        originalSource: "https://example.com/result-a.png",
        sourceType: "url",
      },
    ],
    promptAssets: [],
    detailLayout: [],
    formFields: [],
    customFields: [],
    fieldLabels: {},
    ...overrides,
  };
}

describe("project duplicate detection", () => {
  it("matches exact duplicates from the same import source", () => {
    const first = duplicateProjectFromPayload("first", draft({ title: "First", importSource: "https://fal.ai/models/a?share=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa" }));
    const second = duplicateProjectFromPayload("second", draft({ title: "Renamed", importSource: "https://fal.ai/models/a?share=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa" }));

    expect(findExactDuplicateMatches(second, [first])).toEqual([first]);
  });

  it("treats identical prompts with different results as non-duplicates", () => {
    const first = duplicateProjectFromPayload("first", draft());
    const second = duplicateProjectFromPayload("second", draft({
      resultAssets: [
        {
          id: "asset-2",
          name: "result-b.png",
          kind: "image",
          source: "https://example.com/result-b.png",
          originalSource: "https://example.com/result-b.png",
          sourceType: "url",
        },
      ],
    }));

    const index = buildProjectDuplicateIndex([first, second]);
    expect(index.exactGroups).toHaveLength(0);
    expect(index.resultGroups).toHaveLength(0);
  });

  it("does not treat matching prompt-only drafts as exact duplicates", () => {
    const first = duplicateProjectFromPayload("first", draft({ resultAssets: [] }));
    const second = duplicateProjectFromPayload("second", draft({ resultAssets: [] }));

    const index = buildProjectDuplicateIndex([first, second]);
    expect(index.exactGroups).toHaveLength(0);
    expect(index.resultGroups).toHaveLength(0);
  });

  it("marks shared result assets as suspicious when the projects are not exact duplicates", () => {
    const first = duplicateProjectFromPayload("first", draft({ requestId: "request-a" }));
    const second = duplicateProjectFromPayload("second", draft({
      requestId: "request-b",
      prompt: "different prompt",
    }));

    const index = buildProjectDuplicateIndex([first, second]);
    expect(index.exactGroups).toHaveLength(0);
    expect(index.resultGroups).toHaveLength(1);
    expect(index.resultGroups[0].records.map((record) => record.id).sort()).toEqual(["first", "second"]);
  });
});
