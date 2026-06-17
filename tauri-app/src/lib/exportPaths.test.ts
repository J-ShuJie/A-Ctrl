import { describe, expect, it } from "vitest";
import { reserveUniqueExportName } from "./exportPaths";

describe("reserveUniqueExportName", () => {
  it("adds sequence numbers only when names collide", () => {
    const usedNames = new Set<string>();

    expect(reserveUniqueExportName("Project", usedNames)).toBe("Project");
    expect(reserveUniqueExportName("Project", usedNames)).toBe("Project (2)");
    expect(reserveUniqueExportName("Project", usedNames)).toBe("Project (3)");
  });

  it("preserves the requested file extension while numbering", () => {
    const usedNames = new Set<string>();

    expect(reserveUniqueExportName("Project.docx", usedNames, { extension: ".docx" })).toBe("Project.docx");
    expect(reserveUniqueExportName("Project.docx", usedNames, { extension: ".docx" })).toBe("Project (2).docx");
  });

  it("sanitizes unsafe path characters before reserving", () => {
    const usedNames = new Set<string>();

    expect(reserveUniqueExportName("A/B:C", usedNames)).toBe("A B C");
  });
});
