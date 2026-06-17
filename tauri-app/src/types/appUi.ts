import type { AssetAttachment, LibraryView } from "./library";
import type { EntityIconColor } from "../lib/entityColors";

export type SidebarMode = LibraryView | "folder";
export type CreateKind = "folder" | "collection" | "project";
export type ToolbarScope = "nav" | "tree";
export type WorkspacePaneId = "left" | "right";

export interface WorkspacePaneState {
  sidebarMode: SidebarMode;
  isNavCollapsed: boolean;
  isSecondCollapsed: boolean;
  selectedFolderId: string | null;
  selectedCollectionId: string | null;
  selectedRecordId: string | null;
  navQuery: string;
  secondQuery: string;
  collapsedFolderIds: string[];
  expandedCollectionIds: string[];
  batchSelectionKeys: string[];
}

export interface ExportProgressPayload {
  taskId: string;
  kind: "package" | "media";
  phase: string;
  percent: number;
  current: number;
  total: number;
  outputPath: string;
}

export interface FolderTreeNodeView {
  id: string;
  name: string;
  icon?: string;
  iconColor?: EntityIconColor;
  isLeaf: boolean;
  hasChildren: boolean;
  isExpanded: boolean;
  isVirtual?: boolean;
  trashCountdownLabel?: string;
  children: FolderTreeNodeView[];
}

export interface RecentProjectView {
  id: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
}

export interface BrowseCardView {
  id: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
  starred: boolean;
  model: string;
  background: string;
  mediaKind: AssetAttachment["kind"] | "empty";
  mediaSrc: string;
  durationLabel: string;
}

export interface FolderPathOption {
  id: string;
  label: string;
}

export type ProjectTargetKind = "folder" | "collection";

export interface ProjectTargetOption {
  id: string;
  value: string;
  kind: ProjectTargetKind;
  label: string;
  folderId?: string;
  collectionId?: string;
  pathLabel?: string;
  depth?: number;
  selectable?: boolean;
  tags?: string[];
}

export interface CollectionChildView {
  id: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
  starred: boolean;
  createdLabel: string;
  model: string;
  trashCountdownLabel?: string;
  createdAt: string;
  order: number;
  sortTitle: string;
}

export interface CollectionItemView {
  kind: "collection";
  id: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
  createdAt: string;
  createdLabel: string;
  model: string;
  trashCountdownLabel?: string;
  projectCount: number;
  projects: CollectionChildView[];
  order: number;
  sortTitle: string;
}

export interface ProjectItemView {
  kind: "project";
  id: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
  starred: boolean;
  createdAt: string;
  createdLabel: string;
  model: string;
  trashCountdownLabel?: string;
  order: number;
  sortTitle: string;
}

export type SecondColumnItemView = CollectionItemView | ProjectItemView;

export interface SortOption<T extends string> {
  value: T;
  label: string;
}

export interface AddProjectAssetDraft {
  id: string;
  name: string;
  kind: "video" | "image" | "json";
  source: string;
  originalSource?: string;
  sourceType: "file" | "url" | "text";
  size?: string;
  sizeBytes?: number;
  duration?: string;
  resolution?: string;
  mimeType?: string;
  originalFileName?: string;
  checksum?: string;
  embeddedText?: string;
  embeddedBase64?: string;
  embeddedDataBase64?: string;
  relativePath?: string;
  warning?: string;
}

export interface PendingAddProjectAssetImport {
  role: "output" | "input";
  assetId: string;
  source: string;
  taskId?: string;
  task: Promise<AddProjectAssetDraft | null>;
}

export interface AssetImportDisplayState {
  state: "running" | "error";
  progress?: number;
  message?: string;
}

export interface AddProjectFieldDraft {
  id: string;
  key?: string;
  fieldType?: string;
  order?: number;
  label: string;
  value: string;
  originalValue?: string;
  assets?: AddProjectAssetDraft[];
  children?: AddProjectFieldDraft[];
}

export type DetailLayoutItemKind = "inputs" | "timing" | "field";

export interface AddProjectDetailLayoutItem {
  id: string;
  kind: DetailLayoutItemKind;
  targetId?: string;
  order: number;
}

