import { defineStore } from "pinia";
import type { WorkspacePaneId, WorkspacePaneState } from "../types/appUi";

function createPaneState(): WorkspacePaneState {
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
  };
}

function clonePaneState(pane: WorkspacePaneState): WorkspacePaneState {
  return {
    sidebarMode: pane.sidebarMode,
    isNavCollapsed: pane.isNavCollapsed,
    isSecondCollapsed: pane.isSecondCollapsed,
    selectedFolderId: pane.selectedFolderId,
    selectedCollectionId: pane.selectedCollectionId,
    selectedRecordId: pane.selectedRecordId,
    navQuery: pane.navQuery,
    secondQuery: pane.secondQuery,
    collapsedFolderIds: [...pane.collapsedFolderIds],
    expandedCollectionIds: [...pane.expandedCollectionIds],
    batchSelectionKeys: [...pane.batchSelectionKeys],
  };
}

function otherPaneId(paneId: WorkspacePaneId): WorkspacePaneId {
  return paneId === "left" ? "right" : "left";
}

export const useComparisonViewStore = defineStore("comparisonView", {
  state: () => ({
    isOpen: false,
    activePaneId: "left" as WorkspacePaneId,
    panes: {
      left: createPaneState(),
      right: createPaneState(),
    } satisfies Record<WorkspacePaneId, WorkspacePaneState>,
  }),
  actions: {
    open(leftPane?: WorkspacePaneState, rightPane?: WorkspacePaneState) {
      this.activePaneId = "left";
      this.panes.left = leftPane ? clonePaneState(leftPane) : createPaneState();
      this.panes.right = rightPane ? clonePaneState(rightPane) : createPaneState();
      this.isOpen = true;
    },
    close() {
      this.isOpen = false;
    },
    toggle(leftPane?: WorkspacePaneState, rightPane?: WorkspacePaneState) {
      if (this.isOpen) {
        this.close();
        return;
      }

      this.open(leftPane, rightPane);
    },
    setActivePane(paneId: WorkspacePaneId) {
      this.activePaneId = paneId;
    },
    updatePane(paneId: WorkspacePaneId, patch: Partial<WorkspacePaneState>) {
      this.panes[paneId] = {
        ...this.panes[paneId],
        ...patch,
      };
    },
    replacePane(paneId: WorkspacePaneId, pane: WorkspacePaneState) {
      this.panes[paneId] = clonePaneState(pane);
    },
    otherPaneId,
  },
});
