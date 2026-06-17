import { describe, expect, it } from "vitest";
import {
  appendPlainTextValues,
  hasImportedFile,
  inferAssetKind,
  partitionAssetSourcesFromText,
  resultAssetNameFromSource,
  resultSourceType,
  splitDroppedText,
  toSubmitAssetDraft,
  type ProjectAssetDraft,
} from "./projectAssetDrafts";

function asset(overrides: Partial<ProjectAssetDraft> = {}): ProjectAssetDraft {
  return {
    id: "asset-1",
    name: "asset.png",
    kind: "image",
    source: "",
    sourceType: "text",
    ...overrides,
  };
}

describe("project asset drafts", () => {
  it("infers asset kind and source type from source strings", () => {
    expect(inferAssetKind("out.mp4")).toBe("video");
    expect(inferAssetKind("payload.json")).toBe("json");
    expect(inferAssetKind("image.webp")).toBe("image");
    expect(inferAssetKind("unknown", "video")).toBe("video");

    expect(resultSourceType("https://example.com/a.png")).toBe("url");
    expect(resultSourceType("C:\\tmp\\a.png")).toBe("file");
    expect(resultSourceType("folder/a.png")).toBe("file");
    expect(resultSourceType("plain text")).toBe("text");
  });

  it("partitions dropped text into asset sources and retained text", () => {
    expect(
      partitionAssetSourcesFromText("hello\nhttps://example.com/a.png\nC:\\tmp\\b.json\nworld"),
    ).toEqual({
      assetSources: ["https://example.com/a.png", "C:\\tmp\\b.json"],
      text: "hello\nworld",
    });
  });

  it("normalizes dropped text and appends plain text values", () => {
    expect(splitDroppedText("# comment\n file.png \n\nhttps://example.com/a.png")).toEqual([
      "file.png",
      "https://example.com/a.png",
    ]);
    expect(appendPlainTextValues("one\n", [" two ", ""])).toBe("one\ntwo");
    expect(appendPlainTextValues("", [" two "])).toBe("two");
  });

  it("detects imported files and builds submit drafts", () => {
    expect(hasImportedFile(asset({ source: "C:\\tmp\\a.png", sourceType: "file" }))).toBe(true);
    expect(hasImportedFile(asset({ source: "https://example.com/a.png", sourceType: "url" }))).toBe(false);
    expect(
      toSubmitAssetDraft(
        asset({
          source: "https://example.com/a.png",
          originalSource: "https://example.com/a.png",
          localSourcePath: "C:\\tmp\\downloaded.png",
          transferState: "success",
          previewUrl: "asset://preview",
        }),
      ),
    ).toMatchObject({
      source: "C:\\tmp\\downloaded.png",
      originalSource: "https://example.com/a.png",
    });
  });

  it("extracts a usable file name from local and remote sources", () => {
    expect(resultAssetNameFromSource("C:\\tmp\\file.png")).toBe("file.png");
    expect(resultAssetNameFromSource("https://example.com/file.png?x=1")).toBe("file.png");
  });
});