export interface AddProjectSubmitPayload {
  title: string;
  icon: string;
  iconColor?: EntityIconColor;
  createdAt: string;
  requestId: string;
  prompt: string;
  duration: string;
  model: string;
  platform: string;
  generationElapsed: string;
  sourceAccount: string;
  jsonPayload: string;
  resultAssets: AddProjectAssetDraft[];
  promptAssets: AddProjectAssetDraft[];
  detailLayout?: AddProjectDetailLayoutItem[];
  formFields?: AddProjectFieldDraft[];
  customFields: AddProjectFieldDraft[];
  fieldLabels: Record<string, string>;
  costUsd?: number;
  costLabel?: string;
  endpoint?: string;
  statusCode?: string;
  runnerId?: string;
  authMethod?: string;
  pendingAssetImports?: PendingAddProjectAssetImport[];
  importSource?: string;
}

export type ContextEntityKind = "folder" | "collection" | "project";
export type ContextEntityTarget = { kind: ContextEntityKind; id: string };
export type ContextBlankTarget =
  | { kind: "nav_blank" }
  | { kind: "tree_blank" }
  | { kind: "trash_view" }
  | { kind: "trash_uncategorized_projects" };
export type ContextMenuTarget = ContextEntityTarget | ContextBlankTarget;

export type SearchEntityFilter = "all" | "folder" | "collection" | "project";
export type SearchScopeKind = "workspace" | "view" | "folder" | "collection";

export interface SearchScopeDescriptor {
  kind: SearchScopeKind;
  view?: LibraryView;
  folderId?: string;
  collectionId?: string;
}

export interface SearchScopeOption extends SearchScopeDescriptor {
  value: string;
  label: string;
}

export interface SearchRecentEntry {
  id: string;
  query: string;
  scopeValue: string;
  scopeLabel: string;
  entityFilter: SearchEntityFilter;
}

export interface SearchResultItem {
  id: string;
  kind: ContextEntityKind;
  typeLabel: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
  path: string;
  rank: number;
}

export interface WindowPlacementState {
  position: {
    x: number;
    y: number;
  };
  size: {
    width: number;
    height: number;
  };
}

export interface ClipboardState {
  mode: "cut" | "copy";
  target: ContextEntityTarget;
  targets?: ContextEntityTarget[];
}

export interface ContextMenuState {
  x: number;
  y: number;
  maxHeight: number;
  target: ContextMenuTarget;
  paneId?: WorkspacePaneId | null;
}

export interface RenameDialogState {
  kind: ContextEntityKind;
  id: string;
  name: string;
  icon?: string;
  iconColor?: EntityIconColor;
}

export type MoveDestinationOption = {
  id: string;
  label: string;
  value: string;
};

export interface MoveDialogState {
  target: ContextEntityTarget;
  targets?: ContextEntityTarget[];
  destination: string;
  paneId?: WorkspacePaneId | null;
}

export interface DeleteDialogState {
  kind: "folder" | "collection" | "project";
  id: string;
  targets?: ContextEntityTarget[];
  mode: "trash" | "delete_collection_only" | "delete_collection_with_projects";
  confirmEnabled: boolean;
}

export type ChildFolderProjectTransferDialogAction =
  | { kind: "create" }
  | {
      kind: "move";
      sourceFolderId: string;
      targetFolderId: string | null;
      placement: "before" | "inside" | "after" | "root";
      clearClipboard?: boolean;
    }
  | { kind: "duplicate"; sourceFolderId: string };

export interface ChildFolderProjectTransferDialogState {
  parentFolderId: string;
  action: ChildFolderProjectTransferDialogAction;
  paneId?: WorkspacePaneId | null;
}

export interface EntityCreateDialogState {
  kind: "folder" | "collection";
  parentId?: string | null;
  folderId?: string;
  name: string;
  icon: string;
  iconColor?: EntityIconColor;
  transferParentProjects?: boolean;
  paneId?: WorkspacePaneId | null;
}

export type ResizablePane = "nav" | "tree";

export interface PaneResizeState {
  pane: ResizablePane;
  paneId?: WorkspacePaneId | null;
  pointerId: number;
  startX: number;
  startWidth: number;
}

export type DragEntityState = ContextEntityTarget & { targets?: ContextEntityTarget[] };
export type FolderDropPosition = "before" | "inside" | "after";
export type TreeDropPosition = "before" | "inside" | "after";

export interface FolderDropState {
  folderId: string;
  position: FolderDropPosition;
}

export interface TreeDropState {
  kind: "collection" | "project";
  id: string;
  position: TreeDropPosition;
}
