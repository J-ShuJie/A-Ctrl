import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useComparisonViewStore } from "./comparisonView";
import type { WorkspacePaneState } from "../types/appUi";

function makePaneState(overrides: Partial<WorkspacePaneState> = {}): WorkspacePaneState {
  return {
    sidebarMode: "all",
    isNavCollapsed: false,
    isSecondCollapsed: false,
    selectedFolderId: null,
    selectedCollectionId: null,
    selectedRecordId: null,
    navQuery: "",
    secondQuery: "",
    collapsedFolderIds: [],
    expandedCollectionIds: [],
    batchSelectionKeys: [],
    ...overrides,
  };
}

describe("comparison view store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("opens with cloned pane state so compare panes do not mutate the source state", () => {
    const store = useComparisonViewStore();
    const source = makePaneState({
      sidebarMode: "folder",
      isNavCollapsed: true,
      isSecondCollapsed: true,
      selectedFolderId: "folder-a",
      selectedRecordId: "record-a",
      navQuery: "left search",
      collapsedFolderIds: ["folder-root"],
      expandedCollectionIds: ["collection-a"],
      batchSelectionKeys: ["project:record-a"],
    });

    store.open(source);
    store.updatePane("left", {
      navQuery: "changed in compare",
      collapsedFolderIds: [...store.panes.left.collapsedFolderIds, "folder-child"],
    });

    expect(source.navQuery).toBe("left search");
    expect(store.panes.left.isNavCollapsed).toBe(true);
    expect(store.panes.left.isSecondCollapsed).toBe(true);
    expect(source.collapsedFolderIds).toEqual(["folder-root"]);
    expect(source.batchSelectionKeys).toEqual(["project:record-a"]);
    expect(store.panes.left.navQuery).toBe("changed in compare");
    expect(store.panes.left.collapsedFolderIds).toEqual(["folder-root", "folder-child"]);
  });

  it("keeps left and right pane state independent", () => {
    const store = useComparisonViewStore();

    store.open(
      makePaneState({ selectedRecordId: "record-left", navQuery: "left", isNavCollapsed: true }),
      makePaneState({ selectedRecordId: "record-right", navQuery: "right", isSecondCollapsed: true }),
    );
    store.updatePane("right", {
      isNavCollapsed: false,
      selectedRecordId: "record-right-next",
      expandedCollectionIds: ["collection-right"],
      batchSelectionKeys: ["project:record-right-next"],
    });

    expect(store.panes.left.selectedRecordId).toBe("record-left");
    expect(store.panes.left.isNavCollapsed).toBe(true);
    expect(store.panes.left.isSecondCollapsed).toBe(false);
    expect(store.panes.left.expandedCollectionIds).toEqual([]);
    expect(store.panes.left.batchSelectionKeys).toEqual([]);
    expect(store.panes.right.selectedRecordId).toBe("record-right-next");
    expect(store.panes.right.isNavCollapsed).toBe(false);
    expect(store.panes.right.isSecondCollapsed).toBe(true);
    expect(store.panes.right.expandedCollectionIds).toEqual(["collection-right"]);
    expect(store.panes.right.batchSelectionKeys).toEqual(["project:record-right-next"]);
  });

  it("resets omitted panes when compare view opens again", () => {
    const store = useComparisonViewStore();

    store.open(makePaneState({ navQuery: "first" }), makePaneState({ navQuery: "stale right" }));
    store.close();
    store.open(makePaneState({ navQuery: "second" }));

    expect(store.activePaneId).toBe("left");
    expect(store.panes.left.navQuery).toBe("second");
    expect(store.panes.right.navQuery).toBe("");
    expect(store.panes.right.selectedRecordId).toBeNull();
    expect(store.panes.right.batchSelectionKeys).toEqual([]);
  });

  it("returns the opposite pane id", () => {
    const store = useComparisonViewStore();

    expect(store.otherPaneId("left")).toBe("right");
    expect(store.otherPaneId("right")).toBe("left");
  });
});
