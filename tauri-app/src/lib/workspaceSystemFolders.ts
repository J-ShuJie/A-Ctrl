import type { FolderNode, WorkspaceSnapshot } from "../types/library";
import { cloneWorkspaceSnapshot } from "./workspacePersistence";

export const UNCATEGORIZED_FOLDER_ID = "__uncategorized__";
export const UNCATEGORIZED_FOLDER_NAME = "暂未分类";

export function createUncategorizedFolder(): FolderNode {
  return {
    id: UNCATEGORIZED_FOLDER_ID,
    name: UNCATEGORIZED_FOLDER_NAME,
    parentId: null,
    order: -1000,
    linkedProjectIds: [],
    status: "active",
  };
}

export function ensureUncategorizedFolder(snapshot: WorkspaceSnapshot) {
  const existingFolder = snapshot.folders.find((folder) => folder.id === UNCATEGORIZED_FOLDER_ID);
  if (!existingFolder) {
    snapshot.folders.unshift(createUncategorizedFolder());
    return snapshot;
  }

  existingFolder.name = UNCATEGORIZED_FOLDER_NAME;
  existingFolder.parentId = null;
  existingFolder.status = "active";
  existingFolder.linkedProjectIds = Array.isArray(existingFolder.linkedProjectIds)
    ? existingFolder.linkedProjectIds
    : [];
  return snapshot;
}

export function cloneWorkspaceWithSystemFolders(snapshot: WorkspaceSnapshot) {
  return ensureUncategorizedFolder(cloneWorkspaceSnapshot(snapshot));
}

export function isUncategorizedFolderId(folderId: string | null | undefined) {
  return folderId === UNCATEGORIZED_FOLDER_ID;
}
