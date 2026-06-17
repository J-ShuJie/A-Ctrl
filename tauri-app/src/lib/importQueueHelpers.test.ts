import { describe, expect, it } from "vitest";
import {
  nearbyImportItemColors,
  nextAvailableImportItemColor,
  sourceTextRangeForImportItem,
  sourceTextWithoutImportItems,
} from "./importQueueHelpers";

describe("sourceTextRangeForImportItem", () => {
  it("uses a valid source span before falling back to the first matching source text", () => {
    const repeated = "https://fal.ai/models/example?share=11111111-1111-1111-1111-111111111111";
    const sourceText = `${repeated}\n\n${repeated}`;
    const secondStart = sourceText.lastIndexOf(repeated);

    const range = sourceTextRangeForImportItem(sourceText, {
      source: repeated,
      spanStart: secondStart,
      spanEnd: secondStart + repeated.length,
    });

    expect(range).toEqual({
      start: secondStart,
      end: secondStart + repeated.length,
    });
  });

  it("falls back to the first matching source text when the stored span no longer matches", () => {
    const sourceText = "prefix https://example.com/a suffix";
    const source = "https://example.com/a";

    const range = sourceTextRangeForImportItem(sourceText, {
      source,
      spanStart: 0,
      spanEnd: source.length,
    });

    expect(range).toEqual({
      start: sourceText.indexOf(source),
      end: sourceText.indexOf(source) + source.length,
    });
  });
});

describe("sourceTextWithoutImportItems", () => {
  it("removes duplicate source items by their own spans instead of always deleting the first copy", () => {
    const first = "https://example.com/a";
    const second = "https://example.com/a";
    const sourceText = `${first}\n---\n${second}`;
    const secondStart = sourceText.lastIndexOf(second);

    const nextText = sourceTextWithoutImportItems(sourceText, [
      {
        source: second,
        spanStart: secondStart,
        spanEnd: secondStart + second.length,
      },
    ]);

    expect(nextText).toBe(`${first}\n---\n`);
  });

  it("removes multiple ranges from right to left so earlier ranges remain valid", () => {
    const sourceText = "one | two | three";

    const nextText = sourceTextWithoutImportItems(sourceText, [
      { source: "one", spanStart: 0, spanEnd: 3 },
      { source: "three", spanStart: 12, spanEnd: 17 },
    ]);

    expect(nextText).toBe(" | two | ");
  });

  it("leaves source text unchanged when no item range can be found", () => {
    const sourceText = "one | two | three";

    const nextText = sourceTextWithoutImportItems(sourceText, [
      {
        source: "missing",
        spanStart: 0,
        spanEnd: 7,
      },
    ]);

    expect(nextText).toBe(sourceText);
  });
});

describe("import queue colors", () => {
  it("returns nearby colors only inside the local label window", () => {
    const colors = nearbyImportItemColors(20, [
      { labelNumber: 9, color: "#111111" },
      { labelNumber: 10, color: "#222222" },
      { labelNumber: 20, color: "#333333" },
      { labelNumber: 30, color: "#444444" },
      { labelNumber: 31, color: "#555555" },
    ]);

    expect(colors).toEqual(["#222222", "#333333", "#444444"]);
  });

  it("does not reuse already assigned colors", () => {
    const usedColors = new Set(["#4e79a7", "#f28e2b"]);

    const color = nextAvailableImportItemColor(usedColors);

    expect(color).toBe("#59a14f");
    expect(usedColors.has(color)).toBe(true);
  });

  it("skips a near preset color when choosing against nearby colors", () => {
    const usedColors = new Set(["#4e79a7"]);

    const color = nextAvailableImportItemColor(usedColors, ["#f28e2b"]);

    expect(color).toBe("#59a14f");
    expect(usedColors.has(color)).toBe(true);
  });
});
