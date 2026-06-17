import { describe, expect, it } from "vitest";
import { assetReuseOccurrenceId, buildAssetReuseIndex } from "./assetReuse";
import type { AssetAttachment, GenerationRecord } from "../types/library";

function asset(overrides: Partial<AssetAttachment>): AssetAttachment {
  return {
    id: overrides.id ?? "asset-1",
    name: overrides.name ?? "asset.png",
    kind: overrides.kind ?? "image",
    role: overrides.role ?? "input",
    source: overrides.source ?? "",
    status: overrides.status ?? "imported",
    ...overrides,
  };
}

function record(overrides: Partial<GenerationRecord>): GenerationRecord {
  return {
    id: overrides.id ?? "record-1",
    sessionId: overrides.sessionId ?? "session-1",
    title: overrides.title ?? "Project",
    createdAt: overrides.createdAt ?? "2026-05-01T10:00:00.000Z",
    lastViewedAt: overrides.lastViewedAt ?? "2026-05-01T10:00:00.000Z",
    model: overrides.model ?? "model",
    platform: overrides.platform ?? "",
    requestId: overrides.requestId ?? "",
    prompt: overrides.prompt ?? "",
    seed: overrides.seed ?? "",
    duration: overrides.duration ?? "",
    costUsd: overrides.costUsd ?? 0,
    costLabel: overrides.costLabel ?? "",
    tags: overrides.tags ?? [],
    status: overrides.status ?? "draft",
    poster: overrides.poster ?? {
      background: "",
      glow: "",
      label: "",
    },
    inputs: overrides.inputs ?? [],
    outputs: overrides.outputs ?? [],
    formFields: overrides.formFields,
    extraFields: overrides.extraFields ?? [],
    notes: overrides.notes ?? "",
  };
}

describe("asset reuse index", () => {
  it("groups checksum matches across records", () => {
    const index = buildAssetReuseIndex([
      record({
        id: "record-a",
        inputs: [asset({ id: "input-a", checksum: "ABC", kind: "image" })],
      }),
      record({
        id: "record-b",
        outputs: [asset({ id: "output-b", checksum: "abc", kind: "image", role: "output" })],
      }),
    ]);

    expect(index.groups).toHaveLength(1);
    expect(index.groups[0].confidence).toBe("strong");
    expect(index.groups[0].recordCount).toBe(2);
    expect(index.groups[0].inputCount).toBe(1);
    expect(index.groups[0].outputCount).toBe(1);
  });

  it("groups remote original sources without dropping query parameters", () => {
    const index = buildAssetReuseIndex([
      record({
        id: "record-a",
        inputs: [asset({ id: "input-a", originalSource: "HTTPS://Example.com/file.png?token=a" })],
      }),
      record({
        id: "record-b",
        inputs: [asset({ id: "input-b", source: "https://example.com/file.png?token=a" })],
      }),
      record({
        id: "record-c",
        inputs: [asset({ id: "input-c", source: "https://example.com/file.png?token=b" })],
      }),
    ]);

    expect(index.groups).toHaveLength(1);
    expect(index.groups[0].occurrences.map((occurrence) => occurrence.recordId).sort()).toEqual([
      "record-a",
      "record-b",
    ]);
  });

  it("does not group by relative path alone", () => {
    const index = buildAssetReuseIndex([
      record({
        id: "record-a",
        inputs: [asset({ id: "input-a", relativePath: "inputs/source.png" })],
      }),
      record({
        id: "record-b",
        inputs: [asset({ id: "input-b", relativePath: "inputs/source.png" })],
      }),
    ]);

    expect(index.groups).toHaveLength(0);
  });

  it("uses form field assets instead of double-counting mirrored extra fields", () => {
    const shared = asset({
      id: "field-asset",
      checksum: "field-checksum",
    });
    const index = buildAssetReuseIndex([
      record({
        id: "record-a",
        formFields: [{ id: "field-a", label: "Field A", value: "", assets: [shared] }],
        extraFields: [{ id: "field-a", label: "Field A", value: "", assets: [shared] }],
      }),
      record({
        id: "record-b",
        inputs: [asset({ id: "input-b", checksum: "field-checksum" })],
      }),
    ]);

    expect(index.groups).toHaveLength(1);
    expect(index.groups[0].occurrenceCount).toBe(2);
    expect(index.groups[0].fieldCount).toBe(1);
  });

  it("indexes occurrence ids for selected asset lookup", () => {
    const index = buildAssetReuseIndex([
      record({
        id: "record-a",
        inputs: [asset({ id: "input-a", checksum: "same" })],
      }),
      record({
        id: "record-b",
        inputs: [asset({ id: "input-b", checksum: "same" })],
      }),
    ]);

    const group = index.groupByOccurrenceId[assetReuseOccurrenceId("record-a", "input", "input-a")];
    expect(group?.recordCount).toBe(2);
  });
});
