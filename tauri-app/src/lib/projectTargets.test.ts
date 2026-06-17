import { describe, expect, it } from "vitest";
import {
  buildProjectQuickTargetOptions,
  initialProjectTargetBrowserFolderId,
  parseProjectTargetValue,
  projectTargetBrowserTargets,
  projectTargetValueForCollection,
  projectTargetValueForFolder,
  rememberProjectTargetValue,
  selectedProjectTargetLabel,
  selectedProjectTargetOption,
} from "./projectTargets";
import type { ProjectTargetOption } from "../types/appUi";

const folderOption: ProjectTargetOption = {
  id: "folder-a",
  value: "folder:folder-a",
  kind: "folder",
  label: "Folder A",
  folderId: "folder-a",
  pathLabel: "Root / Folder A",
  selectable: true,
};

const collectionOption: ProjectTargetOption = {
  id: "collection-a",
  value: "collection:collection-a",
  kind: "collection",
  label: "Collection A",
  folderId: "folder-a",
  collectionId: "collection-a",
  selectable: true,
};

describe("project targets", () => {
  it("formats and parses target values", () => {
    expect(projectTargetValueForFolder("abc")).toBe("folder:abc");
    expect(projectTargetValueForCollection("xyz")).toBe("collection:xyz");
    expect(parseProjectTargetValue("abc")).toEqual({ kind: "folder", folderId: "abc" });
    expect(parseProjectTargetValue(" collection:xyz ")).toEqual({ kind: "collection", collectionId: "xyz" });
    expect(parseProjectTargetValue("folder:")).toBeNull();
  });

  it("merges quick target tags without duplicating options", () => {
    const resolveOption = (value: string | null | undefined) =>
      value === folderOption.value ? folderOption : value === collectionOption.value ? collectionOption : null;

    expect(
      buildProjectQuickTargetOptions(
        [
          { value: folderOption.value, tag: "default" },
          { value: folderOption.value, tag: "current" },
          { value: collectionOption.value, tag: "recent" },
          { value: "missing", tag: "recent" },
        ],
        resolveOption,
      ),
    ).toEqual([
      { ...folderOption, tags: ["default", "current"] },
      { ...collectionOption, tags: ["recent"] },
    ]);
  });

  it("moves remembered targets to the front", () => {
    const resolveOption = (value: string | null | undefined) => (value === collectionOption.value ? collectionOption : null);

    expect(rememberProjectTargetValue([folderOption.value, collectionOption.value], collectionOption.value, resolveOption, 3))
      .toEqual([collectionOption.value, folderOption.value]);
    expect(rememberProjectTargetValue([folderOption.value], "missing", resolveOption, 3)).toBeNull();
  });

  it("resolves dialog target selection and browser folders", () => {
    expect(selectedProjectTargetOption(collectionOption.value, [folderOption], [collectionOption])).toEqual(collectionOption);
    expect(selectedProjectTargetLabel(folderOption, "fallback")).toBe("Root / Folder A");
    expect(projectTargetBrowserTargets("folder-a", [folderOption, collectionOption])).toEqual([folderOption, collectionOption]);
    expect(initialProjectTargetBrowserFolderId(collectionOption, [folderOption])).toBe("folder-a");
    expect(initialProjectTargetBrowserFolderId(null, [folderOption])).toBe("folder-a");
  });
});
