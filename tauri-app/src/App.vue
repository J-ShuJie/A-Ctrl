<script setup lang="ts">
// UI rule from user: do not add explanatory/help cards unless the user explicitly requests them.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { PhysicalPosition, PhysicalSize, availableMonitors, currentMonitor, getCurrentWindow, type Monitor } from "@tauri-apps/api/window";
import { useEventListener } from "@vueuse/core";
import { Check, ChevronLeft, ChevronRight } from "lucide-vue-next";
import { storeToRefs } from "pinia";
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from "vue";
import AppTitleBar from "./components/AppTitleBar.vue";
import NavigationPanel from "./components/NavigationPanel.vue";
import ProjectTreePanel from "./components/ProjectTreePanel.vue";
import RecordGridPanel from "./components/RecordGridPanel.vue";
import InspectorPanel from "./components/InspectorPanel.vue";
import WorkspacePane from "./components/WorkspacePane.vue";
import { mockWorkspace } from "./data/mockLibrary";
import {
  APP_LANGUAGE_OPTIONS,
  DEFAULT_APP_LANGUAGE,
  getAppLocale,
  getAppLanguageLabel,
  isAppLanguage,
  setActiveAppLanguage,
  useAppI18n,
} from "./lib/appLanguage";
import {
  RECENT_PROJECT_TARGET_LIMIT,
  SEARCH_HISTORY_LIMIT,
  buildSearchHistoryId,
  loadCollapsedFolderIdsFromStorage,
  loadExpandedCollectionIdsFromStorage,
  loadHiddenFilterFieldKeysFromStorage,
  loadPaneWidthsFromStorage,
  loadRecentProjectTargetsFromStorage,
  loadSearchHistoryFromStorage,
  normalizeFilterFieldKeyList,
  normalizeFolderIdList,
  rootFilterFieldKey,
  saveCollapsedFolderIdsToStorage,
  saveExpandedCollectionIdsToStorage,
  saveHiddenFilterFieldKeysToStorage,
  savePaneWidthsToStorage,
  saveRecentProjectTargetsToStorage,
  saveSearchHistoryToStorage,
} from "./lib/appLocalStorage";
import {
  clampComparePaneRequestedWidth as clampComparePaneRequestedWidthValue,
  clampComparePaneWidthState as clampComparePaneWidthStateValue,
  clampContextMenuPlacement,
  clampNumber,
  contextMenuMaxHeight as getContextMenuMaxHeight,
  minimumViewportWidthForNavPane as getMinimumViewportWidthForNavPane,
  minimumViewportWidthForSecondPane as getMinimumViewportWidthForSecondPane,
} from "./lib/workspaceLayout";
import {
  buildProjectQuickTargetOptions,
  parseProjectTargetValue,
  projectTargetValueForCollection,
  projectTargetValueForFolder,
  rememberProjectTargetValue,
} from "./lib/projectTargets";
import {
  EMPTY_FILTER_VALUE,
  buildActiveFilterSummary,
  buildFilterFieldOptions,
  cloneRecordFilters,
  countActiveFilters,
  createEmptyRecordFilters,
  recordMatchesFilters,
  recordMatchesKeyword,
} from "./lib/recordFilters";
import {
  UNCATEGORIZED_FOLDER_ID,
  UNCATEGORIZED_FOLDER_NAME,
  cloneWorkspaceWithSystemFolders,
  isUncategorizedFolderId,
} from "./lib/workspaceSystemFolders";
import {
  buildDefaultMediaExportPath as buildDefaultMediaExportPathForBase,
  buildDefaultPackageExportPath as buildDefaultPackageExportPathForBase,
  buildDefaultWordExportPath as buildDefaultWordExportPathForBase,
  buildExportEntityName,
  clampProgress,
  createExportTaskId,
  formatExportTimestamp,
  joinPath,
  reserveUniqueExportName,
  sanitizeExportFileName,
  withFileExtension,
} from "./lib/exportPaths";
import { formatStorageSize, recordStorageBytes } from "./lib/storageUsage";
import {
  IMPORT_ASSET_PROGRESS_EVENT,
  buildEmbeddedAssetPreviewUrl,
  buildLocalAssetPreviewUrl,
  buildRecordAssetPreviewUrl,
  clampImportPercent,
  discardTempImportAsset,
  formatAssetSize,
  importRemoteAsset,
  type ImportAssetProgressPayload,
} from "./lib/assetImport";
import { buildAssetReuseIndex, type AssetReuseGroup, type AssetReuseOccurrence } from "./lib/assetReuse";
import {
  buildProjectDuplicateIndex,
  duplicateProjectFromPayload,
  duplicateProjectFromRecord,
  findExactDuplicateMatches,
  type DuplicateProjectCandidate,
  type ProjectDuplicateGroup,
} from "./lib/projectDuplicates";
import {
  BASIC_PROJECT_PRESET,
  BASIC_PROJECT_PRESET_ID,
  cloneProjectPreset,
  normalizeProjectPreset,
} from "./lib/projectPresets";
import {
  checkExportDirectoryExists,
  cloneWorkspaceSnapshot,
  ensureDefaultExportDirectory,
  type ExportPackageEntityScope,
  type ExportMediaScope,
  type ExportPackageScope,
  type ExportPackageTarget,
  exportDetailWordDocument,
  exportPersistedEntityPackage,
  exportPersistedRecordMedia,
  loadPersistedWorkspace,
  openPersistedRecordFolder,
  prepareUniqueExportDirectory,
  savePersistedWorkspace,
} from "./lib/workspacePersistence";
import { buildDetailWordExportDocument } from "./lib/detailWordExport";
import { AsyncTimeoutError, withTimeout } from "./lib/asyncGuard";
import type { ImportedProjectDraft } from "./lib/projectImport";
import { useAppearanceStore } from "./stores/appearance";
import { useComparisonViewStore } from "./stores/comparisonView";
import { normalizeEntityIconColor, normalizeFavoriteEntityColors, type EntityIconColor } from "./lib/entityColors";
import { DEFAULT_ENTITY_ICONS, normalizeFavoriteEntityIcons } from "./lib/entityIcons";
import {
  clearBackdropPointerStart,
  dialogQuickCloseRequesterKey,
  markBackdropPointerStart,
  requestBackdropQuickClose,
  type DialogQuickCloseAction,
} from "./lib/dialogQuickClose";
import { markStartup, measureStartup, reportStartupTimings } from "./lib/startupTiming";
import type { AssistantContextKind } from "./lib/assistantManual";
import type { FilterFieldOption, FilterValueOption, RecordFilters } from "./types/filtering";
import type {
  AppLanguage,
  AssetAttachment,
  FolderNode,
  FolderSortMode,
  GenerationRecord,
  ItemSortMode,
  DetailLayoutItem,
  LibraryView,
  ProjectPreset,
  RecordField,
  SessionFolder,
  WorkspaceProject,
  WorkspaceSnapshot,
  WorkspaceViewSettings,
} from "./types/library";
import type {
  AddProjectAssetDraft,
  AddProjectSubmitPayload,
  AssetImportDisplayState,
  BrowseCardView,
  ChildFolderProjectTransferDialogState,
  ChildFolderProjectTransferDialogAction,
  ClipboardState,
  ContextEntityKind,
  ContextEntityTarget,
  ContextMenuState,
  ContextMenuTarget,
  CreateKind,
  DeleteDialogState,
  DragEntityState,
  EntityCreateDialogState,
  ExportProgressPayload,
  FolderDropPosition,
  FolderDropState,
  FolderTreeNodeView,
  MoveDestinationOption,
  MoveDialogState,
  PaneResizeState,
  PendingAddProjectAssetImport,
  ProjectTargetOption,
  RecentProjectView,
  RenameDialogState,
  ResizablePane,
  SearchEntityFilter,
  SearchRecentEntry,
  SearchResultItem,
  SearchScopeDescriptor,
  SearchScopeOption,
  SecondColumnItemView,
  SidebarMode,
  SortOption,
  ToolbarScope,
  TreeDropPosition,
  TreeDropState,
  WindowPlacementState,
  WorkspacePaneId,
  WorkspacePaneState,
} from "./types/appUi";

markStartup("app:setup");

const AssetReusePanel = defineAsyncComponent(() => import("./components/AssetReusePanel.vue"));
const AssetReuseOccurrencesPanel = defineAsyncComponent(() => import("./components/AssetReuseOccurrencesPanel.vue"));
const AddProjectDialog = defineAsyncComponent(() => import("./components/AddProjectDialog.vue"));
const DuplicateDetectionDialog = defineAsyncComponent(() => import("./components/DuplicateDetectionDialog.vue"));
const DuplicateDetectionProjectsPanel = defineAsyncComponent(() => import("./components/DuplicateDetectionProjectsPanel.vue"));
const ImportCodeDialog = defineAsyncComponent(() => import("./components/ImportCodeDialog.vue"));
const SearchDrawer = defineAsyncComponent(() => import("./components/SearchDrawer.vue"));
const FilterDialog = defineAsyncComponent(() => import("./components/FilterDialog.vue"));
const SettingsDialog = defineAsyncComponent(() => import("./components/SettingsDialog.vue"));
const ProjectPresetDialog = defineAsyncComponent(() => import("./components/ProjectPresetDialog.vue"));
const ExportDialog = defineAsyncComponent(() => import("./components/ExportDialog.vue"));
const EntityNameIconDialog = defineAsyncComponent(() => import("./components/EntityNameIconDialog.vue"));
const AssistantPet = defineAsyncComponent(() => import("./components/AssistantPet.vue"));

type AddProjectDialogExpose = {
  captureDraft?: () => AddProjectSubmitPayload;
};

type ImportBatchQueueItem = {
  id: string;
  draft: AddProjectSubmitPayload;
  hierarchy: string[];
};
type DuplicateDetectionDeleteDialogState = {
  recordId: string;
  confirmEnabled: boolean;
};

type PermanentDeleteDialogState = {
  target: ContextMenuTarget;
  targets: ContextEntityTarget[];
  confirmEnabled: boolean;
};

type RestoreTrashDialogState =
  | { mode: "all" }
  | {
      mode: "targets";
      target: ContextMenuTarget;
      targets: ContextEntityTarget[];
      paneId: WorkspacePaneId | null;
    };

type ExportPackageMode = "separate" | "bundle";
type ExportPackageFileNameItem = {
  key: string;
  title: string;
  fileName: string;
};
type SystemReadableExportSection = "home" | "uncategorized" | "trash";
type SystemReadableExportEntry = {
  record: GenerationRecord;
  segments: string[];
  folderPath: string;
  collectionTitle: string;
};
type WorkspacePaneViewModel = {
  activeView: LibraryView | null;
  secondPaneAvailable: boolean;
  folderTree: FolderTreeNodeView[];
  secondColumnItems: SecondColumnItemView[];
  browseCards: BrowseCardView[];
  selectedRecord: GenerationRecord | null;
  selectedCollectionTitle: string;
  selectedFolderPath: string;
  showCreateActions: boolean;
};
type WorkspacePaneWidthState = {
  navPaneWidth: number;
  secondPaneWidth: number;
};

const EXPORT_PROGRESS_EVENT = "record-export-progress";

type SettingsSection = "general" | "manual" | "appearance" | "icons" | "presets" | "storage" | "trash" | "licenses";

const NAV_PANE_DEFAULT_WIDTH = 288;
const SECOND_PANE_DEFAULT_WIDTH = 340;
const ANALYSIS_PANE_WIDTH = 300;
const NAV_PANE_MIN_WIDTH = 220;
const SECOND_PANE_MIN_WIDTH = 260;
const MAIN_CONTENT_MIN_WIDTH = 320;
const COMPARE_OVERLAY_PANE_MIN_WIDTH = 120;
const COMPARE_PANE_OVERLAY_VIEWPORT_WIDTH =
  (NAV_PANE_MIN_WIDTH + SECOND_PANE_MIN_WIDTH + MAIN_CONTENT_MIN_WIDTH) * 2;
const QUICK_PROJECT_TARGET_RECENT_LIMIT = 3;
const CONTEXT_MENU_VIEWPORT_PADDING = 8;
const TRASH_AUTO_DELETE_DEFAULT_DAYS = 30;
const TRASH_DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_MIN_VISIBLE_WIDTH = 120;
const WINDOW_MIN_VISIBLE_HEIGHT = 80;
const defaultViewSettings: WorkspaceViewSettings = {
  folderSortMode: "manual",
  itemSortMode: "manual",
  language: DEFAULT_APP_LANGUAGE,
  trashAutoDeleteDays: TRASH_AUTO_DELETE_DEFAULT_DAYS,
  customExportDirectory: null,
  dialogQuickCloseEnabled: false,
  dialogQuickClosePrompted: false,
  detailOutlineDefaultOpen: true,
  deleteConfirmEnabled: true,
  appearance: {
    builtinPresetId: "default",
    activePackId: "",
    activePackPresetId: "",
    userOverrides: {},
  },
  favoriteIcons: normalizeFavoriteEntityIcons(undefined),
  favoriteColors: normalizeFavoriteEntityColors(undefined),
};
const trashAutoDeleteOptions = [
  { value: 7, label: "7 天" },
  { value: 15, label: "15 天" },
  { value: 30, label: "30 天" },
  { value: 60, label: "60 天" },
  { value: 90, label: "90 天" },
];
const folderSortOptions: SortOption<FolderSortMode>[] = [
  { value: "manual", label: "手动排序" },
  { value: "name_asc", label: "名称升序" },
  { value: "name_desc", label: "名称降序" },
];
const itemSortOptions: SortOption<ItemSortMode>[] = [
  { value: "manual", label: "手动排序" },
  { value: "created_desc", label: "时间新到旧" },
  { value: "created_asc", label: "时间旧到新" },
  { value: "name_asc", label: "名称升序" },
  { value: "name_desc", label: "名称降序" },
];
const { t } = useAppI18n();
const startupManualTipSources = [
  "小提示：使用手册在 设置 > 使用手册。",
  "小提示：不知道下一步怎么做时，可以去 设置 > 使用手册。",
  "小提示：设置里的 使用手册 会集中放操作说明。",
];
const startupGeneralTipSources = [
  "小提示：可以在设置里调整默认导出位置。",
  "小提示：导出完成后可以直接打开导出位置。",
  "小提示：回收站内容可以在设置里统一管理。",
];
function pickStartupTipSource() {
  const existingTip = (globalThis as { __ACTRL_STARTUP_TIP__?: string }).__ACTRL_STARTUP_TIP__;
  if (existingTip) {
    return existingTip;
  }

  const sources = Math.random() < 0.6 ? startupManualTipSources : startupGeneralTipSources;
  return sources[Math.floor(Math.random() * sources.length)] ?? startupManualTipSources[0];
}
const startupTipSource = ref(pickStartupTipSource());
const startupTip = computed(() => t(startupTipSource.value));
const languageOptions: SortOption<AppLanguage>[] = APP_LANGUAGE_OPTIONS;
const localizedTrashAutoDeleteOptions = computed(() => trashAutoDeleteOptions.map((option) => ({ ...option, label: t(option.label) })));
const localizedFolderSortOptions = computed<SortOption<FolderSortMode>[]>(() =>
  folderSortOptions.map((option) => ({ ...option, label: t(option.label) })),
);
const localizedItemSortOptions = computed<SortOption<ItemSortMode>[]>(() =>
  itemSortOptions.map((option) => ({ ...option, label: t(option.label) })),
);
const appWindow = getCurrentWindow();
const browserWindow = typeof window === "undefined" ? undefined : window;
const browserDocument = typeof document === "undefined" ? undefined : document;
const appearanceStore = useAppearanceStore();
const comparisonViewStore = useComparisonViewStore();
const {
  isOpen: isCompareViewOpen,
  activePaneId: activeComparePaneId,
  panes: comparePanes,
} = storeToRefs(comparisonViewStore);
const comparePaneIds: WorkspacePaneId[] = ["left", "right"];

const defaultWorkspace = cloneWorkspaceWithSystemFolders(mockWorkspace as WorkspaceSnapshot);
const workspace = ref<WorkspaceSnapshot>(cloneWorkspaceSnapshot(defaultWorkspace));
const isWorkspaceHydrating = ref(true);
const isWorkspaceBackendAvailable = ref(true);
const isWorkspacePersistenceReady = ref(false);
const folderSortMode = ref<FolderSortMode>(defaultViewSettings.folderSortMode);
const itemSortMode = ref<ItemSortMode>(defaultViewSettings.itemSortMode);
const appLanguage = ref<AppLanguage>(defaultViewSettings.language);
const trashAutoDeleteDays = ref(defaultViewSettings.trashAutoDeleteDays);
const customExportDirectory = ref<string | null>(defaultViewSettings.customExportDirectory);
const dialogQuickCloseEnabled = ref(defaultViewSettings.dialogQuickCloseEnabled);
const dialogQuickClosePrompted = ref(defaultViewSettings.dialogQuickClosePrompted);
const detailOutlineDefaultOpen = ref(defaultViewSettings.detailOutlineDefaultOpen);
const deleteConfirmEnabled = ref(defaultViewSettings.deleteConfirmEnabled);
const favoriteIcons = ref<string[]>([...defaultViewSettings.favoriteIcons]);
const favoriteColors = ref<string[]>([...defaultViewSettings.favoriteColors]);
const pendingDialogQuickCloseAction = ref<DialogQuickCloseAction | null>(null);

provide(dialogQuickCloseRequesterKey, requestDialogQuickClose);
watch(appLanguage, (language) => setActiveAppLanguage(language), { immediate: true });

const WORKSPACE_SAVE_DEBOUNCE_MS = 800;
const WORKSPACE_HYDRATE_TIMEOUT_MS = 30000;
const WORKSPACE_CLOSE_TIMEOUT_MS = 10000;
const BACKGROUND_IMPORT_CLOSE_GRACE_MS = 30000;
const WINDOW_RESUME_RECOVERY_DELAY_MS = 250;
const WINDOW_COMMAND_TIMEOUT_MS = 1000;

let workspaceSaveTimer: ReturnType<typeof setTimeout> | null = null;
let isWorkspaceSaveInFlight = false;
let queuedWorkspaceSave: string | null = null;
let lastPersistedWorkspace = JSON.stringify({
  snapshot: workspace.value,
  viewSettings: defaultViewSettings,
});
let windowPlacementUnlisteners: Array<() => void> = [];
let closeWindowInProgress = false;
let closeAfterBackgroundAssetImports = false;
let finalizingBackgroundAssetImportClose = false;
let allowImmediateWindowClose = false;
let activeNativeCloseRequestId: number | null = null;
let workspaceHydrateInFlight = false;
let duplicateDetectionScanTimer: ReturnType<typeof setTimeout> | null = null;
let duplicateDetectionScanGeneration = 0;
let windowPlacementRestoreTimer: ReturnType<typeof setTimeout> | null = null;
let deferredBackgroundImportCloseTimer: ReturnType<typeof setTimeout> | null = null;
let resumeRecoveryTimer: ReturnType<typeof setTimeout> | null = null;

const sidebarMode = ref<SidebarMode>("all");
const activeToolbarScope = ref<ToolbarScope>("nav");
const isNavCollapsed = ref(false);
const isSecondCollapsed = ref(true);
const navPaneWidth = ref(NAV_PANE_DEFAULT_WIDTH);
const secondPaneWidth = ref(SECOND_PANE_DEFAULT_WIDTH);
const viewportWidth = ref(typeof window === "undefined" ? COMPARE_PANE_OVERLAY_VIEWPORT_WIDTH : window.innerWidth);
const comparePaneWidths = ref<Record<WorkspacePaneId, WorkspacePaneWidthState>>({
  left: {
    navPaneWidth: NAV_PANE_DEFAULT_WIDTH,
    secondPaneWidth: SECOND_PANE_DEFAULT_WIDTH,
  },
  right: {
    navPaneWidth: NAV_PANE_DEFAULT_WIDTH,
    secondPaneWidth: SECOND_PANE_DEFAULT_WIDTH,
  },
});
const paneResizeState = ref<PaneResizeState | null>(null);
let paneResizeCaptureTarget: HTMLElement | null = null;
const navQuery = ref("");
const secondQuery = ref("");
const isSearchDrawerOpen = ref(false);
const isAssetReuseViewOpen = ref(false);
const isDuplicateDetectionDialogOpen = ref(false);
const selectedAssetReuseGroupId = ref("");
const selectedAssetReuseOccurrenceId = ref("");
const duplicateDetectionActiveKind = ref<"exact" | "result">("exact");
const selectedDuplicateDetectionGroupId = ref("");
const duplicateDetectionScopeValue = ref("all");
const duplicateDetectionCandidates = ref<DuplicateProjectCandidate[]>([]);
const isDuplicateDetectionScanning = ref(false);
const searchDrawerQuery = ref("");
const searchScopeValue = ref("workspace");
const searchScopeOptions = ref<SearchScopeOption[]>([]);
const searchEntityFilter = ref<SearchEntityFilter>("all");
const searchDrawerPaneId = ref<WorkspacePaneId | null>(null);
const searchHistory = ref<SearchRecentEntry[]>(loadSearchHistoryFromStorage());
const lastNormalWindowPlacement = ref<WindowPlacementState | null>(null);
const isWindowMaximized = ref(false);
const selectedFolderId = ref<string | null>(null);
const selectedCollectionId = ref<string | null>(null);
const selectedRecordId = ref<string | null>(null);
const isBatchSelectionMode = ref(false);
const batchSelectionKeys = ref<string[]>([]);
const exportDialogTargets = ref<ContextEntityTarget[]>([]);
const collapsedFolderIds = ref<string[]>(loadCollapsedFolderIdsFromStorage());
const expandedCollectionIds = ref<string[]>(loadExpandedCollectionIdsFromStorage());
const isImportCodeDialogOpen = ref(false);
const importCodeSourcePaneId = ref<WorkspacePaneId | null>(null);
const isAddProjectDialogOpen = ref(false);
const isEditProjectDialogOpen = ref(false);
const isSettingsDialogOpen = ref(false);
const settingsInitialSection = ref<SettingsSection>("general");
const settingsInitialManualSectionId = ref("");
const isProjectPresetDialogOpen = ref(false);
const projectPresetDialogValue = ref<ProjectPreset | null>(null);
const isExportDialogOpen = ref(false);
const workspaceRootPath = ref("");
const defaultExportDirectory = ref("");
const exportMediaScope = ref<ExportMediaScope>("outputs");
const exportPackageMode = ref<ExportPackageMode>("separate");
const exportPackageFileNames = ref<Record<string, string>>({});
const exportPackagePath = ref("");
const exportMediaPath = ref("");
const exportWordPath = ref("");
const exportPackageProgress = ref(0);
const exportMediaProgress = ref(0);
const exportWordProgress = ref(0);
const systemExportIncludeTrash = ref(false);
const systemExportProgress = ref(0);
const systemExportStatus = ref("");
const systemExportPath = ref("");
const packageExportPathConfirmed = ref(false);
const mediaExportPathConfirmed = ref(false);
const wordExportPathConfirmed = ref(false);
const isExportPackageRunning = ref(false);
const isExportMediaRunning = ref(false);
const isExportWordRunning = ref(false);
const isSystemPackageExportRunning = ref(false);
const isSystemReadableExportRunning = ref(false);
const exportPackageStatus = ref("");
const exportMediaStatus = ref("");
const exportWordStatus = ref("");
const editingRecordId = ref<string | null>(null);
const isFilterDialogOpen = ref(false);
const recordFilters = ref<RecordFilters>(createEmptyRecordFilters());
const hiddenFilterFieldKeys = ref<string[]>(loadHiddenFilterFieldKeysFromStorage());
const backgroundAssetImportCounts = ref<Record<string, number>>({});
const backgroundAssetImportStates = ref<Record<string, AssetImportDisplayState>>({});

const activeBackgroundAssetImportCount = computed(() =>
  Object.values(backgroundAssetImportCounts.value).reduce((total, count) => total + count, 0),
);

const activeExportDirectory = computed(() => {
  const softwareDefaultDirectory = defaultExportDirectory.value.trim() || workspaceRootPath.value.trim();
  return normalizeCustomExportDirectory(customExportDirectory.value) ?? softwareDefaultDirectory;
});

const isUsingSoftwareDefaultExportDirectory = computed(
  () => normalizeCustomExportDirectory(customExportDirectory.value) === null,
);
const userProjectPresets = computed(() => workspace.value.presets ?? []);
const defaultProjectPresetId = computed(
  () => userProjectPresets.value.find((preset) => preset.isDefault)?.id ?? BASIC_PROJECT_PRESET_ID,
);
const projectPresets = computed<ProjectPreset[]>(() => [
  {
    ...cloneProjectPreset(BASIC_PROJECT_PRESET),
    isDefault: defaultProjectPresetId.value === BASIC_PROJECT_PRESET_ID || undefined,
  },
  ...userProjectPresets.value.map((preset) => ({
    ...cloneProjectPreset(preset),
    builtin: undefined,
    isDefault: preset.id === defaultProjectPresetId.value || undefined,
  })),
]);
const contextMenu = ref<ContextMenuState | null>(null);
const contextMenuPanel = ref<HTMLElement | null>(null);
const contextMenuSourcePaneSnapshot = ref<WorkspacePaneState | null>(null);
const compareReturnPaneSnapshot = ref<WorkspacePaneState | null>(null);
const renameDialog = ref<RenameDialogState | null>(null);
const moveDialog = ref<MoveDialogState | null>(null);
const deleteDialog = ref<DeleteDialogState | null>(null);
const permanentDeleteDialog = ref<PermanentDeleteDialogState | null>(null);
const emptyTrashDialog = ref(false);
const restoreTrashDialog = ref<RestoreTrashDialogState | null>(null);
const duplicateDetectionDeleteDialog = ref<DuplicateDetectionDeleteDialogState | null>(null);
const childFolderProjectTransferDialog = ref<ChildFolderProjectTransferDialogState | null>(null);
const entityCreateDialog = ref<EntityCreateDialogState | null>(null);
const renameNameIconDialog = computed(() => {
  if (!renameDialog.value || renameDialog.value.kind === "project") {
    return null;
  }

  return {
    kind: renameDialog.value.kind,
    name: renameDialog.value.name,
    icon:
      renameDialog.value.icon ??
      (renameDialog.value.kind === "folder" ? DEFAULT_ENTITY_ICONS.folder : DEFAULT_ENTITY_ICONS.collection),
    iconColor: renameDialog.value.iconColor,
  };
});
const clipboardState = ref<ClipboardState | null>(null);
const navBlankReferenceFolderId = ref<string | null>(null);
const treeBlankReferenceFolderId = ref<string | null>(null);
const addProjectTargetFolderId = ref<string | null>(null);
const addProjectTargetSessionId = ref<string | null>(null);
const addProjectSourcePaneId = ref<WorkspacePaneId | null>(null);
const addProjectInitialValue = ref<ImportedProjectDraft | null>(null);
const addProjectHydrateKey = ref(0);
const addProjectSelectedPresetId = ref<string | null>(null);
const addProjectDialogRef = ref<AddProjectDialogExpose | null>(null);
const importBatchQueue = ref<ImportBatchQueueItem[]>([]);
const activeImportBatchItemId = ref<string | null>(null);
const recentProjectTargetValues = ref<string[]>(loadRecentProjectTargetsFromStorage());
const draggedEntity = ref<DragEntityState | null>(null);
const activeDropPaneId = ref<WorkspacePaneId | null>(null);
const folderDropState = ref<FolderDropState | null>(null);
const treeDropState = ref<TreeDropState | null>(null);

const addProjectBatchImportItems = computed(() =>
  importBatchQueue.value.map((item, index) => {
    return {
      id: item.id,
      title: item.draft.title?.trim() || t("未命名项目"),
      hierarchy: item.hierarchy,
      depth: item.hierarchy.length,
      index: index + 1,
      total: importBatchQueue.value.length,
      duplicateCount: duplicateProjectNoticesForImportPayload(item.id, item.draft).length,
    };
  }),
);

const uncategorizedProjectCount = computed(() => recordsForView("uncategorized").length);
const starredProjectCount = computed(() => recordsForView("starred").length);
const trashedProjectCount = computed(
  () => recordsForView("trash").length,
);
const trashedUncategorizedRecords = computed(() => recordsForFolder(UNCATEGORIZED_FOLDER_ID, "trash"));
const viewOptions = computed<Array<{ value: LibraryView; label: string; count?: number }>>(() => [
  { value: "all", label: t("主页") },
  { value: "starred", label: t("星标项目"), count: starredProjectCount.value },
  { value: "uncategorized", label: t(UNCATEGORIZED_FOLDER_NAME), count: uncategorizedProjectCount.value },
  { value: "trash", label: t("回收站"), count: trashedProjectCount.value },
]);

const contextMenuStyle = computed(() => {
  if (!contextMenu.value) {
    return {};
  }

  return {
    left: `${contextMenu.value.x}px`,
    top: `${contextMenu.value.y}px`,
    maxHeight: `${contextMenu.value.maxHeight}px`,
  };
});

const activeView = computed<LibraryView | null>(() => {
  return sidebarMode.value === "folder" ? null : sidebarMode.value;
});

function buildFolderChildrenMap(folders: FolderNode[]) {
  const visibleFolderIds = new Set(folders.map((folder) => folder.id));
  const map = new Map<string | null, FolderNode[]>();

  for (const folder of folders) {
    const parentId =
      folder.parentId && visibleFolderIds.has(folder.parentId) ? folder.parentId : null;
    const current = map.get(parentId) ?? [];
    current.push(folder);
    map.set(parentId, current);
  }

  for (const children of map.values()) {
    children.sort(compareFolders);
  }

  return map;
}

function compareOptionalOrder(leftOrder?: number, rightOrder?: number) {
  const normalizedLeft = leftOrder ?? Number.MAX_SAFE_INTEGER;
  const normalizedRight = rightOrder ?? Number.MAX_SAFE_INTEGER;

  if (normalizedLeft !== normalizedRight) {
    return normalizedLeft - normalizedRight;
  }

  return 0;
}

function compareNames(left: string, right: string) {
  return left.localeCompare(right, getAppLocale(appLanguage.value));
}

function compareCreatedDesc(leftCreatedAt: string, rightCreatedAt: string) {
  return Date.parse(rightCreatedAt) - Date.parse(leftCreatedAt);
}

function compareCreatedAsc(leftCreatedAt: string, rightCreatedAt: string) {
  return Date.parse(leftCreatedAt) - Date.parse(rightCreatedAt);
}

function compareFolders(left: FolderNode, right: FolderNode) {
  if (folderSortMode.value === "manual") {
    const orderComparison = compareOptionalOrder(left.order, right.order);
    if (orderComparison !== 0) {
      return orderComparison;
    }
  } else {
    const nameComparison =
      folderSortMode.value === "name_desc"
        ? compareNames(right.name, left.name)
        : compareNames(left.name, right.name);
    if (nameComparison !== 0) {
      return nameComparison;
    }
  }

  return left.id.localeCompare(right.id, "en");
}

function compareRecordsByItemSort(left: GenerationRecord, right: GenerationRecord) {
  if (itemSortMode.value === "manual") {
    const orderComparison = compareOptionalOrder(left.order, right.order);
    if (orderComparison !== 0) {
      return orderComparison;
    }
  }

  if (itemSortMode.value === "created_asc") {
    const createdComparison = compareCreatedAsc(left.createdAt, right.createdAt);
    if (createdComparison !== 0) {
      return createdComparison;
    }
  } else if (itemSortMode.value === "name_asc") {
    const nameComparison = compareNames(resolveTitle(left.title), resolveTitle(right.title));
    if (nameComparison !== 0) {
      return nameComparison;
    }
  } else if (itemSortMode.value === "name_desc") {
    const nameComparison = compareNames(resolveTitle(right.title), resolveTitle(left.title));
    if (nameComparison !== 0) {
      return nameComparison;
    }
  } else {
    const createdComparison = compareCreatedDesc(left.createdAt, right.createdAt);
    if (createdComparison !== 0) {
      return createdComparison;
    }
  }

  return left.id.localeCompare(right.id, "en");
}

function compareRecordsByStoredOrder(left: GenerationRecord, right: GenerationRecord) {
  const orderComparison = compareOptionalOrder(left.order, right.order);
  if (orderComparison !== 0) {
    return orderComparison;
  }

  const createdComparison = compareCreatedDesc(left.createdAt, right.createdAt);
  if (createdComparison !== 0) {
    return createdComparison;
  }

  return left.id.localeCompare(right.id, "en");
}

function sortRecordsByStoredOrder(records: GenerationRecord[]) {
  return [...records].sort(compareRecordsByStoredOrder);
}

function sortRecordsForDisplay(records: GenerationRecord[]) {
  return [...records].sort(compareRecordsByItemSort);
}

function compareSecondColumnItems(left: SecondColumnItemView, right: SecondColumnItemView) {
  if (itemSortMode.value === "manual") {
    const orderComparison = compareOptionalOrder(left.order, right.order);
    if (orderComparison !== 0) {
      return orderComparison;
    }
  }

  if (itemSortMode.value === "created_asc") {
    const createdComparison = compareCreatedAsc(left.createdAt, right.createdAt);
    if (createdComparison !== 0) {
      return createdComparison;
    }
  } else if (itemSortMode.value === "name_asc") {
    const nameComparison = compareNames(left.sortTitle, right.sortTitle);
    if (nameComparison !== 0) {
      return nameComparison;
    }
  } else if (itemSortMode.value === "name_desc") {
    const nameComparison = compareNames(right.sortTitle, left.sortTitle);
    if (nameComparison !== 0) {
      return nameComparison;
    }
  } else {
    const createdComparison = compareCreatedDesc(left.createdAt, right.createdAt);
    if (createdComparison !== 0) {
      return createdComparison;
    }
  }

  return left.id.localeCompare(right.id, "en");
}

function ensureFolderManualSort() {
  if (folderSortMode.value !== "manual") {
    folderSortMode.value = "manual";
  }
}

function ensureItemManualSort() {
  if (itemSortMode.value !== "manual") {
    itemSortMode.value = "manual";
  }
}

function sortFoldersByStoredOrder(folders: FolderNode[]) {
  return [...folders].sort((left, right) => {
    const orderComparison = compareOptionalOrder(left.order, right.order);
    if (orderComparison !== 0) {
      return orderComparison;
    }

    const nameComparison = compareNames(left.name, right.name);
    if (nameComparison !== 0) {
      return nameComparison;
    }

    return left.id.localeCompare(right.id, "en");
  });
}

function sortSessionsByStoredOrder(sessions: SessionFolder[]) {
  return [...sessions].sort((left, right) => {
    const orderComparison = compareOptionalOrder(left.order, right.order);
    if (orderComparison !== 0) {
      return orderComparison;
    }

    const createdComparison = compareCreatedDesc(left.createdAt, right.createdAt);
    if (createdComparison !== 0) {
      return createdComparison;
    }

    return left.id.localeCompare(right.id, "en");
  });
}

function activeRecordCountForSession(sessionId: string) {
  return workspace.value.records.filter((record) => record.sessionId === sessionId && record.status !== "trash").length;
}

function isCollectionSession(sessionId: string) {
  const session = sessionMap.value.get(sessionId);
  if (!session) {
    return false;
  }

  return session.title.trim().length > 0 || activeRecordCountForSession(sessionId) > 1;
}

function activeFolderSiblings(parentId: string | null, excludeFolderId?: string) {
  return sortFoldersByStoredOrder(
    activeFolders.value.filter(
      (folder) => (folder.parentId ?? null) === parentId && folder.id !== excludeFolderId,
    ),
  );
}

function activeSessionsForProject(projectId: string, excludeSessionId?: string) {
  return sortSessionsByStoredOrder(
    workspace.value.sessions.filter(
      (session) =>
        session.projectId === projectId &&
        session.status !== "trash" &&
        session.id !== excludeSessionId,
    ),
  );
}

function activeRecordsForSession(sessionId: string, excludeRecordId?: string) {
  return sortRecordsByStoredOrder(
    workspace.value.records.filter(
      (record) =>
        record.sessionId === sessionId &&
        record.status !== "trash" &&
        record.id !== excludeRecordId,
    ),
  );
}

function applySequentialOrder<T>(items: T[], assign: (item: T, order: number) => void) {
  items.forEach((item, index) => assign(item, (index + 1) * 10));
}

function normalizeActiveFolderOrders(parentId: string | null) {
  applySequentialOrder(activeFolderSiblings(parentId), (folder, order) => {
    folder.order = order;
  });
}

function normalizeActiveSessionOrders(projectId: string) {
  applySequentialOrder(activeSessionsForProject(projectId), (session, order) => {
    session.order = order;
  });
}

function normalizeActiveRecordOrders(sessionId: string) {
  applySequentialOrder(activeRecordsForSession(sessionId), (record, order) => {
    record.order = order;
  });
}

function currentViewSettings(): WorkspaceViewSettings {
  return {
    folderSortMode: folderSortMode.value,
    itemSortMode: itemSortMode.value,
    language: appLanguage.value,
    trashAutoDeleteDays: sanitizeTrashAutoDeleteDays(trashAutoDeleteDays.value),
    customExportDirectory: normalizeCustomExportDirectory(customExportDirectory.value),
    dialogQuickCloseEnabled: dialogQuickCloseEnabled.value,
    dialogQuickClosePrompted: dialogQuickClosePrompted.value,
    detailOutlineDefaultOpen: detailOutlineDefaultOpen.value,
    deleteConfirmEnabled: deleteConfirmEnabled.value,
    appearance: appearanceStore.exportSettings(),
    favoriteIcons: normalizeFavoriteEntityIcons(favoriteIcons.value),
    favoriteColors: normalizeFavoriteEntityColors(favoriteColors.value),
  };
}

function normalizeCustomExportDirectory(value: string | null | undefined) {
  const trimmed = value?.trim() ?? "";
  return trimmed || null;
}

function hasActiveFilterValues(filters: RecordFilters) {
  return Boolean(filters.dateFrom || filters.dateTo || Object.values(filters.fieldValues).some((values) => values.length > 0));
}

function selectedFilterValueOption(
  value: string,
  linkedField: FilterFieldOption | undefined,
  baseField: FilterFieldOption | undefined,
  linkedRecordCount: number,
): FilterValueOption {
  const linkedOption = linkedField?.values.find((option) => option.value === value);
  if (linkedOption) {
    return linkedOption;
  }

  const baseOption = baseField?.values.find((option) => option.value === value);
  return {
    value,
    label: baseOption?.label ?? value,
    count: value === EMPTY_FILTER_VALUE ? linkedRecordCount : 0,
  };
}

function buildLinkedFilterFieldOptions(
  baseOptions: FilterFieldOption[],
  linkedOptions: FilterFieldOption[],
  filters: RecordFilters,
  linkedRecordCount: number,
): FilterFieldOption[] {
  const linkedOptionMap = new Map(linkedOptions.map((field) => [field.key, field]));
  const usedFieldKeys = new Set<string>();
  const hasActiveFilters = hasActiveFilterValues(filters);
  const fields: FilterFieldOption[] = [];

  for (const baseField of baseOptions) {
    const selectedValues = filters.fieldValues[baseField.key] ?? [];
    const linkedField = linkedOptionMap.get(baseField.key);

    if (selectedValues.length) {
      fields.push({
        ...baseField,
        values: selectedValues.map((value) => selectedFilterValueOption(value, linkedField, baseField, linkedRecordCount)),
      });
      usedFieldKeys.add(baseField.key);
      continue;
    }

    if (!linkedField) {
      continue;
    }

    const values = hasActiveFilters ? linkedField.values.filter((option) => option.count > 0) : linkedField.values;
    if (!values.length) {
      continue;
    }

    fields.push({
      ...linkedField,
      values,
    });
    usedFieldKeys.add(linkedField.key);
  }

  for (const [fieldKey, selectedValues] of Object.entries(filters.fieldValues)) {
    if (!selectedValues.length || usedFieldKeys.has(fieldKey)) {
      continue;
    }

    fields.push({
      key: fieldKey,
      label: fieldKey,
      scope: "custom",
      values: selectedValues.map((value) => ({
        value,
        label: value,
        count: value === EMPTY_FILTER_VALUE ? linkedRecordCount : 0,
      })),
    });
  }

  return fields;
}

function setCollapsedFolderIds(folderIds: string[]) {
  collapsedFolderIds.value = normalizeFolderIdList(folderIds);
  saveCollapsedFolderIdsToStorage(collapsedFolderIds.value);
}

function setExpandedCollectionIds(collectionIds: string[]) {
  expandedCollectionIds.value = normalizeFolderIdList(collectionIds);
  saveExpandedCollectionIdsToStorage(expandedCollectionIds.value);
}

function updateFolderSortMode(value: string) {
  if (folderSortOptions.some((option) => option.value === value)) {
    folderSortMode.value = value as FolderSortMode;
  }
}

function updateItemSortMode(value: string) {
  if (itemSortOptions.some((option) => option.value === value)) {
    itemSortMode.value = value as ItemSortMode;
  }
}

function updateToolbarSortMode(value: string) {
  if (toolbarScope.value === "tree") {
    updateItemSortMode(value);
    return;
  }

  updateFolderSortMode(value);
}

function updateAppLanguage(value: string) {
  if (isAppLanguage(value)) {
    appLanguage.value = value;
  }
}

function sanitizeTrashAutoDeleteDays(value: number) {
  return trashAutoDeleteOptions.some((option) => option.value === value)
    ? value
    : TRASH_AUTO_DELETE_DEFAULT_DAYS;
}

function updateTrashAutoDeleteDays(value: number) {
  const nextValue = sanitizeTrashAutoDeleteDays(value);
  if (trashAutoDeleteDays.value === nextValue) {
    purgeExpiredTrashItems();
    return;
  }

  trashAutoDeleteDays.value = nextValue;
  purgeExpiredTrashItems();
}

const folderMap = computed(
  () => new Map(workspace.value.folders.map((folder) => [folder.id, folder])),
);
const sessionMap = computed(
  () => new Map(workspace.value.sessions.map((session) => [session.id, session])),
);
const recordMap = computed(
  () => new Map(workspace.value.records.map((record) => [record.id, record])),
);
const activeFolders = computed(() =>
  workspace.value.folders.filter((folder) => folder.status !== "trash"),
);
const navigableActiveFolders = computed(() =>
  activeFolders.value.filter((folder) => !isUncategorizedFolderId(folder.id)),
);
const trashedFolders = computed(() =>
  workspace.value.folders.filter((folder) => folder.status === "trash"),
);
const folderChildrenMap = computed(() => buildFolderChildrenMap(workspace.value.folders));
const activeFolderChildrenMap = computed(() => buildFolderChildrenMap(activeFolders.value));
const visibleFolderChildrenMap = computed(() =>
  buildFolderChildrenMap(activeView.value === "trash" ? trashedFolders.value : navigableActiveFolders.value),
);
const recordsBySessionMap = computed(() => {
  const map = new Map<string, GenerationRecord[]>();

  for (const record of workspace.value.records) {
    const current = map.get(record.sessionId) ?? [];
    current.push(record);
    map.set(record.sessionId, current);
  }

  return map;
});
const leafFolderIds = computed(() => {
  return new Set(
    activeFolders.value
      .filter((folder) => (activeFolderChildrenMap.value.get(folder.id) ?? []).length === 0)
      .map((folder) => folder.id),
  );
});
const leafFolderByProjectId = computed(() => {
  const map = new Map<string, string>();

  for (const folder of activeFolders.value) {
    if (!leafFolderIds.value.has(folder.id)) {
      continue;
    }

    for (const projectId of folder.linkedProjectIds) {
      map.set(projectId, folder.id);
    }
  }

  return map;
});

function buildFolderTreeNodes(parentId: string | null, keyword: string): FolderTreeNodeView[] {
  return (visibleFolderChildrenMap.value.get(parentId) ?? [])
    .map((folder) => {
      const children = buildFolderTreeNodes(folder.id, keyword);
      const hasChildren = (visibleFolderChildrenMap.value.get(folder.id) ?? []).length > 0;
      const displayName = folderDisplayName(folder);
      const matchesKeyword = !keyword || displayName.toLowerCase().includes(keyword) || folder.name.toLowerCase().includes(keyword);

      if (!matchesKeyword && !children.length) {
        return null;
      }

      const node: FolderTreeNodeView = {
        id: folder.id,
        name: displayName,
        icon: folder.icon,
        iconColor: folder.iconColor,
        isLeaf: leafFolderIds.value.has(folder.id),
        hasChildren,
        isExpanded: !!keyword || !collapsedFolderIds.value.includes(folder.id),
        children,
      };

      if (folder.status === "trash") {
        node.trashCountdownLabel = trashCountdownLabel(folder.trashedAt);
      }

      return node;
    })
    .filter((folder): folder is FolderTreeNodeView => folder !== null);
}

const folderTree = computed<FolderTreeNodeView[]>(() => {
  const keyword = navQuery.value.trim().toLowerCase();
  const tree = buildFolderTreeNodes(null, keyword);
  if (activeView.value !== "trash" || !trashedUncategorizedRecords.value.length) {
    return tree;
  }

  if (keyword && !UNCATEGORIZED_FOLDER_NAME.toLowerCase().includes(keyword)) {
    return tree;
  }

  return [
    {
      id: UNCATEGORIZED_FOLDER_ID,
      name: t(UNCATEGORIZED_FOLDER_NAME),
      icon: "inbox",
      isLeaf: true,
      hasChildren: false,
      isExpanded: true,
      isVirtual: true,
      children: [],
    },
    ...tree,
  ];
});

const recentProjects = computed<RecentProjectView[]>(() => {
  return [...workspace.value.records]
    .filter((record) => record.status !== "trash")
    .sort((left, right) => Date.parse(right.lastViewedAt) - Date.parse(left.lastViewedAt))
    .slice(0, 3)
    .map((record) => ({
      id: record.id,
      title: resolveTitle(record.title),
      icon: record.icon,
      iconColor: record.iconColor,
    }));
});

const contextRecords = computed(() => {
  if (sidebarMode.value === "all") {
    return recordsForView("all");
  }

  if (sidebarMode.value === "starred") {
    return recordsForView("starred");
  }

  if (sidebarMode.value === "uncategorized") {
    return recordsForView("uncategorized");
  }

  if (sidebarMode.value === "trash") {
    if (isUncategorizedFolderId(selectedFolderId.value)) {
      return trashedUncategorizedRecords.value;
    }

    if (selectedFolderId.value && isFolderTrashed(selectedFolderId.value)) {
      return recordsForFolder(selectedFolderId.value, "trash");
    }
    return recordsForView("trash");
  }

  if (!selectedFolderId.value) {
    return [];
  }

  return recordsForFolder(selectedFolderId.value);
});

const allFilterFieldOptions = computed(() => buildFilterFieldOptions(contextRecords.value));
const hiddenFilterFieldKeySet = computed(() => new Set(hiddenFilterFieldKeys.value.map((fieldKey) => rootFilterFieldKey(fieldKey))));
const filterFieldOptions = computed(() => {
  return allFilterFieldOptions.value.filter((field) => !hiddenFilterFieldKeySet.value.has(rootFilterFieldKey(field.key)));
});

const filteredContextRecords = computed(() => {
  return contextRecords.value.filter((record) => recordMatchesFilters(record, recordFilters.value));
});
const linkedFilterFieldOptions = computed(() => {
  return buildLinkedFilterFieldOptions(
    allFilterFieldOptions.value,
    buildFilterFieldOptions(filteredContextRecords.value),
    recordFilters.value,
    filteredContextRecords.value.length,
  );
});

const secondColumnRecords = computed(() => {
  const records =
    sidebarMode.value === "folder" && selectedFolderId.value && !leafFolderIds.value.has(selectedFolderId.value)
      ? []
      : filteredContextRecords.value;

  return records;
});
const secondColumnSessionIds = computed(() => {
  const sessionIds = new Set(secondColumnRecords.value.map((record) => record.sessionId));

  if (sidebarMode.value === "trash") {
    let projectIds: Set<string> | null = null;
    if (isUncategorizedFolderId(selectedFolderId.value)) {
      projectIds = new Set(projectIdsForFolder(UNCATEGORIZED_FOLDER_ID, true));
    } else if (selectedFolderId.value && isFolderTrashed(selectedFolderId.value)) {
      projectIds = new Set(projectIdsForFolder(selectedFolderId.value, true));
    }

    for (const session of workspace.value.sessions) {
      if (session.status === "trash" && (!projectIds || projectIds.has(session.projectId))) {
        sessionIds.add(session.id);
      }
    }
  }

  if (sidebarMode.value === "folder" && selectedFolderId.value && leafFolderIds.value.has(selectedFolderId.value)) {
    const projectIds = new Set(projectIdsForFolder(selectedFolderId.value));

    for (const session of workspace.value.sessions) {
      if (projectIds.has(session.projectId) && session.title.trim().length > 0 && session.status !== "trash") {
        sessionIds.add(session.id);
      }
    }
  }

  return [...sessionIds];
});

const secondColumnItems = computed<SecondColumnItemView[]>(() => {
  const keyword = secondQuery.value.trim().toLowerCase();
  const items: SecondColumnItemView[] = [];

  for (const sessionId of secondColumnSessionIds.value) {
    const session = sessionMap.value.get(sessionId);
    if (!session) {
      continue;
    }

    const sessionRecords = sortRecordsForDisplay(
      secondColumnRecords.value.filter((record) => record.sessionId === sessionId),
    );
    const allSessionRecords = sortRecordsForDisplay(recordsBySessionMap.value.get(sessionId) ?? []);
    if (sidebarMode.value === "uncategorized") {
      for (const record of sessionRecords) {
        if (keyword && !recordMatchesKeyword(record, keyword)) {
          continue;
        }

        items.push({
          kind: "project",
          id: record.id,
          title: resolveTitle(record.title),
          icon: record.icon,
          iconColor: record.iconColor,
          starred: isRecordStarred(record),
          createdAt: record.createdAt,
          createdLabel: formatFolderDate(record.createdAt),
          model: record.model,
          trashCountdownLabel: record.status === "trash" ? trashCountdownLabel(record.trashedAt) : undefined,
          order: record.order ?? Number.MAX_SAFE_INTEGER,
          sortTitle: resolveTitle(record.title),
        });
      }
      continue;
    }

    const isCollection = session.title.trim().length > 0 || allSessionRecords.length > 1;
    const collectionTitle = resolveTitle(session.title);

    if (isCollection) {
      const collectionMatches =
        !keyword ||
        collectionTitle.toLowerCase().includes(keyword) ||
        session.model.toLowerCase().includes(keyword) ||
        session.platform.toLowerCase().includes(keyword) ||
        sessionRecords.some((record) => recordMatchesKeyword(record, keyword));

      if (!collectionMatches) {
        continue;
      }

      const filteredChildren = sortRecordsForDisplay(
        keyword
          ? sessionRecords.filter(
              (record) =>
                recordMatchesKeyword(record, keyword) || collectionTitle.toLowerCase().includes(keyword),
            )
          : sessionRecords,
      );

      items.push({
        kind: "collection",
        id: session.id,
        title: collectionTitle,
        icon: session.icon,
        iconColor: session.iconColor,
        createdAt: sessionRecords[0]?.createdAt ?? session.createdAt,
        createdLabel: formatFolderDate(sessionRecords[0]?.createdAt ?? session.createdAt),
        model: session.model,
        trashCountdownLabel: session.status === "trash" ? trashCountdownLabel(session.trashedAt) : undefined,
        projectCount: allSessionRecords.length,
        projects: filteredChildren.map((record) => ({
          id: record.id,
          title: resolveTitle(record.title),
          icon: record.icon,
          iconColor: record.iconColor,
          starred: isRecordStarred(record),
          createdLabel: formatFolderDate(record.createdAt),
          model: record.model,
          trashCountdownLabel: record.status === "trash" ? trashCountdownLabel(record.trashedAt) : undefined,
          createdAt: record.createdAt,
          order: record.order ?? Number.MAX_SAFE_INTEGER,
          sortTitle: resolveTitle(record.title),
        })),
        order: session.order ?? Number.MAX_SAFE_INTEGER,
        sortTitle: collectionTitle,
      });
      continue;
    }

    const record = sessionRecords[0];
    if (!record) {
      continue;
    }

    if (keyword && !recordMatchesKeyword(record, keyword)) {
      continue;
    }

    items.push({
      kind: "project",
      id: record.id,
      title: resolveTitle(record.title),
      icon: record.icon,
      iconColor: record.iconColor,
      starred: isRecordStarred(record),
      createdAt: record.createdAt,
      createdLabel: formatFolderDate(record.createdAt),
      model: record.model,
      trashCountdownLabel: record.status === "trash" ? trashCountdownLabel(record.trashedAt) : undefined,
      order: session.order ?? Number.MAX_SAFE_INTEGER,
      sortTitle: resolveTitle(record.title),
    });
  }

  return [...items].sort(compareSecondColumnItems);
});

const browseRecords = computed(() => {
  if (selectedRecordId.value) {
    return [];
  }

  if (selectedCollectionId.value) {
    return sortRecordsForDisplay(
      secondColumnRecords.value.filter((record) => record.sessionId === selectedCollectionId.value),
    );
  }

  return [...filteredContextRecords.value].sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
});

function browseCardAssetSrc(record: GenerationRecord, asset: AssetAttachment) {
  return (
    buildRecordAssetPreviewUrl(workspaceRootPath.value, record.id, asset.relativePath) ||
    buildEmbeddedAssetPreviewUrl(asset.kind, asset.mimeType, asset.embeddedDataBase64 || asset.embeddedBase64) ||
    (isRemoteSource(asset.source) ? asset.source.trim() : "") ||
    buildLocalAssetPreviewUrl(asset.source)
  );
}

function browseCardsForRecords(records: GenerationRecord[]) {
  return records.map((record): BrowseCardView => {
    const previewAsset =
      record.outputs.find((asset) => asset.kind === "video" && browseCardAssetSrc(record, asset)) ??
      record.outputs.find((asset) => asset.kind === "image" && browseCardAssetSrc(record, asset)) ??
      record.outputs.find((asset) => browseCardAssetSrc(record, asset)) ??
      null;

    return {
      id: record.id,
      title: resolveTitle(record.title),
      icon: record.icon,
      iconColor: record.iconColor,
      starred: isRecordStarred(record),
      model: record.model,
      background: record.poster.background,
      mediaKind: previewAsset?.kind ?? "empty",
      mediaSrc: previewAsset ? browseCardAssetSrc(record, previewAsset) : "",
      durationLabel: previewAsset?.kind === "video" ? previewAsset.duration?.trim() || record.duration.trim() : "",
    };
  });
}

const browseCards = computed(() => {
  return browseCardsForRecords(browseRecords.value);
});

const selectedRecord = computed(() => {
  return selectedRecordId.value ? recordMap.value.get(selectedRecordId.value) ?? null : null;
});
const selectedRecordAssetImportStates = computed(() => assetImportStatesByAssetId(selectedRecord.value));
const assistantContextKind = computed<AssistantContextKind>(() => {
  if (isImportCodeDialogOpen.value) {
    return "import";
  }

  if (isAddProjectDialogOpen.value) {
    return "create";
  }

  if (isEditProjectDialogOpen.value) {
    return "edit";
  }

  if (isSettingsDialogOpen.value) {
    return "settings";
  }

  if (isFilterDialogOpen.value) {
    return "filter";
  }

  if (isExportDialogOpen.value) {
    return "export";
  }

  if (isDuplicateDetectionDialogOpen.value) {
    return "duplicate";
  }

  if (isAssetReuseViewOpen.value) {
    return "assetReuse";
  }

  if (isSearchDrawerOpen.value) {
    return "search";
  }

  if (isCompareViewOpen.value) {
    return "compare";
  }

  return selectedRecord.value ? "detail" : "browse";
});
const assistantContextLabel = computed(() => {
  const labels: Record<AssistantContextKind, string> = {
    browse: t("全部项目"),
    detail: t("项目详情"),
    search: t("搜索"),
    compare: t("对比视图"),
    assetReuse: t("素材复用"),
    duplicate: t("重复检测"),
    import: t("导入"),
    create: t("新建项目"),
    edit: t("编辑"),
    settings: t("设置"),
    filter: t("筛选设置"),
    export: t("导出"),
  };

  return labels[assistantContextKind.value];
});
const assistantSelectedRecordTitle = computed(() => selectedRecord.value?.title ?? "");
const isAssistantQuiet = computed(() =>
  isAddProjectDialogOpen.value ||
  isEditProjectDialogOpen.value ||
  isImportCodeDialogOpen.value ||
  isSettingsDialogOpen.value ||
  isFilterDialogOpen.value ||
  isExportDialogOpen.value ||
  isProjectPresetDialogOpen.value ||
  !!entityCreateDialog.value ||
  !!renameNameIconDialog.value ||
  !!pendingDialogQuickCloseAction.value,
);

function batchSelectionKey(target: ContextEntityTarget) {
  return `${target.kind}:${target.id}`;
}

function parseBatchSelectionKey(key: string): ContextEntityTarget | null {
  const separatorIndex = key.indexOf(":");
  if (separatorIndex <= 0) {
    return null;
  }

  const kind = key.slice(0, separatorIndex);
  const id = key.slice(separatorIndex + 1);
  if (!id || (kind !== "folder" && kind !== "collection" && kind !== "project")) {
    return null;
  }

  return { kind, id };
}

function batchSelectionTargetExists(target: ContextEntityTarget, options: { includeTrash?: boolean } = {}) {
  if (target.kind === "folder") {
    return folderMap.value.has(target.id) && (options.includeTrash || !isFolderTrashed(target.id));
  }

  if (target.kind === "collection") {
    return sessionMap.value.has(target.id) && (options.includeTrash || !isCollectionTrashed(target.id));
  }

  return recordMap.value.has(target.id) && (options.includeTrash || !isProjectTrashed(target.id));
}

function uniqueBatchSelectionTargets(targets: ContextEntityTarget[], options: { includeTrash?: boolean } = {}) {
  const uniqueTargets: ContextEntityTarget[] = [];
  const usedKeys = new Set<string>();

  for (const target of targets) {
    const key = batchSelectionKey(target);
    if (usedKeys.has(key) || !batchSelectionTargetExists(target, options)) {
      continue;
    }

    usedKeys.add(key);
    uniqueTargets.push(target);
  }

  return uniqueTargets;
}

function folderDescendantTargets(folderId: string, options: { includeTrash?: boolean } = {}) {
  const targets: ContextEntityTarget[] = [];
  const childMap = options.includeTrash ? folderChildrenMap.value : activeFolderChildrenMap.value;

  function visit(currentFolderId: string) {
    const target: ContextEntityTarget = { kind: "folder", id: currentFolderId };
    if (batchSelectionTargetExists(target, options)) {
      targets.push(target);
    }

    for (const child of childMap.get(currentFolderId) ?? []) {
      visit(child.id);
    }
  }

  visit(folderId);
  return targets;
}

function collectionCascadeTargets(sessionId: string, options: { includeTrash?: boolean } = {}) {
  const targets: ContextEntityTarget[] = [{ kind: "collection", id: sessionId }];
  const records = options.includeTrash ? sessionRecords(sessionId) : activeRecordsForSession(sessionId);

  for (const record of records) {
    targets.push({ kind: "project", id: record.id });
  }

  return uniqueBatchSelectionTargets(targets, options);
}

function folderCascadeTargets(folderId: string, options: { includeTrash?: boolean } = {}) {
  const targets: ContextEntityTarget[] = [...folderDescendantTargets(folderId, options)];
  const projectIds = new Set(projectIdsForFolder(folderId, options.includeTrash));

  for (const session of workspace.value.sessions) {
    if ((!options.includeTrash && session.status === "trash") || !projectIds.has(session.projectId)) {
      continue;
    }

    if (isCollectionSession(session.id)) {
      targets.push({ kind: "collection", id: session.id });
    }

    const records = options.includeTrash ? sessionRecords(session.id) : activeRecordsForSession(session.id);
    for (const record of records) {
      targets.push({ kind: "project", id: record.id });
    }
  }

  return uniqueBatchSelectionTargets(targets, options);
}

function batchSelectionCascadeTargets(target: ContextEntityTarget, options: { includeTrash?: boolean } = {}) {
  if (target.kind === "folder") {
    return folderCascadeTargets(target.id, options);
  }

  if (target.kind === "collection") {
    return collectionCascadeTargets(target.id, options);
  }

  return uniqueBatchSelectionTargets([target], options);
}

function folderAncestorTargets(folderId: string, options: { includeTrash?: boolean } = {}) {
  const targets: ContextEntityTarget[] = [];
  let parentId = folderMap.value.get(folderId)?.parentId ?? null;

  while (parentId) {
    const target: ContextEntityTarget = { kind: "folder", id: parentId };
    if (batchSelectionTargetExists(target, options)) {
      targets.push(target);
    }
    parentId = folderMap.value.get(parentId)?.parentId ?? null;
  }

  return targets;
}

function batchSelectionAncestorTargets(target: ContextEntityTarget, options: { includeTrash?: boolean } = {}) {
  const targets: ContextEntityTarget[] = [];

  if (target.kind === "folder") {
    targets.push(...folderAncestorTargets(target.id, options));
    return uniqueBatchSelectionTargets(targets, options);
  }

  if (target.kind === "collection") {
    const session = sessionMap.value.get(target.id);
    const folderId = session ? leafFolderByProjectId.value.get(session.projectId) : null;
    if (folderId) {
      targets.push({ kind: "folder", id: folderId }, ...folderAncestorTargets(folderId, options));
    }
    return uniqueBatchSelectionTargets(targets, options);
  }

  const record = recordMap.value.get(target.id);
  const session = record ? sessionMap.value.get(record.sessionId) : null;
  if (session && isCollectionSession(session.id)) {
    targets.push({ kind: "collection", id: session.id });
  }

  const folderId = session ? leafFolderByProjectId.value.get(session.projectId) : null;
  if (folderId) {
    targets.push({ kind: "folder", id: folderId }, ...folderAncestorTargets(folderId, options));
  }

  return uniqueBatchSelectionTargets(targets, options);
}

function isFolderDescendantOf(folderId: string, ancestorFolderId: string) {
  let parentId = folderMap.value.get(folderId)?.parentId ?? null;

  while (parentId) {
    if (parentId === ancestorFolderId) {
      return true;
    }

    parentId = folderMap.value.get(parentId)?.parentId ?? null;
  }

  return false;
}

function batchSelectionTargetContains(
  container: ContextEntityTarget,
  target: ContextEntityTarget,
  options: { includeTrash?: boolean } = {},
) {
  if (batchSelectionKey(container) === batchSelectionKey(target)) {
    return true;
  }

  if (container.kind === "collection") {
    const record = target.kind === "project" ? recordMap.value.get(target.id) : null;
    return record?.sessionId === container.id;
  }

  if (container.kind !== "folder") {
    return false;
  }

  if (target.kind === "folder") {
    return isFolderDescendantOf(target.id, container.id);
  }

  const projectIds = new Set(projectIdsForFolder(container.id, options.includeTrash));
  if (target.kind === "collection") {
    const session = sessionMap.value.get(target.id);
    return !!session && projectIds.has(session.projectId);
  }

  const record = recordMap.value.get(target.id);
  const session = record ? sessionMap.value.get(record.sessionId) : null;
  return !!session && projectIds.has(session.projectId);
}

function collapseBatchSelectionTargets(targets: ContextEntityTarget[], options: { includeTrash?: boolean } = {}) {
  const uniqueTargets = uniqueBatchSelectionTargets(targets, options);

  return uniqueTargets.filter((target) => {
    return !uniqueTargets.some((other) => {
      return batchSelectionKey(other) !== batchSelectionKey(target) && batchSelectionTargetContains(other, target, options);
    });
  });
}

function selectedBatchTargetsForKeys(keys: string[], options: { includeTrash?: boolean } = {}) {
  const targets = keys
    .map(parseBatchSelectionKey)
    .filter((target): target is ContextEntityTarget => !!target && batchSelectionTargetExists(target, options));

  return collapseBatchSelectionTargets(targets, options);
}

function selectedBatchTargetsForPane(paneId: WorkspacePaneId | null = null) {
  if (paneId) {
    const pane = paneState(paneId);
    return selectedBatchTargetsForKeys(pane.batchSelectionKeys, {
      includeTrash: activeViewForPane(pane) === "trash",
    });
  }

  if (isCompareViewOpen.value) {
    const pane = paneState(activeComparePaneId.value);
    return selectedBatchTargetsForKeys(pane.batchSelectionKeys, {
      includeTrash: activeViewForPane(pane) === "trash",
    });
  }

  return selectedBatchTargetsForKeys(batchSelectionKeys.value, {
    includeTrash: activeView.value === "trash",
  });
}

function batchSelectionIncludesTarget(target: ContextEntityTarget, paneId: WorkspacePaneId | null = null) {
  const key = batchSelectionKey(target);
  if (paneId) {
    return paneState(paneId).batchSelectionKeys.includes(key);
  }

  if (isCompareViewOpen.value) {
    return paneState(activeComparePaneId.value).batchSelectionKeys.includes(key);
  }

  return batchSelectionKeys.value.includes(key);
}

function batchActionTargetsForTarget(target: ContextEntityTarget, paneId: WorkspacePaneId | null = null) {
  if (!isBatchSelectionMode.value || !batchSelectionIncludesTarget(target, paneId)) {
    return uniqueBatchSelectionTargets([target], { includeTrash: true });
  }

  const selectedTargets = selectedBatchTargetsForPane(paneId);
  return selectedTargets.length ? selectedTargets : uniqueBatchSelectionTargets([target], { includeTrash: true });
}

const selectedBatchTargets = computed(() => {
  return selectedBatchTargetsForPane(null);
});

const activeProjectRecord = computed(() => {
  const recordId = isCompareViewOpen.value
    ? paneState(activeComparePaneId.value).selectedRecordId
    : selectedRecord.value?.id ?? null;

  return recordId ? recordMap.value.get(recordId) ?? null : null;
});

const toolbarExportTargets = computed<ContextEntityTarget[]>(() => {
  if (isBatchSelectionMode.value) {
    return selectedBatchTargets.value.filter((target) => batchSelectionTargetExists(target));
  }

  return activeProjectRecord.value ? [{ kind: "project", id: activeProjectRecord.value.id }] : [];
});

const currentRecordExportTargets = computed<ContextEntityTarget[]>(() => {
  return activeProjectRecord.value ? [{ kind: "project", id: activeProjectRecord.value.id }] : [];
});

const currentExportTargets = computed(() => exportDialogTargets.value.filter((target) => batchSelectionTargetExists(target)));

const isMultiExportTarget = computed(() => currentExportTargets.value.length > 1);
const isSeparatePackageExport = computed(() => isMultiExportTarget.value && exportPackageMode.value === "separate");
const exportPackagePathMode = computed(() => isSeparatePackageExport.value ? "directory" : "file");
const exportWordRecordCount = computed(() => uniqueExportRecords(currentExportTargets.value).length);
const exportWordPathMode = computed(() => exportWordRecordCount.value > 1 ? "directory" : "file");

function toggleBatchSelectionMode() {
  isBatchSelectionMode.value = !isBatchSelectionMode.value;
  if (!isBatchSelectionMode.value) {
    batchSelectionKeys.value = [];
    for (const paneId of comparePaneIds) {
      updatePaneState(paneId, { batchSelectionKeys: [] });
    }
  }
}

function nextBatchSelectionKeys(currentKeys: string[], target: ContextEntityTarget, options: { includeTrash?: boolean } = {}) {
  const targetKeys = batchSelectionCascadeTargets(target, options).map(batchSelectionKey);
  if (!targetKeys.length) {
    return currentKeys;
  }

  const selectedKeys = new Set(currentKeys);
  const shouldDeselect = targetKeys.every((key) => selectedKeys.has(key));

  if (shouldDeselect) {
    for (const key of targetKeys) {
      selectedKeys.delete(key);
    }

    for (const ancestor of batchSelectionAncestorTargets(target, options)) {
      selectedKeys.delete(batchSelectionKey(ancestor));
    }
  } else {
    for (const key of targetKeys) {
      selectedKeys.add(key);
    }
  }

  return [...selectedKeys].filter((key) => {
    const parsed = parseBatchSelectionKey(key);
    return !!parsed && batchSelectionTargetExists(parsed, options);
  });
}

function toggleBatchSelection(target: ContextEntityTarget) {
  batchSelectionKeys.value = nextBatchSelectionKeys(batchSelectionKeys.value, target, {
    includeTrash: activeView.value === "trash",
  });
}

function toggleBatchSelectionForPane(payload: { paneId: WorkspacePaneId; target: ContextEntityTarget }) {
  activateComparePane(payload.paneId);
  const pane = paneState(payload.paneId);
  updatePaneState(payload.paneId, {
    batchSelectionKeys: nextBatchSelectionKeys(pane.batchSelectionKeys, payload.target, {
      includeTrash: activeViewForPane(pane) === "trash",
    }),
  });
}

const selectedCollectionTitle = computed(() => {
  if (!selectedCollectionId.value) {
    return "";
  }

  return resolveTitle(sessionMap.value.get(selectedCollectionId.value)?.title ?? "");
});

function folderPathForSession(sessionId: string) {
  const session = sessionMap.value.get(sessionId);
  if (!session) {
    return "";
  }

  const folderId = leafFolderByProjectId.value.get(session.projectId);
  if (!folderId) {
    return "";
  }

  return isCollectionSession(session.id) ? collectionPathLabel(session.id) : folderPathLabel(folderId);
}

function folderPathForRecord(record: GenerationRecord | null) {
  if (!record) {
    return "";
  }

  return folderPathForSession(record.sessionId);
}

function collectionTitleForRecord(record: GenerationRecord) {
  const session = sessionMap.value.get(record.sessionId);
  if (!session || !isCollectionSession(session.id)) {
    return "";
  }

  return resolveTitle(session.title);
}

function duplicateContextForRecord(record: GenerationRecord) {
  const session = sessionMap.value.get(record.sessionId);
  const folderId = session ? leafFolderByProjectId.value.get(session.projectId) ?? "" : "";
  return {
    folderId,
    folderPath: folderPathForRecord(record),
    collectionTitle: collectionTitleForRecord(record),
  };
}

const workspaceDuplicateCandidates = computed(() =>
  recordsForView("all").map((record) => duplicateProjectFromRecord(record, duplicateContextForRecord(record))),
);

function duplicateContextForAddProject() {
  const session = addProjectTargetSessionId.value ? sessionMap.value.get(addProjectTargetSessionId.value) ?? null : null;
  const folderId = session
    ? leafFolderByProjectId.value.get(session.projectId) ?? addProjectTargetFolderId.value ?? ""
    : addProjectTargetFolderId.value ?? "";

  return {
    folderId,
    folderPath: folderId ? folderPathLabel(folderId) : "",
    collectionTitle: session ? resolveTitle(session.title) : "",
  };
}

function duplicateCandidateForImportPayload(id: string, payload: AddProjectSubmitPayload) {
  return duplicateProjectFromPayload(id, payload, duplicateContextForAddProject());
}

function duplicateQueueItemPath(itemId: string) {
  const importItemIndex = importBatchQueue.value.findIndex((item) => item.id === itemId);
  if (importItemIndex < 0) {
    return "";
  }

  return t("导入队列 {index} / {total}", {
    index: importItemIndex + 1,
    total: importBatchQueue.value.length,
  });
}

function duplicateCandidateForImportQueueItem(item: ImportBatchQueueItem) {
  return duplicateProjectFromPayload(item.id, item.draft, {
    folderPath: duplicateQueueItemPath(item.id),
  });
}

function previousQueueDuplicateCandidates(itemId: string) {
  const itemIndex = importBatchQueue.value.findIndex((item) => item.id === itemId);
  if (itemIndex < 0) {
    return [];
  }

  return importBatchQueue.value
    .slice(0, itemIndex)
    .map((item) => duplicateCandidateForImportQueueItem(item));
}

function exactDuplicateMatchesForImportPayload(id: string, payload: AddProjectSubmitPayload) {
  const candidate = duplicateCandidateForImportPayload(id, payload);
  const workspaceMatches = findExactDuplicateMatches(candidate, workspaceDuplicateCandidates.value);
  if (workspaceMatches.length) {
    return workspaceMatches;
  }

  return findExactDuplicateMatches(candidate, previousQueueDuplicateCandidates(id)).slice(0, 1);
}

function duplicateProjectNoticesFromMatches(matches: DuplicateProjectCandidate[]) {
  return matches.map((match) => ({
    id: match.id,
    title: match.title,
    path: duplicateNoticePath(match),
  }));
}

function duplicateProjectNoticesForImportPayload(id: string, payload: AddProjectSubmitPayload) {
  return duplicateProjectNoticesFromMatches(exactDuplicateMatchesForImportPayload(id, payload));
}

function duplicateNoticePath(match: DuplicateProjectCandidate) {
  const importItemIndex = importBatchQueue.value.findIndex((item) => item.id === match.id);
  if (importItemIndex >= 0) {
    return duplicateQueueItemPath(match.id);
  }

  return match.folderPath || match.collectionTitle;
}

const addProjectDuplicateQueueCandidates = computed(() =>
  activeImportBatchItemId.value ? previousQueueDuplicateCandidates(activeImportBatchItemId.value) : [],
);
const addProjectDuplicateProjectId = computed(() => activeImportBatchItemId.value ?? "incoming-import");
const showImportDuplicateStatus = computed(() => !!activeImportBatchItemId.value || !!addProjectInitialValue.value);

const selectedFolderPath = computed(() => {
  if (!selectedRecord.value) {
    return selectedFolderId.value ? folderPathLabel(selectedFolderId.value) : "";
  }

  return folderPathForRecord(selectedRecord.value);
});

const assetReuseIndex = computed(() =>
  buildAssetReuseIndex(workspace.value.records, {
    includeRecord: (record) => record.status !== "trash",
    recordContext: (record) => ({
      folderPath: folderPathForRecord(record),
      collectionTitle: collectionTitleForRecord(record),
    }),
  }),
);
const assetReuseGroups = computed(() => assetReuseIndex.value.groups);
const assetReuseGroupsByOccurrenceId = computed(() => assetReuseIndex.value.groupByOccurrenceId);
const isAnalysisViewOpen = computed(() => isAssetReuseViewOpen.value || isDuplicateDetectionDialogOpen.value);
const firstAssetReuseGroup = computed<AssetReuseGroup | null>(() => assetReuseGroups.value[0] ?? null);
const selectedAssetReuseGroup = computed<AssetReuseGroup | null>(
  () =>
    selectedAssetReuseGroupId.value
      ? assetReuseGroups.value.find((group) => group.id === selectedAssetReuseGroupId.value) ?? firstAssetReuseGroup.value
      : null,
);
const isAssetReuseSecondPaneAvailable = computed(
  () => isAssetReuseViewOpen.value && !!selectedAssetReuseGroup.value,
);

const duplicateDetectionScopeOptions = computed(() => {
  const options: Array<{ value: string; label: string; folderId?: string | null; depth?: number; selectable?: boolean }> = [
    { value: "all", label: t("全部"), depth: 0, selectable: true },
  ];
  const uncategorizedFolder = folderMap.value.get(UNCATEGORIZED_FOLDER_ID);
  if (uncategorizedFolder && uncategorizedFolder.status !== "trash") {
    options.push({
      value: `folder:${UNCATEGORIZED_FOLDER_ID}`,
      label: folderPathLabel(UNCATEGORIZED_FOLDER_ID) || t(UNCATEGORIZED_FOLDER_NAME),
      folderId: UNCATEGORIZED_FOLDER_ID,
      depth: 0,
      selectable: true,
    });
  }

  const appendFolders = (parentId: string | null, depth: number) => {
    for (const folder of activeFolderChildrenMap.value.get(parentId) ?? []) {
      if (isUncategorizedFolderId(folder.id)) {
        continue;
      }

      options.push({
        value: `folder:${folder.id}`,
        label: folderPathLabel(folder.id) || folderDisplayName(folder),
        folderId: folder.id,
        depth,
        selectable: true,
      });
      appendFolders(folder.id, depth + 1);
    }
  };

  appendFolders(null, 0);

  return options;
});

function duplicateDetectionScopeFolderId() {
  const value = duplicateDetectionScopeValue.value;
  if (!value.startsWith("folder:")) {
    return null;
  }

  const folderId = value.slice("folder:".length);
  return folderMap.value.has(folderId) ? folderId : null;
}

const duplicateDetectionRecords = computed(() => {
  const folderId = duplicateDetectionScopeFolderId();
  return folderId ? recordsForFolder(folderId) : recordsForView("all");
});

const duplicateDetectionIndex = computed(() => buildProjectDuplicateIndex(duplicateDetectionCandidates.value));
const activeDuplicateDetectionGroups = computed(() =>
  duplicateDetectionActiveKind.value === "exact"
    ? duplicateDetectionIndex.value.exactGroups
    : duplicateDetectionIndex.value.resultGroups,
);
const selectedDuplicateDetectionGroup = computed<ProjectDuplicateGroup | null>(
  () =>
    activeDuplicateDetectionGroups.value.find((group) => group.id === selectedDuplicateDetectionGroupId.value) ??
    activeDuplicateDetectionGroups.value[0] ??
    null,
);
const isDuplicateDetectionSecondPaneAvailable = computed(
  () => isDuplicateDetectionDialogOpen.value && !!selectedDuplicateDetectionGroup.value,
);
const isCurrentSecondPaneAvailable = computed(
  () =>
    (!isAnalysisViewOpen.value && isSecondPaneAvailable.value) ||
    isAssetReuseSecondPaneAvailable.value ||
    isDuplicateDetectionSecondPaneAvailable.value,
);

function clearDuplicateDetectionScanTimer() {
  if (!duplicateDetectionScanTimer) {
    return;
  }

  clearTimeout(duplicateDetectionScanTimer);
  duplicateDetectionScanTimer = null;
}

function startDuplicateDetectionScan() {
  clearDuplicateDetectionScanTimer();
  const scanGeneration = duplicateDetectionScanGeneration + 1;
  duplicateDetectionScanGeneration = scanGeneration;
  const records = [...duplicateDetectionRecords.value];
  duplicateDetectionCandidates.value = [];
  isDuplicateDetectionScanning.value = records.length > 0;

  if (!records.length) {
    return;
  }

  let cursor = 0;
  const chunkSize = 40;
  const scanChunk = () => {
    if (scanGeneration !== duplicateDetectionScanGeneration) {
      return;
    }

    const nextRecords = records.slice(cursor, cursor + chunkSize);
    cursor += nextRecords.length;
    duplicateDetectionCandidates.value = [
      ...duplicateDetectionCandidates.value,
      ...nextRecords.map((record) => duplicateProjectFromRecord(record, duplicateContextForRecord(record))),
    ];

    if (cursor < records.length) {
      duplicateDetectionScanTimer = setTimeout(scanChunk, 0);
      return;
    }

    duplicateDetectionScanTimer = null;
    isDuplicateDetectionScanning.value = false;
  };

  duplicateDetectionScanTimer = setTimeout(scanChunk, 0);
}

function clonePrimaryPaneState(): WorkspacePaneState {
  return {
    sidebarMode: sidebarMode.value,
    isNavCollapsed: isNavCollapsed.value,
    isSecondCollapsed: isSecondCollapsed.value,
    selectedFolderId: selectedFolderId.value,
    selectedCollectionId: selectedCollectionId.value,
    selectedRecordId: selectedRecordId.value,
    navQuery: navQuery.value,
    secondQuery: secondQuery.value,
    collapsedFolderIds: [...collapsedFolderIds.value],
    expandedCollectionIds: [...expandedCollectionIds.value],
    batchSelectionKeys: [...batchSelectionKeys.value],
  };
}

function applyPrimaryPaneState(pane: WorkspacePaneState) {
  sidebarMode.value = pane.sidebarMode;
  selectedFolderId.value = pane.selectedFolderId;
  selectedCollectionId.value = pane.selectedCollectionId;
  selectedRecordId.value = pane.selectedRecordId;
  navQuery.value = pane.navQuery;
  secondQuery.value = pane.secondQuery;
  setCollapsedFolderIds(pane.collapsedFolderIds);
  setExpandedCollectionIds(pane.expandedCollectionIds);
  batchSelectionKeys.value = [...pane.batchSelectionKeys];
  activeToolbarScope.value = pane.selectedCollectionId || pane.selectedRecordId ? "tree" : "nav";
  isNavCollapsed.value = pane.isNavCollapsed;
  isSecondCollapsed.value = pane.isSecondCollapsed;
}

function activeViewForPane(pane: WorkspacePaneState) {
  return pane.sidebarMode === "folder" ? null : pane.sidebarMode;
}

function isProjectPaneAvailable(pane: WorkspacePaneState) {
  if (
    pane.sidebarMode === "all" ||
    pane.sidebarMode === "starred" ||
    pane.sidebarMode === "uncategorized" ||
    pane.sidebarMode === "trash"
  ) {
    return true;
  }

  return !!pane.selectedFolderId && leafFolderIds.value.has(pane.selectedFolderId);
}

function selectedLeafFolderIdForPane(pane: WorkspacePaneState) {
  if (pane.sidebarMode === "uncategorized") {
    return UNCATEGORIZED_FOLDER_ID;
  }

  if (pane.sidebarMode !== "folder") {
    return null;
  }

  return pane.selectedFolderId && leafFolderIds.value.has(pane.selectedFolderId) ? pane.selectedFolderId : null;
}

function currentProjectTargetValueForPane(pane: WorkspacePaneState) {
  if (pane.selectedCollectionId && isSelectableProjectTargetValue(projectTargetValueForCollection(pane.selectedCollectionId))) {
    return projectTargetValueForCollection(pane.selectedCollectionId);
  }

  if (pane.selectedRecordId) {
    const context = collectionContextForProject(pane.selectedRecordId);
    if (context?.isCollection && isSelectableProjectTargetValue(projectTargetValueForCollection(context.sessionId))) {
      return projectTargetValueForCollection(context.sessionId);
    }

    if (context?.folderId && isSelectableProjectFolderId(context.folderId)) {
      return projectTargetValueForFolder(context.folderId);
    }
  }

  const folderId = selectedLeafFolderIdForPane(pane);
  return isSelectableProjectFolderId(folderId) ? projectTargetValueForFolder(folderId) : null;
}

function defaultProjectFolderIdForPane(pane: WorkspacePaneState) {
  const targetValue = currentProjectTargetValueForPane(pane);
  const target = targetValue ? parseProjectTargetValue(targetValue) : null;
  if (target?.kind === "collection") {
    return folderIdForCollection(target.collectionId) ?? UNCATEGORIZED_FOLDER_ID;
  }

  if (target?.kind === "folder") {
    return target.folderId;
  }

  return UNCATEGORIZED_FOLDER_ID;
}

function visibleFolderChildrenMapForPane(pane: WorkspacePaneState) {
  return buildFolderChildrenMap(activeViewForPane(pane) === "trash" ? trashedFolders.value : navigableActiveFolders.value);
}

function buildFolderTreeNodesForPane(
  pane: WorkspacePaneState,
  visibleChildren: Map<string | null, FolderNode[]>,
  parentId: string | null,
  keyword: string,
): FolderTreeNodeView[] {
  return (visibleChildren.get(parentId) ?? [])
    .map((folder) => {
      const children = buildFolderTreeNodesForPane(pane, visibleChildren, folder.id, keyword);
      const hasChildren = (visibleChildren.get(folder.id) ?? []).length > 0;
      const displayName = folderDisplayName(folder);
      const matchesKeyword = !keyword || displayName.toLowerCase().includes(keyword) || folder.name.toLowerCase().includes(keyword);

      if (!matchesKeyword && !children.length) {
        return null;
      }

      const node: FolderTreeNodeView = {
        id: folder.id,
        name: displayName,
        icon: folder.icon,
        iconColor: folder.iconColor,
        isLeaf: leafFolderIds.value.has(folder.id),
        hasChildren,
        isExpanded: !!keyword || !pane.collapsedFolderIds.includes(folder.id),
        children,
      };

      if (folder.status === "trash") {
        node.trashCountdownLabel = trashCountdownLabel(folder.trashedAt);
      }

      return node;
    })
    .filter((folder): folder is FolderTreeNodeView => folder !== null);
}

function folderTreeForPane(pane: WorkspacePaneState) {
  const keyword = pane.navQuery.trim().toLowerCase();
  const tree = buildFolderTreeNodesForPane(pane, visibleFolderChildrenMapForPane(pane), null, keyword);
  if (activeViewForPane(pane) !== "trash" || !trashedUncategorizedRecords.value.length) {
    return tree;
  }

  if (keyword && !UNCATEGORIZED_FOLDER_NAME.toLowerCase().includes(keyword)) {
    return tree;
  }

  return [
    {
      id: UNCATEGORIZED_FOLDER_ID,
      name: t(UNCATEGORIZED_FOLDER_NAME),
      icon: "inbox",
      isLeaf: true,
      hasChildren: false,
      isExpanded: true,
      isVirtual: true,
      children: [],
    },
    ...tree,
  ];
}

function contextRecordsForPane(pane: WorkspacePaneState) {
  if (pane.sidebarMode === "all") {
    return recordsForView("all");
  }

  if (pane.sidebarMode === "starred") {
    return recordsForView("starred");
  }

  if (pane.sidebarMode === "uncategorized") {
    return recordsForView("uncategorized");
  }

  if (pane.sidebarMode === "trash") {
    if (isUncategorizedFolderId(pane.selectedFolderId)) {
      return trashedUncategorizedRecords.value;
    }

    if (pane.selectedFolderId && isFolderTrashed(pane.selectedFolderId)) {
      return recordsForFolder(pane.selectedFolderId, "trash");
    }

    return recordsForView("trash");
  }

  if (!pane.selectedFolderId) {
    return [];
  }

  return recordsForFolder(pane.selectedFolderId);
}

function filteredContextRecordsForPane(pane: WorkspacePaneState) {
  return contextRecordsForPane(pane).filter((record) => recordMatchesFilters(record, recordFilters.value));
}

function secondColumnRecordsForPane(pane: WorkspacePaneState) {
  return pane.sidebarMode === "folder" && pane.selectedFolderId && !leafFolderIds.value.has(pane.selectedFolderId)
    ? []
    : filteredContextRecordsForPane(pane);
}

function secondColumnSessionIdsForPane(pane: WorkspacePaneState) {
  const records = secondColumnRecordsForPane(pane);
  const sessionIds = new Set(records.map((record) => record.sessionId));

  if (pane.sidebarMode === "trash") {
    let projectIds: Set<string> | null = null;
    if (isUncategorizedFolderId(pane.selectedFolderId)) {
      projectIds = new Set(projectIdsForFolder(UNCATEGORIZED_FOLDER_ID, true));
    } else if (pane.selectedFolderId && isFolderTrashed(pane.selectedFolderId)) {
      projectIds = new Set(projectIdsForFolder(pane.selectedFolderId, true));
    }

    for (const session of workspace.value.sessions) {
      if (session.status === "trash" && (!projectIds || projectIds.has(session.projectId))) {
        sessionIds.add(session.id);
      }
    }
  }

  if (pane.sidebarMode === "folder" && pane.selectedFolderId && leafFolderIds.value.has(pane.selectedFolderId)) {
    const projectIds = new Set(projectIdsForFolder(pane.selectedFolderId));

    for (const session of workspace.value.sessions) {
      if (projectIds.has(session.projectId) && session.title.trim().length > 0 && session.status !== "trash") {
        sessionIds.add(session.id);
      }
    }
  }

  return [...sessionIds];
}

function secondColumnItemsForPane(pane: WorkspacePaneState) {
  const keyword = pane.secondQuery.trim().toLowerCase();
  const items: SecondColumnItemView[] = [];
  const records = secondColumnRecordsForPane(pane);

  for (const sessionId of secondColumnSessionIdsForPane(pane)) {
    const session = sessionMap.value.get(sessionId);
    if (!session) {
      continue;
    }

    const sessionRecords = sortRecordsForDisplay(records.filter((record) => record.sessionId === sessionId));
    const allSessionRecords = sortRecordsForDisplay(recordsBySessionMap.value.get(sessionId) ?? []);
    if (pane.sidebarMode === "uncategorized") {
      for (const record of sessionRecords) {
        if (keyword && !recordMatchesKeyword(record, keyword)) {
          continue;
        }

        items.push({
          kind: "project",
          id: record.id,
          title: resolveTitle(record.title),
          icon: record.icon,
          iconColor: record.iconColor,
          starred: isRecordStarred(record),
          createdAt: record.createdAt,
          createdLabel: formatFolderDate(record.createdAt),
          model: record.model,
          trashCountdownLabel: record.status === "trash" ? trashCountdownLabel(record.trashedAt) : undefined,
          order: record.order ?? Number.MAX_SAFE_INTEGER,
          sortTitle: resolveTitle(record.title),
        });
      }
      continue;
    }

    const isCollection = session.title.trim().length > 0 || allSessionRecords.length > 1;
    const collectionTitle = resolveTitle(session.title);

    if (isCollection) {
      const collectionMatches =
        !keyword ||
        collectionTitle.toLowerCase().includes(keyword) ||
        session.model.toLowerCase().includes(keyword) ||
        session.platform.toLowerCase().includes(keyword) ||
        sessionRecords.some((record) => recordMatchesKeyword(record, keyword));

      if (!collectionMatches) {
        continue;
      }

      const filteredChildren = sortRecordsForDisplay(
        keyword
          ? sessionRecords.filter(
              (record) =>
                recordMatchesKeyword(record, keyword) || collectionTitle.toLowerCase().includes(keyword),
            )
          : sessionRecords,
      );

      items.push({
        kind: "collection",
        id: session.id,
        title: collectionTitle,
        icon: session.icon,
        iconColor: session.iconColor,
        createdAt: sessionRecords[0]?.createdAt ?? session.createdAt,
        createdLabel: formatFolderDate(sessionRecords[0]?.createdAt ?? session.createdAt),
        model: session.model,
        trashCountdownLabel: session.status === "trash" ? trashCountdownLabel(session.trashedAt) : undefined,
        projectCount: allSessionRecords.length,
        projects: filteredChildren.map((record) => ({
          id: record.id,
          title: resolveTitle(record.title),
          icon: record.icon,
          iconColor: record.iconColor,
          starred: isRecordStarred(record),
          createdLabel: formatFolderDate(record.createdAt),
          model: record.model,
          trashCountdownLabel: record.status === "trash" ? trashCountdownLabel(record.trashedAt) : undefined,
          createdAt: record.createdAt,
          order: record.order ?? Number.MAX_SAFE_INTEGER,
          sortTitle: resolveTitle(record.title),
        })),
        order: session.order ?? Number.MAX_SAFE_INTEGER,
        sortTitle: collectionTitle,
      });
      continue;
    }

    const record = sessionRecords[0];
    if (!record || (keyword && !recordMatchesKeyword(record, keyword))) {
      continue;
    }

    items.push({
      kind: "project",
      id: record.id,
      title: resolveTitle(record.title),
      icon: record.icon,
      iconColor: record.iconColor,
      starred: isRecordStarred(record),
      createdAt: record.createdAt,
      createdLabel: formatFolderDate(record.createdAt),
      model: record.model,
      trashCountdownLabel: record.status === "trash" ? trashCountdownLabel(record.trashedAt) : undefined,
      order: session.order ?? Number.MAX_SAFE_INTEGER,
      sortTitle: resolveTitle(record.title),
    });
  }

  return [...items].sort(compareSecondColumnItems);
}

function browseRecordsForPane(pane: WorkspacePaneState) {
  if (pane.selectedRecordId) {
    return [];
  }

  const records = secondColumnRecordsForPane(pane);
  if (pane.selectedCollectionId) {
    return sortRecordsForDisplay(records.filter((record) => record.sessionId === pane.selectedCollectionId));
  }

  return [...filteredContextRecordsForPane(pane)].sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
}

function selectedRecordForPane(pane: WorkspacePaneState) {
  return pane.selectedRecordId ? recordMap.value.get(pane.selectedRecordId) ?? null : null;
}

function selectedCollectionTitleForPane(pane: WorkspacePaneState) {
  return pane.selectedCollectionId ? resolveTitle(sessionMap.value.get(pane.selectedCollectionId)?.title ?? "") : "";
}

function selectedFolderPathForPane(pane: WorkspacePaneState) {
  const record = selectedRecordForPane(pane);
  if (record) {
    return folderPathForRecord(record);
  }

  return pane.selectedFolderId ? folderPathLabel(pane.selectedFolderId) : "";
}

function workspacePaneViewModel(pane: WorkspacePaneState): WorkspacePaneViewModel {
  return {
    activeView: activeViewForPane(pane),
    secondPaneAvailable: isProjectPaneAvailable(pane),
    folderTree: folderTreeForPane(pane),
    secondColumnItems: secondColumnItemsForPane(pane),
    browseCards: browseCardsForRecords(browseRecordsForPane(pane)),
    selectedRecord: selectedRecordForPane(pane),
    selectedCollectionTitle: selectedCollectionTitleForPane(pane),
    selectedFolderPath: selectedFolderPathForPane(pane),
    showCreateActions: pane.sidebarMode === "folder" && !!pane.selectedFolderId && leafFolderIds.value.has(pane.selectedFolderId),
  };
}

const comparePaneViewModels = computed<Record<WorkspacePaneId, WorkspacePaneViewModel>>(() => ({
  left: workspacePaneViewModel(comparePanes.value.left),
  right: workspacePaneViewModel(comparePanes.value.right),
}));
const comparePanesUseOverlay = computed(() => viewportWidth.value < COMPARE_PANE_OVERLAY_VIEWPORT_WIDTH);

function searchViewLabel(view: LibraryView) {
  if (view === "all") {
    return t("主页");
  }

  if (view === "starred") {
    return t("星标项目");
  }

  if (view === "uncategorized") {
    return t(UNCATEGORIZED_FOLDER_NAME);
  }

  return t("回收站");
}

function searchScopeValueForDescriptor(descriptor: SearchScopeDescriptor) {
  if (descriptor.kind === "workspace") {
    return "workspace";
  }

  if (descriptor.kind === "view" && descriptor.view) {
    return `view:${descriptor.view}`;
  }

  if (descriptor.kind === "folder" && descriptor.folderId) {
    return `folder:${descriptor.folderId}`;
  }

  if (descriptor.kind === "collection" && descriptor.collectionId) {
    return `collection:${descriptor.collectionId}`;
  }

  return "workspace";
}

function parseSearchScopeValue(value: string): SearchScopeDescriptor | null {
  if (value === "workspace") {
    return { kind: "workspace" };
  }

  if (value.startsWith("view:")) {
    const view = value.slice("view:".length);
    if (view === "all" || view === "uncategorized" || view === "trash") {
      return { kind: "view", view: view as LibraryView };
    }
    if (view === "manage") {
      return { kind: "view", view: "uncategorized" };
    }
    return null;
  }

  if (value.startsWith("folder:")) {
    const folderId = value.slice("folder:".length);
    return folderId ? { kind: "folder", folderId } : null;
  }

  if (value.startsWith("collection:")) {
    const collectionId = value.slice("collection:".length);
    return collectionId ? { kind: "collection", collectionId } : null;
  }

  return null;
}

function createSearchScopeOption(descriptor: SearchScopeDescriptor): SearchScopeOption | null {
  if (descriptor.kind === "workspace") {
    return {
      kind: "workspace",
      value: "workspace",
      label: t("全部工作区"),
    };
  }

  if (descriptor.kind === "view" && descriptor.view) {
    return {
      kind: "view",
      view: descriptor.view,
      value: searchScopeValueForDescriptor(descriptor),
      label: t("当前视图：{view}", { view: searchViewLabel(descriptor.view) }),
    };
  }

  if (descriptor.kind === "folder" && descriptor.folderId) {
    const folder = folderMap.value.get(descriptor.folderId);
    if (!folder || folder.status === "trash") {
      return null;
    }

    return {
      kind: "folder",
      folderId: descriptor.folderId,
      value: searchScopeValueForDescriptor(descriptor),
      label: t("当前文件夹：{folder}", { folder: folderPathLabel(descriptor.folderId) || folder.name }),
    };
  }

  if (descriptor.kind === "collection" && descriptor.collectionId) {
    const session = sessionMap.value.get(descriptor.collectionId);
    if (!session || session.status === "trash" || !isCollectionSession(session.id)) {
      return null;
    }

    return {
      kind: "collection",
      collectionId: descriptor.collectionId,
      value: searchScopeValueForDescriptor(descriptor),
      label: t("当前集合：{collection}", { collection: resolveTitle(session.title) }),
    };
  }

  return null;
}

function currentSearchFolderId(paneId: WorkspacePaneId | null = isCompareViewOpen.value ? activeComparePaneId.value : null) {
  if (isCompareViewOpen.value && paneId) {
    return currentSearchFolderIdForPane(paneState(paneId));
  }

  if (sidebarMode.value === "trash" && isUncategorizedFolderId(selectedFolderId.value)) {
    return null;
  }

  if (selectedCollectionId.value) {
    return folderIdForCollection(selectedCollectionId.value);
  }

  if (selectedRecordId.value) {
    return collectionContextForProject(selectedRecordId.value)?.folderId ?? null;
  }

  if (selectedFolderId.value) {
    const folder = folderMap.value.get(selectedFolderId.value);
    if (folder && folder.status !== "trash") {
      return selectedFolderId.value;
    }
  }

  return null;
}

function currentSearchFolderIdForPane(pane: WorkspacePaneState) {
  if (pane.sidebarMode === "trash" && isUncategorizedFolderId(pane.selectedFolderId)) {
    return null;
  }

  if (pane.selectedCollectionId) {
    return folderIdForCollection(pane.selectedCollectionId);
  }

  if (pane.selectedRecordId) {
    return collectionContextForProject(pane.selectedRecordId)?.folderId ?? null;
  }

  if (pane.selectedFolderId) {
    const folder = folderMap.value.get(pane.selectedFolderId);
    if (folder && folder.status !== "trash") {
      return pane.selectedFolderId;
    }
  }

  return null;
}

function currentSearchCollectionId(paneId: WorkspacePaneId | null = isCompareViewOpen.value ? activeComparePaneId.value : null) {
  if (isCompareViewOpen.value && paneId) {
    return currentSearchCollectionIdForPane(paneState(paneId));
  }

  if (selectedCollectionId.value) {
    return selectedCollectionId.value;
  }

  if (selectedRecordId.value) {
    const context = collectionContextForProject(selectedRecordId.value);
    return context?.isCollection ? context.sessionId : null;
  }

  return null;
}

function currentSearchCollectionIdForPane(pane: WorkspacePaneState) {
  if (pane.selectedCollectionId) {
    return pane.selectedCollectionId;
  }

  if (pane.selectedRecordId) {
    const context = collectionContextForProject(pane.selectedRecordId);
    return context?.isCollection ? context.sessionId : null;
  }

  return null;
}

function buildSearchScopeOptions(paneId: WorkspacePaneId | null = isCompareViewOpen.value ? activeComparePaneId.value : null) {
  const options: SearchScopeOption[] = [];
  const searchActiveView = isCompareViewOpen.value && paneId ? activeViewForPane(paneState(paneId)) : activeView.value;

  const pushOption = (descriptor: SearchScopeDescriptor) => {
    const option = createSearchScopeOption(descriptor);
    if (!option || options.some((item) => item.value === option.value)) {
      return;
    }

    options.push(option);
  };

  pushOption({ kind: "workspace" });

  if (searchActiveView) {
    pushOption({ kind: "view", view: searchActiveView });
  }

  const folderId = currentSearchFolderId(paneId);
  if (folderId) {
    pushOption({ kind: "folder", folderId });
  }

  const collectionId = currentSearchCollectionId(paneId);
  if (collectionId) {
    pushOption({ kind: "collection", collectionId });
  }

  const defaultValue =
    options.find((option) => option.kind === "collection")?.value ??
    options.find((option) => option.kind === "folder")?.value ??
    options.find((option) => option.kind === "workspace")?.value ??
    options.find((option) => option.kind === "view")?.value ??
    "workspace";

  return { options, defaultValue };
}

function ensureSearchScopeOption(value: string) {
  const existing = searchScopeOptions.value.find((option) => option.value === value);
  if (existing) {
    return existing.value;
  }

  const descriptor = parseSearchScopeValue(value);
  if (!descriptor) {
    return searchScopeOptions.value[0]?.value ?? "workspace";
  }

  const option = createSearchScopeOption(descriptor);
  if (!option) {
    return searchScopeOptions.value[0]?.value ?? "workspace";
  }

  searchScopeOptions.value = [...searchScopeOptions.value, option];
  return option.value;
}

const searchScopeDescriptor = computed<SearchScopeDescriptor>(() => {
  return parseSearchScopeValue(searchScopeValue.value) ?? { kind: "workspace" };
});

function syncSearchDrawerPane(paneId: WorkspacePaneId | null) {
  searchDrawerPaneId.value = paneId;
  const { options, defaultValue } = buildSearchScopeOptions(paneId);
  searchScopeOptions.value = options;
  if (!options.some((option) => option.value === searchScopeValue.value)) {
    searchScopeValue.value = defaultValue;
  }
}

function openSearchDrawer() {
  const paneId = isCompareViewOpen.value ? activeComparePaneId.value : null;
  if (!isSearchDrawerOpen.value) {
    syncSearchDrawerPane(paneId);
  } else {
    syncSearchDrawerPane(paneId);
  }

  if (!isSearchDrawerOpen.value) {
    const { defaultValue } = buildSearchScopeOptions(searchDrawerPaneId.value);
    searchScopeValue.value = defaultValue;
    searchEntityFilter.value = "all";
  } else {
    searchScopeValue.value = ensureSearchScopeOption(searchScopeValue.value);
  }

  isSearchDrawerOpen.value = true;
}

function closeSearchDrawer() {
  isSearchDrawerOpen.value = false;
  searchDrawerPaneId.value = null;
  searchDrawerQuery.value = "";
  searchScopeValue.value = "workspace";
  searchScopeOptions.value = [];
  searchEntityFilter.value = "all";
}

function rememberSearchHistoryEntry() {
  const query = searchDrawerQuery.value.trim();
  if (!query) {
    return;
  }

  const scopeValue = ensureSearchScopeOption(searchScopeValue.value);
  const scopeLabel =
    searchScopeOptions.value.find((option) => option.value === scopeValue)?.label ??
    t("全部工作区");
  const id = buildSearchHistoryId(query, scopeValue, searchEntityFilter.value);
  const entry: SearchRecentEntry = {
    id,
    query,
    scopeValue,
    scopeLabel,
    entityFilter: searchEntityFilter.value,
  };

  searchHistory.value = [entry, ...searchHistory.value.filter((item) => item.id !== id)].slice(0, SEARCH_HISTORY_LIMIT);
  saveSearchHistoryToStorage(searchHistory.value);
}

function selectSearchRecent(id: string) {
  const entry = searchHistory.value.find((item) => item.id === id);
  if (!entry) {
    return;
  }

  if (!isSearchDrawerOpen.value) {
    openSearchDrawer();
  } else {
    searchScopeOptions.value = buildSearchScopeOptions(searchDrawerPaneId.value).options;
  }

  searchScopeValue.value = ensureSearchScopeOption(entry.scopeValue);
  searchEntityFilter.value = entry.entityFilter;
  searchDrawerQuery.value = entry.query;
}

function collectActiveFolderSubtreeIds(folderId: string): string[] {
  const folder = folderMap.value.get(folderId);
  if (!folder || folder.status === "trash") {
    return [];
  }

  const ids = [folder.id];
  for (const child of activeFolderChildrenMap.value.get(folder.id) ?? []) {
    ids.push(...collectActiveFolderSubtreeIds(child.id));
  }

  return ids;
}

function folderIdsForSearchScope(descriptor: SearchScopeDescriptor) {
  if (descriptor.kind === "workspace") {
    return activeFolders.value.map((folder) => folder.id);
  }

  if (descriptor.kind === "view" && descriptor.view) {
    return (descriptor.view === "trash" ? trashedFolders.value : activeFolders.value).map((folder) => folder.id);
  }

  if (descriptor.kind === "folder" && descriptor.folderId) {
    return collectActiveFolderSubtreeIds(descriptor.folderId);
  }

  return [];
}

function recordsForSearchScope(descriptor: SearchScopeDescriptor) {
  if (descriptor.kind === "workspace") {
    return recordsForView("all");
  }

  if (descriptor.kind === "view" && descriptor.view) {
    return recordsForView(descriptor.view);
  }

  if (descriptor.kind === "folder" && descriptor.folderId) {
    return recordsForFolder(descriptor.folderId);
  }

  if (descriptor.kind === "collection" && descriptor.collectionId) {
    return activeRecordsForSession(descriptor.collectionId);
  }

  return [] as GenerationRecord[];
}

function searchRank(primaryLabel: string, keyword: string) {
  const normalized = primaryLabel.trim().toLowerCase();
  const compactLabel = normalized.replace(/\s+/g, "");
  const compactKeyword = keyword.replace(/\s+/g, "");
  if (!keyword || !normalized) {
    return 0;
  }

  if (normalized === keyword) {
    return 120;
  }

  if (compactLabel === compactKeyword) {
    return 110;
  }

  if (normalized.startsWith(keyword)) {
    return 100;
  }

  if (compactLabel.startsWith(compactKeyword)) {
    return 90;
  }

  if (normalized.includes(keyword)) {
    return 80;
  }

  if (compactLabel.includes(compactKeyword)) {
    return 70;
  }

  return 0;
}

function formatSearchPathLabel(path: string) {
  const allLabel = t("全部");
  const parts = path
    .split(/\s+(?:\/|\u00bb)\s+/)
    .map((fragment) => fragment.trim())
    .filter(Boolean)
    .filter((fragment, index) => !((fragment === "全部" || fragment === allLabel) && index === 0));

  return parts.length ? `${allLabel} \u00bb ${parts.join(" \u00bb ")}` : allLabel;
}

function folderParentPathLabel(folderId: string) {
  const folder = folderMap.value.get(folderId);
  if (!folder) {
    return "";
  }

  return folder.parentId ? folderPathLabel(folder.parentId) : t("全部");
}

function folderMatchesSearch(folderId: string, keyword: string) {
  const folder = folderMap.value.get(folderId);
  if (!folder) {
    return false;
  }

  return searchRank(folder.name, keyword) > 0;
}

function collectionMatchesSearch(session: SessionFolder, _sessionRecords: GenerationRecord[], keyword: string) {
  if (!keyword) {
    return true;
  }

  return searchRank(resolveTitle(session.title), keyword) > 0;
}

function projectMatchesSearch(record: GenerationRecord, _session: SessionFolder | null, keyword: string) {
  if (!keyword) {
    return true;
  }

  return searchRank(resolveTitle(record.title), keyword) > 0;
}

function projectPathLabel(record: GenerationRecord, session: SessionFolder | null) {
  const basePath = formatSearchPathLabel(folderPathForRecord(record));

  if (session && isCollectionSession(session.id)) {
    return `${basePath} \u00bb ${resolveTitle(session.title)}`;
  }

  return basePath;
}

function sortSearchItems(items: SearchResultItem[]) {
  return [...items].sort((left, right) => {
    if (left.rank !== right.rank) {
      return right.rank - left.rank;
    }

    const titleComparison = left.title.localeCompare(right.title, getAppLocale(appLanguage.value));
    if (titleComparison !== 0) {
      return titleComparison;
    }

    const pathComparison = left.path.localeCompare(right.path, getAppLocale(appLanguage.value));
    if (pathComparison !== 0) {
      return pathComparison;
    }

    return left.id.localeCompare(right.id, "en");
  });
}

const searchResultItems = computed<SearchResultItem[]>(() => {
  const keyword = searchDrawerQuery.value.trim().toLowerCase();
  if (!keyword) {
    return [];
  }

  const descriptor = searchScopeDescriptor.value;
  const items: SearchResultItem[] = [];
  const scopedRecords = recordsForSearchScope(descriptor);
  const recordsBySession = new Map<string, GenerationRecord[]>();

  for (const record of scopedRecords) {
    const current = recordsBySession.get(record.sessionId) ?? [];
    current.push(record);
    recordsBySession.set(record.sessionId, current);
  }

  for (const folderId of folderIdsForSearchScope(descriptor)) {
    const folder = folderMap.value.get(folderId);
    if (!folder || !folderMatchesSearch(folderId, keyword)) {
      continue;
    }

    items.push({
      id: folder.id,
      kind: "folder",
      typeLabel: t("文件夹"),
      title: folder.name,
      icon: folder.icon,
      iconColor: folder.iconColor,
      path: folderParentPathLabel(folder.id),
      rank: searchRank(folder.name, keyword),
    });
  }

  const collectionIds = new Set<string>();
  for (const record of scopedRecords) {
    if (isCollectionSession(record.sessionId)) {
      collectionIds.add(record.sessionId);
    }
  }

  if (descriptor.kind === "collection" && descriptor.collectionId && isCollectionSession(descriptor.collectionId)) {
    collectionIds.add(descriptor.collectionId);
  }

  for (const sessionId of collectionIds) {
    const session = sessionMap.value.get(sessionId);
    if (!session) {
      continue;
    }

    const sessionRecords = recordsBySession.get(sessionId) ?? activeRecordsForSession(sessionId);
    if (!sessionRecords.length && descriptor.kind !== "collection") {
      continue;
    }

    if (!collectionMatchesSearch(session, sessionRecords, keyword)) {
      continue;
    }

      items.push({
        id: session.id,
        kind: "collection",
        typeLabel: t("集合"),
        title: resolveTitle(session.title),
        icon: session.icon,
        iconColor: session.iconColor,
        path: formatSearchPathLabel(folderPathForSession(session.id)),
        rank: searchRank(resolveTitle(session.title), keyword),
      });
  }

  for (const record of scopedRecords) {
    const session = sessionMap.value.get(record.sessionId) ?? null;
    if (!projectMatchesSearch(record, session, keyword)) {
      continue;
    }

    items.push({
      id: record.id,
      kind: "project",
      typeLabel: t("项目"),
      title: resolveTitle(record.title),
      icon: record.icon,
      iconColor: record.iconColor,
      path: projectPathLabel(record, session),
      rank: searchRank(resolveTitle(record.title), keyword),
    });
  }

  const sortedItems = sortSearchItems(items);
  if (searchEntityFilter.value === "all") {
    return sortedItems;
  }

  return sortedItems.filter((item) => item.kind === searchEntityFilter.value);
});

function navigateToSearchResult(target: ContextEntityTarget) {
  rememberSearchHistoryEntry();

  if (isCompareViewOpen.value) {
    const paneId = searchDrawerPaneId.value ?? activeComparePaneId.value;
    if (target.kind === "folder") {
      handleFocusFolderForPane(paneId, target.id);
      closeSearchDrawer();
      return;
    }

    if (target.kind === "collection") {
      const folderId = folderIdForCollection(target.id);
      if (folderId) {
        focusFolderForPane(paneId, folderId);
      }

      focusCollectionForPane(paneId, target.id);
      closeSearchDrawer();
      return;
    }

    focusRecentProjectForPane(paneId, target.id);
    closeSearchDrawer();
    return;
  }

  if (target.kind === "folder") {
    handleFocusFolder(target.id);
    isNavCollapsed.value = false;
    closeSearchDrawer();
    return;
  }

  if (target.kind === "collection") {
    const folderId = folderIdForCollection(target.id);
    if (folderId) {
      focusFolder(folderId);
    }

    focusCollection(target.id);
    closeSearchDrawer();
    return;
  }

  focusRecentProject(target.id);
  closeSearchDrawer();
}

const isSecondPaneAvailable = computed(() => {
  if (
    sidebarMode.value === "all" ||
    sidebarMode.value === "starred" ||
    sidebarMode.value === "uncategorized" ||
    sidebarMode.value === "trash"
  ) {
    return true;
  }

  return !!selectedFolderId.value && leafFolderIds.value.has(selectedFolderId.value);
});
const contentAreaRef = ref<HTMLElement | null>(null);
const toolbarSearchPanelLeft = ref(0);
const toolbarSearchPanelWidth = ref(0);
function measureToolbarSearchPanelWidth() {
  if (typeof document === "undefined" || !contentAreaRef.value) {
    return;
  }

  const candidates = Array.from(document.querySelectorAll("main > header input"))
    .map((input) => input.parentElement)
    .filter((element): element is HTMLElement => !!element);
  const visiblePanels = candidates.filter((element) => getComputedStyle(element).visibility !== "hidden");
  const measuredPanel =
    [...(visiblePanels.length ? visiblePanels : candidates)].sort(
      (left, right) => right.getBoundingClientRect().width - left.getBoundingClientRect().width,
    )[0] ?? null;
  if (!measuredPanel) {
    toolbarSearchPanelWidth.value = 0;
    toolbarSearchPanelLeft.value = 0;
    return;
  }

  const panelRect = measuredPanel.getBoundingClientRect();
  const contentRect = contentAreaRef.value.getBoundingClientRect();
  toolbarSearchPanelWidth.value = Math.round(panelRect.width);
  toolbarSearchPanelLeft.value = Math.max(0, Math.round(panelRect.left - contentRect.left));
}

function currentContentAreaWidth() {
  if (contentAreaRef.value) {
    return Math.round(contentAreaRef.value.getBoundingClientRect().width);
  }

  return availableWindowWidth();
}

const searchDrawerWidth = computed(() => {
  if (toolbarSearchPanelWidth.value) {
    return toolbarSearchPanelWidth.value;
  }

  const visibleWidth =
    (isNavCollapsed.value ? 0 : navPaneWidth.value) +
    (isSecondPaneAvailable.value && !isSecondCollapsed.value ? secondPaneWidth.value : 0);
  const fallbackWidth =
    visibleWidth ||
    NAV_PANE_DEFAULT_WIDTH +
      (isSecondPaneAvailable.value ? SECOND_PANE_DEFAULT_WIDTH : 0);
  const maxWidth = Math.max(
    NAV_PANE_MIN_WIDTH,
    currentContentAreaWidth() - toolbarSearchPanelLeft.value - MAIN_CONTENT_MIN_WIDTH,
  );

  return Math.max(NAV_PANE_MIN_WIDTH, Math.min(fallbackWidth, maxWidth));
});
const searchDrawerReservedWidth = computed(() => {
  return toolbarSearchPanelLeft.value + searchDrawerWidth.value;
});
const searchDrawerStyle = computed(() => {
  return {
    left: `${toolbarSearchPanelLeft.value}px`,
    width: `${searchDrawerWidth.value}px`,
  };
});
const showProjectCreateAction = computed(() => {
  return sidebarMode.value === "folder" && !!selectedFolderId.value && leafFolderIds.value.has(selectedFolderId.value);
});
const toolbarScope = computed<ToolbarScope>(() => {
  if (isCompareViewOpen.value) {
    const pane = paneState(activeComparePaneId.value);
    return activeToolbarScope.value === "tree" && isProjectPaneAvailable(pane) ? "tree" : "nav";
  }

  if (activeToolbarScope.value === "tree" && isSecondPaneAvailable.value && !isSecondCollapsed.value) {
    return "tree";
  }

  return "nav";
});
const toolbarSortOptions = computed(() => {
  return toolbarScope.value === "tree" ? localizedItemSortOptions.value : localizedFolderSortOptions.value;
});
const toolbarSortMode = computed(() => {
  return toolbarScope.value === "tree" ? itemSortMode.value : folderSortMode.value;
});
const currentLanguageLabel = computed(() => t(getAppLanguageLabel(appLanguage.value)));
const searchInputPlaceholder = computed(() => t("搜索文件夹、集合、项目"));
const toolbarSearchQuery = computed({
  get() {
    return searchDrawerQuery.value;
  },
  set(value: string) {
    searchDrawerQuery.value = value;
  },
});
const isToolbarFilterActive = computed(() => {
  return countActiveFilters(recordFilters.value) > 0;
});
const activeFilterCount = computed(() => {
  return countActiveFilters(recordFilters.value);
});
const activeFilterSummary = computed(() => {
  return buildActiveFilterSummary(recordFilters.value, filterFieldOptions.value);
});
const canCreateCollection = computed(() => {
  if (isCompareViewOpen.value) {
    const pane = paneState(activeComparePaneId.value);
    const folderId = selectedLeafFolderIdForPane(pane);
    return pane.sidebarMode === "folder" && !!folderId && !isUncategorizedFolderId(folderId);
  }

  const folderId = selectedLeafFolderId();
  return showProjectCreateAction.value && !!folderId && !isUncategorizedFolderId(folderId);
});
const canCreateProject = computed(() => true);
const canEditProject = computed(() => !!activeProjectRecord.value);
const canOpenCurrentProjectFolder = computed(() => !!activeProjectRecord.value && isWorkspaceBackendAvailable.value);
const canExportCurrentProject = computed(() => toolbarExportTargets.value.length > 0 && isWorkspaceBackendAvailable.value);
const draggedEntityKind = computed<ContextEntityKind | null>(() => draggedEntity.value?.kind ?? null);
const allowHierarchyDrag = computed(() => activeView.value !== "trash");
const hasTrashItems = computed(() => trashHasItems());
const storageUsage = computed(() => {
  let homeBytes = 0;
  let trashBytes = 0;

  for (const record of workspace.value.records) {
    const bytes = recordStorageBytes(record);
    if (record.status === "trash") {
      trashBytes += bytes;
    } else {
      homeBytes += bytes;
    }
  }

  return { homeBytes, trashBytes };
});
const homeStorageLabel = computed(() => formatStorageSize(storageUsage.value.homeBytes));
const trashStorageLabel = computed(() => formatStorageSize(storageUsage.value.trashBytes));

const addProjectBrowserFolderOptions = computed<ProjectTargetOption[]>(() => {
  const options: ProjectTargetOption[] = [];
  const uncategorizedFolder = folderMap.value.get(UNCATEGORIZED_FOLDER_ID);
  if (uncategorizedFolder && uncategorizedFolder.status !== "trash") {
    options.push({
      id: UNCATEGORIZED_FOLDER_ID,
      value: projectTargetValueForFolder(UNCATEGORIZED_FOLDER_ID),
      kind: "folder",
      folderId: UNCATEGORIZED_FOLDER_ID,
      label: t(UNCATEGORIZED_FOLDER_NAME),
      pathLabel: folderPathLabel(UNCATEGORIZED_FOLDER_ID) || t(UNCATEGORIZED_FOLDER_NAME),
      depth: 0,
      selectable: isSelectableProjectFolderId(UNCATEGORIZED_FOLDER_ID),
    });
  }

  const appendFolders = (parentId: string | null, depth: number) => {
    for (const folder of activeFolderChildrenMap.value.get(parentId) ?? []) {
      if (isUncategorizedFolderId(folder.id)) {
        continue;
      }

      const selectable = isSelectableProjectFolderId(folder.id);
      options.push({
        id: folder.id,
        value: projectTargetValueForFolder(folder.id),
        kind: "folder",
        folderId: folder.id,
        label: folderDisplayName(folder),
        pathLabel: folderPathLabel(folder.id) || folderDisplayName(folder),
        depth,
        selectable,
      });
      appendFolders(folder.id, depth + 1);
    }
  };

  appendFolders(null, 0);

  return options;
});

const addProjectBrowserTargetOptions = computed<ProjectTargetOption[]>(() => {
  const options: ProjectTargetOption[] = [];

  for (const folderOption of addProjectBrowserFolderOptions.value) {
    if (!folderOption.folderId || !folderOption.selectable) {
      continue;
    }

    const folder = folderMap.value.get(folderOption.folderId);
    if (!folder) {
      continue;
    }

    options.push({
      id: folder.id,
      value: projectTargetValueForFolder(folder.id),
      kind: "folder",
      folderId: folder.id,
      label: isUncategorizedFolderId(folder.id) ? t(UNCATEGORIZED_FOLDER_NAME) : t("单独项目"),
      pathLabel: folderPathLabel(folder.id) || folderDisplayName(folder),
      selectable: true,
    });

    const projectIds = new Set(folder.linkedProjectIds);
    for (const session of workspace.value.sessions) {
      if (session.status === "trash" || !projectIds.has(session.projectId) || !isCollectionSession(session.id)) {
        continue;
      }

      options.push({
        id: session.id,
        value: projectTargetValueForCollection(session.id),
        kind: "collection",
        folderId: folder.id,
        collectionId: session.id,
        label: resolveTitle(session.title),
        pathLabel: collectionPathLabel(session.id),
        selectable: true,
      });
    }
  }

  return options;
});

const validRecentProjectTargetValues = computed(() =>
  recentProjectTargetValues.value.filter((value) => isSelectableProjectTargetValue(value)),
);

const addProjectSelectedTargetValue = computed(() => {
  if (addProjectTargetSessionId.value) {
    return projectTargetValueForCollection(addProjectTargetSessionId.value);
  }

  if (addProjectTargetFolderId.value) {
    return projectTargetValueForFolder(addProjectTargetFolderId.value);
  }

  return projectTargetValueForFolder(UNCATEGORIZED_FOLDER_ID);
});

const addProjectQuickTargetOptions = computed<ProjectTargetOption[]>(() => {
  return buildProjectQuickTargetOptions(
    [
      { value: projectTargetValueForFolder(UNCATEGORIZED_FOLDER_ID), tag: t("默认") },
      { value: addProjectSelectedTargetValue.value, tag: t("当前") },
      ...validRecentProjectTargetValues.value.slice(0, QUICK_PROJECT_TARGET_RECENT_LIMIT).map((value) => ({
        value,
        tag: t("最近"),
      })),
    ],
    projectTargetOptionForValue,
  );
});

const leadingHandleStackStyle = computed(() => ({
  left: isNavCollapsed.value ? "0px" : `${isAnalysisViewOpen.value ? ANALYSIS_PANE_WIDTH : navPaneWidth.value}px`,
}));

const addProjectDialogFolderPath = computed(() => {
  return projectTargetOptionForValue(addProjectSelectedTargetValue.value)?.label ?? t(UNCATEGORIZED_FOLDER_NAME);
});

const editingRecord = computed(() => {
  return editingRecordId.value ? recordMap.value.get(editingRecordId.value) ?? null : null;
});

const editProjectDialogFolderPath = computed(() => {
  return formatSearchPathLabel(folderPathForRecord(editingRecord.value));
});

const moveDestinationOptions = computed<MoveDestinationOption[]>(() => {
  if (!moveDialog.value) {
    return [];
  }

  const targets = collapseBatchSelectionTargets(moveDialog.value.targets ?? [moveDialog.value.target]);

  if (targets.every((item) => item.kind === "folder")) {
    const blockedFolderIds = new Set(
      targets.flatMap((item) => item.kind === "folder" ? collectFolderSubtreeIds(item.id) : []),
    );
    return [
      { id: "root", label: t("全部"), value: "root" },
      ...activeFolders.value
        .filter((folder) => !blockedFolderIds.has(folder.id) && !isUncategorizedFolderId(folder.id))
        .map((folder) => ({
          id: folder.id,
          label: folderPathLabel(folder.id) || folderDisplayName(folder),
          value: folder.id,
        })),
    ];
  }

  if (targets.every((item) => item.kind === "collection")) {
    return activeFolders.value
      .filter((folder) => leafFolderIds.value.has(folder.id) && !isUncategorizedFolderId(folder.id))
      .map((folder) => ({
        id: folder.id,
        label: folderPathLabel(folder.id) || folderDisplayName(folder),
        value: folder.id,
      }));
  }

  if (!targets.every((item) => item.kind === "project")) {
    const blockedFolderIds = new Set(
      targets.flatMap((item) => item.kind === "folder" ? collectFolderSubtreeIds(item.id) : []),
    );
    return activeFolders.value
      .filter((folder) => leafFolderIds.value.has(folder.id) && !isUncategorizedFolderId(folder.id) && !blockedFolderIds.has(folder.id))
      .map((folder) => ({
        id: folder.id,
        label: folderPathLabel(folder.id) || folderDisplayName(folder),
        value: folder.id,
      }));
  }

  const options: MoveDestinationOption[] = [];
  for (const folder of activeFolders.value) {
    if (!leafFolderIds.value.has(folder.id)) {
      continue;
    }

    options.push({
      id: `folder:${folder.id}`,
      label: `${folderPathLabel(folder.id) || folderDisplayName(folder)} \u00bb ${t("单独项目")}`,
      value: `folder:${folder.id}`,
    });
  }

  for (const session of workspace.value.sessions) {
    if (session.status === "trash" || !session.title.trim()) {
      continue;
    }

    const folderId = leafFolderByProjectId.value.get(session.projectId);
    if (!folderId || isUncategorizedFolderId(folderId)) {
      continue;
    }

    options.push({
      id: `collection:${session.id}`,
      label: `${folderPathLabel(folderId) || resolveTitle(session.title)} \u00bb ${resolveTitle(session.title)}`,
      value: `collection:${session.id}`,
    });
  }

  return options;
});

function defaultMoveDestinationForTarget(target: ContextEntityTarget) {
  if (target.kind === "folder") {
    return "root";
  }

  if (target.kind === "collection") {
    const session = sessionMap.value.get(target.id);
    if (!session) {
      return "";
    }

    const folderId = leafFolderByProjectId.value.get(session.projectId);
    return folderId ?? activeFolders.value.find((folder) => leafFolderIds.value.has(folder.id))?.id ?? "";
  }

  const record = recordMap.value.get(target.id);
  if (!record) {
    return "";
  }

  const session = sessionMap.value.get(record.sessionId);
  const folderId = session ? leafFolderByProjectId.value.get(session.projectId) : null;
  return folderId ? `folder:${folderId}` : moveDestinationOptions.value[0]?.value ?? "";
}

function defaultMoveDestinationForTargets(targets: ContextEntityTarget[]) {
  const uniqueTargets = collapseBatchSelectionTargets(targets);
  if (uniqueTargets.length === 1) {
    return defaultMoveDestinationForTarget(uniqueTargets[0]);
  }

  if (uniqueTargets.every((target) => target.kind === "folder")) {
    return "root";
  }

  const firstMovableTarget = uniqueTargets.find((target) => target.kind === "collection" || target.kind === "project");
  return firstMovableTarget ? defaultMoveDestinationForTarget(firstMovableTarget) : "";
}

function serializeWorkspaceSnapshot(snapshot: WorkspaceSnapshot, viewSettings = currentViewSettings()) {
  return JSON.stringify({
    snapshot,
    viewSettings,
  });
}

function applyWorkspaceSnapshot(
  nextWorkspace: WorkspaceSnapshot,
  nextViewSettings = defaultViewSettings,
  nextWorkspacePath: string | null = workspaceRootPath.value,
) {
  isWorkspaceHydrating.value = true;
  workspace.value = cloneWorkspaceWithSystemFolders(nextWorkspace);
  setCollapsedFolderIds(collapsedFolderIds.value.filter((folderId) => workspace.value.folders.some((folder) => folder.id === folderId)));
  setExpandedCollectionIds(expandedCollectionIds.value.filter((collectionId) => workspace.value.sessions.some((session) => session.id === collectionId)));
  folderSortMode.value = nextViewSettings.folderSortMode;
  itemSortMode.value = nextViewSettings.itemSortMode;
  appLanguage.value = nextViewSettings.language;
  trashAutoDeleteDays.value = sanitizeTrashAutoDeleteDays(nextViewSettings.trashAutoDeleteDays);
  customExportDirectory.value = normalizeCustomExportDirectory(nextViewSettings.customExportDirectory);
  dialogQuickCloseEnabled.value = nextViewSettings.dialogQuickCloseEnabled;
  dialogQuickClosePrompted.value = nextViewSettings.dialogQuickClosePrompted;
  detailOutlineDefaultOpen.value = nextViewSettings.detailOutlineDefaultOpen;
  deleteConfirmEnabled.value = nextViewSettings.deleteConfirmEnabled;
  favoriteIcons.value = normalizeFavoriteEntityIcons(nextViewSettings.favoriteIcons);
  favoriteColors.value = normalizeFavoriteEntityColors(nextViewSettings.favoriteColors);
  appearanceStore.setSettings(nextViewSettings.appearance);
  workspaceRootPath.value = nextWorkspacePath?.trim() || workspaceRootPath.value;
  lastPersistedWorkspace = serializeWorkspaceSnapshot(workspace.value, currentViewSettings());
  queuedWorkspaceSave = null;
  isWorkspaceHydrating.value = false;
}

function scheduleWorkspaceSave(serializedSnapshot: string) {
  if (!isWorkspaceBackendAvailable.value || !isWorkspacePersistenceReady.value) {
    return;
  }

  queuedWorkspaceSave = serializedSnapshot;

  if (workspaceSaveTimer) {
    clearTimeout(workspaceSaveTimer);
  }

  workspaceSaveTimer = setTimeout(() => {
    workspaceSaveTimer = null;
    void flushWorkspaceSave();
  }, WORKSPACE_SAVE_DEBOUNCE_MS);
}

async function flushWorkspaceSave(serializedSnapshot = queuedWorkspaceSave) {
  if (
    !serializedSnapshot ||
    !isWorkspaceBackendAvailable.value ||
    !isWorkspacePersistenceReady.value
  ) {
    return true;
  }

  if (serializedSnapshot === lastPersistedWorkspace) {
    queuedWorkspaceSave = null;
    return true;
  }

  if (isWorkspaceSaveInFlight) {
    queuedWorkspaceSave = serializedSnapshot;
    return false;
  }

  isWorkspaceSaveInFlight = true;
  queuedWorkspaceSave = null;

  const { snapshot, viewSettings } = JSON.parse(serializedSnapshot) as {
    snapshot: WorkspaceSnapshot;
    viewSettings: WorkspaceViewSettings;
  };
  const result = await savePersistedWorkspace(snapshot, viewSettings);
  isWorkspaceSaveInFlight = false;

  if (!result.backendAvailable) {
    isWorkspaceBackendAvailable.value = false;
    return false;
  }

  if (!result.saved) {
    const liveSnapshot = serializeWorkspaceSnapshot(workspace.value, currentViewSettings());
    const retrySnapshot =
      liveSnapshot !== serializedSnapshot
        ? liveSnapshot
        : queuedWorkspaceSave && queuedWorkspaceSave !== serializedSnapshot
          ? queuedWorkspaceSave
          : serializedSnapshot;
    scheduleWorkspaceSave(retrySnapshot);
    return false;
  }

  const liveSnapshot = serializeWorkspaceSnapshot(workspace.value, currentViewSettings());
  const pendingWorkspaceSave =
    liveSnapshot !== serializedSnapshot
        ? liveSnapshot
        : queuedWorkspaceSave && queuedWorkspaceSave !== serializedSnapshot
          ? queuedWorkspaceSave
          : null;

  if (pendingWorkspaceSave) {
    if (result.workspacePath?.trim()) {
      workspaceRootPath.value = result.workspacePath.trim();
    }
    lastPersistedWorkspace = serializeWorkspaceSnapshot(
      result.snapshot ?? snapshot,
      result.viewSettings ?? viewSettings,
    );
    queuedWorkspaceSave = null;
    return await flushWorkspaceSave(pendingWorkspaceSave);
  }

  applyWorkspaceSnapshot(
    result.snapshot ?? snapshot,
    result.viewSettings ?? viewSettings,
    result.workspacePath ?? workspaceRootPath.value,
  );

  if (queuedWorkspaceSave && queuedWorkspaceSave !== lastPersistedWorkspace) {
    const nextSnapshot = queuedWorkspaceSave;
    queuedWorkspaceSave = null;
    return await flushWorkspaceSave(nextSnapshot);
  }

  return true;
}

async function hydrateWorkspace() {
  if (workspaceHydrateInFlight) {
    return;
  }

  workspaceHydrateInFlight = true;
  markStartup("hydrate:start");
  isWorkspaceHydrating.value = true;

  try {
    const result = await withTimeout(
      loadPersistedWorkspace(),
      WORKSPACE_HYDRATE_TIMEOUT_MS,
      "workspace hydrate",
    );
    const nextWorkspace = result.snapshot
      ? cloneWorkspaceWithSystemFolders(result.snapshot)
      : cloneWorkspaceWithSystemFolders(defaultWorkspace);
    const nextViewSettings = result.viewSettings ?? defaultViewSettings;

    isWorkspaceBackendAvailable.value = result.backendAvailable;
    isWorkspacePersistenceReady.value = result.backendAvailable;
    applyWorkspaceSnapshot(nextWorkspace, nextViewSettings, result.workspacePath);
    ensureTrashTimestamps();
    purgeExpiredTrashItems();
    resumeWorkspaceAssetImports();

    if (result.backendAvailable && result.shouldInitialize) {
      lastPersistedWorkspace = "";
      const serializedSnapshot = serializeWorkspaceSnapshot(nextWorkspace, nextViewSettings);
      await withTimeout(flushWorkspaceSave(serializedSnapshot), WORKSPACE_CLOSE_TIMEOUT_MS, "workspace initialize save");
    }
  } catch (error) {
    console.error("[startup] hydrate workspace failed", error);
    isWorkspaceBackendAvailable.value = false;
    isWorkspacePersistenceReady.value = false;
  } finally {
    workspaceHydrateInFlight = false;
    isWorkspaceHydrating.value = false;
    markStartup("hydrate:end");
    measureStartup("app mounted to hydrate end", "app:mounted", "hydrate:end");
    measureStartup("hydrate duration", "hydrate:start", "hydrate:end");
    measureStartup("main module to hydrate end", "main:start", "hydrate:end");
    reportStartupTimings();
  }
}

async function minimizeWindow() {
  await rememberWindowPlacement();
  await appWindow.minimize();
}

async function startTitleBarDrag() {
  await restoreWindowPlacementIfNeeded();
  await appWindow.startDragging();
}

async function toggleMaximizeWindow() {
  await appWindow.toggleMaximize();
  await refreshWindowMaximizedState();
}

async function refreshWindowMaximizedState() {
  isWindowMaximized.value = await appWindow.isMaximized();
}

async function persistWorkspaceBeforeClose() {
  if (!isWorkspaceHydrating.value && isWorkspacePersistenceReady.value) {
    const serializedSnapshot = serializeWorkspaceSnapshot(workspace.value, currentViewSettings());
    if (workspaceSaveTimer) {
      clearTimeout(workspaceSaveTimer);
      workspaceSaveTimer = null;
    }
    if (serializedSnapshot !== lastPersistedWorkspace) {
      const saved = await withTimeout(flushWorkspaceSave(serializedSnapshot), WORKSPACE_CLOSE_TIMEOUT_MS, "workspace close save");
      if (!saved) {
        return false;
      }
    }
  }

  return true;
}

async function beginNativeCloseRequest() {
  try {
    const requestId = await withTimeout(
      invoke<number>("begin_main_window_close_request"),
      WINDOW_COMMAND_TIMEOUT_MS,
      "begin window close request",
    );
    activeNativeCloseRequestId = requestId;
  } catch (error) {
    console.warn("[window] native close fallback unavailable", error);
    activeNativeCloseRequestId = null;
  }
}

function cancelNativeCloseRequest() {
  const requestId = activeNativeCloseRequestId;
  activeNativeCloseRequestId = null;
  if (requestId === null) {
    return;
  }

  void invoke("cancel_main_window_close_request", { requestId }).catch((error) => {
    console.warn("[window] native close fallback cancel failed", error);
  });
}

function markMainWindowReady() {
  void invoke("mark_main_window_ready").catch((error) => {
    console.warn("[window] ready signal failed", error);
  });
}

async function destroyWindowNow() {
  allowImmediateWindowClose = true;
  try {
    await withTimeout(appWindow.destroy(), WINDOW_COMMAND_TIMEOUT_MS, "window destroy");
  } catch (error) {
    if (error instanceof AsyncTimeoutError) {
      console.warn("[window] destroy did not finish before fallback timeout", error);
      return;
    }

    allowImmediateWindowClose = false;
    throw error;
  }
}

function clearDeferredBackgroundImportCloseTimer() {
  if (deferredBackgroundImportCloseTimer) {
    clearTimeout(deferredBackgroundImportCloseTimer);
    deferredBackgroundImportCloseTimer = null;
  }
}

function scheduleDeferredBackgroundImportCloseFallback() {
  clearDeferredBackgroundImportCloseTimer();
  deferredBackgroundImportCloseTimer = setTimeout(() => {
    deferredBackgroundImportCloseTimer = null;
    if (!closeAfterBackgroundAssetImports || activeBackgroundAssetImportCount.value <= 0) {
      return;
    }

    console.warn("[window] forcing close after background imports did not finish");
    closeAfterBackgroundAssetImports = false;
    void destroyWindowNow().catch((error) => {
      console.error("[window] force close failed", error);
    });
  }, BACKGROUND_IMPORT_CLOSE_GRACE_MS);
}

async function closeWindow() {
  if (closeWindowInProgress) {
    void beginNativeCloseRequest();
    return;
  }

  closeWindowInProgress = true;
  try {
    await beginNativeCloseRequest();
    const forceClose = closeAfterBackgroundAssetImports;
    if (activeBackgroundAssetImportCount.value > 0 && !forceClose) {
      closeAfterBackgroundAssetImports = true;
      scheduleDeferredBackgroundImportCloseFallback();
      void persistWorkspaceBeforeClose().catch(() => undefined);
      void rememberWindowPlacement().catch(() => undefined);
      await withTimeout(appWindow.minimize(), WINDOW_COMMAND_TIMEOUT_MS, "window minimize").catch((error) => {
        console.warn("[window] minimize before deferred close failed", error);
      });
      return;
    }

    const saved = await persistWorkspaceBeforeClose().catch((error) => {
      console.error("[window] close save failed", error);
      if (error instanceof AsyncTimeoutError) {
        return "timeout" as const;
      }

      return false;
    });
    if (saved === "timeout") {
      await destroyWindowNow();
      return;
    }

    if (!saved && !forceClose) {
      cancelNativeCloseRequest();
      return;
    }

    closeAfterBackgroundAssetImports = false;
    clearDeferredBackgroundImportCloseTimer();
    await destroyWindowNow();
  } finally {
    closeWindowInProgress = false;
  }
}

function cancelDeferredCloseAfterBackgroundAssetImports() {
  closeAfterBackgroundAssetImports = false;
  clearDeferredBackgroundImportCloseTimer();
  cancelNativeCloseRequest();
}

async function closeWindowAfterBackgroundAssetImports() {
  if (
    finalizingBackgroundAssetImportClose ||
    !closeAfterBackgroundAssetImports ||
    activeBackgroundAssetImportCount.value > 0
  ) {
    return;
  }

  finalizingBackgroundAssetImportClose = true;
  try {
    const minimized = await appWindow.isMinimized().catch(() => false);
    if (!minimized) {
      cancelDeferredCloseAfterBackgroundAssetImports();
      return;
    }

    const saved = await persistWorkspaceBeforeClose().catch((error) => {
      console.error("[window] deferred close save failed", error);
      if (error instanceof AsyncTimeoutError) {
        return "timeout" as const;
      }

      return false;
    });
    if (saved === "timeout") {
      cancelDeferredCloseAfterBackgroundAssetImports();
      await destroyWindowNow();
      return;
    }

    if (!saved) {
      cancelNativeCloseRequest();
      setTimeout(() => {
        void closeWindowAfterBackgroundAssetImports();
      }, WORKSPACE_SAVE_DEBOUNCE_MS);
      return;
    }

    cancelDeferredCloseAfterBackgroundAssetImports();
    await destroyWindowNow();
  } finally {
    finalizingBackgroundAssetImportClose = false;
  }
}

function isHiddenWindowPosition(position: { x: number; y: number }) {
  return position.x <= -30000 || position.y <= -30000;
}

async function loadWindowMonitors() {
  try {
    const monitors = await availableMonitors();
    if (monitors.length > 0) {
      return monitors;
    }
  } catch (_error) {
    // Fall through to the current monitor fallback.
  }

  const monitor = await currentMonitor().catch(() => null);
  return monitor ? [monitor] : [];
}

function toWindowPlacement(position: { x: number; y: number }, size: { width: number; height: number }): WindowPlacementState {
  return {
    position: { x: position.x, y: position.y },
    size: { width: size.width, height: size.height },
  };
}

function monitorWorkArea(monitor: Monitor) {
  return monitor.workArea;
}

function windowPlacementOverlapArea(placement: WindowPlacementState, monitor: Monitor) {
  const workArea = monitorWorkArea(monitor);
  const left = placement.position.x;
  const top = placement.position.y;
  const right = left + placement.size.width;
  const bottom = top + placement.size.height;
  const workLeft = workArea.position.x;
  const workTop = workArea.position.y;
  const workRight = workLeft + workArea.size.width;
  const workBottom = workTop + workArea.size.height;
  const visibleWidth = Math.max(0, Math.min(right, workRight) - Math.max(left, workLeft));
  const visibleHeight = Math.max(0, Math.min(bottom, workBottom) - Math.max(top, workTop));
  return visibleWidth * visibleHeight;
}

function isUsableWindowPlacement(placement: WindowPlacementState, monitors: Monitor[]) {
  if (
    isHiddenWindowPosition(placement.position) ||
    placement.size.width <= 0 ||
    placement.size.height <= 0
  ) {
    return false;
  }

  if (monitors.length === 0) {
    return true;
  }

  const requiredArea = Math.min(WINDOW_MIN_VISIBLE_WIDTH, placement.size.width) * Math.min(WINDOW_MIN_VISIBLE_HEIGHT, placement.size.height);
  return monitors.some((monitor) => windowPlacementOverlapArea(placement, monitor) >= requiredArea);
}

function bestWindowPlacementMonitor(placement: WindowPlacementState, monitors: Monitor[]) {
  let bestMonitor = monitors[0] ?? null;
  let bestOverlap = bestMonitor ? windowPlacementOverlapArea(placement, bestMonitor) : -1;

  for (const monitor of monitors.slice(1)) {
    const overlap = windowPlacementOverlapArea(placement, monitor);
    if (overlap > bestOverlap) {
      bestMonitor = monitor;
      bestOverlap = overlap;
    }
  }

  return bestMonitor;
}

function clampWindowPlacementToMonitors(placement: WindowPlacementState, monitors: Monitor[]) {
  const monitor = bestWindowPlacementMonitor(placement, monitors);
  if (!monitor) {
    return placement;
  }

  const workArea = monitorWorkArea(monitor);
  const width = Math.max(1, Math.min(placement.size.width, workArea.size.width));
  const height = Math.max(1, Math.min(placement.size.height, workArea.size.height));
  const minX = workArea.position.x;
  const minY = workArea.position.y;
  const maxX = minX + Math.max(0, workArea.size.width - width);
  const maxY = minY + Math.max(0, workArea.size.height - height);

  return {
    position: {
      x: Math.min(Math.max(placement.position.x, minX), maxX),
      y: Math.min(Math.max(placement.position.y, minY), maxY),
    },
    size: { width, height },
  };
}

function scheduleWindowPlacementRestore() {
  if (windowPlacementRestoreTimer) {
    clearTimeout(windowPlacementRestoreTimer);
  }

  windowPlacementRestoreTimer = setTimeout(() => {
    windowPlacementRestoreTimer = null;
    void restoreWindowPlacementIfNeeded();
  }, 300);
}

async function rememberWindowPlacement() {
  const [minimized, maximized] = await Promise.all([appWindow.isMinimized(), appWindow.isMaximized()]);
  if (minimized || maximized) {
    return;
  }

  const [position, size, monitors] = await Promise.all([appWindow.outerPosition(), appWindow.outerSize(), loadWindowMonitors()]);
  const placement = toWindowPlacement(position, size);
  if (!isUsableWindowPlacement(placement, monitors)) {
    return;
  }

  lastNormalWindowPlacement.value = placement;
}

async function restoreWindowPlacementIfNeeded() {
  if (await appWindow.isMinimized()) {
    return;
  }

  const [position, size, monitors] = await Promise.all([appWindow.outerPosition(), appWindow.outerSize(), loadWindowMonitors()]);
  const currentPlacement = toWindowPlacement(position, size);
  if (isUsableWindowPlacement(currentPlacement, monitors)) {
    return;
  }

  const restoreSource = lastNormalWindowPlacement.value ?? currentPlacement;
  const placement = clampWindowPlacementToMonitors(restoreSource, monitors);
  await appWindow.unminimize().catch(() => undefined);
  if (placement.size.width !== size.width || placement.size.height !== size.height) {
    await appWindow.setSize(new PhysicalSize(placement.size.width, placement.size.height));
  }
  await appWindow.setPosition(new PhysicalPosition(placement.position.x, placement.position.y));
  await appWindow.show().catch(() => undefined);
  await appWindow.setFocus().catch(() => undefined);
  lastNormalWindowPlacement.value = placement;
}

function runWindowResumeRecovery() {
  if (browserDocument?.visibilityState === "hidden") {
    return;
  }

  void refreshWindowMaximizedState().catch((error) => {
    console.warn("[window] failed to refresh maximized state after resume", error);
  });
  void restoreWindowPlacementIfNeeded().catch((error) => {
    console.warn("[window] failed to restore placement after resume", error);
  });
  if (isWorkspaceHydrating.value) {
    void hydrateWorkspace();
  }
}

function scheduleWindowResumeRecovery() {
  if (resumeRecoveryTimer) {
    clearTimeout(resumeRecoveryTimer);
  }

  resumeRecoveryTimer = setTimeout(() => {
    resumeRecoveryTimer = null;
    runWindowResumeRecovery();
  }, WINDOW_RESUME_RECOVERY_DELAY_MS);
}

function contextMenuViewportSize() {
  if (typeof window === "undefined") {
    return { width: 0, height: 0 };
  }

  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

function contextMenuMaxHeight() {
  const { height } = contextMenuViewportSize();
  return getContextMenuMaxHeight(height, CONTEXT_MENU_VIEWPORT_PADDING);
}

function adjustContextMenuPlacement() {
  if (!contextMenu.value || !contextMenuPanel.value) {
    return;
  }

  const { width, height } = contextMenuViewportSize();
  if (!width || !height) {
    return;
  }

  const rect = contextMenuPanel.value.getBoundingClientRect();
  const placement = clampContextMenuPlacement({
    x: contextMenu.value.x,
    y: contextMenu.value.y,
    viewportWidth: width,
    viewportHeight: height,
    menuWidth: rect.width || 220,
    menuHeight: rect.height || contextMenuMaxHeight(),
    padding: CONTEXT_MENU_VIEWPORT_PADDING,
  });

  contextMenu.value = {
    ...contextMenu.value,
    ...placement,
  };
}

function openContextMenuAt(clientX: number, clientY: number, target: ContextMenuTarget, paneId: WorkspacePaneId | null = null) {
  contextMenu.value = {
    x: clientX,
    y: clientY,
    maxHeight: contextMenuMaxHeight(),
    target,
    paneId,
  };

  void nextTick(adjustContextMenuPlacement);
}

function closeContextMenu() {
  contextMenu.value = null;
  contextMenuSourcePaneSnapshot.value = null;
}

function clearFolderSelection() {
  activeToolbarScope.value = "nav";
  if (sidebarMode.value === "folder") {
    selectedFolderId.value = null;
    selectedCollectionId.value = null;
    selectedRecordId.value = null;
    isSecondCollapsed.value = true;
  }
}

function clearTreeSelection() {
  activeToolbarScope.value = "tree";
  selectedCollectionId.value = null;
  selectedRecordId.value = null;
}

function isEntityTarget(target: ContextMenuTarget): target is ContextEntityTarget {
  return target.kind === "folder" || target.kind === "collection" || target.kind === "project";
}

function selectedLeafFolderId() {
  if (sidebarMode.value === "uncategorized") {
    return UNCATEGORIZED_FOLDER_ID;
  }

  if (sidebarMode.value !== "folder") {
    return null;
  }

  return selectedFolderId.value && leafFolderIds.value.has(selectedFolderId.value) ? selectedFolderId.value : null;
}

function isSelectableProjectFolderId(folderId: string | null | undefined): folderId is string {
  return !!folderId && leafFolderIds.value.has(folderId) && !isFolderTrashed(folderId);
}

function collectionPathLabel(sessionId: string) {
  const session = sessionMap.value.get(sessionId);
  if (!session) {
    return "";
  }

  const folderId = leafFolderByProjectId.value.get(session.projectId);
  const folderLabel = folderId ? folderPathLabel(folderId) : "";
  const collectionLabel = resolveTitle(session.title);
  return folderLabel ? `${folderLabel} » ${collectionLabel}` : collectionLabel;
}

function isSelectableProjectTargetValue(value: string | null | undefined) {
  const descriptor = parseProjectTargetValue(value);
  if (!descriptor) {
    return false;
  }

  if (descriptor.kind === "folder") {
    return isSelectableProjectFolderId(descriptor.folderId);
  }

  const session = sessionMap.value.get(descriptor.collectionId);
  const folderId = session ? leafFolderByProjectId.value.get(session.projectId) ?? null : null;
  return !!session && session.status !== "trash" && isCollectionSession(session.id) && isSelectableProjectFolderId(folderId);
}

function projectTargetOptionForValue(value: string | null | undefined): ProjectTargetOption | null {
  const descriptor = parseProjectTargetValue(value);
  if (!descriptor) {
    return null;
  }

  if (descriptor.kind === "folder") {
    if (!isSelectableProjectFolderId(descriptor.folderId)) {
      return null;
    }

    const folder = folderMap.value.get(descriptor.folderId);
    if (!folder) {
      return null;
    }

    return {
      id: descriptor.folderId,
      value: projectTargetValueForFolder(descriptor.folderId),
      kind: "folder",
      folderId: descriptor.folderId,
      label: folderPathLabel(descriptor.folderId) || folderDisplayName(folder),
      pathLabel: folderPathLabel(descriptor.folderId) || folderDisplayName(folder),
      selectable: true,
    };
  }

  const session = sessionMap.value.get(descriptor.collectionId);
  if (!session || session.status === "trash" || !isCollectionSession(session.id)) {
    return null;
  }

  const folderId = leafFolderByProjectId.value.get(session.projectId);
  if (!isSelectableProjectFolderId(folderId)) {
    return null;
  }

  const label = collectionPathLabel(session.id);
  return {
    id: session.id,
    value: projectTargetValueForCollection(session.id),
    kind: "collection",
    folderId,
    collectionId: session.id,
    label,
    pathLabel: label,
    selectable: true,
  };
}

function rememberRecentProjectTarget(value: string | null | undefined) {
  const nextTargetValues = rememberProjectTargetValue(
    recentProjectTargetValues.value,
    value,
    projectTargetOptionForValue,
    RECENT_PROJECT_TARGET_LIMIT,
  );
  if (!nextTargetValues) {
    return;
  }

  recentProjectTargetValues.value = nextTargetValues;
  saveRecentProjectTargetsToStorage(nextTargetValues);
}

function folderIdForRecord(recordId: string) {
  const record = recordMap.value.get(recordId);
  const session = record ? sessionMap.value.get(record.sessionId) : null;
  return session ? leafFolderByProjectId.value.get(session.projectId) ?? null : null;
}

function currentProjectFolderId() {
  if (selectedRecordId.value) {
    const folderId = folderIdForRecord(selectedRecordId.value);
    if (isSelectableProjectFolderId(folderId)) {
      return folderId;
    }
  }

  if (selectedCollectionId.value) {
    const folderId = folderIdForCollection(selectedCollectionId.value);
    if (isSelectableProjectFolderId(folderId)) {
      return folderId;
    }
  }

  const folderId = selectedLeafFolderId();
  return isSelectableProjectFolderId(folderId) ? folderId : null;
}

function currentProjectTargetValue() {
  if (selectedCollectionId.value && isSelectableProjectTargetValue(projectTargetValueForCollection(selectedCollectionId.value))) {
    return projectTargetValueForCollection(selectedCollectionId.value);
  }

  if (selectedRecordId.value) {
    const context = collectionContextForProject(selectedRecordId.value);
    if (context?.isCollection && isSelectableProjectTargetValue(projectTargetValueForCollection(context.sessionId))) {
      return projectTargetValueForCollection(context.sessionId);
    }

    if (context?.folderId && isSelectableProjectFolderId(context.folderId)) {
      return projectTargetValueForFolder(context.folderId);
    }
  }

  const folderId = selectedLeafFolderId();
  return isSelectableProjectFolderId(folderId) ? projectTargetValueForFolder(folderId) : null;
}

function defaultProjectFolderId() {
  const contextFolderId = currentProjectFolderId();
  if (contextFolderId) {
    return contextFolderId;
  }

  return UNCATEGORIZED_FOLDER_ID;
}

function defaultProjectTargetValue() {
  return currentProjectTargetValue() ?? projectTargetValueForFolder(UNCATEGORIZED_FOLDER_ID);
}

function focusProjectFolder(folderId: string) {
  if (isUncategorizedFolderId(folderId)) {
    activeToolbarScope.value = "tree";
    sidebarMode.value = "uncategorized";
    selectedFolderId.value = null;
    selectedCollectionId.value = null;
    selectedRecordId.value = null;
    isSecondCollapsed.value = false;
    return;
  }

  focusFolder(folderId);
}

function updateAddProjectTarget(value: string) {
  const descriptor = parseProjectTargetValue(value);
  if (!descriptor) {
    return;
  }

  if (descriptor.kind === "collection") {
    const option = projectTargetOptionForValue(value);
    if (!option?.folderId || !option.collectionId) {
      return;
    }

    addProjectTargetFolderId.value = option.folderId;
    addProjectTargetSessionId.value = option.collectionId;
    return;
  }

  if (!isSelectableProjectFolderId(descriptor.folderId)) {
    return;
  }

  addProjectTargetFolderId.value = descriptor.folderId;
  addProjectTargetSessionId.value = null;
}

function folderIdForCollection(sessionId: string) {
  const session = sessionMap.value.get(sessionId);
  if (!session) {
    return null;
  }

  return ensureLeafFolderForProject(session.projectId);
}

function folderIdForProjectIncludingTrash(projectId: string | null | undefined) {
  if (!projectId) {
    return null;
  }

  const activeFolderId = leafFolderByProjectId.value.get(projectId);
  if (activeFolderId) {
    return activeFolderId;
  }

  return workspace.value.folders.find((folder) => folder.linkedProjectIds.includes(projectId))?.id ?? null;
}

function ensureActiveProjectFolder(projectId: string | null | undefined) {
  const folderId = folderIdForProjectIncludingTrash(projectId);
  if (folderId && isFolderTrashed(folderId)) {
    restoreFolder(folderId, false);
  }

  return folderIdForProjectIncludingTrash(projectId);
}

function ensureActiveFolderForCollection(sessionId: string) {
  const session = sessionMap.value.get(sessionId);
  return session ? ensureActiveProjectFolder(session.projectId) : null;
}

function ensureActiveFolderForProjectRecord(recordId: string) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return null;
  }

  const session = sessionMap.value.get(record.sessionId);
  return session ? ensureActiveProjectFolder(session.projectId) : null;
}

function collectionContextForProject(recordId: string) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return null;
  }

  const session = sessionMap.value.get(record.sessionId);
  if (!session) {
    return null;
  }

  const folderId = ensureLeafFolderForProject(session.projectId);
  const isCollection =
    session.title.trim().length > 0 || (recordsBySessionMap.value.get(session.id)?.length ?? 0) > 1;

  return {
    folderId,
    sessionId: session.id,
    isCollection,
  };
}

function clipboardSourceExists(target: ContextEntityTarget) {
  if (target.kind === "folder") {
    return folderMap.value.has(target.id) && !isFolderTrashed(target.id);
  }

  if (target.kind === "collection") {
    return sessionMap.value.has(target.id) && !isCollectionTrashed(target.id);
  }

  return recordMap.value.has(target.id) && !isProjectTrashed(target.id);
}

function clipboardTargets() {
  const clipboard = clipboardState.value;
  return clipboard ? collapseBatchSelectionTargets(clipboard.targets ?? [clipboard.target]) : [];
}

function clipboardSourcesExist(targets = clipboardTargets()) {
  return targets.length > 0 && targets.every(clipboardSourceExists);
}

function canPasteTargetsToFolderTarget(targets: ContextEntityTarget[], folderId: string) {
  if (!targets.length || isFolderTrashed(folderId)) {
    return false;
  }

  const hasFolder = targets.some((target) => target.kind === "folder");
  const hasCollection = targets.some((target) => target.kind === "collection");
  const hasProject = targets.some((target) => target.kind === "project");
  if (isUncategorizedFolderId(folderId) && (hasFolder || hasCollection)) {
    return false;
  }

  if ((hasCollection || hasProject) && !leafFolderIds.value.has(folderId)) {
    return false;
  }

  for (const target of targets) {
    if (!clipboardSourceExists(target)) {
      return false;
    }

    if (target.kind === "folder" && collectFolderSubtreeIds(target.id).includes(folderId)) {
      return false;
    }
  }

  return true;
}

function canPasteToFolderTarget(folderId: string) {
  return canPasteTargetsToFolderTarget(clipboardTargets(), folderId);
}

function canPasteToCollectionTarget(sessionId: string) {
  const targets = clipboardTargets();
  if (!clipboardSourcesExist(targets) || isCollectionTrashed(sessionId)) {
    return false;
  }

  return targets.every((target) => target.kind === "project" || target.kind === "collection");
}

function canPasteToProjectTarget(recordId: string) {
  const targets = clipboardTargets();
  if (!clipboardSourcesExist(targets) || isProjectTrashed(recordId)) {
    return false;
  }

  if (targets.some((target) => target.kind === "folder")) {
    return false;
  }

  const context = collectionContextForProject(recordId);
  if (context?.folderId && isUncategorizedFolderId(context.folderId) && targets.some((target) => target.kind === "collection")) {
    return false;
  }

  return !!context?.folderId;
}

function canPasteToNavBlankTarget() {
  const targets = clipboardTargets();
  return clipboardSourcesExist(targets) && targets.every((target) => target.kind === "folder");
}

function canPasteToTreeBlankTarget() {
  const targets = clipboardTargets();
  const folderId = treeBlankReferenceFolderId.value;
  if (!folderId || !clipboardSourcesExist(targets)) {
    return false;
  }

  if (isUncategorizedFolderId(folderId) && targets.some((target) => target.kind === "collection")) {
    return false;
  }

  return targets.every((target) => target.kind === "collection" || target.kind === "project");
}

function canPasteToContextTarget(target: ContextMenuTarget) {
  if (target.kind === "nav_blank") {
    return canPasteToNavBlankTarget();
  }

  if (target.kind === "tree_blank") {
    return canPasteToTreeBlankTarget();
  }

  if (target.kind === "trash_view") {
    return false;
  }

  if (target.kind === "trash_uncategorized_projects") {
    return false;
  }

  if (target.kind === "folder") {
    return canPasteToFolderTarget(target.id);
  }

  if (target.kind === "collection") {
    return canPasteToCollectionTarget(target.id);
  }

  return canPasteToProjectTarget(target.id);
}

function canCreateTopLevelFolderAtContextTarget(target: ContextMenuTarget) {
  if (target.kind !== "nav_blank") {
    return false;
  }

  const paneId = contextMenu.value?.target === target ? contextMenu.value.paneId ?? null : null;
  return paneId ? activeViewForPane(paneState(paneId)) !== "trash" : activeView.value !== "trash";
}

function canCreateSiblingFolderAtContextTarget(target: ContextMenuTarget) {
  if (target.kind === "folder") {
    return !isFolderTrashed(target.id);
  }

  return target.kind === "nav_blank" && !!navBlankReferenceFolderId.value && !isFolderTrashed(navBlankReferenceFolderId.value);
}

function canCreateChildFolderAtContextTarget(target: ContextMenuTarget) {
  return target.kind === "folder" && !isFolderTrashed(target.id);
}

function canCreateCollectionAtContextTarget(target: ContextMenuTarget) {
  if (target.kind === "folder") {
    return leafFolderIds.value.has(target.id) && !isFolderTrashed(target.id) && !isUncategorizedFolderId(target.id);
  }

  return (
    target.kind === "tree_blank" &&
    !!treeBlankReferenceFolderId.value &&
    !isUncategorizedFolderId(treeBlankReferenceFolderId.value)
  );
}

function canCreateProjectAtContextTarget(target: ContextMenuTarget) {
  if (target.kind === "collection") {
    return !isCollectionTrashed(target.id);
  }

  if (target.kind === "folder") {
    return leafFolderIds.value.has(target.id) && !isFolderTrashed(target.id);
  }

  return target.kind === "tree_blank" && !!treeBlankReferenceFolderId.value;
}

function openNavBlankContextMenu(payload: { clientX: number; clientY: number }) {
  closeAllTransientUi();
  navBlankReferenceFolderId.value = selectedFolderId.value;
  clearFolderSelection();
  activeToolbarScope.value = "nav";
  openContextMenuAt(payload.clientX, payload.clientY, { kind: "nav_blank" });
}

function openTrashContextMenu(payload: { clientX: number; clientY: number }) {
  closeAllTransientUi();
  selectView("trash");
  activeToolbarScope.value = "nav";
  openContextMenuAt(payload.clientX, payload.clientY, { kind: "trash_view" });
}

function openTreeBlankContextMenu(payload: { clientX: number; clientY: number }) {
  closeAllTransientUi();
  treeBlankReferenceFolderId.value = selectedLeafFolderId();
  clearTreeSelection();
  activeToolbarScope.value = "tree";
  openContextMenuAt(payload.clientX, payload.clientY, { kind: "tree_blank" });
}

function openPaneNavBlankContextMenu(payload: { paneId: WorkspacePaneId; clientX: number; clientY: number }) {
  closeAllTransientUi();
  navBlankReferenceFolderId.value = paneState(payload.paneId).selectedFolderId;
  clearFolderSelectionForPane(payload.paneId);
  openContextMenuAt(payload.clientX, payload.clientY, { kind: "nav_blank" }, payload.paneId);
}

function openPaneTrashContextMenu(payload: { paneId: WorkspacePaneId; clientX: number; clientY: number }) {
  closeAllTransientUi();
  selectViewForPane(payload.paneId, "trash");
  openContextMenuAt(payload.clientX, payload.clientY, { kind: "trash_view" }, payload.paneId);
}

function openPaneTreeBlankContextMenu(payload: { paneId: WorkspacePaneId; clientX: number; clientY: number }) {
  closeAllTransientUi();
  treeBlankReferenceFolderId.value = selectedLeafFolderIdForPane(paneState(payload.paneId));
  clearTreeSelectionForPane(payload.paneId);
  openContextMenuAt(payload.clientX, payload.clientY, { kind: "tree_blank" }, payload.paneId);
}

function handleStartFolderDrag(folderId: string) {
  startEntityDrag({ kind: "folder", id: folderId });
}

function handleStartItemDrag(payload: { kind: "collection" | "project"; id: string }) {
  startEntityDrag(payload);
}

function handlePreviewFolderDrop(payload: { folderId: string; position: FolderDropPosition }) {
  previewFolderDrop(payload.folderId, payload.position);
}

function handleApplyFolderDrop(payload: { folderId: string; position: FolderDropPosition }) {
  if (!draggedEntity.value) {
    clearDragState();
    return;
  }

  const draggedTargets = collapseBatchSelectionTargets(draggedEntity.value.targets ?? [draggedEntity.value]);
  if (draggedTargets.length > 1) {
    const didDrop =
      payload.position === "inside"
        ? moveTargetsToFolderEnd(draggedTargets, payload.folderId)
        : reorderFolderTargetsRelative(draggedTargets, payload.folderId, payload.position);
    if (!didDrop) {
      folderDropState.value = null;
      return;
    }

    clearDragState();
    return;
  }

  let didDrop = false;
  if (draggedEntity.value.kind === "folder") {
    if (requestFolderPlacementProjectTransfer(draggedEntity.value.id, payload.folderId, payload.position)) {
      clearDragState();
      return;
    }

    didDrop = applyFolderDrop({
      sourceFolderId: draggedEntity.value.id,
      targetFolderId: payload.folderId,
      placement: payload.position,
    });
  } else if (draggedEntity.value.kind === "collection" && payload.position === "inside") {
    didDrop = moveCollectionToFolderEnd(draggedEntity.value.id, payload.folderId);
  } else if (draggedEntity.value.kind === "project" && payload.position === "inside") {
    didDrop = moveProjectToFolderEnd(draggedEntity.value.id, payload.folderId);
  }

  if (!didDrop) {
    folderDropState.value = null;
    return;
  }

  clearDragState();
}

function focusDroppedEntityForPane(paneId: WorkspacePaneId, target: ContextEntityTarget) {
  if (target.kind === "folder") {
    focusFolderForPane(paneId, target.id);
  } else if (target.kind === "collection") {
    const folderId = folderIdForCollection(target.id);
    if (folderId) {
      focusFolderForPane(paneId, folderId);
    }
    focusCollectionForPane(paneId, target.id);
  } else {
    focusProjectForPane(paneId, target.id, true);
  }
}

function handleApplyFolderDropForPane(
  paneId: WorkspacePaneId,
  payload: { folderId: string; position: FolderDropPosition },
) {
  if (!draggedEntity.value) {
    clearDragState();
    return;
  }

  const draggedTarget = { ...draggedEntity.value };
  const draggedTargets = collapseBatchSelectionTargets(draggedEntity.value.targets ?? [draggedTarget]);
  if (draggedTargets.length > 1) {
    const didDrop =
      payload.position === "inside"
        ? moveTargetsToFolderEnd(draggedTargets, payload.folderId, { focus: false })
        : reorderFolderTargetsRelative(draggedTargets, payload.folderId, payload.position, { focus: false });
    if (!didDrop) {
      folderDropState.value = null;
      return;
    }

    focusContextTargetForPane(paneId, draggedTargets[0]);
    clearDragState();
    return;
  }

  let didDrop = false;
  if (draggedTarget.kind === "folder") {
    if (
      requestFolderPlacementProjectTransfer(draggedTarget.id, payload.folderId, payload.position, {
        paneId,
      })
    ) {
      clearDragState();
      return;
    }

    didDrop = applyFolderDrop(
      {
        sourceFolderId: draggedTarget.id,
        targetFolderId: payload.folderId,
        placement: payload.position,
      },
      { focus: false },
    );
  } else if (draggedTarget.kind === "collection" && payload.position === "inside") {
    didDrop = moveCollectionToFolderEnd(draggedTarget.id, payload.folderId, { focus: false });
  } else if (draggedTarget.kind === "project" && payload.position === "inside") {
    didDrop = moveProjectToFolderEnd(draggedTarget.id, payload.folderId, { focus: false });
  }

  if (!didDrop) {
    folderDropState.value = null;
    return;
  }

  focusDroppedEntityForPane(paneId, draggedTarget);
  clearDragState();
}

function handlePreviewRootDrop() {
  if (!draggedEntity.value || draggedEntity.value.kind !== "folder") {
    return;
  }

  folderDropState.value = null;
  treeDropState.value = null;
}

function handleApplyRootDrop() {
  if (!draggedEntity.value || draggedEntity.value.kind !== "folder") {
    clearDragState();
    return;
  }

  const draggedTargets = collapseBatchSelectionTargets(draggedEntity.value.targets ?? [draggedEntity.value]);
  if (draggedTargets.length > 1) {
    if (moveFolderTargetsToRootEnd(draggedTargets)) {
      clearDragState();
    }
    return;
  }

  const didDrop = applyFolderDrop({
    sourceFolderId: draggedEntity.value.id,
    targetFolderId: null,
    placement: "root",
  });

  if (!didDrop) {
    return;
  }

  clearDragState();
}

function handleApplyRootDropForPane(paneId: WorkspacePaneId) {
  if (!draggedEntity.value || draggedEntity.value.kind !== "folder") {
    clearDragState();
    return;
  }

  const draggedTarget = { ...draggedEntity.value };
  const draggedTargets = collapseBatchSelectionTargets(draggedEntity.value.targets ?? [draggedTarget]);
  if (draggedTargets.length > 1) {
    if (moveFolderTargetsToRootEnd(draggedTargets, { focus: false })) {
      focusContextTargetForPane(paneId, draggedTargets[0]);
      clearDragState();
    }
    return;
  }

  const didDrop = applyFolderDrop(
    {
      sourceFolderId: draggedTarget.id,
      targetFolderId: null,
      placement: "root",
    },
    { focus: false },
  );

  if (!didDrop) {
    return;
  }

  focusFolderForPane(paneId, draggedTarget.id);
  clearDragState();
}

function handlePreviewTreeDrop(payload: { kind: "collection" | "project"; id: string; position: TreeDropPosition }) {
  previewTreeDrop(payload.kind, payload.id, payload.position);
}

function handleApplyTreeDrop(payload: { kind: "collection" | "project"; id: string; position: TreeDropPosition }) {
  if (!draggedEntity.value) {
    clearDragState();
    return;
  }

  const didDrop = applyTreeTargetsDrop(draggedEntity.value.targets ?? [draggedEntity.value], payload);

  if (!didDrop) {
    treeDropState.value = null;
    return;
  }

  clearDragState();
}

function handleApplyTreeDropForPane(
  paneId: WorkspacePaneId,
  payload: { kind: "collection" | "project"; id: string; position: TreeDropPosition },
) {
  if (!draggedEntity.value) {
    clearDragState();
    return;
  }

  const draggedTarget = { ...draggedEntity.value };
  const draggedTargets = collapseBatchSelectionTargets(draggedEntity.value.targets ?? [draggedTarget]);
  const didDrop = applyTreeTargetsDrop(draggedTargets, payload, { focus: false });

  if (!didDrop) {
    treeDropState.value = null;
    return;
  }

  focusContextTargetForPane(paneId, draggedTargets[0] ?? draggedTarget);
  clearDragState();
}

function handlePreviewTreeBlankDrop() {
  if (!draggedEntity.value || draggedEntity.value.kind === "folder") {
    return;
  }

  treeDropState.value = null;
  folderDropState.value = null;
}

function setActiveDropPane(paneId: WorkspacePaneId) {
  activeDropPaneId.value = paneId;
}

function handleApplyTreeBlankDrop() {
  if (!draggedEntity.value || draggedEntity.value.kind === "folder") {
    clearDragState();
    return;
  }

  const folderId = selectedLeafFolderId();
  if (!folderId) {
    return;
  }

  const draggedTargets = collapseBatchSelectionTargets(draggedEntity.value.targets ?? [draggedEntity.value]);
  const didDrop =
    draggedTargets.length > 1
      ? moveTargetsToFolderEnd(draggedTargets, folderId)
      : draggedEntity.value.kind === "collection"
        ? moveCollectionToFolderEnd(draggedEntity.value.id, folderId)
        : moveProjectToFolderEnd(draggedEntity.value.id, folderId);

  if (!didDrop) {
    return;
  }

  clearDragState();
}

function handleApplyTreeBlankDropForPane(paneId: WorkspacePaneId) {
  if (!draggedEntity.value || draggedEntity.value.kind === "folder") {
    clearDragState();
    return;
  }

  const folderId = selectedLeafFolderIdForPane(paneState(paneId));
  if (!folderId) {
    return;
  }

  const draggedTargets = collapseBatchSelectionTargets(draggedEntity.value.targets ?? [draggedEntity.value]);
  const didDrop =
    draggedTargets.length > 1
      ? moveTargetsToFolderEnd(draggedTargets, folderId, { focus: false })
      : draggedEntity.value.kind === "collection"
        ? moveCollectionToFolderEnd(draggedEntity.value.id, folderId, { focus: false })
        : moveProjectToFolderEnd(draggedEntity.value.id, folderId, { focus: false });

  if (!didDrop) {
    return;
  }

  if (draggedTargets.length > 1) {
    focusContextTargetForPane(paneId, draggedTargets[0]);
  } else if (draggedEntity.value.kind === "collection") {
    focusCollectionForPane(paneId, draggedEntity.value.id);
  } else {
    focusProjectForPane(paneId, draggedEntity.value.id, true);
  }

  clearDragState();
}

function openFolderContextMenu(payload: { folderId: string; clientX: number; clientY: number }) {
  const sourceSnapshot = clonePrimaryPaneState();
  closeAllTransientUi();
  contextMenuSourcePaneSnapshot.value = sourceSnapshot;
  if (activeView.value === "trash" && isUncategorizedFolderId(payload.folderId)) {
    handleFocusFolder(payload.folderId);
    openContextMenuAt(payload.clientX, payload.clientY, { kind: "trash_uncategorized_projects" });
    return;
  }

  if (isFolderTrashed(payload.folderId) && activeView.value === "trash") {
    selectedFolderId.value = payload.folderId;
    selectedCollectionId.value = null;
    selectedRecordId.value = null;
  } else {
    focusFolder(payload.folderId);
  }
  openContextMenuAt(payload.clientX, payload.clientY, { kind: "folder", id: payload.folderId });
}

function openPaneFolderContextMenu(payload: { paneId: WorkspacePaneId; folderId: string; clientX: number; clientY: number }) {
  closeAllTransientUi();
  const pane = paneState(payload.paneId);
  if (activeViewForPane(pane) === "trash" && isUncategorizedFolderId(payload.folderId)) {
    handleFocusFolderForPane(payload.paneId, payload.folderId);
    openContextMenuAt(payload.clientX, payload.clientY, { kind: "trash_uncategorized_projects" }, payload.paneId);
    return;
  }

  if (isFolderTrashed(payload.folderId) && activeViewForPane(pane) === "trash") {
    updatePaneState(payload.paneId, {
      selectedFolderId: payload.folderId,
      selectedCollectionId: null,
      selectedRecordId: null,
    });
  } else {
    focusFolderForPane(payload.paneId, payload.folderId);
  }

  openContextMenuAt(payload.clientX, payload.clientY, { kind: "folder", id: payload.folderId }, payload.paneId);
}

function openItemContextMenu(payload: {
  kind: "collection" | "project";
  id: string;
  clientX: number;
  clientY: number;
  paneId?: WorkspacePaneId;
}) {
  const target = { kind: payload.kind, id: payload.id } satisfies ContextEntityTarget;
  const sourceSnapshot = payload.paneId ? null : clonePrimaryPaneState();
  closeAllTransientUi();
  contextMenuSourcePaneSnapshot.value = sourceSnapshot;
  if (payload.paneId) {
    if (payload.kind === "collection") {
      focusCollectionForPane(payload.paneId, payload.id);
    } else {
      focusProjectForPane(payload.paneId, payload.id);
    }
    openContextMenuAt(payload.clientX, payload.clientY, target, payload.paneId);
    return;
  }

  if (target.kind === "collection") {
    focusCollection(target.id);
  } else {
    focusProject(target.id);
  }
  openContextMenuAt(payload.clientX, payload.clientY, target);
}

function closeAllTransientUi() {
  contextMenu.value = null;
  contextMenuSourcePaneSnapshot.value = null;
  renameDialog.value = null;
  moveDialog.value = null;
  deleteDialog.value = null;
  permanentDeleteDialog.value = null;
  emptyTrashDialog.value = false;
  restoreTrashDialog.value = null;
  childFolderProjectTransferDialog.value = null;
  entityCreateDialog.value = null;
  navBlankReferenceFolderId.value = null;
  treeBlankReferenceFolderId.value = null;
}

function startRenameFromContextMenu() {
  if (!contextMenu.value) {
    return;
  }

  const target = contextMenu.value.target;
  if (!isEntityTarget(target)) {
    closeContextMenu();
    return;
  }
  closeContextMenu();

  if (target.kind === "folder") {
    const folder = folderMap.value.get(target.id);
    if (!folder) {
      return;
    }
    renameDialog.value = {
      kind: "folder",
      id: target.id,
      name: folder.name,
      icon: folder.icon ?? DEFAULT_ENTITY_ICONS.folder,
      iconColor: folder.iconColor,
    };
    return;
  }

  if (target.kind === "collection") {
    const session = sessionMap.value.get(target.id);
    if (!session) {
      return;
    }
    renameDialog.value = {
      kind: "collection",
      id: target.id,
      name: session.title,
      icon: session.icon ?? DEFAULT_ENTITY_ICONS.collection,
      iconColor: session.iconColor,
    };
    return;
  }

  const record = recordMap.value.get(target.id);
  if (!record) {
    return;
  }
  renameDialog.value = {
    kind: "project",
    id: target.id,
    name: record.title,
  };
}

function submitRenameDialog(payload?: { name: string; icon: string; iconColor: EntityIconColor }) {
  if (!renameDialog.value) {
    return;
  }

  const { kind, id } = renameDialog.value;
  const nextName = (payload?.name ?? renameDialog.value.name).trim();
  if (!nextName) {
    return;
  }

  if (kind === "folder") {
    renameFolder(id, nextName, payload?.icon ?? renameDialog.value.icon, payload?.iconColor ?? renameDialog.value.iconColor);
  } else if (kind === "collection") {
    renameCollection(id, nextName, payload?.icon ?? renameDialog.value.icon, payload?.iconColor ?? renameDialog.value.iconColor);
  } else {
    renameProject(id, nextName);
  }

  renameDialog.value = null;
}

function startMoveFromContextMenu() {
  if (!contextMenu.value) {
    return;
  }

  const target = contextMenu.value.target;
  if (!isEntityTarget(target)) {
    closeContextMenu();
    return;
  }
  const paneId = contextMenu.value.paneId ?? null;
  const targets = batchActionTargetsForTarget(target, paneId);
  const primaryTarget = targets[0] ?? target;
  closeContextMenu();
  moveDialog.value = {
    target: primaryTarget,
    targets,
    destination: defaultMoveDestinationForTargets(targets),
    paneId,
  };
}

function moveTargetsToDestination(targets: ContextEntityTarget[], destination: string, paneId: WorkspacePaneId | null = null) {
  const uniqueTargets = collapseBatchSelectionTargets(targets);
  if (!uniqueTargets.length) {
    return false;
  }

  if (destination === "root") {
    return moveFolderTargetsToRootEnd(uniqueTargets, { focus: !paneId });
  }

  if (destination.startsWith("collection:")) {
    const sessionId = destination.slice("collection:".length);
    return moveProjectTargetsToCollection(uniqueTargets, sessionId, { focus: !paneId });
  }

  const folderId = destination.startsWith("folder:") ? destination.slice("folder:".length) : destination;
  if (!folderId) {
    return false;
  }

  return moveTargetsToFolderEnd(uniqueTargets, folderId, { focus: !paneId });
}

function submitMoveDialog() {
  if (!moveDialog.value || !moveDialog.value.destination) {
    return;
  }

  const { target, destination, paneId } = moveDialog.value;
  const targets = collapseBatchSelectionTargets(moveDialog.value.targets ?? [target]);
  if (targets.length > 1) {
    const didMove = moveTargetsToDestination(targets, destination, paneId ?? null);
    if (didMove) {
      focusContextTargetForPane(paneId ?? null, targets[0]);
    }
    moveDialog.value = null;
    return;
  }

  if (target.kind === "folder") {
    const targetParentId = destination === "root" ? null : destination;
    if (
      requestFolderPlacementProjectTransfer(target.id, targetParentId, targetParentId ? "inside" : "root", {
        paneId,
      })
    ) {
      moveDialog.value = null;
      return;
    }

    moveFolder(target.id, destination === "root" ? null : destination, { focus: !paneId });
  } else if (target.kind === "collection") {
    moveCollection(target.id, destination, { focus: !paneId });
  } else {
    moveProject(target.id, destination, { focus: !paneId });
  }

  focusContextTargetForPane(paneId, target);
  moveDialog.value = null;
}

function openDeleteDialog(mode: DeleteDialogState["mode"]) {
  if (!contextMenu.value) {
    return;
  }

  const target = contextMenu.value.target;
  if (!isEntityTarget(target)) {
    closeContextMenu();
    return;
  }

  const targets = batchActionTargetsForTarget(target, contextMenu.value.paneId ?? null)
    .filter((item) => mode !== "delete_collection_only" || item.kind === "collection");
  const deleteTargets = targets.length ? targets : [target];
  closeContextMenu();
  if (!deleteConfirmEnabled.value) {
    deleteTargetsByMode(deleteTargets, mode);
    return;
  }

  const primaryTarget = targets[0] ?? target;
  deleteDialog.value = {
    kind: primaryTarget.kind,
    id: primaryTarget.id,
    targets: deleteTargets,
    mode,
    confirmEnabled: deleteConfirmEnabled.value,
  };
}

function deleteTargetByMode(target: ContextEntityTarget, mode: DeleteDialogState["mode"]) {
  if (target.kind === "folder") {
    if (mode === "trash" || mode === "delete_collection_with_projects") {
      trashFolder(target.id);
    }
    return;
  }

  if (target.kind === "collection") {
    if (mode === "delete_collection_only") {
      deleteCollectionOnly(target.id);
    } else {
      trashCollection(target.id);
    }
    return;
  }

  if (mode === "trash" || mode === "delete_collection_with_projects") {
    trashProject(target.id);
  }
}

function deleteTargetsByMode(targets: ContextEntityTarget[], mode: DeleteDialogState["mode"]) {
  for (const target of collapseBatchSelectionTargets(targets, { includeTrash: true })) {
    deleteTargetByMode(target, mode);
  }
}

function permanentlyDeleteTargets(targets: ContextEntityTarget[]) {
  for (const item of collapseBatchSelectionTargets(targets, { includeTrash: true })) {
    if (item.kind === "folder") {
      permanentlyDeleteFolder(item.id);
    } else if (item.kind === "collection") {
      permanentlyDeleteCollection(item.id);
    } else {
      permanentlyDeleteProject(item.id);
    }
  }
}

function submitDeleteDialog() {
  if (!deleteDialog.value) {
    return;
  }

  const { kind, id, mode } = deleteDialog.value;
  deleteConfirmEnabled.value = deleteDialog.value.confirmEnabled;
  deleteTargetsByMode(deleteDialog.value.targets ?? [{ kind, id }], mode);

  deleteDialog.value = null;
}

function restoreFromContextMenu() {
  if (!contextMenu.value) {
    return;
  }

  const target = contextMenu.value.target;
  const paneId = contextMenu.value.paneId ?? null;
  if (target.kind === "trash_uncategorized_projects") {
    const targets = trashedUncategorizedRecords.value.map(
      (record): ContextEntityTarget => ({ kind: "project", id: record.id }),
    );
    closeContextMenu();
    requestRestoreTargets(target, targets, paneId);
    return;
  }

  if (!isEntityTarget(target)) {
    closeContextMenu();
    return;
  }
  const targets = batchActionTargetsForTarget(target, paneId);
  closeContextMenu();
  requestRestoreTargets(target, targets, paneId);
}

function requestRestoreTargets(target: ContextMenuTarget, targets: ContextEntityTarget[], paneId: WorkspacePaneId | null) {
  if (!targets.length) {
    return;
  }

  restoreTrashDialog.value = {
    mode: "targets",
    target,
    targets,
    paneId,
  };
}

function restoreTrashTargets(target: ContextMenuTarget, targets: ContextEntityTarget[], paneId: WorkspacePaneId | null) {
  let restoredFolderId: string | null = null;
  for (const item of targets) {
    if (item.kind === "folder") {
      restoreFolder(item.id, targets.length === 1 && !paneId);
      restoredFolderId ??= item.id;
    } else if (item.kind === "collection") {
      restoredFolderId ??= ensureActiveFolderForCollection(item.id);
      restoreCollection(item.id, targets.length === 1 && !paneId);
    } else {
      restoredFolderId ??= ensureActiveFolderForProjectRecord(item.id);
      restoreProject(item.id, targets.length === 1 && !paneId);
    }
  }

  if (target.kind === "trash_uncategorized_projects" && paneId) {
    selectViewForPane(paneId, "uncategorized");
    return;
  }

  if (paneId) {
    const focusTarget = targets[0] ?? target;
    if (!isEntityTarget(focusTarget)) {
      return;
    }

    if (focusTarget.kind === "folder") {
      focusFolderForPane(paneId, restoredFolderId ?? focusTarget.id);
    } else if (focusTarget.kind === "collection") {
      if (restoredFolderId) {
        focusFolderForPane(paneId, restoredFolderId);
      }
      focusCollectionForPane(paneId, focusTarget.id);
    } else {
      focusProjectForPane(paneId, focusTarget.id, true);
    }
  }
}

function submitRestoreTrashDialog() {
  if (!restoreTrashDialog.value) {
    return;
  }

  const dialog = restoreTrashDialog.value;
  restoreTrashDialog.value = null;
  if (dialog.mode === "all") {
    restoreAllTrash();
    return;
  }

  restoreTrashTargets(dialog.target, dialog.targets, dialog.paneId);
}

function permanentlyDeleteFromContextMenu() {
  if (!contextMenu.value) {
    return;
  }

  const target = contextMenu.value.target;
  if (target.kind === "trash_uncategorized_projects") {
    const targets = trashedUncategorizedRecords.value.map(
      (record): ContextEntityTarget => ({ kind: "project", id: record.id }),
    );
    closeContextMenu();
    requestPermanentDelete(target, targets);
    return;
  }

  if (!isEntityTarget(target)) {
    closeContextMenu();
    return;
  }
  const targets = batchActionTargetsForTarget(target, contextMenu.value.paneId ?? null);
  closeContextMenu();
  requestPermanentDelete(target, targets);
}

function requestPermanentDelete(target: ContextMenuTarget, targets: ContextEntityTarget[]) {
  if (!targets.length) {
    return;
  }

  if (!deleteConfirmEnabled.value) {
    permanentlyDeleteTargets(targets);
    return;
  }

  permanentDeleteDialog.value = {
    target,
    targets,
    confirmEnabled: deleteConfirmEnabled.value,
  };
}

function submitPermanentDeleteDialog() {
  if (!permanentDeleteDialog.value) {
    return;
  }

  deleteConfirmEnabled.value = permanentDeleteDialog.value.confirmEnabled;
  permanentlyDeleteTargets(permanentDeleteDialog.value.targets);
  permanentDeleteDialog.value = null;
}

function cutFromContextMenu() {
  if (!contextMenu.value || !isEntityTarget(contextMenu.value.target)) {
    return;
  }

  const targets = batchActionTargetsForTarget(contextMenu.value.target, contextMenu.value.paneId ?? null);
  const primaryTarget = targets[0] ?? contextMenu.value.target;
  clipboardState.value = {
    mode: "cut",
    target: { ...primaryTarget },
    targets,
  };
  closeContextMenu();
}

function copyFromContextMenu() {
  if (!contextMenu.value || !isEntityTarget(contextMenu.value.target)) {
    return;
  }

  const targets = batchActionTargetsForTarget(contextMenu.value.target, contextMenu.value.paneId ?? null);
  const primaryTarget = targets[0] ?? contextMenu.value.target;
  clipboardState.value = {
    mode: "copy",
    target: { ...primaryTarget },
    targets,
  };
  closeContextMenu();
}

function createChildFolderFromContextMenu() {
  if (!contextMenu.value || contextMenu.value.target.kind !== "folder") {
    return;
  }

  const parentId = contextMenu.value.target.id;
  const paneId = contextMenu.value.paneId ?? null;
  closeContextMenu();
  requestCreateFolderAt(parentId, { paneId });
}

function createSiblingFolderFromContextMenu() {
  if (!contextMenu.value) {
    return;
  }

  if (contextMenu.value.target.kind === "folder") {
    const currentFolder = folderMap.value.get(contextMenu.value.target.id);
    const paneId = contextMenu.value.paneId ?? null;
    closeContextMenu();
    requestCreateFolderAt(currentFolder?.parentId ?? null, { paneId });
    return;
  }

  if (contextMenu.value.target.kind === "nav_blank" && navBlankReferenceFolderId.value) {
    const selectedFolder = folderMap.value.get(navBlankReferenceFolderId.value);
    const paneId = contextMenu.value.paneId ?? null;
    closeContextMenu();
    requestCreateFolderAt(selectedFolder?.parentId ?? null, { paneId });
  }
}

function createTopLevelFolderFromContextMenu() {
  const paneId = contextMenu.value?.paneId ?? null;
  closeContextMenu();
  openCreateFolderDialog(null, { paneId });
}

function createCollectionFromContextMenu() {
  if (!contextMenu.value) {
    return;
  }

  let folderId: string | null = null;
  if (contextMenu.value.target.kind === "folder") {
    folderId = contextMenu.value.target.id;
  } else if (contextMenu.value.target.kind === "tree_blank") {
    folderId = treeBlankReferenceFolderId.value;
  }

  if (!folderId) {
    return;
  }

  const paneId = contextMenu.value.paneId ?? null;
  closeContextMenu();
  openCreateCollectionDialog(folderId, { paneId });
}

function createProjectFromContextMenu() {
  if (!contextMenu.value) {
    return;
  }

  if (contextMenu.value.target.kind === "collection") {
    const paneId = contextMenu.value.paneId ?? null;
    const collectionId = contextMenu.value.target.id;
    closeContextMenu();
    openAddProjectDialogForCollection(collectionId, { paneId });
    return;
  }

  let folderId: string | null = null;
  if (contextMenu.value.target.kind === "folder") {
    folderId = contextMenu.value.target.id;
  } else if (contextMenu.value.target.kind === "tree_blank") {
    folderId = treeBlankReferenceFolderId.value;
  }

  if (!folderId) {
    return;
  }

  const paneId = contextMenu.value.paneId ?? null;
  closeContextMenu();
  openAddProjectDialogForFolder(folderId, { paneId });
}

function editProjectFromContextMenu() {
  if (!contextMenu.value || contextMenu.value.target.kind !== "project") {
    return;
  }

  editingRecordId.value = contextMenu.value.target.id;
  closeContextMenu();
  isEditProjectDialogOpen.value = true;
}

function openContextTargetInOtherPaneFromContextMenu() {
  if (!contextMenu.value || !isEntityTarget(contextMenu.value.target)) {
    return;
  }

  const target = { ...contextMenu.value.target };
  const sourcePaneId = contextMenu.value.paneId ?? null;
  const sourceSnapshot = contextMenuSourcePaneSnapshot.value;
  closeContextMenu();
  openTargetInOtherPane(sourcePaneId, target, sourceSnapshot);
}

function pasteToContextMenuTarget() {
  if (!contextMenu.value) {
    return;
  }

  const didPaste = pasteClipboardToTarget(contextMenu.value.target, contextMenu.value.paneId ?? null);
  closeContextMenu();
  if (didPaste && clipboardState.value?.mode === "cut") {
    clipboardState.value = null;
  }
}

function contextTargetName(target: ContextMenuTarget) {
  if (target.kind === "nav_blank" || target.kind === "tree_blank") {
    return t("空白区域");
  }

  if (target.kind === "trash_view") {
    return t("回收站");
  }

  if (target.kind === "trash_uncategorized_projects") {
    return t(UNCATEGORIZED_FOLDER_NAME);
  }

  if (target.kind === "folder") {
    return folderMap.value.get(target.id)?.name ?? t("文件夹");
  }

  if (target.kind === "collection") {
    return resolveTitle(sessionMap.value.get(target.id)?.title ?? "");
  }

  return resolveTitle(recordMap.value.get(target.id)?.title ?? "");
}

function renameDialogTitle() {
  if (!renameDialog.value) {
    return "";
  }

  if (renameDialog.value.kind === "folder") {
    return t("重命名文件夹");
  }

  if (renameDialog.value.kind === "collection") {
    return t("重命名集合");
  }

  return t("重命名项目");
}

function moveDialogTitle() {
  if (!moveDialog.value) {
    return "";
  }

  if ((moveDialog.value.targets ?? [moveDialog.value.target]).length > 1) {
    return t("批量移动");
  }

  if (moveDialog.value.target.kind === "folder") {
    return t("移动文件夹");
  }

  if (moveDialog.value.target.kind === "collection") {
    return t("移动集合");
  }

  return t("移动项目");
}

function deleteDialogTitle() {
  if (!deleteDialog.value) {
    return "";
  }

  const targets = deleteDialog.value.targets ?? [{ kind: deleteDialog.value.kind, id: deleteDialog.value.id }];

  if (targets.length > 1) {
    return t("删除选中的 {count} 项？", { count: targets.length });
  }

  const target = targets[0] ?? { kind: deleteDialog.value.kind, id: deleteDialog.value.id };
  const name = contextTargetName(target);
  if (target.kind === "collection" && deleteDialog.value.mode === "delete_collection_with_projects") {
    return t("删除「{name}」及内部项目？", { name });
  }

  return t("删除「{name}」？", { name });
}

function permanentDeleteDialogTitle() {
  if (!permanentDeleteDialog.value) {
    return "";
  }

  if (permanentDeleteDialog.value.target.kind === "trash_uncategorized_projects") {
    return t("彻底删除项目");
  }

  return t("彻底删除");
}

function permanentDeleteDialogMessage() {
  if (!permanentDeleteDialog.value) {
    return "";
  }

  const { target } = permanentDeleteDialog.value;
  if (target.kind === "trash_uncategorized_projects") {
    return t("确定要彻底删除“{name}”中的项目吗？此操作不能撤销。", { name: contextTargetName(target) });
  }

  return t("确定要彻底删除“{name}”吗？此操作不能撤销。", { name: contextTargetName(target) });
}

function restoreTrashDialogTitle() {
  if (!restoreTrashDialog.value) {
    return "";
  }

  return restoreTrashDialog.value.mode === "all" ? t("确认全部恢复") : t("确认恢复");
}

function restoreTrashDialogMessage() {
  if (!restoreTrashDialog.value) {
    return "";
  }

  if (restoreTrashDialog.value.mode === "all") {
    return t("确定要恢复回收站中的全部内容吗？");
  }

  return t("确定要恢复“{name}”吗？", { name: contextTargetName(restoreTrashDialog.value.target) });
}

function collapseNavPanel() {
  activeToolbarScope.value = "nav";
  isNavCollapsed.value = true;
}

function expandFolder(folderId: string | null | undefined) {
  if (!folderId) {
    return;
  }

  setCollapsedFolderIds(collapsedFolderIds.value.filter((id) => id !== folderId));
}

function toggleFolderExpanded(folderId: string) {
  if (collapsedFolderIds.value.includes(folderId)) {
    expandFolder(folderId);
    return;
  }

  setCollapsedFolderIds([...collapsedFolderIds.value, folderId]);
}

function availableWindowWidth() {
  if (typeof window === "undefined") {
    return NAV_PANE_DEFAULT_WIDTH + SECOND_PANE_DEFAULT_WIDTH + MAIN_CONTENT_MIN_WIDTH;
  }

  return window.innerWidth;
}

function updateViewportWidth() {
  viewportWidth.value = availableWindowWidth();
}

function clamp(value: number, min: number, max: number) {
  if (max <= min) {
    return min;
  }

  return clampNumber(value, min, max);
}

function maxNavPaneWidth() {
  const reservedSecondWidth =
    isSecondPaneAvailable.value && !isSecondCollapsed.value ? secondPaneWidth.value : 0;
  return availableWindowWidth() - reservedSecondWidth - MAIN_CONTENT_MIN_WIDTH;
}

function maxSecondPaneWidth() {
  const reservedNavWidth = isNavCollapsed.value ? 0 : navPaneWidth.value;
  return availableWindowWidth() - reservedNavWidth - MAIN_CONTENT_MIN_WIDTH;
}

function clampNavPaneWidth(width: number) {
  return clamp(width, NAV_PANE_MIN_WIDTH, maxNavPaneWidth());
}

function clampSecondPaneWidth(width: number) {
  return clamp(width, SECOND_PANE_MIN_WIDTH, maxSecondPaneWidth());
}

function currentWorkspacePaneWidthState(): WorkspacePaneWidthState {
  return {
    navPaneWidth: navPaneWidth.value,
    secondPaneWidth: secondPaneWidth.value,
  };
}

function resetComparePaneWidths() {
  comparePaneWidths.value = {
    left: currentWorkspacePaneWidthState(),
    right: currentWorkspacePaneWidthState(),
  };
}

function clampComparePaneRequestedWidth(width: number) {
  return clampComparePaneRequestedWidthValue(width, COMPARE_OVERLAY_PANE_MIN_WIDTH);
}

function updateComparePaneWidth(paneId: WorkspacePaneId, pane: ResizablePane, width: number) {
  const currentWidths = comparePaneWidths.value[paneId];
  comparePaneWidths.value = {
    ...comparePaneWidths.value,
    [paneId]: {
      ...currentWidths,
      [pane === "nav" ? "navPaneWidth" : "secondPaneWidth"]:
        clampComparePaneRequestedWidth(width),
    },
  };
}

function clampComparePaneWidthState(widths: WorkspacePaneWidthState): WorkspacePaneWidthState {
  return clampComparePaneWidthStateValue(widths, {
    navPaneMinWidth: COMPARE_OVERLAY_PANE_MIN_WIDTH,
    secondPaneMinWidth: COMPARE_OVERLAY_PANE_MIN_WIDTH,
  });
}

function syncComparePaneWidthsToViewport() {
  comparePaneWidths.value = {
    left: clampComparePaneWidthState(comparePaneWidths.value.left),
    right: clampComparePaneWidthState(comparePaneWidths.value.right),
  };
}

function minimumViewportWidthForNavPane() {
  return getMinimumViewportWidthForNavPane(NAV_PANE_MIN_WIDTH, MAIN_CONTENT_MIN_WIDTH);
}

function minimumViewportWidthForSecondPane() {
  return getMinimumViewportWidthForSecondPane({
    isNavCollapsed: isNavCollapsed.value,
    navPaneMinWidth: NAV_PANE_MIN_WIDTH,
    secondPaneMinWidth: SECOND_PANE_MIN_WIDTH,
    mainContentMinWidth: MAIN_CONTENT_MIN_WIDTH,
  });
}

function loadStoredPaneWidths() {
  const widths = loadPaneWidthsFromStorage();
  if (!widths) {
    return;
  }

  if (typeof widths.navPaneWidth === "number") {
    navPaneWidth.value = widths.navPaneWidth;
  }

  if (typeof widths.secondPaneWidth === "number") {
    secondPaneWidth.value = widths.secondPaneWidth;
  }
}

function savePaneWidths() {
  savePaneWidthsToStorage({
    navPaneWidth: navPaneWidth.value,
    secondPaneWidth: secondPaneWidth.value,
  });
}

function syncPaneWidthsToViewport() {
  const viewportWidth = availableWindowWidth();

  if (!isSecondCollapsed.value && isSecondPaneAvailable.value && viewportWidth < minimumViewportWidthForSecondPane()) {
    isSecondCollapsed.value = true;
  }

  if (!isNavCollapsed.value && viewportWidth < minimumViewportWidthForNavPane()) {
    isNavCollapsed.value = true;
  }

  if (!isSecondCollapsed.value && isSecondPaneAvailable.value && viewportWidth < minimumViewportWidthForSecondPane()) {
    isSecondCollapsed.value = true;
  }

  navPaneWidth.value = clampNavPaneWidth(navPaneWidth.value);
  secondPaneWidth.value = clampSecondPaneWidth(secondPaneWidth.value);
  navPaneWidth.value = clampNavPaneWidth(navPaneWidth.value);
  syncComparePaneWidthsToViewport();
}

function applyResizeCursor(active: boolean) {
  if (typeof document === "undefined") {
    return;
  }

  document.body.style.cursor = active ? "col-resize" : "";
  document.body.style.userSelect = active ? "none" : "";
}

function startPaneResize(
  pane: ResizablePane,
  event: PointerEvent,
  startWidthOverride?: number,
  paneId?: WorkspacePaneId | null,
) {
  if (event.button !== 0) {
    return;
  }

  const currentWidth =
    typeof startWidthOverride === "number" && Number.isFinite(startWidthOverride)
      ? startWidthOverride
      : pane === "nav"
        ? navPaneWidth.value
        : secondPaneWidth.value;

  stopPaneResize();

  const target = event.currentTarget;
  paneResizeCaptureTarget = target instanceof HTMLElement ? target : null;
  if (paneResizeCaptureTarget && typeof paneResizeCaptureTarget.setPointerCapture === "function") {
    try {
      paneResizeCaptureTarget.setPointerCapture(event.pointerId);
    } catch {
      paneResizeCaptureTarget = null;
    }
  }

  paneResizeState.value = {
    pane,
    paneId: paneId ?? null,
    pointerId: event.pointerId,
    startX: event.clientX,
    startWidth: currentWidth,
  };
  activeToolbarScope.value = pane;
  applyResizeCursor(true);
}

function applyPaneResizeAtClientX(clientX: number) {
  if (!paneResizeState.value) {
    return;
  }

  const delta = clientX - paneResizeState.value.startX;
  if (paneResizeState.value.paneId) {
    updateComparePaneWidth(
      paneResizeState.value.paneId,
      paneResizeState.value.pane,
      paneResizeState.value.startWidth + delta,
    );
    return;
  }

  if (paneResizeState.value.pane === "nav") {
    navPaneWidth.value = clampNavPaneWidth(paneResizeState.value.startWidth + delta);
    return;
  }

  secondPaneWidth.value = clampSecondPaneWidth(paneResizeState.value.startWidth + delta);
}

function handleWindowPointerMove(event: PointerEvent) {
  if (!paneResizeState.value) {
    return;
  }

  if (event.pointerId !== paneResizeState.value.pointerId) {
    return;
  }

  if (event.buttons === 0) {
    stopPaneResize(event);
    return;
  }

  applyPaneResizeAtClientX(event.clientX);
}

function stopPaneResize(event?: Event | { pointerId: number }) {
  if (!paneResizeState.value) {
    return;
  }

  const resizeState = paneResizeState.value;
  if (event && "pointerId" in event && event.pointerId !== resizeState.pointerId) {
    return;
  }

  paneResizeState.value = null;
  if (
    paneResizeCaptureTarget
    && typeof paneResizeCaptureTarget.releasePointerCapture === "function"
    && paneResizeCaptureTarget.hasPointerCapture(resizeState.pointerId)
  ) {
    paneResizeCaptureTarget.releasePointerCapture(resizeState.pointerId);
  }
  paneResizeCaptureTarget = null;
  applyResizeCursor(false);
}

const paneResizeListenerOptions = { capture: true } as const;
useEventListener(browserWindow, "pointermove", handleWindowPointerMove, paneResizeListenerOptions);
useEventListener(browserWindow, "pointerup", stopPaneResize, paneResizeListenerOptions);
useEventListener(browserWindow, "pointercancel", stopPaneResize, paneResizeListenerOptions);
useEventListener(browserWindow, "blur", () => stopPaneResize(), paneResizeListenerOptions);
useEventListener(browserWindow, "focus", scheduleWindowResumeRecovery);
useEventListener(browserWindow, "online", scheduleWindowResumeRecovery);
useEventListener(browserDocument, "visibilitychange", scheduleWindowResumeRecovery);

function expandNavPanel() {
  activeToolbarScope.value = "nav";
  isNavCollapsed.value = false;
  syncPaneWidthsToViewport();
}

function expandSecondPanel() {
  if (!isSecondPaneAvailable.value) {
    return;
  }

  activeToolbarScope.value = "tree";
  isSecondCollapsed.value = false;
  syncPaneWidthsToViewport();
}

function openFilterDialog() {
  isFilterDialogOpen.value = true;
}

function closeFilterDialog() {
  isFilterDialogOpen.value = false;
}

function updateRecordFilters(value: RecordFilters) {
  recordFilters.value = cloneRecordFilters(value);
}

function removeHiddenFieldsFromFilters(filters: RecordFilters, hiddenFieldKeys: string[]) {
  const hiddenRoots = new Set(hiddenFieldKeys.map((fieldKey) => rootFilterFieldKey(fieldKey)));
  const nextFilters = cloneRecordFilters(filters);

  for (const fieldKey of Object.keys(nextFilters.fieldValues)) {
    if (hiddenRoots.has(rootFilterFieldKey(fieldKey))) {
      delete nextFilters.fieldValues[fieldKey];
    }
  }

  return nextFilters;
}

function updateHiddenFilterFieldKeys(value: string[]) {
  hiddenFilterFieldKeys.value = normalizeFilterFieldKeyList(value);
  saveHiddenFilterFieldKeysToStorage(hiddenFilterFieldKeys.value);
  recordFilters.value = removeHiddenFieldsFromFilters(recordFilters.value, hiddenFilterFieldKeys.value);
}

function clearRecordFilters() {
  recordFilters.value = createEmptyRecordFilters();
}

function handleToolbarCreate(kind: CreateKind) {
  if (isCompareViewOpen.value) {
    if (kind === "folder") {
      createFolderForPane(activeComparePaneId.value);
      return;
    }

    if (kind === "collection") {
      createCollectionForPane(activeComparePaneId.value);
      return;
    }

    if (kind === "project") {
      createProjectForPane(activeComparePaneId.value);
    }
    return;
  }

  if (kind === "folder") {
    createFolder();
    return;
  }

  if (kind === "collection") {
    if (!canCreateCollection.value) {
      return;
    }

    createCollection();
    return;
  }

  createProject();
}

function updateToolbarSearchQuery(value: string) {
  if (isCompareViewOpen.value && isSearchDrawerOpen.value) {
    syncSearchDrawerPane(activeComparePaneId.value);
  }
  toolbarSearchQuery.value = value;
}

function resolveTitle(title: string) {
  return title.trim() ? title : t("未命名");
}

function resolveExportBaseDirectory() {
  return activeExportDirectory.value;
}

function buildDefaultMediaExportPath(title: string, model: string, _scope: string, date = new Date()) {
  return buildDefaultMediaExportPathForBase(resolveExportBaseDirectory(), title, model, date);
}

function buildDefaultWordExportPath(title: string, model: string, date = new Date()) {
  return buildDefaultWordExportPathForBase(resolveExportBaseDirectory(), title, model, date);
}

function exportPackageScopeForTarget(target: ContextEntityTarget): ExportPackageScope {
  if (target.kind === "folder") {
    return "folder";
  }

  if (target.kind === "collection") {
    return "collection";
  }

  return "item";
}

function exportPackageEntityTarget(target: ContextEntityTarget): { scope: ExportPackageEntityScope; targetId: string } {
  return {
    scope: exportPackageScopeForTarget(target) as ExportPackageEntityScope,
    targetId: target.id,
  };
}

function exportPackageTargetForTargets(targets: ContextEntityTarget[]): ExportPackageTarget {
  if (targets.length === 1) {
    return exportPackageEntityTarget(targets[0]);
  }

  return {
    scope: "bundle",
    targetId: "bundle",
    targets: targets.map(exportPackageEntityTarget),
  };
}

function exportTargetTitle(target: ContextEntityTarget) {
  if (target.kind === "folder") {
    const folder = folderMap.value.get(target.id);
    return folder ? folderDisplayName(folder) : target.id;
  }

  if (target.kind === "collection") {
    return resolveTitle(sessionMap.value.get(target.id)?.title ?? "");
  }

  return resolveTitle(recordMap.value.get(target.id)?.title ?? "");
}

function exportTargetModel(target: ContextEntityTarget) {
  if (target.kind === "folder") {
    return t("文件夹");
  }

  if (target.kind === "collection") {
    return t("集合");
  }

  return recordMap.value.get(target.id)?.model ?? "";
}

function exportTargetPackagePath(target: ContextEntityTarget, baseDirectory: string, date = new Date()) {
  return buildDefaultPackageExportPathForBase(
    baseDirectory,
    exportTargetTitle(target),
    exportTargetModel(target),
    date,
  );
}

function exportTargetPackageFileName(target: ContextEntityTarget, date = new Date()) {
  return exportTargetPackagePath(target, "", date).split(/[/\\]/).pop() || `${sanitizeExportFileName(exportTargetTitle(target))}.actrl`;
}

function syncSeparatePackageFileNames(targets = currentExportTargets.value, date = new Date()) {
  const nextFileNames: Record<string, string> = {};

  for (const target of targets) {
    const key = batchSelectionKey(target);
    nextFileNames[key] = exportPackageFileNames.value[key] || exportTargetPackageFileName(target, date);
  }

  exportPackageFileNames.value = nextFileNames;
}

const separatePackageFileNameItems = computed<ExportPackageFileNameItem[]>(() => {
  if (!isSeparatePackageExport.value) {
    return [];
  }

  return currentExportTargets.value.map((target) => {
    const key = batchSelectionKey(target);
    return {
      key,
      title: exportTargetTitle(target),
      fileName: exportPackageFileNames.value[key] || exportTargetPackageFileName(target),
    };
  });
});

function updateSeparatePackageFileName(key: string, fileName: string) {
  if (!key.trim()) {
    return;
  }

  exportPackageFileNames.value = {
    ...exportPackageFileNames.value,
    [key]: withFileExtension(fileName.trim(), ".actrl"),
  };
}

function separatePackageFileNameForTarget(target: ContextEntityTarget, date = new Date()) {
  const key = batchSelectionKey(target);
  return exportPackageFileNames.value[key] || exportTargetPackageFileName(target, date);
}

function uniqueExportFileNamePath(
  fileName: string,
  baseDirectory: string,
  usedNames: Set<string>,
  extension = ".actrl",
) {
  return joinPath(baseDirectory, reserveUniqueExportName(fileName, usedNames, { extension }));
}

function systemReadableExportRootName(date = new Date()) {
  return `${sanitizeExportFileName("A-Ctrl 全量导出")}_${formatExportTimestamp(date)}`;
}

function folderChainForExport(folderId: string | null | undefined) {
  const folders: FolderNode[] = [];
  let currentId = folderId ?? null;
  const visited = new Set<string>();

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const folder = folderMap.value.get(currentId);
    if (!folder) {
      break;
    }

    if (!isUncategorizedFolderId(folder.id)) {
      folders.unshift(folder);
    }
    currentId = folder.parentId;
  }

  return folders;
}

function folderSortPartsForExport(folderId: string | null | undefined) {
  return folderChainForExport(folderId).map((folder) =>
    `${String(folder.order ?? Number.MAX_SAFE_INTEGER).padStart(16, "0")}:${folder.name}:${folder.id}`,
  );
}

function isRecordContainerTrashed(record: GenerationRecord) {
  const session = sessionMap.value.get(record.sessionId);
  const folderId = session ? folderIdForProjectIncludingTrash(session.projectId) : null;

  return (
    record.status === "trash" ||
    session?.status === "trash" ||
    (!!folderId && isFolderTrashed(folderId))
  );
}

function systemExportRecords(includeTrash: boolean) {
  return workspace.value.records.filter((record) => {
    if (includeTrash) {
      return true;
    }

    return !isRecordContainerTrashed(record);
  });
}

function systemPackageExportTarget(includeTrash: boolean): ExportPackageTarget | null {
  const targets = systemExportRecords(includeTrash)
    .map((record) => ({ scope: "item" as const, targetId: record.id }));

  if (!targets.length) {
    return null;
  }

  return {
    scope: "bundle",
    targetId: "bundle",
    targets,
  };
}

function readableExportSectionForRecord(record: GenerationRecord, includeTrash: boolean): SystemReadableExportSection | null {
  const session = sessionMap.value.get(record.sessionId);
  if (!session) {
    return null;
  }

  const folderId = folderIdForProjectIncludingTrash(session.projectId);
  const isTrashed = isRecordContainerTrashed(record);
  if (isTrashed) {
    return includeTrash ? "trash" : null;
  }

  return isUncategorizedFolderId(folderId) ? "uncategorized" : "home";
}

function compareReadableExportRecords(left: GenerationRecord, right: GenerationRecord) {
  const leftSection = readableExportSectionForRecord(left, true) ?? "home";
  const rightSection = readableExportSectionForRecord(right, true) ?? "home";
  const sectionOrder: Record<SystemReadableExportSection, number> = {
    home: 0,
    uncategorized: 1,
    trash: 2,
  };
  const sectionComparison = sectionOrder[leftSection] - sectionOrder[rightSection];
  if (sectionComparison !== 0) {
    return sectionComparison;
  }

  const leftSession = sessionMap.value.get(left.sessionId);
  const rightSession = sessionMap.value.get(right.sessionId);
  const leftFolderParts = folderSortPartsForExport(leftSession ? folderIdForProjectIncludingTrash(leftSession.projectId) : null);
  const rightFolderParts = folderSortPartsForExport(rightSession ? folderIdForProjectIncludingTrash(rightSession.projectId) : null);
  const maxLength = Math.max(leftFolderParts.length, rightFolderParts.length);
  for (let index = 0; index < maxLength; index += 1) {
    const comparison = (leftFolderParts[index] ?? "").localeCompare(rightFolderParts[index] ?? "", "en");
    if (comparison !== 0) {
      return comparison;
    }
  }

  const leftCollectionTitle = leftSession && isCollectionSession(leftSession.id) ? resolveTitle(leftSession.title) : "";
  const rightCollectionTitle = rightSession && isCollectionSession(rightSession.id) ? resolveTitle(rightSession.title) : "";
  const collectionComparison = leftCollectionTitle.localeCompare(rightCollectionTitle, "en");
  if (collectionComparison !== 0) {
    return collectionComparison;
  }

  return (left.order ?? Number.MAX_SAFE_INTEGER) - (right.order ?? Number.MAX_SAFE_INTEGER)
    || left.createdAt.localeCompare(right.createdAt, "en")
    || left.id.localeCompare(right.id, "en");
}

function buildSystemReadableExportEntries(includeTrash: boolean): SystemReadableExportEntry[] {
  const usedNamesByParent = new Map<string, Set<string>>();
  const segmentByEntity = new Map<string, string>();

  function uniqueEntitySegment(parentKey: string, entityKey: string, rawName: string) {
    const scopedEntityKey = `${parentKey}\u0000${entityKey}`;
    const existing = segmentByEntity.get(scopedEntityKey);
    if (existing) {
      return existing;
    }

    const usedNames = usedNamesByParent.get(parentKey) ?? new Set<string>();
    usedNamesByParent.set(parentKey, usedNames);
    const segment = reserveUniqueExportName(rawName, usedNames);
    segmentByEntity.set(scopedEntityKey, segment);
    return segment;
  }

  function appendSegment(segments: string[], entityKey: string, rawName: string) {
    const parentKey = segments.join("\u0000");
    const segment = uniqueEntitySegment(parentKey, entityKey, rawName);
    segments.push(segment);
  }

  return [...workspace.value.records]
    .filter((record) => readableExportSectionForRecord(record, includeTrash) !== null)
    .sort(compareReadableExportRecords)
    .map((record) => {
      const session = sessionMap.value.get(record.sessionId);
      const folderId = session ? folderIdForProjectIncludingTrash(session.projectId) : null;
      const section = readableExportSectionForRecord(record, includeTrash) ?? "home";
      const segments: string[] = [];

      if (section === "home") {
        segments.push(t("主页"));
      } else if (section === "uncategorized") {
        segments.push(t(UNCATEGORIZED_FOLDER_NAME));
      } else {
        segments.push(t("回收站"));
        if (isUncategorizedFolderId(folderId)) {
          appendSegment(segments, "section:uncategorized", t(UNCATEGORIZED_FOLDER_NAME));
        }
      }

      if (!isUncategorizedFolderId(folderId)) {
        for (const folder of folderChainForExport(folderId)) {
          appendSegment(segments, `folder:${folder.id}`, folderDisplayName(folder));
        }
      }

      const collectionTitle = session && isCollectionSession(session.id) ? resolveTitle(session.title) : "";
      if (session && collectionTitle) {
        appendSegment(segments, `collection:${session.id}`, collectionTitle);
      }

      appendSegment(segments, `record:${record.id}`, resolveTitle(record.title));

      return {
        record,
        segments,
        folderPath: folderPathForRecord(record),
        collectionTitle,
      };
    });
}

const exportDialogTitle = computed(() => {
  if (currentExportTargets.value.length > 1) {
    return t("{count} 项", { count: currentExportTargets.value.length });
  }

  const target = currentExportTargets.value[0];
  return target ? exportTargetTitle(target) : t("未命名项目");
});

function syncDefaultExportTargets() {
  const targets = currentExportTargets.value;
  if (!targets.length) {
    exportPackagePath.value = "";
    exportMediaPath.value = "";
    exportWordPath.value = "";
    return;
  }

  if (!packageExportPathConfirmed.value || !exportPackagePath.value.trim()) {
    exportPackagePath.value = isSeparatePackageExport.value
      ? resolveExportBaseDirectory()
      : targets.length > 1
        ? buildDefaultPackageExportPathForBase(
            resolveExportBaseDirectory(),
            exportDialogTitle.value,
            t("工程包"),
          )
        : exportTargetPackagePath(targets[0], resolveExportBaseDirectory());
  }

  if (isSeparatePackageExport.value) {
    syncSeparatePackageFileNames(targets);
  }

  if (!mediaExportPathConfirmed.value || !exportMediaPath.value.trim()) {
    exportMediaPath.value = targets.length > 1
      ? resolveExportBaseDirectory()
      : buildDefaultMediaExportPath(
          exportTargetTitle(targets[0]),
          exportTargetModel(targets[0]),
          exportMediaScope.value,
        );
  }

  if (!wordExportPathConfirmed.value || !exportWordPath.value.trim()) {
    const records = uniqueExportRecords(targets);
    exportWordPath.value = records.length > 1
      ? resolveExportBaseDirectory()
      : records[0]
        ? buildDefaultWordExportPath(records[0].title, records[0].model)
        : resolveExportBaseDirectory();
  }
}

function formatFolderDate(value: string) {
  return new Intl.DateTimeFormat(getAppLocale(appLanguage.value), {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatFullDate(value: string) {
  return new Intl.DateTimeFormat(getAppLocale(appLanguage.value), {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatRelativeDate(value: string) {
  const diffDays = Math.max(
    0,
    Math.round((Date.now() - Date.parse(value)) / (1000 * 60 * 60 * 24)),
  );

  if (diffDays === 0) {
    return t("今天");
  }

  if (diffDays === 1) {
    return t("1 天前");
  }

  return t("{count} 天前", { count: diffDays });
}

function parseTrashTimestamp(value?: string) {
  const timestamp = Date.parse(value ?? "");
  return Number.isNaN(timestamp) ? Date.now() : timestamp;
}

function trashCountdownLabel(trashedAt?: string) {
  const expiresAt = parseTrashTimestamp(trashedAt) + trashAutoDeleteDays.value * TRASH_DAY_MS;
  const days = Math.max(0, Math.ceil((expiresAt - Date.now()) / TRASH_DAY_MS));
  return t("剩余{days}天", { days });
}

function recordsForView(view: LibraryView) {
  if (view === "starred") {
    return workspace.value.records.filter((record) => record.status !== "trash" && isRecordStarred(record));
  }

  if (view === "uncategorized") {
    return recordsForFolder(UNCATEGORIZED_FOLDER_ID);
  }

  return workspace.value.records.filter((record) => {
    if (view === "all") {
      return record.status !== "trash";
    }

    return record.status === "trash";
  });
}

function recordsForFolder(folderId: string, mode: "active" | "trash" = "active") {
  const projectIds = new Set(projectIdsForFolder(folderId, mode === "trash"));

  return workspace.value.records.filter((record) => {
    const session = sessionMap.value.get(record.sessionId);
    if (!session) {
      return false;
    }

    if (!projectIds.has(session.projectId)) {
      return false;
    }

    return mode === "trash" ? record.status === "trash" : record.status !== "trash";
  });
}

function projectIdsForFolder(folderId: string, includeTrashed = false) {
  const folder = folderMap.value.get(folderId);
  if (!folder) {
    return [];
  }

  const ids = [...folder.linkedProjectIds];
  const childMap = includeTrashed ? folderChildrenMap.value : activeFolderChildrenMap.value;
  for (const child of childMap.get(folder.id) ?? []) {
    ids.push(...projectIdsForFolder(child.id, includeTrashed));
  }

  return ids;
}

function folderPathLabel(folderId: string) {
  const names: string[] = [];
  let currentId: string | null = folderId;

  while (currentId) {
    const currentFolder = folderMap.value.get(currentId);
    if (!currentFolder) {
      break;
    }

    names.unshift(folderDisplayName(currentFolder));
    currentId = currentFolder.parentId;
  }

  return names.length ? formatSearchPathLabel(names.join(" \u00bb ")) : "";
}

function folderDisplayName(folder: FolderNode) {
  return isUncategorizedFolderId(folder.id) ? t(UNCATEGORIZED_FOLDER_NAME) : folder.name;
}

function makeRuntimeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function updateAddProjectSelectedPreset(presetId: string) {
  addProjectSelectedPresetId.value = presetId;
}

function createProjectPresetDraft(): ProjectPreset {
  const now = new Date().toISOString();

  return normalizeProjectPreset({
    id: makeRuntimeId("preset"),
    name: t("未命名预案"),
    enabledFields: [...BASIC_PROJECT_PRESET.enabledFields],
    defaults: {},
    customFields: [],
    createdAt: now,
    updatedAt: now,
  });
}

function openProjectPresetDialog(preset: ProjectPreset) {
  projectPresetDialogValue.value = cloneProjectPreset(preset);
  isProjectPresetDialogOpen.value = true;
}

function openCreateProjectPresetDialog() {
  openProjectPresetDialog(createProjectPresetDraft());
}

function openEditProjectPresetDialog(preset: ProjectPreset) {
  if (preset.builtin) {
    return;
  }

  openProjectPresetDialog(preset);
}

function openCopyProjectPresetDialog(preset: ProjectPreset) {
  const now = new Date().toISOString();
  openProjectPresetDialog(normalizeProjectPreset({
    ...cloneProjectPreset(preset),
    id: makeRuntimeId("preset"),
    name: t("{name} 副本", { name: t(preset.name) }),
    builtin: undefined,
    isDefault: undefined,
    createdAt: now,
    updatedAt: now,
  }));
}

function closeProjectPresetDialog() {
  isProjectPresetDialogOpen.value = false;
  projectPresetDialogValue.value = null;
}

function submitProjectPresetDialog(preset: ProjectPreset) {
  saveProjectPreset(preset);
  closeProjectPresetDialog();
}

function saveProjectPreset(preset: ProjectPreset) {
  const normalized = normalizeProjectPreset({
    ...preset,
    id: preset.id.trim() || makeRuntimeId("preset"),
    builtin: undefined,
  });
  const existingIndex = workspace.value.presets.findIndex((item) => item.id === normalized.id);
  const nextPresets = [...workspace.value.presets];

  if (normalized.isDefault) {
    for (const item of nextPresets) {
      item.isDefault = item.id === normalized.id || undefined;
    }
  }

  if (existingIndex >= 0) {
    nextPresets[existingIndex] = normalized;
  } else {
    nextPresets.push(normalized);
  }

  if (normalized.isDefault) {
    workspace.value.presets = nextPresets.map((item) => ({
      ...item,
      isDefault: item.id === normalized.id || undefined,
    }));
  } else {
    workspace.value.presets = nextPresets;
  }
}

function deleteProjectPreset(presetId: string) {
  workspace.value.presets = workspace.value.presets.filter((preset) => preset.id !== presetId);
  if (addProjectSelectedPresetId.value === presetId) {
    addProjectSelectedPresetId.value = defaultProjectPresetId.value;
  }
}

function setDefaultProjectPreset(presetId: string) {
  if (presetId === BASIC_PROJECT_PRESET_ID) {
    workspace.value.presets = workspace.value.presets.map((preset) => ({
      ...preset,
      isDefault: undefined,
    }));
    return;
  }

  if (!workspace.value.presets.some((preset) => preset.id === presetId)) {
    return;
  }

  workspace.value.presets = workspace.value.presets.map((preset) => ({
    ...preset,
    isDefault: preset.id === presetId || undefined,
  }));
}

function isFolderTrashed(folderId: string) {
  return folderMap.value.get(folderId)?.status === "trash";
}

function isCollectionTrashed(sessionId: string) {
  return sessionMap.value.get(sessionId)?.status === "trash";
}

function isProjectTrashed(recordId: string) {
  return recordMap.value.get(recordId)?.status === "trash";
}

function ensureTrashTimestamps() {
  const fallbackTimestamp = new Date().toISOString();

  for (const folder of workspace.value.folders) {
    if (folder.status === "trash" && Number.isNaN(Date.parse(folder.trashedAt ?? ""))) {
      folder.trashedAt = fallbackTimestamp;
    }
  }

  for (const session of workspace.value.sessions) {
    if (session.status === "trash" && Number.isNaN(Date.parse(session.trashedAt ?? ""))) {
      session.trashedAt = fallbackTimestamp;
    }
  }

  for (const record of workspace.value.records) {
    if (record.status === "trash" && Number.isNaN(Date.parse(record.trashedAt ?? ""))) {
      record.trashedAt = fallbackTimestamp;
    }
  }
}

function isTrashExpired(trashedAt?: string) {
  const expiresAt = parseTrashTimestamp(trashedAt) + trashAutoDeleteDays.value * TRASH_DAY_MS;
  return expiresAt <= Date.now();
}

function purgeExpiredTrashItems() {
  ensureTrashTimestamps();

  const expiredFolderIds = workspace.value.folders
    .filter((folder) => folder.status === "trash" && isTrashExpired(folder.trashedAt))
    .map((folder) => folder.id);

  for (const folderId of expiredFolderIds) {
    permanentlyDeleteFolder(folderId);
  }

  const expiredSessionIds = workspace.value.sessions
    .filter((session) => session.status === "trash" && isTrashExpired(session.trashedAt))
    .map((session) => session.id);

  for (const sessionId of expiredSessionIds) {
    permanentlyDeleteCollection(sessionId);
  }

  const expiredRecordIds = workspace.value.records
    .filter((record) => record.status === "trash" && isTrashExpired(record.trashedAt))
    .map((record) => record.id);

  for (const recordId of expiredRecordIds) {
    permanentlyDeleteProject(recordId);
  }
}

function trashHasItems() {
  return (
    workspace.value.folders.some((folder) => folder.status === "trash") ||
    workspace.value.sessions.some((session) => session.status === "trash") ||
    workspace.value.records.some((record) => record.status === "trash")
  );
}

function emptyTrash() {
  const folderIds = workspace.value.folders
    .filter((folder) => folder.status === "trash")
    .map((folder) => folder.id);
  for (const folderId of folderIds) {
    permanentlyDeleteFolder(folderId);
  }

  const sessionIds = workspace.value.sessions
    .filter((session) => session.status === "trash")
    .map((session) => session.id);
  for (const sessionId of sessionIds) {
    permanentlyDeleteCollection(sessionId);
  }

  const recordIds = workspace.value.records
    .filter((record) => record.status === "trash")
    .map((record) => record.id);
  for (const recordId of recordIds) {
    permanentlyDeleteProject(recordId);
  }
}

function emptyTrashWithConfirmation() {
  closeContextMenu();
  if (!trashHasItems()) {
    return;
  }

  emptyTrashDialog.value = true;
}

function submitEmptyTrashDialog() {
  if (!emptyTrashDialog.value) {
    return;
  }

  emptyTrashDialog.value = false;
  emptyTrash();
}

function restoreAllTrash() {
  if (!trashHasItems()) {
    return;
  }

  const wasTrashView = activeView.value === "trash";
  const trashedFolderIds = new Set(
    workspace.value.folders
      .filter((folder) => folder.status === "trash")
      .map((folder) => folder.id),
  );
  const topLevelTrashedFolderIds = workspace.value.folders
    .filter(
      (folder) =>
        folder.status === "trash" &&
        (!folder.parentId || !trashedFolderIds.has(folder.parentId)),
    )
    .map((folder) => folder.id);

  for (const folderId of topLevelTrashedFolderIds) {
    restoreFolder(folderId, false);
  }

  const sessionIds = workspace.value.sessions
    .filter((session) => session.status === "trash")
    .map((session) => session.id);
  for (const sessionId of sessionIds) {
    restoreCollection(sessionId, false);
  }

  const recordIds = workspace.value.records
    .filter((record) => record.status === "trash")
    .map((record) => record.id);
  for (const recordId of recordIds) {
    restoreProject(recordId, false);
  }

  if (wasTrashView) {
    activeToolbarScope.value = "nav";
    sidebarMode.value = "trash";
    selectedFolderId.value = null;
    selectedCollectionId.value = null;
    selectedRecordId.value = null;
    isSecondCollapsed.value = false;
  }
}

function requestRestoreAllTrash() {
  if (!trashHasItems()) {
    return;
  }

  restoreTrashDialog.value = { mode: "all" };
}

function restoreAllTrashFromContextMenu() {
  closeContextMenu();
  requestRestoreAllTrash();
}

function collectFolderSubtreeIds(folderId: string) {
  const ids = [folderId];
  for (const child of folderChildrenMap.value.get(folderId) ?? []) {
    ids.push(...collectFolderSubtreeIds(child.id));
  }
  return ids;
}

function nextFolderOrder(parentId: string | null, excludeFolderId?: string) {
  return (
    workspace.value.folders
      .filter((folder) => (folder.parentId ?? null) === parentId && folder.id !== excludeFolderId)
      .reduce((maxOrder, folder) => Math.max(maxOrder, folder.order ?? 0), 0) + 10
  );
}

function nextSessionOrder(projectId: string, excludeSessionId?: string) {
  return (
    workspace.value.sessions
      .filter((session) => session.projectId === projectId && session.id !== excludeSessionId)
      .reduce((maxOrder, session) => Math.max(maxOrder, session.order ?? 0), 0) + 10
  );
}

function nextRecordOrder(sessionId: string, excludeRecordId?: string) {
  return (
    workspace.value.records
      .filter((record) => record.sessionId === sessionId && record.id !== excludeRecordId)
      .reduce((maxOrder, record) => Math.max(maxOrder, record.order ?? 0), 0) + 10
  );
}

function deriveSessionStatusFromRecordStatus(status: GenerationRecord["status"]): SessionFolder["status"] {
  if (status === "trash") {
    return "trash";
  }

  if (status === "needs_review" || status === "expiring") {
    return "needs_review";
  }

  if (status === "draft") {
    return "draft";
  }

  return "active";
}

function deriveSessionStatusFromRecords(records: GenerationRecord[]): SessionFolder["status"] {
  const visibleStatuses = records.map((record) => record.status).filter((status) => status !== "trash");

  if (!visibleStatuses.length) {
    return "trash";
  }

  if (visibleStatuses.some((status) => status === "needs_review" || status === "expiring")) {
    return "needs_review";
  }

  if (visibleStatuses.some((status) => status === "draft")) {
    return "draft";
  }

  return "active";
}

function setRecordTrashed(record: GenerationRecord, trashedAt = new Date().toISOString()) {
  if (record.status === "trash") {
    if (!record.trashedAt) {
      record.trashedAt = trashedAt;
    }
    return;
  }

  record.previousStatus = record.status;
  record.status = "trash";
  record.trashedAt = trashedAt;
}

function restoreRecordStatus(record: GenerationRecord) {
  if (record.status !== "trash") {
    return;
  }

  record.status = record.previousStatus ?? "draft";
  delete record.previousStatus;
  delete record.trashedAt;
}

function setSessionTrashed(session: SessionFolder, trashedAt = new Date().toISOString()) {
  if (session.status === "trash") {
    if (!session.trashedAt) {
      session.trashedAt = trashedAt;
    }
    return;
  }

  session.previousStatus = session.status;
  session.status = "trash";
  session.trashedAt = trashedAt;
}

function restoreSessionStatus(session: SessionFolder) {
  if (session.status !== "trash") {
    return;
  }

  session.status = session.previousStatus ?? "draft";
  delete session.previousStatus;
  delete session.trashedAt;
}

function sessionRecords(sessionId: string) {
  return workspace.value.records.filter((record) => record.sessionId === sessionId);
}

function removeSession(sessionId: string) {
  workspace.value.sessions = workspace.value.sessions.filter((session) => session.id !== sessionId);
  setExpandedCollectionIds(expandedCollectionIds.value.filter((id) => id !== sessionId));
  if (selectedCollectionId.value === sessionId) {
    selectedCollectionId.value = null;
  }
}

function syncSessionAfterRecordChanges(sessionId: string) {
  const session = sessionMap.value.get(sessionId);
  if (!session) {
    return;
  }

  const relatedRecords = sessionRecords(sessionId);
  if (!relatedRecords.length) {
    if (!session.title.trim()) {
      removeSession(sessionId);
    }
    return;
  }

  const nextStatus = deriveSessionStatusFromRecords(relatedRecords);
  if (nextStatus === "trash") {
    setSessionTrashed(session);
    return;
  }

  session.status = nextStatus;
  delete session.previousStatus;
  delete session.trashedAt;
}

function createStandaloneSession(projectId: string, record: GenerationRecord) {
  const session: SessionFolder = {
    id: makeRuntimeId("session"),
    projectId,
    title: "",
    createdAt: record.createdAt,
    order: nextSessionOrder(projectId),
    model: record.model.trim() || t("未指定模型"),
    platform: "",
    note: "",
    status: deriveSessionStatusFromRecordStatus(record.status),
  };
  workspace.value.sessions.unshift(session);
  return session;
}

function pruneProjectBuckets() {
  const referencedProjectIds = new Set<string>();
  for (const folder of workspace.value.folders) {
    for (const projectId of folder.linkedProjectIds) {
      referencedProjectIds.add(projectId);
    }
  }
  for (const session of workspace.value.sessions) {
    referencedProjectIds.add(session.projectId);
  }

  workspace.value.projects = workspace.value.projects.filter((project) =>
    referencedProjectIds.has(project.id),
  );
}

function renameFolder(folderId: string, name: string, icon?: string, iconColor?: EntityIconColor) {
  const folder = folderMap.value.get(folderId);
  if (!folder) {
    return;
  }
  folder.name = name;
  if (icon?.trim()) {
    folder.icon = icon.trim();
  }
  folder.iconColor = normalizeEntityIconColor(iconColor);
}

function renameCollection(sessionId: string, title: string, icon?: string, iconColor?: EntityIconColor) {
  const session = sessionMap.value.get(sessionId);
  if (!session) {
    return;
  }
  session.title = title;
  if (icon?.trim()) {
    session.icon = icon.trim();
  }
  session.iconColor = normalizeEntityIconColor(iconColor);
}

function renameProject(recordId: string, title: string) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return;
  }
  record.title = title;
}

function trashFolder(folderId: string) {
  const trashedAt = new Date().toISOString();
  const folderIds = new Set(collectFolderSubtreeIds(folderId));
  const projectIds = new Set<string>();
  const sessionIds = new Set<string>();

  for (const folder of workspace.value.folders) {
    if (!folderIds.has(folder.id)) {
      continue;
    }
    folder.status = "trash";
    folder.trashedAt = trashedAt;
    for (const projectId of folder.linkedProjectIds) {
      projectIds.add(projectId);
    }
  }

  for (const session of workspace.value.sessions) {
    if (!projectIds.has(session.projectId)) {
      continue;
    }
    sessionIds.add(session.id);
    setSessionTrashed(session, trashedAt);
  }

  for (const record of workspace.value.records) {
    const session = sessionMap.value.get(record.sessionId);
    if (!session || !projectIds.has(session.projectId)) {
      continue;
    }
    setRecordTrashed(record, trashedAt);
  }

  if (selectedFolderId.value && folderIds.has(selectedFolderId.value)) {
    selectedFolderId.value = null;
  }
  if (selectedCollectionId.value && sessionIds.has(selectedCollectionId.value)) {
    selectedCollectionId.value = null;
  }
  if (selectedRecord.value && sessionIds.has(selectedRecord.value.sessionId)) {
    selectedRecordId.value = null;
  }
  if (sidebarMode.value === "folder" && !selectedFolderId.value) {
    sidebarMode.value = "all";
  }
}

function restoreFolder(folderId: string, shouldFocus = true) {
  const folderIds = collectFolderSubtreeIds(folderId);
  const restoredFolderIds = new Set(folderIds);
  const projectIds = new Set<string>();

  for (const currentId of folderIds) {
    const folder = folderMap.value.get(currentId);
    if (!folder) {
      continue;
    }

    if (folder.parentId && !restoredFolderIds.has(folder.parentId) && isFolderTrashed(folder.parentId)) {
      folder.parentId = null;
    }

    folder.status = "active";
    delete folder.trashedAt;
    for (const projectId of folder.linkedProjectIds) {
      projectIds.add(projectId);
    }
  }

  for (const session of workspace.value.sessions) {
    if (!projectIds.has(session.projectId)) {
      continue;
    }
    restoreSessionStatus(session);
  }

  for (const record of workspace.value.records) {
    const session = sessionMap.value.get(record.sessionId);
    if (!session || !projectIds.has(session.projectId)) {
      continue;
    }
    restoreRecordStatus(record);
  }

  if (shouldFocus) {
    focusFolder(folderId);
  }
}

function permanentlyDeleteFolder(folderId: string) {
  const folderIds = new Set(collectFolderSubtreeIds(folderId));
  const projectIds = new Set<string>();
  const sessionIds = new Set<string>();

  for (const folder of workspace.value.folders) {
    if (!folderIds.has(folder.id)) {
      continue;
    }
    for (const projectId of folder.linkedProjectIds) {
      projectIds.add(projectId);
    }
  }

  for (const session of workspace.value.sessions) {
    if (projectIds.has(session.projectId)) {
      sessionIds.add(session.id);
    }
  }

  workspace.value.records = workspace.value.records.filter((record) => !sessionIds.has(record.sessionId));
  workspace.value.sessions = workspace.value.sessions.filter((session) => !sessionIds.has(session.id));
  workspace.value.folders = workspace.value.folders.filter((folder) => !folderIds.has(folder.id));
  workspace.value.projects = workspace.value.projects.filter((project) => !projectIds.has(project.id));
  setExpandedCollectionIds(expandedCollectionIds.value.filter((id) => !sessionIds.has(id)));

  if (selectedFolderId.value && folderIds.has(selectedFolderId.value)) {
    selectedFolderId.value = null;
  }
  if (selectedCollectionId.value && sessionIds.has(selectedCollectionId.value)) {
    selectedCollectionId.value = null;
  }
  if (selectedRecordId.value && !recordMap.value.has(selectedRecordId.value)) {
    selectedRecordId.value = null;
  }
  pruneProjectBuckets();
}

function deleteCollectionOnly(sessionId: string) {
  const session = sessionMap.value.get(sessionId);
  if (!session) {
    return;
  }

  const records = [...sessionRecords(sessionId)].sort(compareRecordsByStoredOrder);
  if (!records.length) {
    removeSession(sessionId);
    return;
  }

  if (records.length === 1) {
    session.title = "";
    if (selectedCollectionId.value === sessionId) {
      selectedCollectionId.value = null;
    }
    return;
  }

  for (const record of records) {
    const newSession = createStandaloneSession(session.projectId, record);
    record.sessionId = newSession.id;
    record.order = nextRecordOrder(newSession.id, record.id);
  }

  removeSession(sessionId);
}

function trashCollection(sessionId: string) {
  const session = sessionMap.value.get(sessionId);
  if (!session) {
    return;
  }

  const trashedAt = new Date().toISOString();
  setSessionTrashed(session, trashedAt);
  for (const record of sessionRecords(sessionId)) {
    setRecordTrashed(record, trashedAt);
  }

  if (selectedCollectionId.value === sessionId) {
    selectedCollectionId.value = null;
  }
  if (selectedRecord.value?.sessionId === sessionId) {
    selectedRecordId.value = null;
  }
}

function restoreCollection(sessionId: string, shouldFocus = true) {
  const session = sessionMap.value.get(sessionId);
  if (!session) {
    return;
  }

  restoreSessionStatus(session);
  for (const record of sessionRecords(sessionId)) {
    restoreRecordStatus(record);
  }
  syncSessionAfterRecordChanges(sessionId);
  if (shouldFocus) {
    focusCollection(sessionId);
  }
}

function permanentlyDeleteCollection(sessionId: string) {
  if (selectedRecord.value?.sessionId === sessionId) {
    selectedRecordId.value = null;
  }
  workspace.value.records = workspace.value.records.filter((record) => record.sessionId !== sessionId);
  removeSession(sessionId);
  pruneProjectBuckets();
}

function trashProject(recordId: string) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return;
  }

  setRecordTrashed(record, new Date().toISOString());
  syncSessionAfterRecordChanges(record.sessionId);

  if (selectedRecordId.value === recordId) {
    selectedRecordId.value = null;
  }
}

function restoreProject(recordId: string, shouldFocus = true) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return;
  }

  restoreRecordStatus(record);
  syncSessionAfterRecordChanges(record.sessionId);
  if (shouldFocus) {
    focusProject(recordId);
  }
}

function permanentlyDeleteProject(recordId: string) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return;
  }

  const sessionId = record.sessionId;
  workspace.value.records = workspace.value.records.filter((item) => item.id !== recordId);
  syncSessionAfterRecordChanges(sessionId);
  if (selectedRecordId.value === recordId) {
    selectedRecordId.value = null;
  }
  pruneProjectBuckets();
}

function moveFolder(folderId: string, parentId: string | null, options: { focus?: boolean } = {}) {
  const folder = folderMap.value.get(folderId);
  if (!folder) {
    return;
  }

  if (parentId && collectFolderSubtreeIds(folderId).includes(parentId)) {
    return;
  }

  if ((folder.parentId ?? null) === parentId) {
    if (options.focus !== false) {
      focusFolder(folderId);
    }
    return;
  }

  folder.parentId = parentId;
  folder.order = nextFolderOrder(parentId, folderId);
  if (options.focus !== false) {
    focusFolder(folderId);
  }
}

function moveCollection(sessionId: string, destinationFolderId: string, options: { focus?: boolean } = {}) {
  if (isUncategorizedFolderId(destinationFolderId)) {
    return;
  }

  const session = sessionMap.value.get(sessionId);
  if (!session) {
    return;
  }

  const targetProjectId = ensureProjectBucket(destinationFolderId);
  if (!targetProjectId) {
    return;
  }

  if (session.projectId !== targetProjectId) {
    session.order = nextSessionOrder(targetProjectId, sessionId);
  }
  session.projectId = targetProjectId;
  if (options.focus !== false) {
    focusCollection(sessionId);
  }
}

function moveProject(recordId: string, destination: string, options: { focus?: boolean } = {}) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return;
  }

  const sourceSessionId = record.sessionId;

  if (destination.startsWith("collection:")) {
    const targetSessionId = destination.replace("collection:", "");
    if (!targetSessionId || targetSessionId === sourceSessionId) {
      return;
    }

    record.sessionId = targetSessionId;
    record.order = nextRecordOrder(targetSessionId, recordId);
    syncSessionAfterRecordChanges(sourceSessionId);
    syncSessionAfterRecordChanges(targetSessionId);
    if (options.focus !== false) {
      focusProject(recordId);
    }
    return;
  }

  const folderId = destination.replace("folder:", "");
  if (!folderId) {
    return;
  }

  const targetProjectId = ensureProjectBucket(folderId);
  if (!targetProjectId) {
    return;
  }

  const newSession = createStandaloneSession(targetProjectId, record);
  record.sessionId = newSession.id;
  record.order = nextRecordOrder(newSession.id, recordId);
  syncSessionAfterRecordChanges(sourceSessionId);
  syncSessionAfterRecordChanges(newSession.id);
  if (options.focus !== false) {
    focusProject(recordId);
  }
}

function startEntityDrag(
  target: ContextEntityTarget,
  sourceView: LibraryView | null = activeView.value,
  paneId: WorkspacePaneId | null = null,
) {
  if (sourceView === "trash" || !clipboardSourceExists(target)) {
    return;
  }

  const targets = batchActionTargetsForTarget(target, paneId).filter(clipboardSourceExists);
  const primaryTarget = targets[0] ?? target;
  draggedEntity.value = { ...primaryTarget, targets: targets.length ? targets : [{ ...target }] };
  folderDropState.value = null;
  treeDropState.value = null;
}

function clearDragState() {
  draggedEntity.value = null;
  activeDropPaneId.value = null;
  folderDropState.value = null;
  treeDropState.value = null;
}

function previewFolderDrop(folderId: string, position: FolderDropPosition) {
  if (!draggedEntity.value || isFolderTrashed(folderId)) {
    folderDropState.value = null;
    return;
  }

  const targets = collapseBatchSelectionTargets(draggedEntity.value.targets ?? [draggedEntity.value]);
  if (targets.length > 1) {
    const canDrop =
      position === "inside"
        ? canMoveTargetsToFolderEnd(targets, folderId)
        : targets.every((target) =>
            target.kind === "folder" &&
            clipboardSourceExists(target) &&
            target.id !== folderId &&
            !collectFolderSubtreeIds(target.id).includes(folderId),
          );
    if (!canDrop) {
      folderDropState.value = null;
      return;
    }

    folderDropState.value = { folderId, position };
    treeDropState.value = null;
    return;
  }

  if (draggedEntity.value.kind === "folder") {
    if (draggedEntity.value.id === folderId) {
      folderDropState.value = null;
      return;
    }

    if (position === "inside" && collectFolderSubtreeIds(draggedEntity.value.id).includes(folderId)) {
      folderDropState.value = null;
      return;
    }

    if (position !== "inside" && collectFolderSubtreeIds(draggedEntity.value.id).includes(folderId)) {
      folderDropState.value = null;
      return;
    }

    folderDropState.value = { folderId, position };
    treeDropState.value = null;
    return;
  }

  if (position !== "inside" || !leafFolderIds.value.has(folderId)) {
    folderDropState.value = null;
    return;
  }

  folderDropState.value = { folderId, position };
  treeDropState.value = null;
}

function reorderFolderRelative(
  folderId: string,
  targetFolderId: string,
  position: "before" | "after",
  options: { focus?: boolean } = {},
) {
  const folder = folderMap.value.get(folderId);
  const targetFolder = folderMap.value.get(targetFolderId);
  if (!folder || !targetFolder || folderId === targetFolderId) {
    return false;
  }

  if (collectFolderSubtreeIds(folderId).includes(targetFolderId)) {
    return false;
  }

  const previousParentId = folder.parentId ?? null;
  const targetParentId = targetFolder.parentId ?? null;
  folder.parentId = targetParentId;

  const siblings = activeFolderSiblings(targetParentId, folderId);
  const targetIndex = siblings.findIndex((item) => item.id === targetFolderId);
  if (targetIndex < 0) {
    return false;
  }

  siblings.splice(position === "before" ? targetIndex : targetIndex + 1, 0, folder);
  applySequentialOrder(siblings, (item, order) => {
    item.order = order;
  });

  if (previousParentId !== targetParentId) {
    normalizeActiveFolderOrders(previousParentId);
  }

  ensureFolderManualSort();
  if (options.focus !== false) {
    focusFolder(folderId);
  }
  return true;
}

function moveFolderToParentEnd(folderId: string, parentId: string | null, options: { focus?: boolean } = {}) {
  const folder = folderMap.value.get(folderId);
  if (!folder) {
    return false;
  }

  const previousParentId = folder.parentId ?? null;
  moveFolder(folderId, parentId, { focus: options.focus });
  normalizeActiveFolderOrders(parentId);
  if (previousParentId !== parentId) {
    normalizeActiveFolderOrders(previousParentId);
  }
  ensureFolderManualSort();
  return true;
}

function applyFolderDrop(
  payload: { sourceFolderId: string; targetFolderId: string | null; placement: FolderDropPosition | "root" },
  options: { focus?: boolean } = {},
) {
  if (payload.placement === "root") {
    return moveFolderToParentEnd(payload.sourceFolderId, null, options);
  }

  if (!payload.targetFolderId) {
    return false;
  }

  if (payload.placement === "inside") {
    return moveFolderToParentEnd(payload.sourceFolderId, payload.targetFolderId, options);
  }

  return reorderFolderRelative(payload.sourceFolderId, payload.targetFolderId, payload.placement, options);
}

function moveCollectionToFolderEnd(sessionId: string, destinationFolderId: string, options: { focus?: boolean } = {}) {
  if (isUncategorizedFolderId(destinationFolderId)) {
    return false;
  }

  const session = sessionMap.value.get(sessionId);
  if (!session) {
    return false;
  }

  const previousProjectId = session.projectId;
  const targetProjectId = ensureProjectBucket(destinationFolderId);
  if (!targetProjectId) {
    return false;
  }

  session.projectId = targetProjectId;
  session.order = nextSessionOrder(targetProjectId, session.id);
  normalizeActiveSessionOrders(targetProjectId);
  if (previousProjectId !== targetProjectId) {
    normalizeActiveSessionOrders(previousProjectId);
  }
  ensureItemManualSort();
  if (options.focus !== false) {
    focusCollection(sessionId);
  }
  return true;
}

function moveProjectToFolderEnd(recordId: string, destinationFolderId: string, options: { focus?: boolean } = {}) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return false;
  }

  const previousSession = sessionMap.value.get(record.sessionId);
  const previousProjectId = previousSession?.projectId ?? null;
  moveProject(recordId, `folder:${destinationFolderId}`, { focus: options.focus });

  const movedRecord = recordMap.value.get(recordId);
  if (!movedRecord) {
    return false;
  }

  const targetSession = sessionMap.value.get(movedRecord.sessionId);
  if (!targetSession) {
    return false;
  }

  normalizeActiveSessionOrders(targetSession.projectId);
  if (previousProjectId && previousProjectId !== targetSession.projectId) {
    normalizeActiveSessionOrders(previousProjectId);
  }

  ensureItemManualSort();
  if (options.focus !== false) {
    focusProject(recordId);
  }
  return true;
}

function orderedTargetsForAppend(targets: ContextEntityTarget[]) {
  const uniqueTargets = collapseBatchSelectionTargets(targets);
  return [
    ...uniqueTargets.filter((target) => target.kind !== "folder"),
    ...uniqueTargets.filter((target) => target.kind === "folder"),
  ];
}

function canMoveTargetsToFolderEnd(targets: ContextEntityTarget[], destinationFolderId: string) {
  if (!targets.length || isFolderTrashed(destinationFolderId)) {
    return false;
  }

  const hasFolder = targets.some((target) => target.kind === "folder");
  const hasCollection = targets.some((target) => target.kind === "collection");
  const hasProject = targets.some((target) => target.kind === "project");
  if (isUncategorizedFolderId(destinationFolderId) && (hasFolder || hasCollection)) {
    return false;
  }

  if ((hasCollection || hasProject) && !leafFolderIds.value.has(destinationFolderId)) {
    return false;
  }

  return targets.every((target) => {
    if (!clipboardSourceExists(target)) {
      return false;
    }

    return target.kind !== "folder" || !collectFolderSubtreeIds(target.id).includes(destinationFolderId);
  });
}

function moveTargetsToFolderEnd(targets: ContextEntityTarget[], destinationFolderId: string, options: { focus?: boolean } = {}) {
  const uniqueTargets = collapseBatchSelectionTargets(targets);
  if (!canMoveTargetsToFolderEnd(uniqueTargets, destinationFolderId)) {
    return false;
  }

  let didMove = false;
  for (const target of orderedTargetsForAppend(uniqueTargets)) {
    if (target.kind === "folder") {
      didMove = moveFolderToParentEnd(target.id, destinationFolderId, { focus: false }) || didMove;
    } else if (target.kind === "collection") {
      didMove = moveCollectionToFolderEnd(target.id, destinationFolderId, { focus: false }) || didMove;
    } else {
      didMove = moveProjectToFolderEnd(target.id, destinationFolderId, { focus: false }) || didMove;
    }
  }

  if (didMove && options.focus !== false) {
    focusContextTargetForPane(null, uniqueTargets[0]);
  }
  return didMove;
}

function moveFolderTargetsToRootEnd(targets: ContextEntityTarget[], options: { focus?: boolean } = {}) {
  const uniqueTargets = collapseBatchSelectionTargets(targets);
  if (!uniqueTargets.length || !uniqueTargets.every((target) => target.kind === "folder" && clipboardSourceExists(target))) {
    return false;
  }

  let didMove = false;
  for (const target of uniqueTargets) {
    didMove = moveFolderToParentEnd(target.id, null, { focus: false }) || didMove;
  }

  if (didMove && options.focus !== false) {
    focusFolder(uniqueTargets[0].id);
  }
  return didMove;
}

function reorderFolderTargetsRelative(
  targets: ContextEntityTarget[],
  targetFolderId: string,
  position: "before" | "after",
  options: { focus?: boolean } = {},
) {
  const uniqueTargets = collapseBatchSelectionTargets(targets);
  if (
    !uniqueTargets.length ||
    !uniqueTargets.every((target) =>
      target.kind === "folder" &&
      clipboardSourceExists(target) &&
      target.id !== targetFolderId &&
      !collectFolderSubtreeIds(target.id).includes(targetFolderId),
    )
  ) {
    return false;
  }

  const orderedTargets = position === "before" ? uniqueTargets : [...uniqueTargets].reverse();
  let didMove = false;
  for (const target of orderedTargets) {
    didMove = reorderFolderRelative(target.id, targetFolderId, position, { focus: false }) || didMove;
  }

  if (didMove && options.focus !== false) {
    focusFolder(uniqueTargets[0].id);
  }
  return didMove;
}

function reorderSessionRelative(sessionId: string, targetSessionId: string, position: "before" | "after") {
  const session = sessionMap.value.get(sessionId);
  const targetSession = sessionMap.value.get(targetSessionId);
  if (!session || !targetSession || sessionId === targetSessionId) {
    return false;
  }

  const previousProjectId = session.projectId;
  const targetProjectId = targetSession.projectId;
  session.projectId = targetProjectId;

  const siblings = activeSessionsForProject(targetProjectId, sessionId);
  const targetIndex = siblings.findIndex((item) => item.id === targetSessionId);
  if (targetIndex < 0) {
    return false;
  }

  siblings.splice(position === "before" ? targetIndex : targetIndex + 1, 0, session);
  applySequentialOrder(siblings, (item, order) => {
    item.order = order;
  });

  if (previousProjectId !== targetProjectId) {
    normalizeActiveSessionOrders(previousProjectId);
  }

  ensureItemManualSort();
  return true;
}

function ensureTopLevelSessionForRecord(recordId: string, targetProjectId: string) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return "";
  }

  const currentSession = sessionMap.value.get(record.sessionId);
  if (!currentSession) {
    return "";
  }

  if (!isCollectionSession(currentSession.id)) {
    const previousProjectId = currentSession.projectId;
    currentSession.projectId = targetProjectId;
    if (previousProjectId !== targetProjectId) {
      currentSession.order = nextSessionOrder(targetProjectId, currentSession.id);
      normalizeActiveSessionOrders(previousProjectId);
      normalizeActiveSessionOrders(targetProjectId);
    }
    return currentSession.id;
  }

  const sourceSessionId = record.sessionId;
  const newSession = createStandaloneSession(targetProjectId, record);
  record.sessionId = newSession.id;
  record.order = nextRecordOrder(newSession.id, record.id);
  syncSessionAfterRecordChanges(sourceSessionId);
  syncSessionAfterRecordChanges(newSession.id);
  return newSession.id;
}

function reorderProjectWithinCollection(
  recordId: string,
  targetRecordId: string,
  position: "before" | "after",
  options: { focus?: boolean } = {},
) {
  const record = recordMap.value.get(recordId);
  const targetRecord = recordMap.value.get(targetRecordId);
  if (!record || !targetRecord || recordId === targetRecordId) {
    return false;
  }

  const previousSessionId = record.sessionId;
  const targetSessionId = targetRecord.sessionId;
  moveProject(recordId, `collection:${targetSessionId}`, { focus: false });

  const movedRecord = recordMap.value.get(recordId);
  if (!movedRecord) {
    return false;
  }

  const siblings = activeRecordsForSession(targetSessionId, recordId);
  const targetIndex = siblings.findIndex((item) => item.id === targetRecordId);
  if (targetIndex < 0) {
    return false;
  }

  siblings.splice(position === "before" ? targetIndex : targetIndex + 1, 0, movedRecord);
  applySequentialOrder(siblings, (item, order) => {
    item.order = order;
  });

  if (previousSessionId !== targetSessionId) {
    normalizeActiveRecordOrders(previousSessionId);
  }

  ensureItemManualSort();
  if (options.focus !== false) {
    focusProject(recordId);
  }
  return true;
}

function reorderProjectAsTopLevel(
  recordId: string,
  targetSessionId: string,
  position: "before" | "after",
  options: { focus?: boolean } = {},
) {
  const targetSession = sessionMap.value.get(targetSessionId);
  if (!targetSession) {
    return false;
  }

  const topLevelSessionId = ensureTopLevelSessionForRecord(recordId, targetSession.projectId);
  if (!topLevelSessionId) {
    return false;
  }

  const didReorder = reorderSessionRelative(topLevelSessionId, targetSessionId, position);
  if (didReorder && options.focus !== false) {
    focusProject(recordId);
  }
  return didReorder;
}

function previewTreeDrop(kind: "collection" | "project", id: string, position: TreeDropPosition) {
  if (!draggedEntity.value) {
    treeDropState.value = null;
    return;
  }

  const targets = collapseBatchSelectionTargets(draggedEntity.value.targets ?? [draggedEntity.value]);
  if (targets.length > 1) {
    const canDrop =
      position === "inside"
        ? kind === "collection" &&
          !isCollectionTrashed(id) &&
          targets.every((target) => target.kind === "project" && target.id !== id && clipboardSourceExists(target))
        : kind === "project" && collectionContextForProject(id)?.isCollection
          ? targets.every((target) => target.kind === "project" && target.id !== id && clipboardSourceExists(target))
          : !!topLevelSessionTargetForTreeDrop(kind, id) &&
            targets.every((target) => (target.kind === "collection" || target.kind === "project") && clipboardSourceExists(target));
    if (!canDrop) {
      treeDropState.value = null;
      return;
    }

    treeDropState.value = { kind, id, position };
    folderDropState.value = null;
    return;
  }

  if (kind === "collection") {
    if (isCollectionTrashed(id)) {
      treeDropState.value = null;
      return;
    }

    if (draggedEntity.value.kind === "collection") {
      if (position === "inside" || draggedEntity.value.id === id) {
        treeDropState.value = null;
        return;
      }

      treeDropState.value = { kind, id, position };
      folderDropState.value = null;
      return;
    }

    if (draggedEntity.value.kind === "project") {
      if (draggedEntity.value.id === id) {
        treeDropState.value = null;
        return;
      }

      treeDropState.value = { kind, id, position };
      folderDropState.value = null;
      return;
    }

    treeDropState.value = null;
    return;
  }

  if (isProjectTrashed(id)) {
    treeDropState.value = null;
    return;
  }

  if (draggedEntity.value.kind === "collection") {
    const targetContext = collectionContextForProject(id);
    if (
      !targetContext ||
      targetContext.isCollection ||
      isUncategorizedFolderId(targetContext.folderId) ||
      position === "inside"
    ) {
      treeDropState.value = null;
      return;
    }

    treeDropState.value = { kind, id, position };
    folderDropState.value = null;
    return;
  }

  if (draggedEntity.value.kind === "project") {
    if (draggedEntity.value.id === id || position === "inside") {
      treeDropState.value = null;
      return;
    }

    treeDropState.value = { kind, id, position };
    folderDropState.value = null;
    return;
  }

  treeDropState.value = null;
}

function applyTreeDrop(
  payload: { source: ContextEntityTarget; targetKind: "collection" | "project"; targetId: string; position: TreeDropPosition },
  options: { focus?: boolean } = {},
) {
  if (payload.source.kind === "collection") {
    if (payload.targetKind === "collection") {
      return payload.position !== "inside" && reorderSessionRelative(payload.source.id, payload.targetId, payload.position);
    }

    const targetContext = collectionContextForProject(payload.targetId);
    if (
      !targetContext ||
      targetContext.isCollection ||
      isUncategorizedFolderId(targetContext.folderId) ||
      payload.position === "inside"
    ) {
      return false;
    }

    return reorderSessionRelative(payload.source.id, targetContext.sessionId, payload.position);
  }

  if (payload.source.kind !== "project") {
    return false;
  }

  if (payload.targetKind === "collection") {
    if (payload.position === "inside") {
      moveProject(payload.source.id, `collection:${payload.targetId}`, { focus: options.focus });
      normalizeActiveRecordOrders(payload.targetId);
      ensureItemManualSort();
      return true;
    }

    const targetSession = sessionMap.value.get(payload.targetId);
    if (!targetSession) {
      return false;
    }

    return reorderProjectAsTopLevel(payload.source.id, targetSession.id, payload.position, options);
  }

  const targetContext = collectionContextForProject(payload.targetId);
  if (!targetContext) {
    return false;
  }

  if (targetContext.isCollection) {
    return payload.position !== "inside" && reorderProjectWithinCollection(payload.source.id, payload.targetId, payload.position, options);
  }

  return payload.position !== "inside" && reorderProjectAsTopLevel(payload.source.id, targetContext.sessionId, payload.position, options);
}

function moveProjectTargetsToCollection(targets: ContextEntityTarget[], targetSessionId: string, options: { focus?: boolean } = {}) {
  const uniqueTargets = collapseBatchSelectionTargets(targets);
  if (
    !uniqueTargets.length ||
    isCollectionTrashed(targetSessionId) ||
    !uniqueTargets.every((target) => target.kind === "project" && target.id !== targetSessionId && clipboardSourceExists(target))
  ) {
    return false;
  }

  let didMove = false;
  for (const target of uniqueTargets) {
    const record = recordMap.value.get(target.id);
    if (!record || record.sessionId === targetSessionId) {
      continue;
    }

    moveProject(target.id, `collection:${targetSessionId}`, { focus: false });
    didMove = true;
  }

  if (didMove) {
    normalizeActiveRecordOrders(targetSessionId);
    ensureItemManualSort();
    if (options.focus !== false) {
      focusProject(uniqueTargets[0].id);
    }
  }
  return didMove;
}

function reorderProjectTargetsWithinCollection(
  targets: ContextEntityTarget[],
  targetRecordId: string,
  position: "before" | "after",
  options: { focus?: boolean } = {},
) {
  const uniqueTargets = collapseBatchSelectionTargets(targets);
  if (
    !uniqueTargets.length ||
    !uniqueTargets.every((target) => target.kind === "project" && target.id !== targetRecordId && clipboardSourceExists(target))
  ) {
    return false;
  }

  const orderedTargets = position === "before" ? uniqueTargets : [...uniqueTargets].reverse();
  let didMove = false;
  for (const target of orderedTargets) {
    didMove = reorderProjectWithinCollection(target.id, targetRecordId, position, { focus: false }) || didMove;
  }

  if (didMove && options.focus !== false) {
    focusProject(uniqueTargets[0].id);
  }
  return didMove;
}

function topLevelSessionTargetForTreeDrop(kind: "collection" | "project", id: string) {
  if (kind === "collection") {
    return sessionMap.value.get(id) ?? null;
  }

  const context = collectionContextForProject(id);
  if (!context || context.isCollection || isUncategorizedFolderId(context.folderId)) {
    return null;
  }

  return sessionMap.value.get(context.sessionId) ?? null;
}

function sessionIdForTopLevelBatchTarget(target: ContextEntityTarget, targetProjectId: string) {
  if (target.kind === "collection") {
    const session = sessionMap.value.get(target.id);
    return session && session.status !== "trash" ? session.id : "";
  }

  if (target.kind === "project") {
    return ensureTopLevelSessionForRecord(target.id, targetProjectId);
  }

  return "";
}

function reorderTargetsAsTopLevelSessions(
  targets: ContextEntityTarget[],
  targetKind: "collection" | "project",
  targetId: string,
  position: "before" | "after",
  options: { focus?: boolean } = {},
) {
  const targetSession = topLevelSessionTargetForTreeDrop(targetKind, targetId);
  const uniqueTargets = collapseBatchSelectionTargets(targets);
  if (
    !targetSession ||
    !uniqueTargets.length ||
    !uniqueTargets.every((target) => (target.kind === "collection" || target.kind === "project") && clipboardSourceExists(target))
  ) {
    return false;
  }

  const orderedTargets = position === "before" ? uniqueTargets : [...uniqueTargets].reverse();
  let didMove = false;
  for (const target of orderedTargets) {
    const sourceSessionId = sessionIdForTopLevelBatchTarget(target, targetSession.projectId);
    if (!sourceSessionId || sourceSessionId === targetSession.id) {
      continue;
    }

    didMove = reorderSessionRelative(sourceSessionId, targetSession.id, position) || didMove;
  }

  if (didMove && options.focus !== false) {
    focusContextTargetForPane(null, uniqueTargets[0]);
  }
  return didMove;
}

function applyTreeTargetsDrop(
  targets: ContextEntityTarget[],
  payload: { kind: "collection" | "project"; id: string; position: TreeDropPosition },
  options: { focus?: boolean } = {},
) {
  const uniqueTargets = collapseBatchSelectionTargets(targets);
  if (!uniqueTargets.length) {
    return false;
  }

  if (uniqueTargets.length === 1) {
    return applyTreeDrop(
      {
        source: uniqueTargets[0],
        targetKind: payload.kind,
        targetId: payload.id,
        position: payload.position,
      },
      options,
    );
  }

  if (payload.position === "inside") {
    return payload.kind === "collection" && moveProjectTargetsToCollection(uniqueTargets, payload.id, options);
  }

  if (payload.kind === "project") {
    const targetContext = collectionContextForProject(payload.id);
    if (targetContext?.isCollection) {
      return reorderProjectTargetsWithinCollection(uniqueTargets, payload.id, payload.position, options);
    }
  }

  return reorderTargetsAsTopLevelSessions(uniqueTargets, payload.kind, payload.id, payload.position, options);
}

function duplicateRecordIntoSession(sourceRecord: GenerationRecord, targetSessionId: string) {
  const duplicatedRecord: GenerationRecord = {
    ...sourceRecord,
    id: makeRuntimeId("record"),
    sessionId: targetSessionId,
    order: nextRecordOrder(targetSessionId),
    lastViewedAt: new Date().toISOString(),
    previousStatus: undefined,
    fieldLabels: sourceRecord.fieldLabels ? { ...sourceRecord.fieldLabels } : undefined,
    tags: [...sourceRecord.tags],
    poster: { ...sourceRecord.poster },
    inputs: sourceRecord.inputs.map((asset) => ({ ...asset })),
    outputs: sourceRecord.outputs.map((asset) => ({ ...asset })),
    detailLayout: sourceRecord.detailLayout?.map((item) => ({ ...item })),
    formFields: sourceRecord.formFields?.map((field) => cloneRecordField(field)),
    extraFields: sourceRecord.extraFields.map((field) => cloneRecordField(field)),
  };

  workspace.value.records.push(duplicatedRecord);
  return duplicatedRecord;
}

function cloneRecordField(field: RecordField): RecordField {
  return {
    ...field,
    children: field.children?.map((child) => cloneRecordField(child)),
  };
}

function duplicateSessionIntoProject(sourceSession: SessionFolder, targetProjectId: string) {
  const duplicatedSessionId = makeRuntimeId("session");
  const duplicatedSession: SessionFolder = {
    ...sourceSession,
    id: duplicatedSessionId,
    projectId: targetProjectId,
    order: nextSessionOrder(targetProjectId),
    previousStatus: undefined,
  };

  workspace.value.sessions.push(duplicatedSession);
  const records = [...sessionRecords(sourceSession.id)]
    .filter((record) => record.status !== "trash")
    .sort(compareRecordsByStoredOrder);

  for (const record of records) {
    duplicateRecordIntoSession(record, duplicatedSessionId);
  }

  return duplicatedSession;
}

function duplicateProjectBucketIntoFolder(sourceProjectId: string, targetFolder: FolderNode) {
  const sourceProject = workspace.value.projects.find((project) => project.id === sourceProjectId);
  const duplicatedProject: WorkspaceProject = sourceProject
    ? {
        ...sourceProject,
        id: makeRuntimeId("project"),
      }
    : {
        id: makeRuntimeId("project"),
        name: t("项目容器"),
        description: "",
        accent: "#d18a44",
      };

  workspace.value.projects.push(duplicatedProject);
  targetFolder.linkedProjectIds.push(duplicatedProject.id);

  const sessions = workspace.value.sessions
    .filter((session) => session.projectId === sourceProjectId && session.status !== "trash")
    .sort((left, right) => compareOptionalOrder(left.order, right.order) || compareCreatedDesc(left.createdAt, right.createdAt));

  for (const session of sessions) {
    duplicateSessionIntoProject(session, duplicatedProject.id);
  }
}

function duplicateFolderTree(sourceFolderId: string, destinationParentId: string | null) {
  const sourceFolder = folderMap.value.get(sourceFolderId);
  if (!sourceFolder || sourceFolder.status === "trash") {
    return null;
  }

  const duplicatedFolder: FolderNode = {
    ...sourceFolder,
    id: makeRuntimeId("folder"),
    parentId: destinationParentId,
    order: nextFolderOrder(destinationParentId),
    linkedProjectIds: [],
    status: "active",
  };

  workspace.value.folders.push(duplicatedFolder);

  for (const projectId of sourceFolder.linkedProjectIds) {
    duplicateProjectBucketIntoFolder(projectId, duplicatedFolder);
  }

  for (const child of activeFolderChildrenMap.value.get(sourceFolderId) ?? []) {
    duplicateFolderTree(child.id, duplicatedFolder.id);
  }

  return duplicatedFolder;
}

function duplicateCollectionToFolder(sessionId: string, destinationFolderId: string) {
  if (isUncategorizedFolderId(destinationFolderId)) {
    return null;
  }

  const session = sessionMap.value.get(sessionId);
  if (!session || session.status === "trash") {
    return null;
  }

  const targetProjectId = ensureProjectBucket(destinationFolderId);
  if (!targetProjectId) {
    return null;
  }

  return duplicateSessionIntoProject(session, targetProjectId);
}

function duplicateProjectToDestination(recordId: string, destination: string) {
  const record = recordMap.value.get(recordId);
  if (!record || record.status === "trash") {
    return null;
  }

  if (destination.startsWith("collection:")) {
    const targetSessionId = destination.slice("collection:".length);
    const session = sessionMap.value.get(targetSessionId);
    if (!session || session.status === "trash") {
      return null;
    }

    const duplicatedRecord = duplicateRecordIntoSession(record, targetSessionId);
    syncSessionAfterRecordChanges(targetSessionId);
    return duplicatedRecord;
  }

  const targetFolderId = destination.startsWith("folder:") ? destination.slice("folder:".length) : destination;
  const targetProjectId = ensureProjectBucket(targetFolderId);
  if (!targetProjectId) {
    return null;
  }

  const newSession = createStandaloneSession(targetProjectId, record);
  const duplicatedRecord = duplicateRecordIntoSession(record, newSession.id);
  syncSessionAfterRecordChanges(newSession.id);
  return duplicatedRecord;
}

function focusContextTargetForPane(paneId: WorkspacePaneId | null | undefined, target: ContextEntityTarget) {
  if (!paneId) {
    if (target.kind === "folder") {
      focusFolder(target.id);
    } else if (target.kind === "collection") {
      focusCollection(target.id);
    } else {
      focusProject(target.id);
    }
    return;
  }

  if (target.kind === "folder") {
    focusFolderForPane(paneId, target.id);
  } else if (target.kind === "collection") {
    const folderId = folderIdForCollection(target.id);
    if (folderId) {
      focusFolderForPane(paneId, folderId);
    }
    focusCollectionForPane(paneId, target.id);
  } else {
    focusProjectForPane(paneId, target.id, true);
  }
}

function duplicateTargetsToFolder(targets: ContextEntityTarget[], folderId: string) {
  const duplicatedTargets: ContextEntityTarget[] = [];
  for (const target of orderedTargetsForAppend(targets)) {
    if (target.kind === "folder") {
      const duplicatedFolder = duplicateFolderTree(target.id, folderId);
      if (duplicatedFolder) {
        duplicatedTargets.push({ kind: "folder", id: duplicatedFolder.id });
      }
    } else if (target.kind === "collection") {
      const duplicatedCollection = duplicateCollectionToFolder(target.id, folderId);
      if (duplicatedCollection) {
        duplicatedTargets.push({ kind: "collection", id: duplicatedCollection.id });
      }
    } else {
      const duplicatedRecord = duplicateProjectToDestination(target.id, `folder:${folderId}`);
      if (duplicatedRecord) {
        duplicatedTargets.push({ kind: "project", id: duplicatedRecord.id });
      }
    }
  }

  return duplicatedTargets;
}

function duplicateProjectTargetsToCollection(targets: ContextEntityTarget[], sessionId: string) {
  const duplicatedTargets: ContextEntityTarget[] = [];
  for (const target of targets) {
    if (target.kind !== "project") {
      continue;
    }

    const duplicatedRecord = duplicateProjectToDestination(target.id, `collection:${sessionId}`);
    if (duplicatedRecord) {
      duplicatedTargets.push({ kind: "project", id: duplicatedRecord.id });
    }
  }

  return duplicatedTargets;
}

function pasteClipboardTargetsToTarget(
  target: ContextMenuTarget,
  targets: ContextEntityTarget[],
  mode: ClipboardState["mode"],
  paneId: WorkspacePaneId | null = null,
) {
  if (!clipboardSourcesExist(targets) || !canPasteToContextTarget(target)) {
    return false;
  }

  if (target.kind === "nav_blank") {
    if (!targets.every((item) => item.kind === "folder")) {
      return false;
    }

    if (mode === "cut") {
      const didMove = moveFolderTargetsToRootEnd(targets, { focus: !paneId });
      if (didMove) {
        focusContextTargetForPane(paneId, targets[0]);
      }
      return didMove;
    }

    const duplicatedTargets: ContextEntityTarget[] = [];
    for (const item of targets) {
      if (item.kind !== "folder") {
        continue;
      }
      const duplicatedFolder = duplicateFolderTree(item.id, null);
      if (duplicatedFolder) {
        duplicatedTargets.push({ kind: "folder", id: duplicatedFolder.id });
      }
    }
    if (duplicatedTargets[0]) {
      focusContextTargetForPane(paneId, duplicatedTargets[0]);
    }
    return duplicatedTargets.length > 0;
  }

  if (target.kind === "tree_blank") {
    const folderId = paneId ? selectedLeafFolderIdForPane(paneState(paneId)) : selectedLeafFolderId();
    if (!folderId) {
      return false;
    }

    if (mode === "cut") {
      const didMove = moveTargetsToFolderEnd(targets, folderId, { focus: !paneId });
      if (didMove) {
        focusContextTargetForPane(paneId, targets[0]);
      }
      return didMove;
    }

    const duplicatedTargets = duplicateTargetsToFolder(targets, folderId);
    if (duplicatedTargets[0]) {
      focusContextTargetForPane(paneId, duplicatedTargets[0]);
    }
    return duplicatedTargets.length > 0;
  }

  if (target.kind === "folder") {
    if (mode === "cut") {
      const didMove = moveTargetsToFolderEnd(targets, target.id, { focus: !paneId });
      if (didMove) {
        focusContextTargetForPane(paneId, targets[0]);
      }
      return didMove;
    }

    const duplicatedTargets = duplicateTargetsToFolder(targets, target.id);
    if (duplicatedTargets[0]) {
      focusContextTargetForPane(paneId, duplicatedTargets[0]);
    }
    return duplicatedTargets.length > 0;
  }

  if (target.kind === "collection") {
    const folderId = folderIdForCollection(target.id);
    if (!folderId) {
      return false;
    }

    if (mode === "cut") {
      const collectionTargets = targets.filter((item) => item.kind === "collection");
      const projectTargets = targets.filter((item) => item.kind === "project");
      let didMove = false;
      if (collectionTargets.length) {
        didMove = moveTargetsToFolderEnd(collectionTargets, folderId, { focus: false }) || didMove;
      }
      if (projectTargets.length) {
        didMove = moveProjectTargetsToCollection(projectTargets, target.id, { focus: false }) || didMove;
      }
      if (didMove) {
        focusContextTargetForPane(paneId, targets[0]);
      }
      return didMove;
    }

    const duplicatedTargets = [
      ...duplicateTargetsToFolder(targets.filter((item) => item.kind === "collection"), folderId),
      ...duplicateProjectTargetsToCollection(targets.filter((item) => item.kind === "project"), target.id),
    ];
    if (duplicatedTargets[0]) {
      focusContextTargetForPane(paneId, duplicatedTargets[0]);
    }
    return duplicatedTargets.length > 0;
  }

  if (target.kind === "trash_view" || target.kind === "trash_uncategorized_projects") {
    return false;
  }

  const projectContext = collectionContextForProject(target.id);
  if (!projectContext?.folderId) {
    return false;
  }

  if (mode === "cut") {
    if (targets.every((item) => item.kind === "project")) {
      const destination = projectContext.isCollection
        ? `collection:${projectContext.sessionId}`
        : `folder:${projectContext.folderId}`;
      const didMove = moveTargetsToDestination(targets, destination, paneId);
      if (didMove) {
        focusContextTargetForPane(paneId, targets[0]);
      }
      return didMove;
    }

    const didMove = moveTargetsToFolderEnd(targets, projectContext.folderId, { focus: !paneId });
    if (didMove) {
      focusContextTargetForPane(paneId, targets[0]);
    }
    return didMove;
  }

  const duplicatedTargets = projectContext.isCollection && targets.every((item) => item.kind === "project")
    ? duplicateProjectTargetsToCollection(targets, projectContext.sessionId)
    : duplicateTargetsToFolder(targets, projectContext.folderId);
  if (duplicatedTargets[0]) {
    focusContextTargetForPane(paneId, duplicatedTargets[0]);
  }
  return duplicatedTargets.length > 0;
}

function pasteClipboardToTarget(target: ContextMenuTarget, paneId: WorkspacePaneId | null = null) {
  const clipboard = clipboardState.value;
  const targets = clipboardTargets();
  if (!clipboard || !clipboardSourcesExist(targets)) {
    return false;
  }

  if (targets.length > 1) {
    return pasteClipboardTargetsToTarget(target, targets, clipboard.mode, paneId);
  }

  if (target.kind === "nav_blank") {
    if (clipboard.target.kind !== "folder") {
      return false;
    }

    if (clipboard.mode === "cut") {
      moveFolder(clipboard.target.id, null, { focus: !paneId });
      focusContextTargetForPane(paneId, clipboard.target);
      return true;
    }

    const duplicatedFolder = duplicateFolderTree(clipboard.target.id, null);
    if (duplicatedFolder) {
      focusContextTargetForPane(paneId, { kind: "folder", id: duplicatedFolder.id });
    }
    return !!duplicatedFolder;
  }

  if (target.kind === "tree_blank") {
    const folderId = paneId ? selectedLeafFolderIdForPane(paneState(paneId)) : selectedLeafFolderId();
    if (!folderId) {
      return false;
    }

    if (clipboard.target.kind === "collection") {
      if (clipboard.mode === "cut") {
        moveCollection(clipboard.target.id, folderId, { focus: !paneId });
        focusContextTargetForPane(paneId, clipboard.target);
        return true;
      }

      const duplicatedCollection = duplicateCollectionToFolder(clipboard.target.id, folderId);
      if (duplicatedCollection) {
        focusContextTargetForPane(paneId, { kind: "collection", id: duplicatedCollection.id });
      }
      return !!duplicatedCollection;
    }

    if (clipboard.target.kind === "project") {
      if (clipboard.mode === "cut") {
        moveProject(clipboard.target.id, `folder:${folderId}`, { focus: !paneId });
        focusContextTargetForPane(paneId, clipboard.target);
        return true;
      }

      const duplicatedRecord = duplicateProjectToDestination(clipboard.target.id, `folder:${folderId}`);
      if (duplicatedRecord) {
        focusContextTargetForPane(paneId, { kind: "project", id: duplicatedRecord.id });
      }
      return !!duplicatedRecord;
    }

    return false;
  }

  if (target.kind === "folder") {
    if (clipboard.target.kind === "folder") {
      if (clipboard.mode === "cut") {
        if (
          requestFolderPlacementProjectTransfer(clipboard.target.id, target.id, "inside", {
            clearClipboard: true,
            paneId,
          })
        ) {
          return false;
        }

        moveFolder(clipboard.target.id, target.id, { focus: !paneId });
        focusContextTargetForPane(paneId, clipboard.target);
        return true;
      }

      if (requestFolderDuplicateProjectTransfer(clipboard.target.id, target.id, paneId)) {
        return false;
      }

      const duplicatedFolder = duplicateFolderTree(clipboard.target.id, target.id);
      if (duplicatedFolder) {
        focusContextTargetForPane(paneId, { kind: "folder", id: duplicatedFolder.id });
      }
      return !!duplicatedFolder;
    }

    if (!leafFolderIds.value.has(target.id)) {
      return false;
    }

    if (clipboard.target.kind === "collection") {
      if (clipboard.mode === "cut") {
        moveCollection(clipboard.target.id, target.id, { focus: !paneId });
        focusContextTargetForPane(paneId, clipboard.target);
        return true;
      }

      const duplicatedCollection = duplicateCollectionToFolder(clipboard.target.id, target.id);
      if (duplicatedCollection) {
        focusContextTargetForPane(paneId, { kind: "collection", id: duplicatedCollection.id });
      }
      return !!duplicatedCollection;
    }

    if (clipboard.mode === "cut") {
      moveProject(clipboard.target.id, `folder:${target.id}`, { focus: !paneId });
      focusContextTargetForPane(paneId, clipboard.target);
      return true;
    }

    const duplicatedRecord = duplicateProjectToDestination(clipboard.target.id, `folder:${target.id}`);
    if (duplicatedRecord) {
      focusContextTargetForPane(paneId, { kind: "project", id: duplicatedRecord.id });
    }
    return !!duplicatedRecord;
  }

  if (target.kind === "collection") {
    const folderId = folderIdForCollection(target.id);

    if (clipboard.target.kind === "collection") {
      if (!folderId) {
        return false;
      }

      if (clipboard.mode === "cut") {
        moveCollection(clipboard.target.id, folderId, { focus: !paneId });
        focusContextTargetForPane(paneId, clipboard.target);
        return true;
      }

      const duplicatedCollection = duplicateCollectionToFolder(clipboard.target.id, folderId);
      if (duplicatedCollection) {
        focusContextTargetForPane(paneId, { kind: "collection", id: duplicatedCollection.id });
      }
      return !!duplicatedCollection;
    }

    if (clipboard.target.kind !== "project") {
      return false;
    }

    if (clipboard.mode === "cut") {
      moveProject(clipboard.target.id, `collection:${target.id}`, { focus: !paneId });
      focusContextTargetForPane(paneId, clipboard.target);
      return true;
    }

    const duplicatedRecord = duplicateProjectToDestination(clipboard.target.id, `collection:${target.id}`);
    if (duplicatedRecord) {
      focusContextTargetForPane(paneId, { kind: "project", id: duplicatedRecord.id });
    }
    return !!duplicatedRecord;
  }

  if (target.kind === "trash_view" || target.kind === "trash_uncategorized_projects") {
    return false;
  }

  const projectContext = collectionContextForProject(target.id);
  if (!projectContext?.folderId) {
    return false;
  }

  if (clipboard.target.kind === "collection") {
    if (clipboard.mode === "cut") {
      moveCollection(clipboard.target.id, projectContext.folderId, { focus: !paneId });
      focusContextTargetForPane(paneId, clipboard.target);
      return true;
    }

    const duplicatedCollection = duplicateCollectionToFolder(clipboard.target.id, projectContext.folderId);
    if (duplicatedCollection) {
      focusContextTargetForPane(paneId, { kind: "collection", id: duplicatedCollection.id });
    }
    return !!duplicatedCollection;
  }

  if (clipboard.target.kind !== "project") {
    return false;
  }

  const destination = projectContext.isCollection
    ? `collection:${projectContext.sessionId}`
    : `folder:${projectContext.folderId}`;

  if (clipboard.mode === "cut") {
    moveProject(clipboard.target.id, destination, { focus: !paneId });
    focusContextTargetForPane(paneId, clipboard.target);
    return true;
  }

  const duplicatedRecord = duplicateProjectToDestination(clipboard.target.id, destination);
  if (duplicatedRecord) {
    focusContextTargetForPane(paneId, { kind: "project", id: duplicatedRecord.id });
  }
  return !!duplicatedRecord;
}

function ensureLeafFolderForProject(projectId: string) {
  return leafFolderByProjectId.value.get(projectId) ?? null;
}

function expandCollection(sessionId: string) {
  if (!expandedCollectionIds.value.includes(sessionId)) {
    setExpandedCollectionIds([...expandedCollectionIds.value, sessionId]);
  }
}

function toggleCollectionExpanded(sessionId: string) {
  if (expandedCollectionIds.value.includes(sessionId)) {
    setExpandedCollectionIds(expandedCollectionIds.value.filter((id) => id !== sessionId));
    return;
  }

  expandCollection(sessionId);
}

function buildPosterBackground(modelName: string, resultKind: "video" | "image" | "json" | null) {
  const normalized = modelName.trim().toLowerCase();

  if (resultKind === "image") {
    return "linear-gradient(135deg, rgba(56, 46, 28, 0.98) 0%, rgba(156, 120, 72, 0.95) 46%, rgba(245, 229, 198, 0.93) 100%)";
  }

  if (normalized.includes("sora")) {
    return "linear-gradient(135deg, rgba(28, 36, 58, 0.98) 0%, rgba(74, 97, 136, 0.94) 48%, rgba(205, 222, 236, 0.92) 100%)";
  }

  if (normalized.includes("kling")) {
    return "linear-gradient(135deg, rgba(60, 42, 48, 0.98) 0%, rgba(126, 88, 92, 0.94) 48%, rgba(239, 214, 182, 0.93) 100%)";
  }

  if (normalized.includes("veo")) {
    return "linear-gradient(135deg, rgba(40, 42, 66, 0.98) 0%, rgba(90, 98, 158, 0.94) 46%, rgba(224, 226, 244, 0.93) 100%)";
  }

  if (normalized.includes("fal") || normalized.includes("runway")) {
    return "linear-gradient(135deg, rgba(26, 46, 42, 0.98) 0%, rgba(79, 121, 104, 0.94) 46%, rgba(216, 231, 207, 0.93) 100%)";
  }

  return "linear-gradient(135deg, rgba(42, 48, 57, 0.98) 0%, rgba(92, 106, 124, 0.95) 50%, rgba(222, 231, 238, 0.92) 100%)";
}

function isRemoteSource(source: string) {
  return /^https?:\/\//i.test(source.trim());
}

function isRemoteAssetSource(asset: AddProjectAssetDraft) {
  return isRemoteSource(asset.source);
}

function hasImportedLocalAssetSource(asset: AddProjectAssetDraft) {
  return (
    !!asset.source.trim() &&
    !isRemoteAssetSource(asset) &&
    (asset.sourceType === "file" || !!asset.originalSource?.trim())
  );
}

function toAttachmentStatus(asset: AddProjectAssetDraft) {
  if (asset.warning?.trim()) {
    return "expiring" as const;
  }

  if (
    asset.embeddedDataBase64?.trim() ||
    asset.embeddedBase64?.trim() ||
    asset.relativePath?.trim() ||
    hasImportedLocalAssetSource(asset)
  ) {
    return "imported" as const;
  }

  if (asset.sourceType === "url" || isRemoteAssetSource(asset)) {
    return "expiring" as const;
  }

  return "imported" as const;
}

function inferAssetOrigin(asset: AddProjectAssetDraft, role: "reference" | "output") {
  if (asset.sourceType === "url" || isRemoteAssetSource(asset)) {
    return "external";
  }

  if (asset.sourceType === "text") {
    return role === "output" ? "generated" : "manual";
  }

  return role === "output" ? "generated" : "imported";
}

function inferAssetStorage(asset: AddProjectAssetDraft) {
  if (
    asset.embeddedDataBase64?.trim() ||
    asset.embeddedBase64?.trim() ||
    asset.relativePath?.trim() ||
    hasImportedLocalAssetSource(asset)
  ) {
    return "internal";
  }

  return "external";
}

function remoteSourceIdentityForAttachment(asset: AssetAttachment) {
  return asset.originalSource?.trim() || (isRemoteSource(asset.source) ? asset.source.trim() : "");
}

function tempImportSourceFromDraft(asset: AddProjectAssetDraft | null) {
  const source = asset?.source.trim() ?? "";
  return source && !isRemoteSource(source) ? source : "";
}

function hasExpiringAsset(record: GenerationRecord) {
  return [...record.inputs, ...record.outputs].some((asset) => asset.status === "expiring");
}

function refreshRecordStatusAfterAssetImport(record: GenerationRecord) {
  if (record.status === "trash") {
    return;
  }

  if (hasExpiringAsset(record)) {
    record.status = "needs_review";
    return;
  }

  if (record.status === "needs_review" || record.status === "expiring") {
    record.status = "draft";
  }
}

function applyCompletedAssetImport(
  recordId: string,
  pendingImport: PendingAddProjectAssetImport,
  completedAsset: AddProjectAssetDraft | null,
) {
  if (!completedAsset) {
    return false;
  }

  const record = recordMap.value.get(recordId);
  if (!record || record.status === "trash") {
    return false;
  }

  const assets = pendingImport.role === "output" ? record.outputs : record.inputs;
  const pendingSource = pendingImport.source.trim();
  const targetAsset = assets.find((asset) => {
    if (asset.id !== pendingImport.assetId) {
      return false;
    }

    return remoteSourceIdentityForAttachment(asset) === pendingSource;
  });
  if (!targetAsset) {
    return false;
  }

  const completedSource = completedAsset.originalSource?.trim() || completedAsset.source.trim();
  const targetSource = remoteSourceIdentityForAttachment(targetAsset);
  if (!completedSource || !targetSource || completedSource !== targetSource) {
    return false;
  }

  const importedAsset =
    pendingImport.role === "output" ? toOutputAttachment(completedAsset) : toReferenceAttachment(completedAsset);
  Object.assign(targetAsset, {
    source: importedAsset.source,
    originalSource: importedAsset.originalSource,
    status: importedAsset.status,
    size: importedAsset.size,
    duration: importedAsset.duration,
    resolution: importedAsset.resolution,
    sizeBytes: importedAsset.sizeBytes,
    mimeType: importedAsset.mimeType,
    origin: importedAsset.origin,
    storage: importedAsset.storage,
    relativePath: importedAsset.relativePath,
    originalFileName: importedAsset.originalFileName,
    checksum: importedAsset.checksum,
    embeddedText: importedAsset.embeddedText,
    embeddedBase64: importedAsset.embeddedBase64,
    embeddedDataBase64: importedAsset.embeddedDataBase64,
  });

  record.poster.background = buildPosterBackground(record.model, record.outputs[0]?.kind ?? null);
  refreshRecordStatusAfterAssetImport(record);
  syncSessionAfterRecordChanges(record.sessionId);
  return true;
}

function backgroundAssetImportDisplayKey(recordId: string, role: PendingAddProjectAssetImport["role"], assetId: string) {
  return `${recordId}:${role}:${assetId}`;
}

function backgroundAssetImportKey(recordId: string, pendingImport: PendingAddProjectAssetImport) {
  return `${backgroundAssetImportDisplayKey(recordId, pendingImport.role, pendingImport.assetId)}:${pendingImport.source.trim()}`;
}

function hasActiveBackgroundAssetImportForDisplayKey(displayKey: string) {
  const prefix = `${displayKey}:`;
  return Object.entries(backgroundAssetImportCounts.value).some(([key, count]) => key.startsWith(prefix) && count > 0);
}

function updateBackgroundAssetImportCount(key: string, nextCount: number) {
  const nextCounts = { ...backgroundAssetImportCounts.value };
  if (nextCount > 0) {
    nextCounts[key] = nextCount;
  } else {
    delete nextCounts[key];
  }
  backgroundAssetImportCounts.value = nextCounts;
}

function setBackgroundAssetImportState(displayKey: string, state: AssetImportDisplayState | null) {
  const nextStates = { ...backgroundAssetImportStates.value };
  if (state) {
    nextStates[displayKey] = state;
  } else {
    delete nextStates[displayKey];
  }
  backgroundAssetImportStates.value = nextStates;
}

function assetImportErrorMessage(error?: unknown) {
  const message =
    error instanceof Error
      ? error.message.trim()
      : typeof error === "string"
        ? error.trim()
        : error === undefined || error === null
          ? ""
          : String(error).trim();
  return message ? t("导入失败，{message}", { message }) : t("导入失败，未获取到远程文件。");
}

function markBackgroundAssetImportStarted(recordId: string, pendingImport: PendingAddProjectAssetImport) {
  const key = backgroundAssetImportKey(recordId, pendingImport);
  const displayKey = backgroundAssetImportDisplayKey(recordId, pendingImport.role, pendingImport.assetId);
  updateBackgroundAssetImportCount(key, (backgroundAssetImportCounts.value[key] ?? 0) + 1);
  setBackgroundAssetImportState(displayKey, { state: "running", progress: 0, message: t("导入中") });
}

function updateBackgroundAssetImportProgress(
  recordId: string,
  pendingImport: PendingAddProjectAssetImport,
  payload: ImportAssetProgressPayload,
) {
  if (payload.source.trim() !== pendingImport.source.trim()) {
    return;
  }

  const progress = clampImportPercent(payload.percent);
  const displayKey = backgroundAssetImportDisplayKey(recordId, pendingImport.role, pendingImport.assetId);
  setBackgroundAssetImportState(displayKey, {
    state: "running",
    progress,
    message: progress > 0 ? t("导入中 {progress}%", { progress: Math.round(progress) }) : t("导入中"),
  });
}

function listenBackgroundAssetImportProgress(recordId: string, pendingImport: PendingAddProjectAssetImport) {
  const taskId = pendingImport.taskId?.trim();
  if (!taskId) {
    return Promise.resolve<(() => void) | null>(null);
  }

  return listen<ImportAssetProgressPayload>(IMPORT_ASSET_PROGRESS_EVENT, (event) => {
    if (event.payload.taskId !== taskId) {
      return;
    }

    updateBackgroundAssetImportProgress(recordId, pendingImport, event.payload);
  });
}

function markBackgroundAssetImportFinished(
  recordId: string,
  pendingImport: PendingAddProjectAssetImport,
  error?: unknown,
) {
  const key = backgroundAssetImportKey(recordId, pendingImport);
  const displayKey = backgroundAssetImportDisplayKey(recordId, pendingImport.role, pendingImport.assetId);
  updateBackgroundAssetImportCount(key, Math.max(0, (backgroundAssetImportCounts.value[key] ?? 0) - 1));

  if (!hasActiveBackgroundAssetImportForDisplayKey(displayKey)) {
    setBackgroundAssetImportState(
      displayKey,
      error === undefined ? null : { state: "error", message: assetImportErrorMessage(error) },
    );
  }

  void closeWindowAfterBackgroundAssetImports();
}

function assetImportStatesByAssetId(record: GenerationRecord | null) {
  if (!record) {
    return {};
  }

  const states: Record<string, AssetImportDisplayState> = {};
  for (const asset of record.outputs) {
    const state = backgroundAssetImportStates.value[backgroundAssetImportDisplayKey(record.id, "output", asset.id)];
    if (state) {
      states[asset.id] = state;
    }
  }
  for (const asset of record.inputs) {
    const state = backgroundAssetImportStates.value[backgroundAssetImportDisplayKey(record.id, "input", asset.id)];
    if (state) {
      states[asset.id] = state;
    }
  }
  return states;
}

function trackPendingAssetImports(recordId: string, pendingImports?: PendingAddProjectAssetImport[]) {
  for (const pendingImport of pendingImports ?? []) {
    markBackgroundAssetImportStarted(recordId, pendingImport);
    const unlistenProgress = listenBackgroundAssetImportProgress(recordId, pendingImport);
    pendingImport.task
      .then((completedAsset) => {
        if (!completedAsset) {
          markBackgroundAssetImportFinished(recordId, pendingImport, t("未获取到远程文件。"));
          return;
        }

        const applied = applyCompletedAssetImport(recordId, pendingImport, completedAsset);
        if (!applied) {
          void discardTempImportAsset(tempImportSourceFromDraft(completedAsset)).catch(() => undefined);
        }
        markBackgroundAssetImportFinished(recordId, pendingImport);
      })
      .catch((error) => {
        markBackgroundAssetImportFinished(recordId, pendingImport, error);
      })
      .finally(() => {
        void unlistenProgress.then((unlisten) => unlisten?.()).catch(() => undefined);
      });
  }
}

function createBackgroundAssetImport(
  role: PendingAddProjectAssetImport["role"],
  asset: AssetAttachment,
): PendingAddProjectAssetImport | null {
  const source = remoteSourceIdentityForAttachment(asset);
  if (!source || !isRemoteSource(source) || asset.relativePath?.trim()) {
    return null;
  }

  const taskId = makeRuntimeId("asset-import");
  const task = importRemoteAsset(source, taskId)
    .then((result): AddProjectAssetDraft | null => {
      const localPath = result.localPath?.trim();
      const base64Data = result.base64Data?.trim();
      if (!localPath && !base64Data) {
        return null;
      }

      return {
        id: asset.id,
        name: asset.name,
        kind: asset.kind,
        source: localPath || source,
        originalSource: asset.originalSource?.trim() || source,
        sourceType: localPath ? "file" : "url",
        size: formatAssetSize(result.sizeBytes) || asset.size,
        sizeBytes: typeof result.sizeBytes === "number" ? result.sizeBytes : asset.sizeBytes,
        duration: asset.duration,
        resolution: result.resolution?.trim() || asset.resolution,
        mimeType: result.mimeType?.trim() || asset.mimeType,
        originalFileName: result.fileName?.trim() || asset.originalFileName,
        checksum: asset.checksum,
        embeddedText: asset.embeddedText,
        embeddedDataBase64: localPath ? undefined : base64Data,
      };
    });

  return {
    role,
    assetId: asset.id,
    source,
    taskId,
    task,
  };
}

function ensureBackgroundAssetImports(
  record: GenerationRecord,
  pendingImports?: PendingAddProjectAssetImport[],
) {
  const imports = [...(pendingImports ?? [])];
  const existingKeys = new Set(
    imports.map((pendingImport) => `${pendingImport.role}:${pendingImport.assetId}:${pendingImport.source.trim()}`),
  );

  for (const asset of record.outputs) {
    const pendingImport = createBackgroundAssetImport("output", asset);
    if (!pendingImport) {
      continue;
    }

    const key = `${pendingImport.role}:${pendingImport.assetId}:${pendingImport.source.trim()}`;
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      imports.push(pendingImport);
    }
  }

  for (const asset of record.inputs) {
    const pendingImport = createBackgroundAssetImport("input", asset);
    if (!pendingImport) {
      continue;
    }

    const key = `${pendingImport.role}:${pendingImport.assetId}:${pendingImport.source.trim()}`;
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      imports.push(pendingImport);
    }
  }

  return imports;
}

function resumeWorkspaceAssetImports() {
  for (const record of workspace.value.records) {
    if (record.status === "trash") {
      continue;
    }

    trackPendingAssetImports(record.id, ensureBackgroundAssetImports(record));
  }
}

function normalizeFieldKey(label: string, fallbackId: string, index: number) {
  const normalized = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (normalized) {
    return normalized;
  }

  const sanitizedId = fallbackId.replace(/[^a-zA-Z0-9]+/g, "_");
  return `${sanitizedId || "field"}_${index + 1}`;
}

function toReferenceAttachment(asset: AddProjectAssetDraft): AssetAttachment {
  return {
    id: asset.id,
    name: asset.name.trim() || t("未命名素材"),
    kind: asset.kind,
    role: "reference",
    source: asset.source.trim() || t("手动填写"),
    originalSource: asset.originalSource?.trim() || (isRemoteAssetSource(asset) ? asset.source.trim() : undefined),
    status: toAttachmentStatus(asset),
    size: asset.size?.trim() || undefined,
    duration: asset.duration?.trim() || undefined,
    resolution: asset.resolution?.trim() || undefined,
    sizeBytes: asset.sizeBytes,
    mimeType: asset.mimeType?.trim() || undefined,
    originalFileName: asset.originalFileName?.trim() || undefined,
    checksum: asset.checksum?.trim() || undefined,
    embeddedText: asset.embeddedText?.trim() || undefined,
    embeddedBase64: asset.embeddedBase64?.trim() || undefined,
    embeddedDataBase64: asset.embeddedDataBase64?.trim() || undefined,
    relativePath: asset.relativePath?.trim() || undefined,
    origin: inferAssetOrigin(asset, "reference"),
    storage: inferAssetStorage(asset),
  };
}

function toOutputAttachment(asset: AddProjectAssetDraft): AssetAttachment {
  return {
    id: asset.id,
    name: asset.name.trim() || t("未命名结果"),
    kind: asset.kind,
    role: "output",
    source: asset.source.trim() || t("手动填写"),
    originalSource: asset.originalSource?.trim() || (isRemoteAssetSource(asset) ? asset.source.trim() : undefined),
    status: toAttachmentStatus(asset),
    size: asset.size?.trim() || undefined,
    duration: asset.duration?.trim() || undefined,
    resolution: asset.resolution?.trim() || undefined,
    sizeBytes: asset.sizeBytes,
    mimeType: asset.mimeType?.trim() || undefined,
    originalFileName: asset.originalFileName?.trim() || undefined,
    checksum: asset.checksum?.trim() || undefined,
    embeddedText: asset.embeddedText?.trim() || undefined,
    embeddedBase64: asset.embeddedBase64?.trim() || undefined,
    embeddedDataBase64: asset.embeddedDataBase64?.trim() || undefined,
    relativePath: asset.relativePath?.trim() || undefined,
    origin: inferAssetOrigin(asset, "output"),
    storage: inferAssetStorage(asset),
  };
}

function buildExtraFieldsFromPayload(payload: AddProjectSubmitPayload): RecordField[] {
  return payload.customFields
    .map((field, index) => normalizeRecordFieldFromDraft(field, index))
    .filter((field): field is RecordField => !!field);
}

function buildFormFieldsFromPayload(payload: AddProjectSubmitPayload): RecordField[] {
  return (payload.formFields ?? [])
    .map((field, index) => normalizeRecordFieldFromDraft(field, index, true, false))
    .filter((field): field is RecordField => !!field);
}

function fieldLayoutItemId(fieldId: string) {
  return `field:${fieldId}`;
}

function detailLayoutKey(item: DetailLayoutItem) {
  if (item.kind === "field") {
    return fieldLayoutItemId(item.targetId || item.id.replace(/^field:/, ""));
  }

  return item.kind;
}

function buildDetailLayoutFromPayload(
  payload: AddProjectSubmitPayload,
  formFields: RecordField[],
  hasInputs: boolean,
): DetailLayoutItem[] {
  const sourceItems = payload.detailLayout ?? [];
  const customFields = formFields.filter((field) => field.key !== "datetime" && field.key !== "model");
  const candidates: DetailLayoutItem[] = [];

  if (hasInputs) {
    candidates.push({ id: "inputs", kind: "inputs", order: 10 });
  }

  customFields.forEach((field, index) => {
    const fieldId = field.id || field.key || `field-${index + 1}`;
    candidates.push({
      id: fieldLayoutItemId(fieldId),
      kind: "field",
      targetId: fieldId,
      order: field.order ?? (index + 3) * 10,
    });
  });

  const candidatesByKey = new Map(candidates.map((item) => [detailLayoutKey(item), item]));
  const usedKeys = new Set<string>();
  const orderedItems: DetailLayoutItem[] = [];

  [...sourceItems]
    .sort((left, right) => left.order - right.order)
    .forEach((item) => {
      const key = detailLayoutKey(item);
      const candidate = candidatesByKey.get(key);
      if (!candidate || usedKeys.has(key)) {
        return;
      }

      usedKeys.add(key);
      orderedItems.push({ ...candidate, order: item.order });
    });

  for (const candidate of candidates) {
    const key = detailLayoutKey(candidate);
    if (!usedKeys.has(key)) {
      usedKeys.add(key);
      orderedItems.push(candidate);
    }
  }

  return orderedItems.map((item, index) => ({
    ...item,
    order: index + 1,
  }));
}

function normalizeRecordFieldFromDraft(
  field: AddProjectSubmitPayload["customFields"][number],
  index: number,
  keepEmpty = false,
  includeAssets = true,
  depth = 0,
): RecordField | null {
  const children = (field.children ?? [])
    .map((child, childIndex) => normalizeRecordFieldFromDraft(child, childIndex, keepEmpty, includeAssets, depth + 1))
    .filter((child): child is RecordField => !!child);
  const shouldKeepParentValue = field.key === "datetime" || field.fieldType === "datetime";
  const value = children.length && !shouldKeepParentValue ? "" : field.value.trim();
  const assets = children.length || !includeAssets ? [] : (field.assets ?? []).map((asset) => toReferenceAttachment(asset));

  if (!keepEmpty && !value && !assets.length && !children.length) {
    return null;
  }

  return {
    id: field.id,
    key: field.key?.trim() || normalizeFieldKey(field.label, field.id, index),
    fieldType: field.fieldType?.trim() || "text",
    order: field.order ?? (index + 1) * 10,
    label: field.label.trim() || t(depth > 0 ? "未命名子字段" : "未命名字段"),
    value,
    originalValue: children.length ? undefined : field.originalValue?.trim() || undefined,
    assets: assets.length ? assets : undefined,
    children: children.length ? children : undefined,
  };
}

function buildFieldLabelsFromPayload(payload: AddProjectSubmitPayload) {
  const fieldLabels = Object.fromEntries(
    Object.entries(payload.fieldLabels).filter(([, value]) => value.trim()),
  );

  return Object.keys(fieldLabels).length ? fieldLabels : undefined;
}

function optionalPayloadText(value?: string | null) {
  const trimmed = value?.trim() ?? "";
  return trimmed || undefined;
}

function payloadText(value?: string | null) {
  return value?.trim() ?? "";
}

function payloadCostUsd(payload: AddProjectSubmitPayload, fallback = 0) {
  return typeof payload.costUsd === "number" && Number.isFinite(payload.costUsd)
    ? payload.costUsd
    : fallback;
}

function inferAssetDraftSourceType(asset: AssetAttachment): AddProjectAssetDraft["sourceType"] {
  if (/^https?:\/\//i.test(asset.source.trim())) {
    return "url";
  }

  if (
    asset.relativePath?.trim() ||
    asset.originalFileName?.trim() ||
    asset.mimeType?.trim() ||
    typeof asset.sizeBytes === "number" ||
    asset.checksum?.trim()
  ) {
    return "file";
  }

  return "text";
}

function toAssetDraft(asset: AssetAttachment): AddProjectAssetDraft {
  return {
    id: asset.id || makeRuntimeId("asset"),
    name: asset.name,
    kind: asset.kind,
    source: asset.source,
    originalSource: asset.originalSource,
    sourceType: inferAssetDraftSourceType(asset),
    size: asset.size,
    sizeBytes: asset.sizeBytes,
    duration: asset.duration,
    resolution: asset.resolution,
    mimeType: asset.mimeType,
    originalFileName: asset.originalFileName,
    checksum: asset.checksum,
    embeddedText: asset.embeddedText,
    embeddedBase64: asset.embeddedBase64,
    embeddedDataBase64: asset.embeddedDataBase64,
    relativePath: asset.relativePath,
    warning: asset.status === "expiring" ? t("需要补充来源或文件。") : undefined,
  };
}

function editableCustomFieldsForRecord(record: GenerationRecord) {
  const sourceFields = record.formFields?.length
    ? record.formFields.filter((field) => field.key !== "datetime" && field.key !== "model")
    : record.extraFields;

  return sourceFields.map((field) => recordFieldToDraft(field));
}

function buildEditProjectPayload(record: GenerationRecord): AddProjectSubmitPayload {
  return {
    title: record.title,
    icon: record.icon ?? "",
    iconColor: normalizeEntityIconColor(record.iconColor),
    createdAt: record.createdAt,
    requestId: record.requestId,
    prompt: record.prompt,
    duration: record.duration,
    model: record.model,
    platform: record.platform,
    generationElapsed: record.generationElapsed ?? "",
    sourceAccount: record.sourceAccount ?? "",
    jsonPayload: record.jsonPayload ?? "",
    resultAssets: record.outputs.map((asset) => toAssetDraft(asset)),
    promptAssets: record.inputs.map((asset) => toAssetDraft(asset)),
    detailLayout: record.detailLayout?.map((item) => ({ ...item })),
    formFields: record.formFields?.map((field) => recordFieldToDraft(field)),
    customFields: editableCustomFieldsForRecord(record),
    fieldLabels: { ...(record.fieldLabels ?? {}) },
    costUsd: record.costUsd,
    costLabel: record.costLabel,
    endpoint: record.endpoint,
    statusCode: record.statusCode,
    runnerId: record.runnerId,
    authMethod: "",
  };
}

function recordFieldToDraft(field: RecordField): AddProjectSubmitPayload["customFields"][number] {
  const shouldKeepParentValue = field.key === "datetime" || field.fieldType === "datetime";
  return {
    id: field.id || makeRuntimeId("field"),
    key: field.key,
    fieldType: field.fieldType,
    order: field.order,
    label: field.label,
    value: field.children?.length && !shouldKeepParentValue ? "" : field.value,
    originalValue: field.children?.length && !shouldKeepParentValue ? undefined : field.originalValue,
    assets: field.children?.length ? undefined : field.assets?.map((asset) => toAssetDraft(asset)),
    children: field.children?.length ? field.children.map((child) => recordFieldToDraft(child)) : undefined,
  };
}

function openAddProjectDialogForFolder(folderId: string, options: { paneId?: WorkspacePaneId | null } = {}) {
  if (!isSelectableProjectFolderId(folderId)) {
    return;
  }

  if (options.paneId) {
    focusFolderForPane(options.paneId, folderId);
  } else {
    focusProjectFolder(folderId);
  }
  clearImportBatchQueue();
  addProjectSourcePaneId.value = options.paneId ?? null;
  addProjectTargetFolderId.value = folderId;
  addProjectTargetSessionId.value = null;
  addProjectInitialValue.value = null;
  addProjectSelectedPresetId.value = defaultProjectPresetId.value;
  addProjectHydrateKey.value += 1;
  isAddProjectDialogOpen.value = true;
  if (!options.paneId) {
    isSecondCollapsed.value = false;
  }
}

function openAddProjectDialogForCollection(sessionId: string, options: { paneId?: WorkspacePaneId | null } = {}) {
  const session = sessionMap.value.get(sessionId);
  if (!session || session.status === "trash") {
    return;
  }

  const folderId = ensureLeafFolderForProject(session.projectId);
  if (!folderId) {
    return;
  }

  if (options.paneId) {
    focusFolderForPane(options.paneId, folderId);
    focusCollectionForPane(options.paneId, sessionId);
  } else {
    focusProjectFolder(folderId);
    selectedCollectionId.value = sessionId;
    expandCollection(sessionId);
    activeToolbarScope.value = "tree";
  }
  clearImportBatchQueue();
  addProjectSourcePaneId.value = options.paneId ?? null;
  addProjectTargetFolderId.value = folderId;
  addProjectTargetSessionId.value = sessionId;
  addProjectInitialValue.value = null;
  addProjectSelectedPresetId.value = defaultProjectPresetId.value;
  addProjectHydrateKey.value += 1;
  isAddProjectDialogOpen.value = true;
  if (!options.paneId) {
    isSecondCollapsed.value = false;
  }
}

function openImportCodeDialog(options: { sourcePaneId?: WorkspacePaneId | null } = {}) {
  activeToolbarScope.value = "tree";
  const sourcePaneId = isCompareViewOpen.value ? options.sourcePaneId ?? activeComparePaneId.value : null;
  importCodeSourcePaneId.value = sourcePaneId;
  isImportCodeDialogOpen.value = true;
  if (!sourcePaneId) {
    isSecondCollapsed.value = false;
  }
}

function openImportFromAddProjectDialog() {
  const sourcePaneId = addProjectSourcePaneId.value;
  resetAddProjectDialogState();
  openImportCodeDialog({ sourcePaneId });
}

function closeImportCodeDialog() {
  isImportCodeDialogOpen.value = false;
  importCodeSourcePaneId.value = null;
}

function importedDraftToAddPayload(draft: ImportedProjectDraft): AddProjectSubmitPayload {
  return {
    ...draft,
    iconColor: normalizeEntityIconColor(draft.iconColor),
    resultAssets: draft.resultAssets ?? [],
    promptAssets: draft.promptAssets ?? [],
    detailLayout: draft.detailLayout ?? [],
    formFields: [],
    customFields: draft.customFields ?? [],
    fieldLabels: draft.fieldLabels ?? {},
    pendingAssetImports: [],
  } as AddProjectSubmitPayload;
}

function importDraftHierarchy(draft: ImportedProjectDraft) {
  return Array.isArray(draft.importHierarchy)
    ? draft.importHierarchy.map((item) => item.trim()).filter(Boolean)
    : [];
}

function setActiveImportBatchItem(itemId: string | null) {
  activeImportBatchItemId.value = itemId;
  const activeItem = itemId ? importBatchQueue.value.find((item) => item.id === itemId) : null;
  addProjectInitialValue.value = activeItem ? ({ ...activeItem.draft } as ImportedProjectDraft) : null;
  addProjectHydrateKey.value += 1;
}

function captureActiveImportBatchDraft() {
  const activeId = activeImportBatchItemId.value;
  if (!activeId) {
    return;
  }

  const capturedDraft = addProjectDialogRef.value?.captureDraft?.();
  if (!capturedDraft) {
    return;
  }

  importBatchQueue.value = importBatchQueue.value.map((item) =>
    item.id === activeId
      ? {
          ...item,
          draft: {
            ...capturedDraft,
            importSource: capturedDraft.importSource ?? item.draft.importSource,
          },
        }
      : item,
  );
}

function selectImportBatchItem(itemId: string) {
  if (itemId === activeImportBatchItemId.value) {
    return;
  }

  captureActiveImportBatchDraft();
  setActiveImportBatchItem(itemId);
}

function removeImportBatchItem(itemId: string) {
  const itemIndex = importBatchQueue.value.findIndex((item) => item.id === itemId);
  if (itemIndex < 0) {
    return;
  }

  const wasActive = itemId === activeImportBatchItemId.value;
  if (!wasActive) {
    captureActiveImportBatchDraft();
  }

  const nextQueue = importBatchQueue.value.filter((item) => item.id !== itemId);
  importBatchQueue.value = nextQueue;
  if (!nextQueue.length) {
    resetAddProjectDialogState();
    clearImportBatchQueue();
    return;
  }

  if (wasActive) {
    setActiveImportBatchItem(nextQueue[Math.min(itemIndex, nextQueue.length - 1)]?.id ?? null);
    return;
  }

  if (!activeImportBatchItemId.value || !nextQueue.some((item) => item.id === activeImportBatchItemId.value)) {
    setActiveImportBatchItem(nextQueue[Math.min(itemIndex, nextQueue.length - 1)]?.id ?? nextQueue[0]?.id ?? null);
  }
}

function clearImportBatchQueue() {
  importBatchQueue.value = [];
  activeImportBatchItemId.value = null;
}

function openImportedProjectDialog(
  drafts: ImportedProjectDraft | ImportedProjectDraft[],
  options?: { keepImportDialogOpen?: boolean },
) {
  const parsedDrafts = Array.isArray(drafts) ? drafts : [drafts];
  if (!parsedDrafts.length) {
    return;
  }

  const sourcePaneId = isCompareViewOpen.value ? importCodeSourcePaneId.value ?? activeComparePaneId.value : null;
  const paneTargetValue = sourcePaneId ? currentProjectTargetValueForPane(paneState(sourcePaneId)) : null;
  const paneTarget = paneTargetValue ? parseProjectTargetValue(paneTargetValue) : null;
  const folderId =
    paneTarget?.kind === "collection"
      ? folderIdForCollection(paneTarget.collectionId) ?? defaultProjectFolderId()
    : paneTarget?.kind === "folder"
      ? paneTarget.folderId
      : sourcePaneId
        ? defaultProjectFolderIdForPane(paneState(sourcePaneId))
        : defaultProjectFolderId();

  if (sourcePaneId) {
    focusFolderForPane(sourcePaneId, folderId);
  } else {
    focusProjectFolder(folderId);
  }
  clearImportBatchQueue();
  addProjectSourcePaneId.value = sourcePaneId;
  addProjectTargetFolderId.value = folderId;
  addProjectTargetSessionId.value = paneTarget?.kind === "collection" ? paneTarget.collectionId : null;
  addProjectSelectedPresetId.value = null;
  if (parsedDrafts.length > 1) {
    importBatchQueue.value = parsedDrafts.map((draft) => ({
      id: makeRuntimeId("import"),
      draft: importedDraftToAddPayload(draft),
      hierarchy: importDraftHierarchy(draft),
    }));
    setActiveImportBatchItem(importBatchQueue.value[0]?.id ?? null);
  } else {
    clearImportBatchQueue();
    addProjectInitialValue.value = { ...parsedDrafts[0] };
    addProjectHydrateKey.value += 1;
  }
  isImportCodeDialogOpen.value = !!options?.keepImportDialogOpen;
  if (!isImportCodeDialogOpen.value) {
    importCodeSourcePaneId.value = null;
  }
  isAddProjectDialogOpen.value = true;
  if (!sourcePaneId) {
    isSecondCollapsed.value = false;
  }
}

function openAddProjectDialog() {
  if (isCompareViewOpen.value) {
    createProjectForPane(activeComparePaneId.value);
    return;
  }

  const descriptor = parseProjectTargetValue(defaultProjectTargetValue());
  if (descriptor?.kind === "collection") {
    openAddProjectDialogForCollection(descriptor.collectionId);
    return;
  }

  openAddProjectDialogForFolder(descriptor?.folderId ?? UNCATEGORIZED_FOLDER_ID);
}

function closeAddProjectDialog() {
  isAddProjectDialogOpen.value = false;
  addProjectTargetFolderId.value = null;
  addProjectTargetSessionId.value = null;
  addProjectSourcePaneId.value = null;
  addProjectInitialValue.value = null;
  addProjectSelectedPresetId.value = null;
  clearImportBatchQueue();
}

function openEditProjectDialog() {
  if (!activeProjectRecord.value) {
    return;
  }

  editingRecordId.value = activeProjectRecord.value.id;
  isEditProjectDialogOpen.value = true;
}

function closeEditProjectDialog() {
  isEditProjectDialogOpen.value = false;
  editingRecordId.value = null;
}

function resetExportDialogState() {
  exportMediaScope.value = "outputs";
  exportPackageMode.value = "separate";
  exportPackageFileNames.value = {};
  exportPackagePath.value = "";
  exportMediaPath.value = "";
  exportWordPath.value = "";
  exportPackageProgress.value = 0;
  exportMediaProgress.value = 0;
  exportWordProgress.value = 0;
  packageExportPathConfirmed.value = false;
  mediaExportPathConfirmed.value = false;
  wordExportPathConfirmed.value = false;
  exportPackageStatus.value = "";
  exportMediaStatus.value = "";
  exportWordStatus.value = "";
  isExportPackageRunning.value = false;
  isExportMediaRunning.value = false;
  isExportWordRunning.value = false;
}

function closeExportDialog() {
  isExportDialogOpen.value = false;
}

function closeSettingsDialog() {
  isSettingsDialogOpen.value = false;
}

function closeEntityCreateDialog() {
  entityCreateDialog.value = null;
}

function closeChildFolderProjectTransferDialog() {
  childFolderProjectTransferDialog.value = null;
}

function closeRenameDialog() {
  renameDialog.value = null;
}

function closeMoveDialog() {
  moveDialog.value = null;
}

function closeDeleteDialog() {
  deleteDialog.value = null;
}

function closePermanentDeleteDialog() {
  permanentDeleteDialog.value = null;
}

function closeEmptyTrashDialog() {
  emptyTrashDialog.value = false;
}

function closeRestoreTrashDialog() {
  restoreTrashDialog.value = null;
}

function closeDuplicateDetectionDeleteDialog() {
  duplicateDetectionDeleteDialog.value = null;
}

async function persistWorkspaceSettingsIfNeeded() {
  if (!isWorkspaceBackendAvailable.value || !isWorkspacePersistenceReady.value) {
    return false;
  }

  const serializedSnapshot = serializeWorkspaceSnapshot(workspace.value, currentViewSettings());
  if (serializedSnapshot !== lastPersistedWorkspace) {
    await flushWorkspaceSave(serializedSnapshot);
  }

  return isWorkspaceBackendAvailable.value;
}

function requestDialogQuickClose(action: DialogQuickCloseAction) {
  if (dialogQuickCloseEnabled.value) {
    action();
    return;
  }

  if (dialogQuickClosePrompted.value || pendingDialogQuickCloseAction.value) {
    return;
  }

  pendingDialogQuickCloseAction.value = action;
}

function confirmDialogQuickClosePreference(enabled: boolean) {
  const action = pendingDialogQuickCloseAction.value;
  pendingDialogQuickCloseAction.value = null;
  dialogQuickCloseEnabled.value = enabled;
  dialogQuickClosePrompted.value = true;
  void persistWorkspaceSettingsIfNeeded();

  if (enabled) {
    action?.();
  }
}

function updateDialogQuickCloseEnabled(value: boolean) {
  dialogQuickCloseEnabled.value = value;
  dialogQuickClosePrompted.value = true;
  return persistWorkspaceSettingsIfNeeded();
}

function updateDetailOutlineDefaultOpen(value: boolean) {
  detailOutlineDefaultOpen.value = value;
  return persistWorkspaceSettingsIfNeeded();
}

function updateDeleteConfirmEnabled(value: boolean) {
  deleteConfirmEnabled.value = value;
  return persistWorkspaceSettingsIfNeeded();
}

function persistAppearanceSettings() {
  return persistWorkspaceSettingsIfNeeded();
}

async function prepareDefaultExportDirectory() {
  if (!isWorkspaceBackendAvailable.value) {
    defaultExportDirectory.value = "";
    return false;
  }

  const result = await ensureDefaultExportDirectory();
  if (!result.backendAvailable) {
    isWorkspaceBackendAvailable.value = false;
    defaultExportDirectory.value = "";
    return false;
  }

  defaultExportDirectory.value = result.path?.trim() || "";
  return true;
}

async function ensureExportDirectoryPreferenceReady() {
  const prepared = await prepareDefaultExportDirectory();
  if (!prepared || !isWorkspaceBackendAvailable.value) {
    return false;
  }

  const configuredPath = normalizeCustomExportDirectory(customExportDirectory.value);
  if (!configuredPath) {
    return true;
  }

  const result = await checkExportDirectoryExists(configuredPath);
  if (!result.backendAvailable) {
    isWorkspaceBackendAvailable.value = false;
    return false;
  }

  if (result.available) {
    return true;
  }

  customExportDirectory.value = null;
  window.alert(t("默认导出位置不可用，已切换回软件默认导出位置。"));
  await persistWorkspaceSettingsIfNeeded();
  return true;
}

async function openSettingsDialog(section: SettingsSection = "general") {
  settingsInitialSection.value = section;

  if (isWorkspaceBackendAvailable.value) {
    await ensureExportDirectoryPreferenceReady();
  }

  isSettingsDialogOpen.value = true;
}

function openAssistantManual(sectionId?: string) {
  settingsInitialManualSectionId.value = sectionId ?? "";
  void openSettingsDialog("manual");
}

function openCreatePresetFromMenu() {
  openCreateProjectPresetDialog();
}

function openManagePresetsFromMenu() {
  void openSettingsDialog("presets");
}

function openIconSettings() {
  void openSettingsDialog("icons");
}

function updateFavoriteIcons(nextIcons: string[]) {
  favoriteIcons.value = normalizeFavoriteEntityIcons(nextIcons);
}

function updateFavoriteColors(nextColors: string[]) {
  favoriteColors.value = normalizeFavoriteEntityColors(nextColors);
}

async function chooseCustomExportDirectory() {
  if (!isWorkspaceBackendAvailable.value) {
    return;
  }

  const ready = await ensureExportDirectoryPreferenceReady();
  if (!ready) {
    return;
  }

  const selectedDir = await openDialog({
    title: t("选择默认导出位置"),
    directory: true,
    multiple: false,
    defaultPath: activeExportDirectory.value || undefined,
  });
  const outputDir = Array.isArray(selectedDir) ? selectedDir[0] ?? null : selectedDir;
  if (!outputDir) {
    return;
  }

  customExportDirectory.value = outputDir.trim();
}

function resetCustomExportDirectory() {
  customExportDirectory.value = null;
}

async function ensureWorkspaceSavedForExport() {
  return persistWorkspaceSettingsIfNeeded();
}

async function openExportDialog(targets = toolbarExportTargets.value) {
  const nextTargets = targets.filter((target) => batchSelectionTargetExists(target));
  if (!nextTargets.length || !isWorkspaceBackendAvailable.value) {
    return;
  }

  exportDialogTargets.value = nextTargets;
  resetExportDialogState();
  const ready = await ensureExportDirectoryPreferenceReady();
  if (!ready) {
    return;
  }
  syncDefaultExportTargets();
  isExportDialogOpen.value = true;
}

function openCurrentProjectExportDialog() {
  void openExportDialog(currentRecordExportTargets.value);
}

function openProjectExportDialog(recordId: string) {
  void openExportDialog([{ kind: "project", id: recordId }]);
}

async function choosePackageExportPath() {
  const targets = currentExportTargets.value;
  if (!targets.length || !isWorkspaceBackendAvailable.value) {
    return false;
  }

  if (isSeparatePackageExport.value) {
    const selectedDir = await openDialog({
      title: t("导出"),
      directory: true,
      multiple: false,
      defaultPath: resolveExportBaseDirectory() || undefined,
    });
    const outputDir = Array.isArray(selectedDir) ? selectedDir[0] ?? null : selectedDir;
    if (!outputDir) {
      return false;
    }

    exportPackagePath.value = outputDir.trim();
    packageExportPathConfirmed.value = true;
    return true;
  }

  const suggestedPath = targets.length > 1
    ? buildDefaultPackageExportPathForBase(
        resolveExportBaseDirectory(),
        exportDialogTitle.value,
        t("工程包"),
      )
    : exportTargetPackagePath(targets[0], resolveExportBaseDirectory());
  const selectedPath = await saveDialog({
    title: t("导出"),
    defaultPath: suggestedPath,
    filters: [{ name: "A-Ctrl", extensions: ["actrl"] }],
  });
  if (!selectedPath) {
    return false;
  }

  exportPackagePath.value = withFileExtension(selectedPath, ".actrl");
  packageExportPathConfirmed.value = true;
  return true;
}

async function chooseMediaExportPath() {
  const targets = currentExportTargets.value;
  if (!targets.length || !isWorkspaceBackendAvailable.value) {
    return false;
  }

  const baseDirectory = resolveExportBaseDirectory();
  const selectedDir = await openDialog({
    title: t("导出媒体"),
    directory: true,
    multiple: false,
    defaultPath: baseDirectory || undefined,
  });
  const outputDir = Array.isArray(selectedDir) ? selectedDir[0] ?? null : selectedDir;
  if (!outputDir) {
    return false;
  }

  if (targets.length > 1) {
    exportMediaPath.value = outputDir.trim();
  } else {
    exportMediaPath.value = joinPath(
      outputDir,
      buildDefaultMediaExportPath(
        exportTargetTitle(targets[0]),
        exportTargetModel(targets[0]),
        exportMediaScope.value,
      ).split(/[/\\]/).pop() || buildExportEntityName(exportTargetTitle(targets[0]), exportTargetModel(targets[0])),
    );
  }
  mediaExportPathConfirmed.value = true;
  return true;
}

async function chooseWordExportPath() {
  const targets = currentExportTargets.value;
  if (!targets.length || !isWorkspaceBackendAvailable.value) {
    return false;
  }

  const records = uniqueExportRecords(targets);
  if (records.length > 1) {
    const selectedDir = await openDialog({
      title: t("导出 Word"),
      directory: true,
      multiple: false,
      defaultPath: resolveExportBaseDirectory() || undefined,
    });
    const outputDir = Array.isArray(selectedDir) ? selectedDir[0] ?? null : selectedDir;
    if (!outputDir) {
      return false;
    }

    exportWordPath.value = outputDir.trim();
    wordExportPathConfirmed.value = true;
    return true;
  }

  const record = records[0];
  if (!record) {
    return false;
  }

  const selectedPath = await saveDialog({
    title: t("导出 Word"),
    defaultPath: buildDefaultWordExportPath(record.title, record.model),
    filters: [{ name: "Word", extensions: ["docx"] }],
  });
  if (!selectedPath) {
    return false;
  }

  exportWordPath.value = withFileExtension(selectedPath, ".docx");
  wordExportPathConfirmed.value = true;
  return true;
}

async function chooseSystemPackageExportPath() {
  if (!isWorkspaceBackendAvailable.value) {
    return null;
  }

  const ready = await ensureExportDirectoryPreferenceReady();
  if (!ready) {
    return null;
  }

  const selectedPath = await saveDialog({
    title: t("导出"),
    defaultPath: buildDefaultPackageExportPathForBase(
      resolveExportBaseDirectory(),
      "A-Ctrl 全量导出",
      "workspace",
    ),
    filters: [{ name: "A-Ctrl", extensions: ["actrl"] }],
  });
  return selectedPath ? withFileExtension(selectedPath, ".actrl") : null;
}

async function chooseSystemReadableExportParentDirectory() {
  if (!isWorkspaceBackendAvailable.value) {
    return null;
  }

  const ready = await ensureExportDirectoryPreferenceReady();
  if (!ready) {
    return null;
  }

  const selectedDir = await openDialog({
    title: t("导出"),
    directory: true,
    multiple: false,
    defaultPath: resolveExportBaseDirectory() || undefined,
  });
  const outputDir = Array.isArray(selectedDir) ? selectedDir[0] ?? null : selectedDir;
  return outputDir?.trim() || null;
}

async function runExportWithProgress<T>(
  taskId: string,
  kind: "package" | "media",
  onProgress: (payload: ExportProgressPayload) => void,
  action: () => Promise<T>,
) {
  const unlisten = await listen<ExportProgressPayload>(EXPORT_PROGRESS_EVENT, (event) => {
    const payload = event.payload;
    if (payload.taskId !== taskId || payload.kind !== kind) {
      return;
    }

    onProgress(payload);
  });

  try {
    return await action();
  } finally {
    unlisten();
  }
}

function recordsForExportTarget(target: ContextEntityTarget) {
  if (target.kind === "folder") {
    return recordsForFolder(target.id);
  }

  if (target.kind === "collection") {
    return activeRecordsForSession(target.id);
  }

  const record = recordMap.value.get(target.id);
  return record && record.status !== "trash" ? [record] : [];
}

function uniqueExportRecords(targets: ContextEntityTarget[]) {
  const records: GenerationRecord[] = [];
  const usedIds = new Set<string>();

  for (const target of targets) {
    for (const record of recordsForExportTarget(target)) {
      if (usedIds.has(record.id)) {
        continue;
      }

      usedIds.add(record.id);
      records.push(record);
    }
  }

  return records;
}

async function handleSystemPackageExport() {
  if (isSystemPackageExportRunning.value || isSystemReadableExportRunning.value || !isWorkspaceBackendAvailable.value) {
    return;
  }

  const target = systemPackageExportTarget(systemExportIncludeTrash.value);
  if (!target) {
    systemExportStatus.value = t("没有可导出的项目");
    systemExportProgress.value = 0;
    return;
  }

  const outputPath = await chooseSystemPackageExportPath();
  if (!outputPath) {
    return;
  }

  isSystemPackageExportRunning.value = true;
  systemExportProgress.value = 0;
  systemExportStatus.value = "";
  systemExportPath.value = "";

  try {
    const ready = await ensureWorkspaceSavedForExport();
    if (!ready) {
      systemExportStatus.value = t("导出失败");
      systemExportProgress.value = 0;
      return;
    }

    const taskId = createExportTaskId("package");
    const result = await runExportWithProgress(
      taskId,
      "package",
      (payload) => {
        systemExportProgress.value = clampProgress(payload.percent);
      },
      () => exportPersistedEntityPackage(target, outputPath, taskId),
    );

    if (!result.backendAvailable) {
      isWorkspaceBackendAvailable.value = false;
      systemExportStatus.value = t("导出失败");
      systemExportProgress.value = 0;
      return;
    }

    if (!result.exported) {
      systemExportStatus.value = result.errorMessage?.trim() || t("导出失败");
      systemExportProgress.value = 0;
      return;
    }

    systemExportProgress.value = 100;
    systemExportPath.value = result.path?.trim() || outputPath;
    systemExportStatus.value = t("已导出到 {path}", { path: systemExportPath.value });
  } finally {
    isSystemPackageExportRunning.value = false;
  }
}

async function handleSystemReadableExport() {
  if (isSystemReadableExportRunning.value || isSystemPackageExportRunning.value || !isWorkspaceBackendAvailable.value) {
    return;
  }

  const entries = buildSystemReadableExportEntries(systemExportIncludeTrash.value);
  if (!entries.length) {
    systemExportStatus.value = t("没有可导出的项目");
    systemExportProgress.value = 0;
    return;
  }

  const parentDirectory = await chooseSystemReadableExportParentDirectory();
  if (!parentDirectory) {
    return;
  }

  isSystemReadableExportRunning.value = true;
  systemExportProgress.value = 0;
  systemExportStatus.value = "";
  systemExportPath.value = "";

  try {
    const ready = await ensureWorkspaceSavedForExport();
    if (!ready) {
      systemExportStatus.value = t("导出失败");
      systemExportProgress.value = 0;
      return;
    }

    const preparedDirectory = await prepareUniqueExportDirectory(
      parentDirectory,
      systemReadableExportRootName(),
    );
    if (!preparedDirectory.backendAvailable) {
      isWorkspaceBackendAvailable.value = false;
      systemExportStatus.value = t("导出失败");
      systemExportProgress.value = 0;
      return;
    }

    const rootPath = preparedDirectory.path;
    if (!preparedDirectory.prepared || !rootPath) {
      systemExportStatus.value = t("导出失败");
      systemExportProgress.value = 0;
      return;
    }

    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      const projectDir = joinPath(rootPath, ...entry.segments);
      const wordFileName = reserveUniqueExportName(`${resolveTitle(entry.record.title)}.docx`, new Set<string>(), {
        extension: ".docx",
      });
      const document = buildDetailWordExportDocument(entry.record, {
        folderPath: entry.folderPath,
        collectionTitle: entry.collectionTitle,
        formatFullDate,
        formatRelativeDate,
      });
      const wordResult = await exportDetailWordDocument(document, joinPath(projectDir, wordFileName));
      if (!wordResult.backendAvailable) {
        isWorkspaceBackendAvailable.value = false;
        systemExportStatus.value = t("导出失败");
        systemExportProgress.value = 0;
        return;
      }

      if (!wordResult.exported) {
        systemExportStatus.value = wordResult.errorMessage?.trim() || t("导出失败");
        systemExportProgress.value = 0;
        return;
      }

      const mediaResult = await exportPersistedRecordMedia(entry.record.id, "all", projectDir);
      if (!mediaResult.backendAvailable) {
        isWorkspaceBackendAvailable.value = false;
        systemExportStatus.value = t("导出失败");
        systemExportProgress.value = 0;
        return;
      }

      if (!mediaResult.exported) {
        systemExportStatus.value = mediaResult.errorMessage?.trim() || t("导出失败");
        systemExportProgress.value = 0;
        return;
      }

      systemExportProgress.value = clampProgress(((index + 1) / entries.length) * 100);
    }

    systemExportProgress.value = 100;
    systemExportPath.value = rootPath;
    systemExportStatus.value = t("已导出到 {path}", { path: rootPath });
  } finally {
    isSystemReadableExportRunning.value = false;
  }
}

async function handleExportPackage() {
  const targets = currentExportTargets.value;
  if (!targets.length || isExportPackageRunning.value || !isWorkspaceBackendAvailable.value) {
    return;
  }

  if (!exportPackagePath.value.trim()) {
    const selected = await choosePackageExportPath();
    if (!selected) {
      return;
    }
  }

  isExportPackageRunning.value = true;
  exportPackageProgress.value = 0;
  exportPackageStatus.value = "";

  try {
    exportPackageProgress.value = 5;
    const ready = await ensureWorkspaceSavedForExport();
    if (!ready || !currentExportTargets.value.length) {
      exportPackageStatus.value = t("导出失败");
      exportPackageProgress.value = 0;
      return;
    }

    const currentTargets = currentExportTargets.value;
    if (isSeparatePackageExport.value) {
      const outputDir = exportPackagePath.value;
      const usedPaths = new Set<string>();
      const date = new Date();
      for (let index = 0; index < currentTargets.length; index += 1) {
        const target = currentTargets[index];
        const outputPath = uniqueExportFileNamePath(
          separatePackageFileNameForTarget(target, date),
          outputDir,
          usedPaths,
        );
        const result = await exportPersistedEntityPackage(
          {
            scope: exportPackageScopeForTarget(target),
            targetId: target.id,
          },
          outputPath,
        );
        if (!result.backendAvailable) {
          isWorkspaceBackendAvailable.value = false;
          exportPackageStatus.value = t("导出失败");
          exportPackageProgress.value = 0;
          return;
        }

        if (!result.exported) {
          exportPackageStatus.value = result.errorMessage?.trim() || t("导出失败");
          exportPackageProgress.value = 0;
          return;
        }

        exportPackageProgress.value = clampProgress(((index + 1) / currentTargets.length) * 100);
      }

      exportPackagePath.value = outputDir;
      exportPackageProgress.value = 100;
      exportPackageStatus.value = t("已导出到 {path}", { path: outputDir });
      return;
    }

    const packageTarget = exportPackageTargetForTargets(currentTargets);
    const outputPath = exportPackagePath.value;
    const taskId = createExportTaskId("package");
    const result = await runExportWithProgress(
      taskId,
      "package",
      (payload) => {
        exportPackageProgress.value = clampProgress(payload.percent);
        if (payload.outputPath?.trim()) {
          exportPackagePath.value = payload.outputPath.trim();
        }
      },
      () => exportPersistedEntityPackage(
        packageTarget,
        outputPath,
        taskId,
      ),
    );
    if (!result.backendAvailable) {
      isWorkspaceBackendAvailable.value = false;
      exportPackageStatus.value = t("导出失败");
      exportPackageProgress.value = 0;
      return;
    }

    if (!result.exported) {
      exportPackageStatus.value = result.errorMessage?.trim() || t("导出失败");
      exportPackageProgress.value = 0;
      return;
    }

    exportPackagePath.value = result.path?.trim() || outputPath;
    exportPackageProgress.value = 100;
    exportPackageStatus.value = t("已导出到 {path}", { path: exportPackagePath.value });
  } finally {
    isExportPackageRunning.value = false;
    packageExportPathConfirmed.value = false;
  }
}

async function handleExportMedia(scope: ExportMediaScope) {
  const targets = currentExportTargets.value;
  if (!targets.length || isExportMediaRunning.value || !isWorkspaceBackendAvailable.value) {
    return;
  }

  exportMediaScope.value = scope;
  if (!exportMediaPath.value.trim()) {
    const selected = await chooseMediaExportPath();
    if (!selected) {
      return;
    }
  }

  isExportMediaRunning.value = true;
  exportMediaProgress.value = 0;
  exportMediaStatus.value = "";

  try {
    exportMediaProgress.value = 5;
    const ready = await ensureWorkspaceSavedForExport();
    if (!ready || !currentExportTargets.value.length) {
      exportMediaStatus.value = t("导出失败");
      exportMediaProgress.value = 0;
      return;
    }

    const currentTargets = currentExportTargets.value;
    const outputDir = exportMediaPath.value;
    const records = uniqueExportRecords(currentTargets);
    if (!records.length) {
      exportMediaStatus.value = t("导出失败");
      exportMediaProgress.value = 0;
      return;
    }

    if (records.length > 1) {
      let exportedFileCount = 0;
      const date = new Date();
      const usedNames = new Set<string>();
      for (let index = 0; index < records.length; index += 1) {
        const record = records[index];
        const baseName = buildExportEntityName(record.title, record.model, date);
        let folderName = baseName;
        let nameIndex = 2;
        while (usedNames.has(folderName.toLowerCase())) {
          folderName = `${baseName}-${nameIndex}`;
          nameIndex += 1;
        }
        usedNames.add(folderName.toLowerCase());

        const result = await exportPersistedRecordMedia(record.id, scope, joinPath(outputDir, folderName));
        if (!result.backendAvailable) {
          isWorkspaceBackendAvailable.value = false;
          exportMediaStatus.value = t("导出失败");
          exportMediaProgress.value = 0;
          return;
        }

        if (!result.exported) {
          exportMediaStatus.value = result.errorMessage?.trim() || t("导出失败");
          exportMediaProgress.value = 0;
          return;
        }

        exportedFileCount += result.exportedFileCount;
        exportMediaProgress.value = clampProgress(((index + 1) / records.length) * 100);
      }

      exportMediaPath.value = outputDir;
      exportMediaProgress.value = 100;
      exportMediaStatus.value = t("已导出 {count} 个文件到 {path}", { count: exportedFileCount, path: outputDir });
      return;
    }

    const record = records[0];
    const taskId = createExportTaskId("media");
    const result = await runExportWithProgress(
      taskId,
      "media",
      (payload) => {
        exportMediaProgress.value = clampProgress(payload.percent);
        if (payload.outputPath?.trim()) {
          exportMediaPath.value = payload.outputPath.trim();
        }
      },
      () => exportPersistedRecordMedia(record.id, scope, outputDir, taskId),
    );
    if (!result.backendAvailable) {
      isWorkspaceBackendAvailable.value = false;
      exportMediaStatus.value = t("导出失败");
      exportMediaProgress.value = 0;
      return;
    }

    if (!result.exported) {
      exportMediaStatus.value = result.errorMessage?.trim() || t("导出失败");
      exportMediaProgress.value = 0;
      return;
    }

    exportMediaPath.value = result.path?.trim() || outputDir;
    exportMediaProgress.value = 100;
    exportMediaStatus.value = t("已导出 {count} 个文件到 {path}", { count: result.exportedFileCount, path: exportMediaPath.value });
  } finally {
    isExportMediaRunning.value = false;
    mediaExportPathConfirmed.value = false;
  }
}

async function handleExportWord() {
  const targets = currentExportTargets.value;
  if (!targets.length || isExportWordRunning.value || !isWorkspaceBackendAvailable.value) {
    return;
  }

  if (!exportWordPath.value.trim()) {
    const selected = await chooseWordExportPath();
    if (!selected) {
      return;
    }
  }

  isExportWordRunning.value = true;
  exportWordProgress.value = 0;
  exportWordStatus.value = "";

  try {
    const currentTargets = currentExportTargets.value;
    const records = uniqueExportRecords(currentTargets);
    if (!records.length) {
      exportWordStatus.value = t("导出失败");
      exportWordProgress.value = 0;
      return;
    }

    if (records.length > 1) {
      const outputDir = exportWordPath.value;
      const usedPaths = new Set<string>();
      const date = new Date();
      for (let index = 0; index < records.length; index += 1) {
        const record = records[index];
        const fileName = `${buildExportEntityName(record.title, record.model, date)}.docx`;
        const outputPath = uniqueExportFileNamePath(fileName, outputDir, usedPaths, ".docx");
        const document = buildDetailWordExportDocument(record, {
          folderPath: folderPathForRecord(record),
          collectionTitle: collectionTitleForRecord(record),
          formatFullDate,
          formatRelativeDate,
        });
        const result = await exportDetailWordDocument(document, outputPath);
        if (!result.backendAvailable) {
          isWorkspaceBackendAvailable.value = false;
          exportWordStatus.value = t("导出失败");
          exportWordProgress.value = 0;
          return;
        }

        if (!result.exported) {
          exportWordStatus.value = result.errorMessage?.trim() || t("导出失败");
          exportWordProgress.value = 0;
          return;
        }

        exportWordProgress.value = clampProgress(((index + 1) / records.length) * 100);
      }

      exportWordPath.value = outputDir;
      exportWordProgress.value = 100;
      exportWordStatus.value = t("已导出到 {path}", { path: outputDir });
      return;
    }

    const record = records[0];
    const outputPath = withFileExtension(exportWordPath.value, ".docx");
    const document = buildDetailWordExportDocument(record, {
      folderPath: folderPathForRecord(record),
      collectionTitle: collectionTitleForRecord(record),
      formatFullDate,
      formatRelativeDate,
    });
    const result = await exportDetailWordDocument(document, outputPath);
    if (!result.backendAvailable) {
      isWorkspaceBackendAvailable.value = false;
      exportWordStatus.value = t("导出失败");
      exportWordProgress.value = 0;
      return;
    }

    if (!result.exported) {
      exportWordStatus.value = result.errorMessage?.trim() || t("导出失败");
      exportWordProgress.value = 0;
      return;
    }

    exportWordPath.value = result.path?.trim() || outputPath;
    exportWordProgress.value = 100;
    exportWordStatus.value = t("已导出到 {path}", { path: exportWordPath.value });
  } finally {
    isExportWordRunning.value = false;
    wordExportPathConfirmed.value = false;
  }
}

async function openProjectFolder(recordId: string) {
  if (!recordMap.value.has(recordId) || !isWorkspaceBackendAvailable.value) {
    return;
  }

  const serializedSnapshot = serializeWorkspaceSnapshot(workspace.value, currentViewSettings());
  if (serializedSnapshot !== lastPersistedWorkspace) {
    await flushWorkspaceSave(serializedSnapshot);
  }

  await openPersistedRecordFolder(recordId);
}

async function openCurrentProjectFolder() {
  if (!activeProjectRecord.value) {
    return;
  }

  await openProjectFolder(activeProjectRecord.value.id);
}

function createProjectFromPayload(payload: AddProjectSubmitPayload) {
  const createdAt = payload.createdAt || new Date().toISOString();
  const targetSessionId = addProjectTargetSessionId.value;
  const targetFolderId = addProjectTargetFolderId.value;
  let sessionId = "";

  if (targetSessionId) {
    const session = sessionMap.value.get(targetSessionId);
    if (!session || session.status === "trash") {
      return null;
    }

    sessionId = session.id;
    session.model = payload.model.trim() || session.model;
    session.platform = payloadText(payload.platform) || session.platform;
  } else {
    if (!targetFolderId || !leafFolderIds.value.has(targetFolderId)) {
      return null;
    }

    const projectId = ensureProjectBucket(targetFolderId);
    if (!projectId) {
      return null;
    }

    sessionId = makeRuntimeId("session");
    const session: SessionFolder = {
      id: sessionId,
      projectId,
      title: "",
      createdAt,
      order: nextSessionOrder(projectId),
      model: payload.model.trim() || t("未指定模型"),
      platform: payloadText(payload.platform),
      note: "",
      status: "draft",
    };

    workspace.value.sessions.unshift(session);
  }

  const outputAssets = payload.resultAssets.map((asset) => toOutputAttachment(asset));
  const referenceAssets = payload.promptAssets.map((asset) => toReferenceAttachment(asset));
  const formFields = buildFormFieldsFromPayload(payload);
  const extraFields = buildExtraFieldsFromPayload(payload);
  const detailLayout = buildDetailLayoutFromPayload(payload, formFields, referenceAssets.length > 0);
  const hasWarnings =
    outputAssets.some((asset) => asset.status === "expiring") ||
    referenceAssets.some((asset) => asset.status === "expiring");

  const record: GenerationRecord = {
    id: makeRuntimeId("record"),
    sessionId,
    title: payload.title.trim() || t("未命名项目"),
    icon: payload.icon.trim() || undefined,
    iconColor: normalizeEntityIconColor(payload.iconColor),
    createdAt,
    order: nextRecordOrder(sessionId),
    lastViewedAt: new Date().toISOString(),
    model: payload.model.trim() || t("未指定模型"),
    platform: payloadText(payload.platform),
    requestId: payloadText(payload.requestId),
    prompt: payloadText(payload.prompt),
    seed: "",
    duration: payloadText(payload.duration),
    generationElapsed: optionalPayloadText(payload.generationElapsed),
    costUsd: payloadCostUsd(payload),
    costLabel: payloadText(payload.costLabel),
    statusCode: optionalPayloadText(payload.statusCode),
    endpoint: optionalPayloadText(payload.endpoint),
    runnerId: optionalPayloadText(payload.runnerId),
    authMethod: undefined,
    sourceAccount: optionalPayloadText(payload.sourceAccount),
    jsonPayload: optionalPayloadText(payload.jsonPayload),
    importSource: optionalPayloadText(payload.importSource),
    fieldLabels: buildFieldLabelsFromPayload(payload),
    tags: [],
    status: hasWarnings ? "needs_review" : "draft",
    poster: {
      background: buildPosterBackground(payload.model, outputAssets[0]?.kind ?? null),
      glow: "",
      label: payload.model.trim() || payload.title.trim() || t("新项目"),
    },
    inputs: referenceAssets,
    outputs: outputAssets,
    detailLayout,
    formFields,
    extraFields,
    notes: "",
  };

  workspace.value.records.unshift(record);
  trackPendingAssetImports(record.id, ensureBackgroundAssetImports(record, payload.pendingAssetImports));
  syncSessionAfterRecordChanges(sessionId);
  const createdFolderId = targetSessionId ? folderIdForCollection(targetSessionId) ?? targetFolderId : targetFolderId;
  if (createdFolderId) {
    rememberRecentProjectTarget(
      targetSessionId ? projectTargetValueForCollection(targetSessionId) : projectTargetValueForFolder(createdFolderId),
    );
  }

  const targetPaneId = isCompareViewOpen.value ? addProjectSourcePaneId.value ?? activeComparePaneId.value : null;
  if (targetPaneId) {
    focusProjectForPane(targetPaneId, record.id, true);
  } else {
    if (createdFolderId) {
      focusProjectFolder(createdFolderId);
    }
    selectedCollectionId.value = null;
    selectedRecordId.value = record.id;
    if (targetSessionId) {
      selectedCollectionId.value = targetSessionId;
      expandCollection(targetSessionId);
    }
    isSecondCollapsed.value = false;
  }
  return record;
}

function resetAddProjectDialogState() {
  isAddProjectDialogOpen.value = false;
  addProjectTargetFolderId.value = null;
  addProjectTargetSessionId.value = null;
  addProjectSourcePaneId.value = null;
  addProjectInitialValue.value = null;
  addProjectSelectedPresetId.value = null;
}

function finishImportBatchCurrentItem() {
  const activeId = activeImportBatchItemId.value;
  if (!activeId) {
    resetAddProjectDialogState();
    clearImportBatchQueue();
    return;
  }

  const activeIndex = importBatchQueue.value.findIndex((item) => item.id === activeId);
  importBatchQueue.value = importBatchQueue.value.filter((item) => item.id !== activeId);
  const nextItem = importBatchQueue.value[Math.min(Math.max(activeIndex, 0), importBatchQueue.value.length - 1)] ?? null;
  if (!nextItem) {
    resetAddProjectDialogState();
    clearImportBatchQueue();
    return;
  }

  setActiveImportBatchItem(nextItem.id);
}

function shouldSkipDuplicateImportItem(id: string, payload: AddProjectSubmitPayload) {
  if (!payload.importSource && !importBatchQueue.value.length && !addProjectInitialValue.value) {
    return false;
  }

  const duplicateMatches = exactDuplicateMatchesForImportPayload(id, payload);
  if (!duplicateMatches.length) {
    return false;
  }

  return window.confirm(t("检测到重复项目，是否跳过这次导入？"));
}

function submitAddProject(payload: AddProjectSubmitPayload) {
  const importItemId = activeImportBatchItemId.value ?? "incoming-import";
  if (shouldSkipDuplicateImportItem(importItemId, payload)) {
    if (importBatchQueue.value.length) {
      finishImportBatchCurrentItem();
      return;
    }

    resetAddProjectDialogState();
    return;
  }

  const record = createProjectFromPayload(payload);
  if (!record) {
    return;
  }

  if (importBatchQueue.value.length) {
    finishImportBatchCurrentItem();
    return;
  }

  resetAddProjectDialogState();
}

function importBatchItemsAfterDuplicateConfirmation() {
  const keptItems: ImportBatchQueueItem[] = [];
  const skippedItems: ImportBatchQueueItem[] = [];
  const acceptedCandidates = [...workspaceDuplicateCandidates.value];

  for (const item of importBatchQueue.value) {
    const candidate = duplicateCandidateForImportPayload(item.id, item.draft);
    const duplicateMatches = findExactDuplicateMatches(candidate, acceptedCandidates);
    if (duplicateMatches.length) {
      skippedItems.push(item);
      continue;
    }

    keptItems.push(item);
    acceptedCandidates.push(candidate);
  }

  if (!skippedItems.length) {
    return importBatchQueue.value;
  }

  return window.confirm(t("检测到重复项目，是否跳过重复项？"))
    ? keptItems
    : importBatchQueue.value;
}

function submitImportBatch() {
  if (!importBatchQueue.value.length) {
    return;
  }

  captureActiveImportBatchDraft();
  const drafts = [...importBatchItemsAfterDuplicateConfirmation().map((item) => item.draft)];
  for (const draft of drafts) {
    createProjectFromPayload(draft);
  }

  resetAddProjectDialogState();
  clearImportBatchQueue();
}

function submitEditProject(payload: AddProjectSubmitPayload) {
  const recordId = editingRecordId.value;
  if (!recordId) {
    return;
  }

  const record = recordMap.value.get(recordId);
  if (!record) {
    closeEditProjectDialog();
    return;
  }

  const outputAssets = payload.resultAssets.map((asset) => toOutputAttachment(asset));
  const referenceAssets = payload.promptAssets.map((asset) => toReferenceAttachment(asset));
  const nextModel = payload.model.trim() || t("未指定模型");

  record.title = payload.title.trim() || t("未命名项目");
  record.icon = payload.icon.trim() || undefined;
  record.iconColor = normalizeEntityIconColor(payload.iconColor);
  record.createdAt = payload.createdAt || record.createdAt;
  record.model = nextModel;
  record.platform = payloadText(payload.platform);
  record.requestId = payloadText(payload.requestId);
  record.prompt = payloadText(payload.prompt);
  record.duration = payloadText(payload.duration);
  record.generationElapsed = optionalPayloadText(payload.generationElapsed);
  record.costUsd = payloadText(payload.costLabel) ? payloadCostUsd(payload, record.costUsd) : 0;
  record.costLabel = payloadText(payload.costLabel);
  record.statusCode = optionalPayloadText(payload.statusCode);
  record.endpoint = optionalPayloadText(payload.endpoint);
  record.runnerId = optionalPayloadText(payload.runnerId);
  record.authMethod = undefined;
  record.sourceAccount = optionalPayloadText(payload.sourceAccount);
  record.jsonPayload = optionalPayloadText(payload.jsonPayload);
  record.fieldLabels = buildFieldLabelsFromPayload(payload);
  record.inputs = referenceAssets;
  record.outputs = outputAssets;
  const formFields = buildFormFieldsFromPayload(payload);
  record.detailLayout = buildDetailLayoutFromPayload(payload, formFields, referenceAssets.length > 0);
  record.formFields = formFields;
  record.extraFields = buildExtraFieldsFromPayload(payload);
  record.poster = {
    background: buildPosterBackground(nextModel, outputAssets[0]?.kind ?? null),
    glow: "",
    label: nextModel || record.title,
  };

  const session = sessionMap.value.get(record.sessionId);
  if (session && !isCollectionSession(session.id)) {
    session.createdAt = record.createdAt;
    session.model = nextModel;
    session.platform = record.platform;
  }

  syncSessionAfterRecordChanges(record.sessionId);
  trackPendingAssetImports(record.id, ensureBackgroundAssetImports(record, payload.pendingAssetImports));
  if (isCompareViewOpen.value) {
    focusProjectForPane(activeComparePaneId.value, record.id);
  } else {
    selectedRecordId.value = record.id;
    isSecondCollapsed.value = false;
  }
  closeEditProjectDialog();
}

function isRecordStarred(record: GenerationRecord | null | undefined) {
  return !!record?.starredAt;
}

function setProjectStar(recordId: string, starred: boolean) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return;
  }

  if (starred) {
    record.starredAt = record.starredAt || new Date().toISOString();
    return;
  }

  delete record.starredAt;
}

function toggleProjectStar(recordId: string) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return;
  }

  setProjectStar(recordId, !isRecordStarred(record));
}

function toggleProjectStarFromContextMenu() {
  if (!contextMenu.value || contextMenu.value.target.kind !== "project") {
    return;
  }

  const recordId = contextMenu.value.target.id;
  closeContextMenu();
  toggleProjectStar(recordId);
}

function markRecordViewed(recordId: string) {
  const record = workspace.value.records.find((item) => item.id === recordId);
  if (!record) {
    return;
  }

  record.lastViewedAt = new Date().toISOString();
}

function selectView(view: LibraryView) {
  if (view === "trash") {
    purgeExpiredTrashItems();
  }

  activeToolbarScope.value = "nav";
  sidebarMode.value = view;
  selectedFolderId.value = null;
  selectedCollectionId.value = null;
  selectedRecordId.value = null;
  isSecondCollapsed.value = view === "all";
}

function handleFocusFolder(folderId: string) {
  if (activeView.value === "trash" && isUncategorizedFolderId(folderId)) {
    selectedFolderId.value = folderId;
    selectedCollectionId.value = null;
    selectedRecordId.value = null;
    return;
  }

  if (activeView.value === "trash" && isFolderTrashed(folderId)) {
    selectedFolderId.value = folderId;
    selectedCollectionId.value = null;
    selectedRecordId.value = null;
    return;
  }

  focusFolder(folderId);
}

function focusFolder(folderId: string) {
  isAssetReuseViewOpen.value = false;
  closeDuplicateDetectionDialog();
  activeToolbarScope.value = "nav";
  sidebarMode.value = "folder";
  selectedFolderId.value = folderId;
  selectedCollectionId.value = null;
  selectedRecordId.value = null;
  isSecondCollapsed.value = !leafFolderIds.value.has(folderId);
}

function focusCollection(collectionId: string) {
  isAssetReuseViewOpen.value = false;
  closeDuplicateDetectionDialog();
  activeToolbarScope.value = "tree";
  selectedCollectionId.value = collectionId;
  selectedRecordId.value = null;
  expandCollection(collectionId);
  isSecondCollapsed.value = false;
}

function focusProject(recordId: string) {
  isAssetReuseViewOpen.value = false;
  closeDuplicateDetectionDialog();
  activeToolbarScope.value = "tree";
  const record = recordMap.value.get(recordId);
  if (!record) {
    return;
  }

  const session = sessionMap.value.get(record.sessionId);
  if (!session) {
    return;
  }

  selectedRecordId.value = recordId;
  markRecordViewed(recordId);

  const isCollection = session.title.trim().length > 0 || (recordsBySessionMap.value.get(session.id)?.length ?? 0) > 1;
  if (isCollection) {
    selectedCollectionId.value = session.id;
    expandCollection(session.id);
  } else {
    selectedCollectionId.value = null;
  }
}

function focusRecentProject(recordId: string) {
  isAssetReuseViewOpen.value = false;
  closeDuplicateDetectionDialog();
  activeToolbarScope.value = "nav";
  const record = recordMap.value.get(recordId);
  if (!record) {
    return;
  }

  const session = sessionMap.value.get(record.sessionId);
  if (!session) {
    return;
  }

  const folderId = ensureLeafFolderForProject(session.projectId);
  if (isUncategorizedFolderId(folderId)) {
    sidebarMode.value = "uncategorized";
    selectedFolderId.value = null;
  } else {
    sidebarMode.value = "folder";
    selectedFolderId.value = folderId;
  }
  selectedRecordId.value = recordId;
  selectedCollectionId.value =
    session.title.trim().length > 0 || (recordsBySessionMap.value.get(session.id)?.length ?? 0) > 1
      ? session.id
      : null;

  if (selectedCollectionId.value) {
    expandCollection(selectedCollectionId.value);
  }

  markRecordViewed(recordId);
  isNavCollapsed.value = false;
  isSecondCollapsed.value = false;
}

function paneState(paneId: WorkspacePaneId) {
  return comparePanes.value[paneId];
}

function updatePaneState(paneId: WorkspacePaneId, patch: Partial<WorkspacePaneState>) {
  comparisonViewStore.updatePane(paneId, patch);
}

function expandFolderForPane(paneId: WorkspacePaneId, folderId: string | null | undefined) {
  if (!folderId) {
    return;
  }

  const pane = paneState(paneId);
  updatePaneState(paneId, {
    collapsedFolderIds: pane.collapsedFolderIds.filter((id) => id !== folderId),
  });
}

function toggleFolderExpandedForPane(paneId: WorkspacePaneId, folderId: string) {
  const pane = paneState(paneId);
  if (pane.collapsedFolderIds.includes(folderId)) {
    expandFolderForPane(paneId, folderId);
    return;
  }

  updatePaneState(paneId, {
    collapsedFolderIds: [...pane.collapsedFolderIds, folderId],
  });
}

function expandCollectionForPane(paneId: WorkspacePaneId, collectionId: string) {
  const pane = paneState(paneId);
  if (!pane.expandedCollectionIds.includes(collectionId)) {
    updatePaneState(paneId, {
      expandedCollectionIds: [...pane.expandedCollectionIds, collectionId],
    });
  }
}

function toggleCollectionExpandedForPane(paneId: WorkspacePaneId, collectionId: string) {
  const pane = paneState(paneId);
  if (pane.expandedCollectionIds.includes(collectionId)) {
    updatePaneState(paneId, {
      expandedCollectionIds: pane.expandedCollectionIds.filter((id) => id !== collectionId),
    });
    return;
  }

  expandCollectionForPane(paneId, collectionId);
}

function activateComparePane(paneId: WorkspacePaneId) {
  comparisonViewStore.setActivePane(paneId);
  if (isSearchDrawerOpen.value) {
    syncSearchDrawerPane(paneId);
  }
}

function activateComparePaneScope(paneId: WorkspacePaneId, scope: ToolbarScope) {
  activateComparePane(paneId);
  activeToolbarScope.value = scope;
}

function toggleComparePaneNavCollapsed(paneId: WorkspacePaneId) {
  const pane = paneState(paneId);
  activateComparePaneScope(paneId, "nav");
  updatePaneState(paneId, {
    isNavCollapsed: !pane.isNavCollapsed,
  });
  syncComparePaneWidthsToViewport();
}

function toggleComparePaneSecondCollapsed(paneId: WorkspacePaneId) {
  const pane = paneState(paneId);
  if (!isProjectPaneAvailable(pane)) {
    return;
  }

  activateComparePaneScope(paneId, "tree");
  updatePaneState(paneId, {
    isSecondCollapsed: !pane.isSecondCollapsed,
  });
  syncComparePaneWidthsToViewport();
}

function selectViewForPane(paneId: WorkspacePaneId, view: LibraryView) {
  if (view === "trash") {
    purgeExpiredTrashItems();
  }

  activateComparePaneScope(paneId, "nav");
  updatePaneState(paneId, {
    sidebarMode: view,
    selectedFolderId: null,
    selectedCollectionId: null,
    selectedRecordId: null,
    isSecondCollapsed: view === "all",
  });
}

function clearFolderSelectionForPane(paneId: WorkspacePaneId) {
  const pane = paneState(paneId);
  activateComparePane(paneId);
  if (pane.sidebarMode === "folder") {
    updatePaneState(paneId, {
      selectedFolderId: null,
      selectedCollectionId: null,
      selectedRecordId: null,
      isSecondCollapsed: true,
    });
  }
}

function clearTreeSelectionForPane(paneId: WorkspacePaneId) {
  activateComparePane(paneId);
  updatePaneState(paneId, {
    selectedCollectionId: null,
    selectedRecordId: null,
  });
}

function focusFolderForPane(paneId: WorkspacePaneId, folderId: string) {
  activateComparePaneScope(paneId, "nav");
  updatePaneState(paneId, {
    sidebarMode: "folder",
    selectedFolderId: folderId,
    selectedCollectionId: null,
    selectedRecordId: null,
    isSecondCollapsed: !leafFolderIds.value.has(folderId),
  });
}

function handleFocusFolderForPane(paneId: WorkspacePaneId, folderId: string) {
  const pane = paneState(paneId);
  if (activeViewForPane(pane) === "trash" && (isUncategorizedFolderId(folderId) || isFolderTrashed(folderId))) {
    activateComparePaneScope(paneId, "nav");
    updatePaneState(paneId, {
      selectedFolderId: folderId,
      selectedCollectionId: null,
      selectedRecordId: null,
    });
    return;
  }

  focusFolderForPane(paneId, folderId);
}

function focusCollectionForPane(paneId: WorkspacePaneId, collectionId: string) {
  activateComparePane(paneId);
  activeToolbarScope.value = "tree";
  updatePaneState(paneId, {
    selectedCollectionId: collectionId,
    selectedRecordId: null,
    isSecondCollapsed: false,
  });
  expandCollectionForPane(paneId, collectionId);
}

function focusProjectForPane(paneId: WorkspacePaneId, recordId: string, revealLocation = false) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return;
  }

  const session = sessionMap.value.get(record.sessionId);
  if (!session) {
    return;
  }

  const isCollection = session.title.trim().length > 0 || (recordsBySessionMap.value.get(session.id)?.length ?? 0) > 1;
  const patch: Partial<WorkspacePaneState> = {
    selectedCollectionId: isCollection ? session.id : null,
    selectedRecordId: recordId,
    isSecondCollapsed: false,
  };

  if (revealLocation) {
    const folderId = ensureLeafFolderForProject(session.projectId);
    if (isUncategorizedFolderId(folderId)) {
      patch.sidebarMode = "uncategorized";
      patch.selectedFolderId = null;
    } else {
      patch.sidebarMode = "folder";
      patch.selectedFolderId = folderId;
    }
  }

  activateComparePane(paneId);
  activeToolbarScope.value = "tree";
  updatePaneState(paneId, patch);
  if (isCollection) {
    expandCollectionForPane(paneId, session.id);
  }
  markRecordViewed(recordId);
}

function focusRecentProjectForPane(paneId: WorkspacePaneId, recordId: string) {
  focusProjectForPane(paneId, recordId, true);
}

function openCompareView() {
  closeAssetReuseView();
  closeDuplicateDetectionDialog();
  const primaryPane = clonePrimaryPaneState();
  compareReturnPaneSnapshot.value = primaryPane;
  resetComparePaneWidths();
  comparisonViewStore.open(primaryPane);
}

function primaryPaneStateForCompareClose() {
  const activePane = paneState(activeComparePaneId.value);
  const returnPane = compareReturnPaneSnapshot.value;
  if (!returnPane) {
    return activePane;
  }

  return {
    ...activePane,
    isNavCollapsed: returnPane.isNavCollapsed,
    isSecondCollapsed: returnPane.isSecondCollapsed,
  };
}

function closeCompareView() {
  applyPrimaryPaneState(primaryPaneStateForCompareClose());
  compareReturnPaneSnapshot.value = null;
  comparisonViewStore.close();
}

function toggleCompareView() {
  if (isCompareViewOpen.value) {
    closeCompareView();
    return;
  }

  openCompareView();
}

function closeAssetReuseView() {
  const wasOpen = isAssetReuseViewOpen.value;
  isAssetReuseViewOpen.value = false;
  selectedAssetReuseOccurrenceId.value = "";
  if (wasOpen) {
    isSecondCollapsed.value = true;
  }
}

function toggleAssetReuseView() {
  if (isAssetReuseViewOpen.value) {
    closeAssetReuseView();
    return;
  }

  if (isCompareViewOpen.value) {
    closeCompareView();
  }
  closeSearchDrawer();
  closeDuplicateDetectionDialog();
  isNavCollapsed.value = false;
  selectedRecordId.value = null;
  selectedAssetReuseGroupId.value = firstAssetReuseGroup.value?.id ?? "";
  selectedAssetReuseOccurrenceId.value = "";
  isSecondCollapsed.value = !selectedAssetReuseGroupId.value;
  isAssetReuseViewOpen.value = true;
}

function focusAssetReuseOccurrence(occurrence: AssetReuseOccurrence, paneId: WorkspacePaneId | null = null) {
  if (isCompareViewOpen.value && paneId) {
    focusProjectForPane(paneId, occurrence.recordId, true);
    return;
  }

  isAssetReuseViewOpen.value = false;
  focusRecentProject(occurrence.recordId);
}

function selectAssetReuseGroup(groupId: string) {
  selectedAssetReuseGroupId.value = groupId;
  selectedAssetReuseOccurrenceId.value = "";
  selectedRecordId.value = null;
  isSecondCollapsed.value = !groupId;
}

function focusProjectForAnalysis(recordId: string) {
  const record = recordMap.value.get(recordId);
  if (!record) {
    return;
  }

  const session = sessionMap.value.get(record.sessionId);
  if (!session) {
    return;
  }

  activeToolbarScope.value = "nav";
  const folderId = ensureLeafFolderForProject(session.projectId);
  sidebarMode.value = "folder";
  selectedFolderId.value = folderId;
  selectedRecordId.value = recordId;
  markRecordViewed(recordId);

  const isCollection = session.title.trim().length > 0 || (recordsBySessionMap.value.get(session.id)?.length ?? 0) > 1;
  if (isCollection) {
    selectedCollectionId.value = session.id;
    expandCollection(session.id);
  } else {
    selectedCollectionId.value = null;
  }
}

function focusAssetReuseOccurrenceFromAnalysis(occurrence: AssetReuseOccurrence) {
  selectedAssetReuseOccurrenceId.value = occurrence.id;
  focusProjectForAnalysis(occurrence.recordId);
}

function openDuplicateDetectionDialog() {
  if (isCompareViewOpen.value) {
    closeCompareView();
  }
  closeSearchDrawer();
  closeAssetReuseView();
  isNavCollapsed.value = false;
  isSecondCollapsed.value = true;
  selectedRecordId.value = null;
  duplicateDetectionActiveKind.value = "exact";
  selectedDuplicateDetectionGroupId.value = "";
  duplicateDetectionScopeValue.value = "all";
  isDuplicateDetectionDialogOpen.value = true;
  startDuplicateDetectionScan();
}

function toggleDuplicateDetectionDialog() {
  if (isDuplicateDetectionDialogOpen.value) {
    closeDuplicateDetectionDialog();
    return;
  }

  openDuplicateDetectionDialog();
}

function closeDuplicateDetectionDialog() {
  const wasOpen = isDuplicateDetectionDialogOpen.value;
  isDuplicateDetectionDialogOpen.value = false;
  clearDuplicateDetectionScanTimer();
  isDuplicateDetectionScanning.value = false;
  if (wasOpen) {
    isSecondCollapsed.value = true;
  }
}

function focusDuplicateDetectionProject(recordId: string) {
  focusProjectForAnalysis(recordId);
}

function updateDuplicateDetectionScope(value: string) {
  duplicateDetectionScopeValue.value = value;
  selectedDuplicateDetectionGroupId.value = "";
  selectedRecordId.value = null;
  isSecondCollapsed.value = true;
  startDuplicateDetectionScan();
}

function updateDuplicateDetectionActiveKind(value: "exact" | "result") {
  duplicateDetectionActiveKind.value = value;
  selectedDuplicateDetectionGroupId.value = "";
  selectedRecordId.value = null;
  isSecondCollapsed.value = true;
}

function selectDuplicateDetectionGroup(groupId: string) {
  selectedDuplicateDetectionGroupId.value = groupId;
  selectedRecordId.value = null;
  isSecondCollapsed.value = !groupId;
}

function duplicateDetectionDeleteDialogRecord() {
  const dialog = duplicateDetectionDeleteDialog.value;
  if (!dialog) {
    return null;
  }

  return recordMap.value.get(dialog.recordId) ?? null;
}

function duplicateDetectionDeleteDialogRecordName() {
  const record = duplicateDetectionDeleteDialogRecord();
  return record ? resolveTitle(record.title) : t("未命名项目");
}

function completeDuplicateDetectionProjectDelete(recordId: string) {
  trashProject(recordId);
  startDuplicateDetectionScan();
}

function deleteDuplicateDetectionProject(recordId: string) {
  if (!deleteConfirmEnabled.value) {
    completeDuplicateDetectionProjectDelete(recordId);
    return;
  }

  duplicateDetectionDeleteDialog.value = {
    recordId,
    confirmEnabled: deleteConfirmEnabled.value,
  };
}

function submitDuplicateDetectionDeleteDialog() {
  const dialog = duplicateDetectionDeleteDialog.value;
  if (!dialog) {
    return;
  }

  deleteConfirmEnabled.value = dialog.confirmEnabled;
  const { recordId } = dialog;
  duplicateDetectionDeleteDialog.value = null;
  completeDuplicateDetectionProjectDelete(recordId);
}

function updateDuplicateDetectionDeleteDialogConfirmEnabled(value: boolean) {
  if (!duplicateDetectionDeleteDialog.value) {
    return;
  }

  duplicateDetectionDeleteDialog.value.confirmEnabled = value;
}

function updateDeleteDialogConfirmEnabled(value: boolean) {
  if (!deleteDialog.value) {
    return;
  }

  deleteDialog.value.confirmEnabled = value;
}

function updatePermanentDeleteDialogConfirmEnabled(value: boolean) {
  if (!permanentDeleteDialog.value) {
    return;
  }

  permanentDeleteDialog.value.confirmEnabled = value;
}

function openTargetInOtherPane(
  sourcePaneId: WorkspacePaneId | null,
  target: ContextEntityTarget,
  sourceSnapshot: WorkspacePaneState | null = contextMenuSourcePaneSnapshot.value,
) {
  let targetPaneId: WorkspacePaneId = "right";
  if (isCompareViewOpen.value && sourcePaneId) {
    targetPaneId = comparisonViewStore.otherPaneId(sourcePaneId);
  }

  if (!isCompareViewOpen.value) {
    const primaryPane = sourceSnapshot ?? clonePrimaryPaneState();
    compareReturnPaneSnapshot.value = primaryPane;
    resetComparePaneWidths();
    comparisonViewStore.open(primaryPane);
  }

  if (target.kind === "folder") {
    focusFolderForPane(targetPaneId, target.id);
  } else if (target.kind === "collection") {
    const folderId = folderIdForCollection(target.id);
    if (folderId) {
      focusFolderForPane(targetPaneId, folderId);
    }
    focusCollectionForPane(targetPaneId, target.id);
  } else {
    focusProjectForPane(targetPaneId, target.id, true);
  }
}

function toggleSecondCollapse() {
  if (!isSecondPaneAvailable.value) {
    return;
  }

  activeToolbarScope.value = "tree";
  isSecondCollapsed.value = !isSecondCollapsed.value;
}

function directProjectIdsForFolder(folderId: string | null | undefined) {
  if (!folderId) {
    return [];
  }

  return folderMap.value.get(folderId)?.linkedProjectIds ?? [];
}

function folderDropParentId(targetFolderId: string | null, placement: FolderDropPosition | "root") {
  if (!targetFolderId || placement === "root") {
    return null;
  }

  if (placement === "inside") {
    return targetFolderId;
  }

  return folderMap.value.get(targetFolderId)?.parentId ?? null;
}

function openFolderProjectTransferDialog(
  parentFolderId: string | null,
  action: ChildFolderProjectTransferDialogAction,
  paneId: WorkspacePaneId | null = null,
) {
  if (!parentFolderId || !directProjectIdsForFolder(parentFolderId).length) {
    return false;
  }

  childFolderProjectTransferDialog.value = {
    parentFolderId,
    action,
    paneId,
  };
  return true;
}

function requestFolderPlacementProjectTransfer(
  sourceFolderId: string,
  targetFolderId: string | null,
  placement: FolderDropPosition | "root",
  options: { clearClipboard?: boolean; paneId?: WorkspacePaneId | null } = {},
) {
  const parentFolderId = folderDropParentId(targetFolderId, placement);
  const sourceFolder = folderMap.value.get(sourceFolderId);
  if (!sourceFolder || !parentFolderId || (sourceFolder.parentId ?? null) === parentFolderId) {
    return false;
  }

  return openFolderProjectTransferDialog(
    parentFolderId,
    {
      kind: "move",
      sourceFolderId,
      targetFolderId,
      placement,
      clearClipboard: options.clearClipboard,
    },
    options.paneId ?? null,
  );
}

function requestFolderDuplicateProjectTransfer(
  sourceFolderId: string,
  parentFolderId: string | null,
  paneId: WorkspacePaneId | null = null,
) {
  return openFolderProjectTransferDialog(
    parentFolderId,
    {
      kind: "duplicate",
      sourceFolderId,
    },
    paneId,
  );
}

function transferDirectProjectsToChildFolder(parentFolderId: string, childFolderId: string) {
  const parentFolder = folderMap.value.get(parentFolderId);
  const childFolder = folderMap.value.get(childFolderId);
  if (!parentFolder || !childFolder || childFolder.parentId !== parentFolderId) {
    return;
  }

  const projectIds = [...parentFolder.linkedProjectIds];
  if (!projectIds.length) {
    return;
  }

  const childProjectIds = new Set(childFolder.linkedProjectIds);
  for (const projectId of projectIds) {
    if (!childProjectIds.has(projectId)) {
      childFolder.linkedProjectIds.push(projectId);
      childProjectIds.add(projectId);
    }
  }

  parentFolder.linkedProjectIds = [];
}

function openCreateFolderDialog(
  parentId: string | null,
  options: { transferParentProjects?: boolean; paneId?: WorkspacePaneId | null } = {},
) {
  if (options.paneId) {
    activateComparePaneScope(options.paneId, "nav");
  } else {
    activeToolbarScope.value = "nav";
  }
  entityCreateDialog.value = {
    kind: "folder",
    parentId,
    name: t("新建文件夹"),
    icon: DEFAULT_ENTITY_ICONS.folder,
    iconColor: { mode: "auto" },
    transferParentProjects: options.transferParentProjects,
    paneId: options.paneId ?? null,
  };
}

function openCreateCollectionDialog(folderId: string, options: { paneId?: WorkspacePaneId | null } = {}) {
  if (options.paneId) {
    activateComparePaneScope(options.paneId, "tree");
  } else {
    activeToolbarScope.value = "tree";
  }
  entityCreateDialog.value = {
    kind: "collection",
    folderId,
    name: t("新建集合"),
    icon: DEFAULT_ENTITY_ICONS.collection,
    iconColor: { mode: "auto" },
    paneId: options.paneId ?? null,
  };
}

function submitEntityCreateDialog(payload: { name: string; icon: string; iconColor: EntityIconColor }) {
  const state = entityCreateDialog.value;
  if (!state) {
    return;
  }

  if (state.kind === "folder") {
    const parentId = state.parentId ?? null;
    const sourcePaneId = isCompareViewOpen.value ? state.paneId ?? activeComparePaneId.value : null;
    const folder = createFolderAt(state.parentId ?? null, {
      name: payload.name,
      icon: payload.icon,
      iconColor: payload.iconColor,
      transferParentProjects: state.transferParentProjects,
      paneId: sourcePaneId,
    });
    entityCreateDialog.value = null;
    if (sourcePaneId) {
      expandFolderForPane(sourcePaneId, parentId);
      focusFolderForPane(sourcePaneId, folder.id);
    } else {
      expandFolder(parentId);
      focusFolder(folder.id);
    }
    return;
  }

  if (!state.folderId) {
    entityCreateDialog.value = null;
    return;
  }

  const sourcePaneId = isCompareViewOpen.value ? state.paneId ?? activeComparePaneId.value : null;
  const collection = createCollectionInFolder(state.folderId, {
    title: payload.name,
    icon: payload.icon,
    iconColor: payload.iconColor,
    paneId: sourcePaneId,
  });
  entityCreateDialog.value = null;
  if (collection) {
    if (sourcePaneId) {
      focusCollectionForPane(sourcePaneId, collection.id);
    } else {
      selectedCollectionId.value = collection.id;
      selectedRecordId.value = null;
      expandCollection(collection.id);
    }
  }
}

function createFolderAt(
  parentId: string | null,
  options: { transferParentProjects?: boolean; name?: string; icon?: string; iconColor?: EntityIconColor; paneId?: WorkspacePaneId | null } = {},
) {
  if (options.paneId) {
    activateComparePaneScope(options.paneId, "nav");
  } else {
    activeToolbarScope.value = "nav";
  }
  const folder: FolderNode = {
    id: makeRuntimeId("folder"),
    name: options.name?.trim() || t("新建文件夹"),
    icon: options.icon?.trim() || DEFAULT_ENTITY_ICONS.folder,
    iconColor: normalizeEntityIconColor(options.iconColor),
    parentId,
    order: nextFolderOrder(parentId),
    linkedProjectIds: [],
    status: "active",
  };

  workspace.value.folders.push(folder);
  if (parentId && options.transferParentProjects) {
    transferDirectProjectsToChildFolder(parentId, folder.id);
  }
  if (!options.paneId) {
    sidebarMode.value = "folder";
    selectedCollectionId.value = null;
    selectedRecordId.value = null;
    isSecondCollapsed.value = !leafFolderIds.value.has(folder.id);
  }
  return folder;
}

function requestCreateFolderAt(parentId: string | null, options: { paneId?: WorkspacePaneId | null } = {}) {
  if (parentId && directProjectIdsForFolder(parentId).length) {
    childFolderProjectTransferDialog.value = {
      parentFolderId: parentId,
      action: { kind: "create" },
      paneId: options.paneId ?? null,
    };
    return null;
  }

  openCreateFolderDialog(parentId, { paneId: options.paneId ?? null });
  return null;
}

function submitChildFolderProjectTransferDialog() {
  const state = childFolderProjectTransferDialog.value;
  if (!state) {
    return;
  }

  childFolderProjectTransferDialog.value = null;
  if (state.action.kind === "create") {
    openCreateFolderDialog(state.parentFolderId, {
      transferParentProjects: true,
      paneId: state.paneId ?? null,
    });
    return;
  }

  if (state.action.kind === "move") {
    const didMove = applyFolderDrop(
      {
        sourceFolderId: state.action.sourceFolderId,
        targetFolderId: state.action.targetFolderId,
        placement: state.action.placement,
      },
      { focus: !state.paneId },
    );
    if (didMove) {
      transferDirectProjectsToChildFolder(state.parentFolderId, state.action.sourceFolderId);
      if (state.paneId) {
        focusFolderForPane(state.paneId, state.action.sourceFolderId);
      }
      if (state.action.clearClipboard) {
        clipboardState.value = null;
      }
    }
    return;
  }

  const duplicatedFolder = duplicateFolderTree(state.action.sourceFolderId, state.parentFolderId);
  if (duplicatedFolder) {
    transferDirectProjectsToChildFolder(state.parentFolderId, duplicatedFolder.id);
    if (state.paneId) {
      focusFolderForPane(state.paneId, duplicatedFolder.id);
    } else {
      focusFolder(duplicatedFolder.id);
    }
  }
}

function childFolderProjectTransferDialogTitle() {
  return childFolderProjectTransferDialog.value?.action.kind === "create"
    ? t("新建二级文件夹")
    : t("确认转移项目");
}

function childFolderProjectTransferDialogBody() {
  const action = childFolderProjectTransferDialog.value?.action;
  if (action?.kind === "create") {
    return t("该文件夹已有项目。确认新建并将项目转到新建二级文件夹？");
  }

  if (action) {
    const targetFolder = folderMap.value.get(action.sourceFolderId);
    if (targetFolder) {
      return t("该文件夹已有项目。确认继续并将项目转到子文件夹「{name}」？", {
        name: folderDisplayName(targetFolder),
      });
    }
  }

  return t("该文件夹已有项目。确认继续并将项目转到目标子文件夹？");
}

function childFolderProjectTransferCancelLabel() {
  return childFolderProjectTransferDialog.value?.action.kind === "create"
    ? t("拒绝新建")
    : t("取消");
}

function childFolderProjectTransferConfirmLabel() {
  return childFolderProjectTransferDialog.value?.action.kind === "create"
    ? t("新建并转移")
    : t("继续并转移");
}

function createFolder() {
  activeToolbarScope.value = "nav";
  const selectedFolder = selectedFolderId.value ? folderMap.value.get(selectedFolderId.value) ?? null : null;
  const parentId =
    selectedFolder?.parentId === null
      ? selectedFolder.id
      : selectedFolder?.parentId ?? null;

  requestCreateFolderAt(parentId);
}

function createFolderForPane(paneId: WorkspacePaneId) {
  activateComparePane(paneId);
  const folderId = paneState(paneId).selectedFolderId;
  const selectedFolder = folderId ? folderMap.value.get(folderId) ?? null : null;
  const parentId =
    selectedFolder?.parentId === null
      ? selectedFolder.id
      : selectedFolder?.parentId ?? null;

  requestCreateFolderAt(parentId, { paneId });
}

function ensureProjectBucket(folderId: string) {
  const folder = folderMap.value.get(folderId);
  if (!folder) {
    return "";
  }

  if (folder.linkedProjectIds.length) {
    return folder.linkedProjectIds[0];
  }

  const project: WorkspaceProject = {
    id: makeRuntimeId("project"),
    name: t("项目容器"),
    description: "",
    accent: "#d18a44",
  };
  workspace.value.projects.push(project);
  folder.linkedProjectIds.push(project.id);
  return project.id;
}

function createCollectionInFolder(
  folderId: string,
  options: { title?: string; icon?: string; iconColor?: EntityIconColor; paneId?: WorkspacePaneId | null } = {},
) {
  if (options.paneId) {
    activateComparePaneScope(options.paneId, "tree");
  } else {
    activeToolbarScope.value = "tree";
  }

  if (!leafFolderIds.value.has(folderId) || isUncategorizedFolderId(folderId)) {
    return;
  }

  if (isCompareViewOpen.value && options.paneId) {
    focusFolderForPane(options.paneId, folderId);
  } else {
    focusFolder(folderId);
  }
  const projectId = ensureProjectBucket(folderId);
  if (!projectId) {
    return;
  }

  const collection: SessionFolder = {
    id: makeRuntimeId("session"),
    projectId,
    title: options.title?.trim() || t("新建集合"),
    icon: options.icon?.trim() || DEFAULT_ENTITY_ICONS.collection,
    iconColor: normalizeEntityIconColor(options.iconColor),
    createdAt: new Date().toISOString(),
    order: nextSessionOrder(projectId),
    model: t("未指定模型"),
    platform: "",
    note: "",
    status: "draft",
  };

  workspace.value.sessions.unshift(collection);
  if (!options.paneId) {
    isSecondCollapsed.value = false;
  }
  return collection;
}

function createCollection() {
  const folderId = selectedLeafFolderId();
  if (!folderId) {
    return;
  }

  openCreateCollectionDialog(folderId);
}

function createCollectionForPane(paneId: WorkspacePaneId) {
  activateComparePane(paneId);
  const folderId = selectedLeafFolderIdForPane(paneState(paneId));
  if (!folderId || isUncategorizedFolderId(folderId)) {
    return;
  }

  openCreateCollectionDialog(folderId, { paneId });
}

function createProject() {
  activeToolbarScope.value = "tree";
  openAddProjectDialog();
}

function createProjectForPane(paneId: WorkspacePaneId) {
  activateComparePane(paneId);
  const targetValue = currentProjectTargetValueForPane(paneState(paneId)) ?? projectTargetValueForFolder(UNCATEGORIZED_FOLDER_ID);
  const descriptor = parseProjectTargetValue(targetValue);
  if (descriptor?.kind === "collection") {
    openAddProjectDialogForCollection(descriptor.collectionId, { paneId });
    return;
  }

  openAddProjectDialogForFolder(descriptor?.folderId ?? UNCATEGORIZED_FOLDER_ID, { paneId });
}

watch(selectedRecordId, () => {
  if (!isExportDialogOpen.value) {
    resetExportDialogState();
    exportDialogTargets.value = currentRecordExportTargets.value;
    syncDefaultExportTargets();
  }

  if (!selectedRecordId.value && !currentExportTargets.value.length) {
    isExportDialogOpen.value = false;
  }
});

watch(exportMediaScope, () => {
  if (!mediaExportPathConfirmed.value) {
    syncDefaultExportTargets();
  }
});

watch(exportPackageMode, () => {
  packageExportPathConfirmed.value = false;
  syncDefaultExportTargets();
});

watch(
  [filteredContextRecords, secondColumnSessionIds],
  ([records, sessionIds]) => {
    const visibleRecordIds = new Set(records.map((record) => record.id));
    const visibleSessionIds = new Set(sessionIds);

    if (selectedRecordId.value && !visibleRecordIds.has(selectedRecordId.value)) {
      selectedRecordId.value = null;
    }

    if (selectedCollectionId.value && !visibleSessionIds.has(selectedCollectionId.value)) {
      selectedCollectionId.value = null;
    }
  },
  { deep: true },
);

watch(
  [comparePanes, workspace, recordFilters],
  ([panes]) => {
    if (!isCompareViewOpen.value) {
      return;
    }

    for (const paneId of comparePaneIds) {
      const pane = panes[paneId];
      const visibleRecordIds = new Set(filteredContextRecordsForPane(pane).map((record) => record.id));
      const visibleSessionIds = new Set(secondColumnSessionIdsForPane(pane));
      const patch: Partial<WorkspacePaneState> = {};

      if (pane.selectedFolderId && !folderMap.value.has(pane.selectedFolderId) && !isUncategorizedFolderId(pane.selectedFolderId)) {
        patch.selectedFolderId = null;
      }

      if (pane.selectedRecordId && !visibleRecordIds.has(pane.selectedRecordId)) {
        patch.selectedRecordId = null;
      }

      if (pane.selectedCollectionId && !visibleSessionIds.has(pane.selectedCollectionId)) {
        patch.selectedCollectionId = null;
      }

      const nextCollapsedFolderIds = pane.collapsedFolderIds.filter((folderId) => folderMap.value.has(folderId));
      if (nextCollapsedFolderIds.length !== pane.collapsedFolderIds.length) {
        patch.collapsedFolderIds = nextCollapsedFolderIds;
      }

      const nextExpandedCollectionIds = pane.expandedCollectionIds.filter((collectionId) => sessionMap.value.has(collectionId));
      if (nextExpandedCollectionIds.length !== pane.expandedCollectionIds.length) {
        patch.expandedCollectionIds = nextExpandedCollectionIds;
      }

      const nextBatchSelectionKeys = pane.batchSelectionKeys.filter((key) => {
        const parsed = parseBatchSelectionKey(key);
        return !!parsed && batchSelectionTargetExists(parsed, {
          includeTrash: activeViewForPane(pane) === "trash",
        });
      });
      if (nextBatchSelectionKeys.length !== pane.batchSelectionKeys.length) {
        patch.batchSelectionKeys = nextBatchSelectionKeys;
      }

      if (Object.keys(patch).length) {
        updatePaneState(paneId, patch);
      }
    }
  },
  { deep: true },
);

watch(
  trashedUncategorizedRecords,
  (records) => {
    if (!records.length && sidebarMode.value === "trash" && isUncategorizedFolderId(selectedFolderId.value)) {
      selectedFolderId.value = null;
    }
  },
  { deep: true },
);

watch([isNavCollapsed, isSecondCollapsed, isSecondPaneAvailable], () => {
  syncPaneWidthsToViewport();
});

watch([navPaneWidth, secondPaneWidth], () => {
  savePaneWidths();
});

watch(
  isSearchDrawerOpen,
  async (open) => {
    if (!open) {
      toolbarSearchPanelWidth.value = 0;
      toolbarSearchPanelLeft.value = 0;
      return;
    }

    await nextTick();
    measureToolbarSearchPanelWidth();
  },
  { flush: "post" },
);

watch(
  workspace,
  (nextWorkspace) => {
    if (isWorkspaceHydrating.value) {
      return;
    }

    if (!isWorkspacePersistenceReady.value) {
      return;
    }

    const serializedSnapshot = serializeWorkspaceSnapshot(nextWorkspace, currentViewSettings());
    if (serializedSnapshot === lastPersistedWorkspace) {
      return;
    }

    scheduleWorkspaceSave(serializedSnapshot);
  },
  { deep: true },
);

watch([folderSortMode, itemSortMode, appLanguage, trashAutoDeleteDays, customExportDirectory, detailOutlineDefaultOpen, deleteConfirmEnabled, favoriteIcons, favoriteColors, () => appearanceStore.settings], () => {
  if (isWorkspaceHydrating.value || !isWorkspacePersistenceReady.value) {
    return;
  }

  const serializedSnapshot = serializeWorkspaceSnapshot(workspace.value, currentViewSettings());
  if (serializedSnapshot === lastPersistedWorkspace) {
    return;
  }

  scheduleWorkspaceSave(serializedSnapshot);
}, { deep: true });

onMounted(() => {
  markStartup("app:mounted");
  markMainWindowReady();
  measureStartup("app setup to mounted", "app:setup", "app:mounted");
  if (typeof window !== "undefined") {
    updateViewportWidth();
    window.addEventListener("resize", updateViewportWidth);
    window.addEventListener("resize", syncPaneWidthsToViewport);
    window.addEventListener("resize", measureToolbarSearchPanelWidth);
    window.addEventListener("resize", adjustContextMenuPlacement);
  }

  void appearanceStore.hydrateInstalledPacks();

  void appWindow.onMoved(() => {
    void refreshWindowMaximizedState();
    void rememberWindowPlacement();
    scheduleWindowPlacementRestore();
  }).then((unlisten) => {
    windowPlacementUnlisteners.push(unlisten);
  });
  void appWindow.onResized(() => {
    void refreshWindowMaximizedState();
    void restoreWindowPlacementIfNeeded();
    void rememberWindowPlacement();
  }).then((unlisten) => {
    windowPlacementUnlisteners.push(unlisten);
  });
  void appWindow.onFocusChanged(({ payload: focused }) => {
    if (!focused) {
      return;
    }

    cancelDeferredCloseAfterBackgroundAssetImports();
    void restoreWindowPlacementIfNeeded();
    void rememberWindowPlacement();
  }).then((unlisten) => {
    windowPlacementUnlisteners.push(unlisten);
  });
  void appWindow.onCloseRequested((event) => {
    if (allowImmediateWindowClose) {
      return;
    }

    event.preventDefault();
    void closeWindow();
  }).then((unlisten) => {
    windowPlacementUnlisteners.push(unlisten);
  });

  loadStoredPaneWidths();
  syncPaneWidthsToViewport();
  savePaneWidths();
  void refreshWindowMaximizedState();
  void rememberWindowPlacement();
  void hydrateWorkspace();
});

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("resize", updateViewportWidth);
    window.removeEventListener("resize", syncPaneWidthsToViewport);
    window.removeEventListener("resize", measureToolbarSearchPanelWidth);
    window.removeEventListener("resize", adjustContextMenuPlacement);
  }

  stopPaneResize();
  clearDuplicateDetectionScanTimer();
  if (windowPlacementRestoreTimer) {
    clearTimeout(windowPlacementRestoreTimer);
    windowPlacementRestoreTimer = null;
  }
  if (resumeRecoveryTimer) {
    clearTimeout(resumeRecoveryTimer);
    resumeRecoveryTimer = null;
  }
  clearDeferredBackgroundImportCloseTimer();
  for (const unlisten of windowPlacementUnlisteners) {
    unlisten();
  }
  windowPlacementUnlisteners = [];

  if (workspaceSaveTimer) {
    clearTimeout(workspaceSaveTimer);
    workspaceSaveTimer = null;
  }

  if (!isWorkspaceHydrating.value && isWorkspacePersistenceReady.value) {
    const serializedSnapshot = serializeWorkspaceSnapshot(workspace.value, currentViewSettings());
    if (serializedSnapshot !== lastPersistedWorkspace) {
      void flushWorkspaceSave(serializedSnapshot);
    }
  }
});
</script>

<template>
  <main class="flex h-screen flex-col overflow-hidden bg-[var(--app-bg)] text-[var(--ink)]">
    <div v-if="isWorkspaceHydrating" class="startup-mascot-screen" aria-hidden="true">
      <div class="startup-mascot-content">
        <div class="startup-mascot">
          <img class="startup-mascot-frame startup-mascot-frame-one" src="/startup-mascot-wave-1.png" alt="" />
          <img class="startup-mascot-frame startup-mascot-frame-two" src="/startup-mascot-wave-2.png" alt="" />
        </div>
        <div class="startup-tip">{{ startupTip }}</div>
      </div>
    </div>

    <AppTitleBar
      :language="appLanguage"
      :language-options="languageOptions"
      :current-language-label="currentLanguageLabel"
      :search-query="toolbarSearchQuery"
      :search-placeholder="searchInputPlaceholder"
      :is-search-open="isSearchDrawerOpen"
      :search-panel-width="searchDrawerWidth"
      :is-filter-active="isToolbarFilterActive"
      :active-filter-count="activeFilterCount"
      :filter-summary="activeFilterSummary"
      :can-edit-project="canEditProject"
      :can-open-current-project-folder="canOpenCurrentProjectFolder"
      :can-export-current-project="canExportCurrentProject"
      :is-batch-selection-mode="isBatchSelectionMode"
      :is-compare-view-open="isCompareViewOpen"
      :is-asset-reuse-view-open="isAssetReuseViewOpen"
      :is-duplicate-detection-open="isDuplicateDetectionDialogOpen"
      :can-create-collection="canCreateCollection"
      :can-create-project="canCreateProject"
      :sort-mode="toolbarSortMode"
      :sort-options="toolbarSortOptions"
      :is-window-maximized="isWindowMaximized"
      :trash-auto-delete-days="trashAutoDeleteDays"
      :trash-auto-delete-options="localizedTrashAutoDeleteOptions"
      @update:language="updateAppLanguage"
      @update:search-query="updateToolbarSearchQuery"
      @update:trash-auto-delete-days="updateTrashAutoDeleteDays"
      @open-settings="openSettingsDialog"
      @open-search="openSearchDrawer"
      @close-search="closeSearchDrawer"
      @update:sort-mode="updateToolbarSortMode"
      @open-filter="openFilterDialog"
      @open-import="openImportCodeDialog"
      @open-current-project-folder="openCurrentProjectFolder"
      @open-export="openExportDialog"
      @toggle-compare-view="toggleCompareView"
      @toggle-asset-reuse-view="toggleAssetReuseView"
      @open-duplicate-check="toggleDuplicateDetectionDialog"
      @toggle-batch-selection-mode="toggleBatchSelectionMode"
      @empty-trash="emptyTrashWithConfirmation"
      @clear-filter="clearRecordFilters"
      @edit-current-project="openEditProjectDialog"
      @create-preset="openCreatePresetFromMenu"
      @manage-presets="openManagePresetsFromMenu"
      @create="handleToolbarCreate"
      @minimize="minimizeWindow"
      @start-drag="startTitleBarDrag"
      @toggle-maximize="toggleMaximizeWindow"
      @close="closeWindow"
    />

    <div ref="contentAreaRef" class="relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-[var(--surface)]">
      <div v-if="!isSearchDrawerOpen && !isCompareViewOpen" class="pointer-events-none absolute inset-y-0 left-0 z-20">
        <div
          class="absolute top-1/2 flex -translate-y-1/2 flex-col items-center gap-3"
          :class="!isNavCollapsed ? '-translate-x-1/2' : ''"
          :style="leadingHandleStackStyle"
        >
          <button
            v-if="isNavCollapsed"
            class="pointer-events-auto group flex h-20 w-6 items-center justify-center"
            type="button"
            :aria-label="t('展开第一栏')"
            @click="expandNavPanel"
          >
            <span class="pointer-events-none flex h-14 w-4 items-center justify-center rounded-full border border-[var(--line)] bg-white/94 text-[var(--muted)] shadow-[0_10px_24px_rgba(31,24,18,0.12)] transition group-hover:text-[var(--ink)]">
              <ChevronRight class="h-3 w-3" aria-hidden="true" />
            </span>
          </button>

          <button
            v-if="!isNavCollapsed"
            class="pointer-events-auto group flex h-20 w-6 items-center justify-center"
            type="button"
            :aria-label="t('折叠第一栏')"
            @click="collapseNavPanel"
          >
            <span class="pointer-events-none flex h-14 w-4 items-center justify-center rounded-full border border-[var(--line)] bg-white/94 text-[var(--muted)] shadow-[0_10px_24px_rgba(31,24,18,0.12)] transition group-hover:text-[var(--ink)]">
              <ChevronLeft class="h-3 w-3" aria-hidden="true" />
            </span>
          </button>

          <button
            v-if="isCurrentSecondPaneAvailable && isSecondCollapsed"
            class="pointer-events-auto group flex h-20 w-6 items-center justify-center"
            type="button"
            :aria-label="t('展开第二栏')"
            @click="expandSecondPanel"
          >
            <span class="pointer-events-none flex h-14 w-4 items-center justify-center rounded-full border border-[var(--line)] bg-white/94 text-[var(--muted)] shadow-[0_10px_24px_rgba(31,24,18,0.12)] transition group-hover:text-[var(--ink)]">
              <ChevronRight class="h-3 w-3" aria-hidden="true" />
            </span>
          </button>
        </div>

      </div>

      <template v-if="isSearchDrawerOpen">
        <div class="shrink-0" aria-hidden="true" :style="{ width: `${searchDrawerReservedWidth}px` }"></div>

        <div
          class="absolute inset-y-0 z-20 flex min-h-0"
          :style="searchDrawerStyle"
        >
          <SearchDrawer
            :open="isSearchDrawerOpen"
            :query="searchDrawerQuery"
            :scope-options="searchScopeOptions"
            :scope-value="searchScopeValue"
            :entity-filter="searchEntityFilter"
            :recent-searches="searchHistory"
            :result-items="searchResultItems"
            @close="closeSearchDrawer"
            @update:scope-value="searchScopeValue = ensureSearchScopeOption($event)"
            @update:entity-filter="searchEntityFilter = $event"
            @select-recent="selectSearchRecent"
            @select-result="navigateToSearchResult"
          />
        </div>
      </template>

      <template v-if="isCompareViewOpen">
        <WorkspacePane
          v-for="paneId in comparePaneIds"
          :key="paneId"
          :pane-id="paneId"
          :active="activeComparePaneId === paneId"
          :nav-collapsed="comparePanes[paneId].isNavCollapsed"
          :second-collapsed="comparePanes[paneId].isSecondCollapsed"
          :nav-pane-width="comparePaneWidths[paneId].navPaneWidth"
          :second-pane-width="comparePaneWidths[paneId].secondPaneWidth"
          :use-overlay-panes="comparePanesUseOverlay"
          :second-pane-available="comparePaneViewModels[paneId].secondPaneAvailable"
          :active-view="comparePaneViewModels[paneId].activeView"
          :view-options="viewOptions"
          :nav-query="comparePanes[paneId].navQuery"
          :recent-projects="recentProjects"
          :folder-tree="comparePaneViewModels[paneId].folderTree"
          :selected-folder-id="comparePanes[paneId].selectedFolderId"
          :dim-folder-hierarchy="comparePaneViewModels[paneId].activeView === 'uncategorized'"
          :item-query="comparePanes[paneId].secondQuery"
          :second-column-items="comparePaneViewModels[paneId].secondColumnItems"
          :selected-collection-id="comparePanes[paneId].selectedCollectionId"
          :selected-record-id="comparePanes[paneId].selectedRecordId"
          :expanded-collection-ids="comparePanes[paneId].expandedCollectionIds"
          :is-filter-active="isToolbarFilterActive"
          :show-create-actions="comparePaneViewModels[paneId].showCreateActions"
          :selected-record="comparePaneViewModels[paneId].selectedRecord"
          :folder-path="comparePaneViewModels[paneId].selectedFolderPath"
          :collection-title="comparePaneViewModels[paneId].selectedCollectionTitle"
          :can-open-current-project-folder="!!comparePaneViewModels[paneId].selectedRecord && isWorkspaceBackendAvailable"
          :workspace-root-path="workspaceRootPath"
          :format-full-date="formatFullDate"
          :format-relative-date="formatRelativeDate"
          :detail-outline-default-open="detailOutlineDefaultOpen"
          :asset-reuse-groups-by-occurrence-id="assetReuseGroupsByOccurrenceId"
          :asset-import-states="assetImportStatesByAssetId(comparePaneViewModels[paneId].selectedRecord)"
          :browse-cards="comparePaneViewModels[paneId].browseCards"
          :allow-drag="comparePaneViewModels[paneId].activeView !== 'trash'"
          :dragged-kind="draggedEntityKind"
          :folder-drop-state="activeDropPaneId === paneId ? folderDropState : null"
          :tree-drop-state="activeDropPaneId === paneId ? treeDropState : null"
          :batch-selection-mode="isBatchSelectionMode"
          :selected-batch-keys="comparePanes[paneId].batchSelectionKeys"
          @activate-pane="activateComparePane"
          @activate-pane-scope="activateComparePaneScope($event.paneId, $event.scope)"
          @toggle-nav-collapsed="toggleComparePaneNavCollapsed"
          @toggle-second-collapsed="toggleComparePaneSecondCollapsed"
          @start-pane-resize="startPaneResize($event.pane, $event.event, $event.startWidth, $event.paneId)"
          @update-nav-query="updatePaneState($event.paneId, { navQuery: $event.value })"
          @update-item-query="updatePaneState($event.paneId, { secondQuery: $event.value })"
          @select-view="selectViewForPane($event.paneId, $event.value)"
          @clear-folder-selection="clearFolderSelectionForPane"
          @clear-tree-selection="clearTreeSelectionForPane"
          @focus-folder="handleFocusFolderForPane($event.paneId, $event.folderId)"
          @focus-recent-project="focusRecentProjectForPane($event.paneId, $event.recordId)"
          @focus-collection="focusCollectionForPane($event.paneId, $event.collectionId)"
          @focus-record="focusProjectForPane($event.paneId, $event.recordId)"
          @focus-asset-reuse-occurrence="focusAssetReuseOccurrence($event.occurrence, $event.paneId)"
          @open-trash-context-menu="openPaneTrashContextMenu"
          @open-folder-context-menu="openPaneFolderContextMenu"
          @open-nav-blank-context-menu="openPaneNavBlankContextMenu"
          @open-tree-blank-context-menu="openPaneTreeBlankContextMenu"
          @open-item-context-menu="openItemContextMenu"
          @toggle-folder-expanded="toggleFolderExpandedForPane(paneId, $event)"
          @toggle-collection-expanded="toggleCollectionExpandedForPane(paneId, $event)"
          @create-folder="createFolderForPane"
          @create-project="createProjectForPane"
          @start-folder-drag="startEntityDrag({ kind: 'folder', id: $event }, comparePaneViewModels[paneId].activeView, paneId)"
          @start-item-drag="startEntityDrag($event, comparePaneViewModels[paneId].activeView, paneId)"
          @finish-drag="clearDragState"
          @preview-folder-drop="setActiveDropPane(paneId); handlePreviewFolderDrop($event)"
          @apply-folder-drop="setActiveDropPane(paneId); handleApplyFolderDropForPane(paneId, $event)"
          @preview-root-drop="setActiveDropPane(paneId); handlePreviewRootDrop()"
          @apply-root-drop="setActiveDropPane(paneId); handleApplyRootDropForPane(paneId)"
          @preview-tree-drop="setActiveDropPane(paneId); handlePreviewTreeDrop($event)"
          @apply-tree-drop="setActiveDropPane(paneId); handleApplyTreeDropForPane(paneId, $event)"
          @preview-blank-drop="setActiveDropPane(paneId); handlePreviewTreeBlankDrop()"
          @apply-blank-drop="handleApplyTreeBlankDropForPane(paneId)"
          @toggle-batch-selection="toggleBatchSelectionForPane"
          @open-project-folder="openProjectFolder($event.recordId)"
          @open-project-export="openProjectExportDialog($event.recordId)"
          @toggle-project-star="toggleProjectStar($event.recordId)"
        />
      </template>

      <div
        v-if="!isSearchDrawerOpen && !isCompareViewOpen && !isNavCollapsed"
        class="relative flex min-h-0 shrink-0"
        :style="{ width: isAnalysisViewOpen ? `${ANALYSIS_PANE_WIDTH}px` : `${navPaneWidth}px` }"
        @pointerdown.capture="activeToolbarScope = 'nav'"
      >
        <div
          v-if="!isAnalysisViewOpen"
          class="absolute inset-y-0 right-0 z-[11] w-3 translate-x-1/2 cursor-col-resize"
          role="separator"
          aria-orientation="vertical"
          @pointerdown.stop.prevent="startPaneResize('nav', $event)"
        ></div>

        <AssetReusePanel
          v-if="isAssetReuseViewOpen"
          :groups="assetReuseGroups"
          :selected-group-id="selectedAssetReuseGroupId"
          :workspace-root-path="workspaceRootPath"
          :format-relative-date="formatRelativeDate"
          @close="closeAssetReuseView"
          @select-group="selectAssetReuseGroup"
        />

        <DuplicateDetectionDialog
          v-else-if="isDuplicateDetectionDialogOpen"
          :open="isDuplicateDetectionDialogOpen"
          :scope-value="duplicateDetectionScopeValue"
          :scope-options="duplicateDetectionScopeOptions"
          :exact-groups="duplicateDetectionIndex.exactGroups"
          :result-groups="duplicateDetectionIndex.resultGroups"
          :active-kind="duplicateDetectionActiveKind"
          :selected-group-id="selectedDuplicateDetectionGroupId"
          :is-scanning="isDuplicateDetectionScanning"
          :workspace-root-path="workspaceRootPath"
          @update:scope-value="updateDuplicateDetectionScope"
          @update:active-kind="updateDuplicateDetectionActiveKind"
          @close="closeDuplicateDetectionDialog"
          @select-group="selectDuplicateDetectionGroup"
        />

        <NavigationPanel
          v-else
          :active-view="activeView"
          :view-options="viewOptions"
          :nav-query="navQuery"
          :is-filter-active="false"
          :recent-projects="recentProjects"
          :folders="folderTree"
          :selected-folder-id="selectedFolderId"
          :dim-folder-hierarchy="activeView === 'uncategorized'"
          :allow-drag="allowHierarchyDrag"
          :dragged-kind="draggedEntityKind"
          :drop-state="folderDropState"
          :batch-selection-mode="isBatchSelectionMode"
          :selected-batch-keys="batchSelectionKeys"
          @update:nav-query="navQuery = $event"
          @select-view="selectView"
          @clear-selection="clearFolderSelection"
          @focus-folder="handleFocusFolder"
          @toggle-folder-expanded="toggleFolderExpanded"
          @focus-recent-project="focusRecentProject"
          @create-folder="createFolder"
          @open-trash-context-menu="openTrashContextMenu"
          @open-folder-context-menu="openFolderContextMenu"
          @open-blank-context-menu="openNavBlankContextMenu"
          @start-folder-drag="handleStartFolderDrag"
          @finish-drag="clearDragState"
          @preview-folder-drop="handlePreviewFolderDrop"
          @apply-folder-drop="handleApplyFolderDrop"
          @preview-root-drop="handlePreviewRootDrop"
          @apply-root-drop="handleApplyRootDrop"
          @toggle-batch-selection="toggleBatchSelection"
        />

      </div>

      <div
        v-if="!isSearchDrawerOpen && !isCompareViewOpen && isCurrentSecondPaneAvailable && !isSecondCollapsed"
        class="relative flex min-h-0 shrink-0"
        :style="{ width: `${secondPaneWidth}px` }"
        @pointerdown.capture="activeToolbarScope = 'tree'"
      >
        <div
          class="absolute inset-y-0 right-0 z-[11] w-3 translate-x-1/2 cursor-col-resize"
          role="separator"
          aria-orientation="vertical"
          @pointerdown.stop.prevent="startPaneResize('tree', $event)"
        ></div>

        <AssetReuseOccurrencesPanel
          v-if="isAssetReuseViewOpen"
          :group="selectedAssetReuseGroup"
          :selected-occurrence-id="selectedAssetReuseOccurrenceId"
          :format-relative-date="formatRelativeDate"
          @focus-occurrence="focusAssetReuseOccurrenceFromAnalysis"
        />

        <DuplicateDetectionProjectsPanel
          v-else-if="isDuplicateDetectionDialogOpen"
          :group="selectedDuplicateDetectionGroup"
          :selected-record-id="selectedRecordId"
          @focus-project="focusDuplicateDetectionProject"
          @delete-project="deleteDuplicateDetectionProject"
        />

        <ProjectTreePanel
          v-else
          :item-query="secondQuery"
          :items="secondColumnItems"
          :selected-collection-id="selectedCollectionId"
          :selected-record-id="selectedRecordId"
          :expanded-collection-ids="expandedCollectionIds"
          :is-filter-active="isToolbarFilterActive"
          :show-create-actions="showProjectCreateAction"
          :allow-drag="allowHierarchyDrag"
          :dragged-kind="draggedEntityKind"
          :drop-state="treeDropState"
          :batch-selection-mode="isBatchSelectionMode"
          :selected-batch-keys="batchSelectionKeys"
          @update:item-query="secondQuery = $event"
          @clear-selection="clearTreeSelection"
          @focus-collection="focusCollection"
          @toggle-collection-expanded="toggleCollectionExpanded"
          @focus-record="focusProject"
          @create-project="createProject"
          @open-item-context-menu="openItemContextMenu"
          @open-blank-context-menu="openTreeBlankContextMenu"
          @start-item-drag="handleStartItemDrag"
          @finish-drag="clearDragState"
          @preview-tree-drop="handlePreviewTreeDrop"
          @apply-tree-drop="handleApplyTreeDrop"
          @preview-blank-drop="handlePreviewTreeBlankDrop"
          @apply-blank-drop="handleApplyTreeBlankDrop"
          @toggle-batch-selection="toggleBatchSelection"
        />

        <button
          class="group absolute right-0 top-1/2 z-20 flex h-20 w-6 -translate-y-1/2 translate-x-1/2 items-center justify-center"
          type="button"
          :aria-label="t('折叠第二栏')"
          @click="toggleSecondCollapse"
        >
          <span class="pointer-events-none flex h-14 w-4 items-center justify-center rounded-full border border-[var(--line)] bg-white/94 text-[var(--muted)] shadow-[0_10px_24px_rgba(31,24,18,0.12)] transition group-hover:text-[var(--ink)]">
            <ChevronLeft class="h-3 w-3" aria-hidden="true" />
          </span>
        </button>
      </div>

      <section v-if="!isCompareViewOpen" class="flex min-h-0 min-w-0 flex-1 overflow-hidden bg-[var(--canvas-bg)]">
        <InspectorPanel
          v-if="selectedRecord"
          :record="selectedRecord"
          :folder-path="selectedFolderPath"
          :collection-title="selectedCollectionTitle"
          :can-open-current-project-folder="canOpenCurrentProjectFolder"
          :workspace-root-path="workspaceRootPath"
          :format-full-date="formatFullDate"
          :format-relative-date="formatRelativeDate"
          :detail-outline-default-open="detailOutlineDefaultOpen"
          :asset-reuse-groups-by-occurrence-id="assetReuseGroupsByOccurrenceId"
          :asset-import-states="selectedRecordAssetImportStates"
          @open-current-project-folder="openCurrentProjectFolder"
          @open-export="openCurrentProjectExportDialog"
          @toggle-project-star="toggleProjectStar(selectedRecord.id)"
          @focus-asset-reuse-occurrence="focusAssetReuseOccurrence"
        />

        <div v-else-if="isAssetReuseViewOpen" class="min-h-0 w-full"></div>

        <div v-else-if="isDuplicateDetectionDialogOpen" class="min-h-0 w-full"></div>

        <RecordGridPanel
          v-else
          :cards="browseCards"
          @focus-record="focusProject"
        />
      </section>

      <AddProjectDialog
        v-if="isAddProjectDialogOpen"
        ref="addProjectDialogRef"
        :open="isAddProjectDialogOpen"
        :folder-path="addProjectDialogFolderPath"
        :selected-target-value="addProjectSelectedTargetValue"
        :target-options="addProjectQuickTargetOptions"
        :browser-folder-options="addProjectBrowserFolderOptions"
        :browser-target-options="addProjectBrowserTargetOptions"
        :initial-value="addProjectInitialValue"
        :hydrate-key="addProjectHydrateKey"
        :workspace-root-path="workspaceRootPath"
        :presets="projectPresets"
        :selected-preset-id="addProjectSelectedPresetId"
        :batch-import-items="addProjectBatchImportItems"
        :active-batch-import-item-id="activeImportBatchItemId"
        :duplicate-project-id="addProjectDuplicateProjectId"
        :duplicate-workspace-candidates="workspaceDuplicateCandidates"
        :duplicate-queue-candidates="addProjectDuplicateQueueCandidates"
        :show-duplicate-project-status="showImportDuplicateStatus"
        :favorite-icons="favoriteIcons"
        :favorite-colors="favoriteColors"
        @update:selected-target-value="updateAddProjectTarget"
        @update:selected-preset-id="updateAddProjectSelectedPreset"
        @open-import="openImportFromAddProjectDialog"
        @close="closeAddProjectDialog"
        @submit="submitAddProject"
        @submit-batch="submitImportBatch"
        @open-icon-settings="openIconSettings"
        @select-batch-import-item="selectImportBatchItem"
        @remove-batch-import-item="removeImportBatchItem"
      />

      <AddProjectDialog
        v-if="isEditProjectDialogOpen"
        :open="isEditProjectDialogOpen"
        mode="edit"
        :folder-path="editProjectDialogFolderPath"
        :initial-value="editingRecord ? buildEditProjectPayload(editingRecord) : null"
        :hydrate-key="editingRecordId"
        :workspace-root-path="workspaceRootPath"
        :preview-record-id="editingRecordId"
        :favorite-icons="favoriteIcons"
        :favorite-colors="favoriteColors"
        @close="closeEditProjectDialog"
        @submit="submitEditProject"
        @open-icon-settings="openIconSettings"
      />

      <EntityNameIconDialog
        v-if="entityCreateDialog"
        :open="!!entityCreateDialog"
        :kind="entityCreateDialog.kind"
        :initial-name="entityCreateDialog.name"
        :initial-icon="entityCreateDialog.icon"
        :initial-icon-color="entityCreateDialog.iconColor"
        :favorite-icons="favoriteIcons"
        :favorite-colors="favoriteColors"
        @close="closeEntityCreateDialog"
        @submit="submitEntityCreateDialog"
        @open-icon-settings="openIconSettings"
      />

      <EntityNameIconDialog
        v-if="renameNameIconDialog"
        mode="rename"
        :open="!!renameNameIconDialog"
        :kind="renameNameIconDialog.kind"
        :initial-name="renameNameIconDialog.name"
        :initial-icon="renameNameIconDialog.icon"
        :initial-icon-color="renameNameIconDialog.iconColor"
        :favorite-icons="favoriteIcons"
        :favorite-colors="favoriteColors"
        @close="closeRenameDialog"
        @submit="submitRenameDialog"
        @open-icon-settings="openIconSettings"
      />

      <FilterDialog
        v-if="isFilterDialogOpen"
        :open="isFilterDialogOpen"
        :filters="recordFilters"
        :field-options="linkedFilterFieldOptions"
        :setting-field-options="allFilterFieldOptions"
        :hidden-field-keys="hiddenFilterFieldKeys"
        @close="closeFilterDialog"
        @update:filters="updateRecordFilters"
        @update:hidden-field-keys="updateHiddenFilterFieldKeys"
      />

      <ImportCodeDialog
        v-if="isImportCodeDialogOpen"
        :open="isImportCodeDialogOpen"
        @close="closeImportCodeDialog"
        @parsed="openImportedProjectDialog"
      />

      <SettingsDialog
        v-if="isSettingsDialogOpen"
        :open="isSettingsDialogOpen"
        :language="appLanguage"
        :language-options="languageOptions"
        :trash-auto-delete-days="trashAutoDeleteDays"
        :trash-auto-delete-options="localizedTrashAutoDeleteOptions"
        :home-storage-label="homeStorageLabel"
        :trash-storage-label="trashStorageLabel"
        :export-directory="activeExportDirectory"
        :uses-software-default-export-directory="isUsingSoftwareDefaultExportDirectory"
        :system-export-include-trash="systemExportIncludeTrash"
        :system-export-running="isSystemPackageExportRunning || isSystemReadableExportRunning"
        :system-export-progress="systemExportProgress"
        :system-export-status="systemExportStatus"
        :system-export-path="systemExportPath"
        :has-trash-items="hasTrashItems"
        :presets="projectPresets"
        :initial-section="settingsInitialSection"
        :initial-manual-section-id="settingsInitialManualSectionId"
        :dialog-quick-close-enabled="dialogQuickCloseEnabled"
        :detail-outline-default-open="detailOutlineDefaultOpen"
        :delete-confirm-enabled="deleteConfirmEnabled"
        :appearance-settings="appearanceStore.settings"
        :appearance-builtin-presets="appearanceStore.builtinPresetOptions"
        :appearance-installed-packs="appearanceStore.installedPacks"
        :appearance-loading="appearanceStore.loading"
        :appearance-error="appearanceStore.operationError"
        :favorite-icons="favoriteIcons"
        :favorite-colors="favoriteColors"
        @close="closeSettingsDialog"
        @update:language="updateAppLanguage"
        @update:trash-auto-delete-days="updateTrashAutoDeleteDays"
        @update:dialog-quick-close-enabled="updateDialogQuickCloseEnabled"
        @update:detail-outline-default-open="updateDetailOutlineDefaultOpen"
        @update:delete-confirm-enabled="updateDeleteConfirmEnabled"
        @set-appearance-builtin-preset="appearanceStore.setBuiltinPreset($event); persistAppearanceSettings()"
        @set-appearance-pack="appearanceStore.setActivePack($event); persistAppearanceSettings()"
        @set-appearance-pack-preset="appearanceStore.setPackPreset($event); persistAppearanceSettings()"
        @disable-appearance-pack="appearanceStore.disablePack(); persistAppearanceSettings()"
        @set-appearance-density="appearanceStore.setDensity($event); persistAppearanceSettings()"
        @set-appearance-font-scale="appearanceStore.setFontScale($event); persistAppearanceSettings()"
        @set-appearance-radius-scale="appearanceStore.setRadiusScale($event); persistAppearanceSettings()"
        @import-appearance-pack="appearanceStore.chooseAndImportPack().then(persistAppearanceSettings)"
        @remove-appearance-pack="appearanceStore.removePack($event).then(persistAppearanceSettings)"
        @update:favorite-icons="updateFavoriteIcons"
        @update:favorite-colors="updateFavoriteColors"
        @update:system-export-include-trash="systemExportIncludeTrash = $event"
        @change-export-directory="chooseCustomExportDirectory"
        @reset-export-directory="resetCustomExportDirectory"
        @export-system-package="handleSystemPackageExport"
        @export-system-readable="handleSystemReadableExport"
        @empty-trash="emptyTrashWithConfirmation"
        @restore-trash="requestRestoreAllTrash"
        @create-preset="openCreateProjectPresetDialog"
        @edit-preset="openEditProjectPresetDialog"
        @copy-preset="openCopyProjectPresetDialog"
        @delete-preset="deleteProjectPreset"
        @set-default-preset="setDefaultProjectPreset"
      />

      <ProjectPresetDialog
        v-if="isProjectPresetDialogOpen"
        :open="isProjectPresetDialogOpen"
        :initial-value="projectPresetDialogValue"
        @close="closeProjectPresetDialog"
        @submit="submitProjectPresetDialog"
      />

      <ExportDialog
        v-if="isExportDialogOpen"
        :open="isExportDialogOpen"
        :project-title="exportDialogTitle"
        :package-path="exportPackagePath"
        :package-path-mode="exportPackagePathMode"
        :package-mode="exportPackageMode"
        :can-bundle-package="isMultiExportTarget"
        :package-file-name-items="separatePackageFileNameItems"
        :media-path="exportMediaPath"
        :word-path="exportWordPath"
        :word-path-mode="exportWordPathMode"
        :default-directory="activeExportDirectory"
        :package-busy="isExportPackageRunning"
        :media-busy="isExportMediaRunning"
        :word-busy="isExportWordRunning"
        :package-status="exportPackageStatus"
        :media-status="exportMediaStatus"
        :word-status="exportWordStatus"
        :media-scope="exportMediaScope"
        :package-progress="exportPackageProgress"
        :media-progress="exportMediaProgress"
        :word-progress="exportWordProgress"
        @close="closeExportDialog"
        @update:package-mode="exportPackageMode = $event"
        @update:package-file-name="updateSeparatePackageFileName"
        @update:media-scope="exportMediaScope = $event"
        @update:package-path="exportPackagePath = $event; packageExportPathConfirmed = true"
        @update:media-path="exportMediaPath = $event; mediaExportPathConfirmed = true"
        @update:word-path="exportWordPath = $event; wordExportPathConfirmed = true"
        @export-package="handleExportPackage"
        @export-media="handleExportMedia"
        @export-word="handleExportWord"
      />

      <div
        v-if="pendingDialogQuickCloseAction"
        class="fixed inset-0 z-[140] flex items-center justify-center bg-[rgba(18,16,13,0.30)] px-4"
      >
        <section class="w-full max-w-[420px] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[0_20px_44px_rgba(31,24,18,0.18)]">
          <p class="text-lg font-semibold text-[var(--ink)]">{{ t("启用快捷关闭？") }}</p>
          <p class="mt-3 text-sm leading-6 text-[var(--ink)]">{{ t("开启后，可通过点击弹窗外部或按 Esc 关闭窗口；之后可在设置中修改。") }}</p>
          <div class="mt-5 flex justify-end gap-2">
            <button
              class="border border-[var(--line)] bg-white px-4 py-2 text-sm text-[var(--ink)]"
              type="button"
              @click="confirmDialogQuickClosePreference(false)"
            >
              {{ t("不启用") }}
            </button>
            <button
              class="border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white"
              type="button"
              @click="confirmDialogQuickClosePreference(true)"
            >
              {{ t("启用") }}
            </button>
          </div>
        </section>
      </div>
    </div>

    <AssistantPet
      v-if="!isWorkspaceHydrating"
      :context-kind="assistantContextKind"
      :context-label="assistantContextLabel"
      :selected-record-title="assistantSelectedRecordTitle"
      :quiet="isAssistantQuiet"
      @open-manual="openAssistantManual"
      @open-import="openImportCodeDialog"
      @open-create="openAddProjectDialog"
    />

    <div
      v-if="contextMenu"
      class="fixed inset-0 z-[80]"
      @click="closeContextMenu"
      @contextmenu.prevent="closeContextMenu"
    >
      <div
        ref="contextMenuPanel"
        class="actrl-hard-context-menu absolute min-w-[220px] max-w-[calc(100vw-16px)] overflow-y-auto overflow-x-hidden border border-[var(--line)] bg-white shadow-[0_18px_40px_rgba(31,24,18,0.18)]"
        :style="contextMenuStyle"
        @click.stop
      >
        <div class="py-1">
          <template v-if="contextMenu.target.kind === 'nav_blank'">
            <button
              v-if="canCreateTopLevelFolderAtContextTarget(contextMenu.target)"
              class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]"
              type="button"
              @click="createTopLevelFolderFromContextMenu"
            >
              {{ t("新建顶级文件夹") }}
            </button>
            <button
              v-if="canCreateSiblingFolderAtContextTarget(contextMenu.target)"
              class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]"
              type="button"
              @click="createSiblingFolderFromContextMenu"
            >
              {{ t("新建同级文件夹") }}
            </button>
            <button
              class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)] disabled:cursor-not-allowed disabled:opacity-40"
              type="button"
              :disabled="!canPasteToContextTarget(contextMenu.target)"
              @click="pasteToContextMenuTarget"
            >
              {{ t("粘贴") }}
            </button>
          </template>

          <template v-else-if="contextMenu.target.kind === 'trash_view'">
            <button
              v-for="option in localizedTrashAutoDeleteOptions"
              :key="option.value"
              class="flex w-full items-center justify-between gap-4 px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]"
              type="button"
              @click="
                updateTrashAutoDeleteDays(option.value);
                closeContextMenu();
              "
            >
              <span>{{ t("{label}：{value}", { label: t("自动删除时间"), value: option.label }) }}</span>
              <Check v-if="trashAutoDeleteDays === option.value" class="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)] disabled:cursor-not-allowed disabled:opacity-40"
              type="button"
              :disabled="!hasTrashItems"
              @click="restoreAllTrashFromContextMenu"
            >
              {{ t("全部恢复") }}
            </button>
            <button
              class="flex w-full px-4 py-2 text-left text-sm text-[var(--danger,#b84c3d)] hover:bg-[rgba(184,76,61,0.08)]"
              type="button"
              :disabled="!hasTrashItems"
              @click="emptyTrashWithConfirmation"
            >
              {{ t("立刻清空回收站") }}
            </button>
          </template>

          <template v-else-if="contextMenu.target.kind === 'trash_uncategorized_projects'">
            <button
              class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)] disabled:cursor-not-allowed disabled:opacity-40"
              type="button"
              :disabled="!trashedUncategorizedRecords.length"
              @click="restoreFromContextMenu"
            >
              {{ t("恢复项目") }}
            </button>
            <button
              class="flex w-full px-4 py-2 text-left text-sm text-[var(--danger,#b84c3d)] hover:bg-[rgba(184,76,61,0.08)] disabled:cursor-not-allowed disabled:opacity-40"
              type="button"
              :disabled="!trashedUncategorizedRecords.length"
              @click="permanentlyDeleteFromContextMenu"
            >
              {{ t("彻底删除项目") }}
            </button>
          </template>

          <template v-else-if="contextMenu.target.kind === 'tree_blank'">
            <button
              v-if="canCreateCollectionAtContextTarget(contextMenu.target)"
              class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]"
              type="button"
              @click="createCollectionFromContextMenu"
            >
              {{ t("新建集合") }}
            </button>
            <button
              v-if="canCreateProjectAtContextTarget(contextMenu.target)"
              class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]"
              type="button"
              @click="createProjectFromContextMenu"
            >
              {{ t("新建项目") }}
            </button>
            <button
              class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)] disabled:cursor-not-allowed disabled:opacity-40"
              type="button"
              :disabled="!canPasteToContextTarget(contextMenu.target)"
              @click="pasteToContextMenuTarget"
            >
              {{ t("粘贴") }}
            </button>
          </template>

          <template v-else-if="contextMenu.target.kind === 'folder' && !isFolderTrashed(contextMenu.target.id)">
            <button v-if="canCreateChildFolderAtContextTarget(contextMenu.target)" class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="createChildFolderFromContextMenu">{{ t("新建子文件夹") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="createSiblingFolderFromContextMenu">{{ t("新建同级文件夹") }}</button>
            <button v-if="canCreateCollectionAtContextTarget(contextMenu.target)" class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="createCollectionFromContextMenu">{{ t("新建集合") }}</button>
            <button v-if="canCreateProjectAtContextTarget(contextMenu.target)" class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="createProjectFromContextMenu">{{ t("新建项目") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="openContextTargetInOtherPaneFromContextMenu">{{ t("在另一侧打开") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="startRenameFromContextMenu">{{ t("重命名") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="cutFromContextMenu">{{ t("剪切") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="copyFromContextMenu">{{ t("复制") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)] disabled:cursor-not-allowed disabled:opacity-40" type="button" :disabled="!canPasteToContextTarget(contextMenu.target)" @click="pasteToContextMenuTarget">{{ t("粘贴") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="startMoveFromContextMenu">{{ t("移动到…") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm text-[var(--danger,#b84c3d)] hover:bg-[rgba(184,76,61,0.08)]" type="button" @click="openDeleteDialog('trash')">{{ t("删除") }}</button>
          </template>

          <template v-else-if="contextMenu.target.kind === 'folder'">
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="restoreFromContextMenu">{{ t("恢复") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm text-[var(--danger,#b84c3d)] hover:bg-[rgba(184,76,61,0.08)]" type="button" @click="permanentlyDeleteFromContextMenu">{{ t("彻底删除") }}</button>
          </template>

          <template v-else-if="contextMenu.target.kind === 'collection' && !isCollectionTrashed(contextMenu.target.id)">
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="createProjectFromContextMenu">{{ t("新建项目") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="openContextTargetInOtherPaneFromContextMenu">{{ t("在另一侧打开") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="startRenameFromContextMenu">{{ t("重命名") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="cutFromContextMenu">{{ t("剪切") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="copyFromContextMenu">{{ t("复制") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)] disabled:cursor-not-allowed disabled:opacity-40" type="button" :disabled="!canPasteToContextTarget(contextMenu.target)" @click="pasteToContextMenuTarget">{{ t("粘贴") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="startMoveFromContextMenu">{{ t("移动到…") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="openDeleteDialog('delete_collection_only')">{{ t("删除集合") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm text-[var(--danger,#b84c3d)] hover:bg-[rgba(184,76,61,0.08)]" type="button" @click="openDeleteDialog('delete_collection_with_projects')">{{ t("删除集合及内部项目") }}</button>
          </template>

          <template v-else-if="contextMenu.target.kind === 'collection'">
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="restoreFromContextMenu">{{ t("恢复") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm text-[var(--danger,#b84c3d)] hover:bg-[rgba(184,76,61,0.08)]" type="button" @click="permanentlyDeleteFromContextMenu">{{ t("彻底删除") }}</button>
          </template>

          <template v-else-if="contextMenu.target.kind === 'project' && !isProjectTrashed(contextMenu.target.id)">
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="toggleProjectStarFromContextMenu">{{ isRecordStarred(recordMap.get(contextMenu.target.id)) ? t("取消星标") : t("星标") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="editProjectFromContextMenu">{{ t("编辑项目详细信息") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="openContextTargetInOtherPaneFromContextMenu">{{ t("在另一侧打开") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="startRenameFromContextMenu">{{ t("重命名") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="cutFromContextMenu">{{ t("剪切") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="copyFromContextMenu">{{ t("复制") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)] disabled:cursor-not-allowed disabled:opacity-40" type="button" :disabled="!canPasteToContextTarget(contextMenu.target)" @click="pasteToContextMenuTarget">{{ t("粘贴") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="startMoveFromContextMenu">{{ t("移动到…") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm text-[var(--danger,#b84c3d)] hover:bg-[rgba(184,76,61,0.08)]" type="button" @click="openDeleteDialog('trash')">{{ t("删除") }}</button>
          </template>

          <template v-else>
            <button class="flex w-full px-4 py-2 text-left text-sm hover:bg-[rgba(28,22,14,0.06)]" type="button" @click="restoreFromContextMenu">{{ t("恢复") }}</button>
            <button class="flex w-full px-4 py-2 text-left text-sm text-[var(--danger,#b84c3d)] hover:bg-[rgba(184,76,61,0.08)]" type="button" @click="permanentlyDeleteFromContextMenu">{{ t("彻底删除") }}</button>
          </template>
        </div>
      </div>
    </div>

    <div
      v-if="childFolderProjectTransferDialog"
      class="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(18,16,13,0.26)] px-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestDialogQuickClose, closeChildFolderProjectTransferDialog)"
      @pointercancel="clearBackdropPointerStart"
    >
      <div class="w-full max-w-[460px] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[0_20px_44px_rgba(31,24,18,0.16)]">
        <p class="text-lg font-semibold text-[var(--ink)]">{{ childFolderProjectTransferDialogTitle() }}</p>
        <p class="mt-4 text-sm leading-6 text-[var(--ink)]">{{ childFolderProjectTransferDialogBody() }}</p>
        <div class="mt-5 flex justify-end gap-2">
          <button class="px-4 py-2 text-sm text-[var(--muted)]" type="button" @click="closeChildFolderProjectTransferDialog">{{ childFolderProjectTransferCancelLabel() }}</button>
          <button class="border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white" type="button" @click="submitChildFolderProjectTransferDialog">{{ childFolderProjectTransferConfirmLabel() }}</button>
        </div>
      </div>
    </div>

    <div
      v-if="renameDialog && renameDialog.kind === 'project'"
      class="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(18,16,13,0.26)] px-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestDialogQuickClose, closeRenameDialog)"
      @pointercancel="clearBackdropPointerStart"
    >
      <div class="w-full max-w-[420px] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[0_20px_44px_rgba(31,24,18,0.16)]">
        <p class="text-lg font-semibold text-[var(--ink)]">{{ renameDialogTitle() }}</p>
        <p class="mt-2 text-sm text-[var(--muted)]">{{ contextTargetName({ kind: renameDialog.kind, id: renameDialog.id }) }}</p>
        <input
          v-model="renameDialog.name"
          class="mt-4 w-full border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[rgba(28,22,14,0.32)]"
          type="text"
          @keydown.enter.prevent="submitRenameDialog"
          @keydown.esc.prevent="requestDialogQuickClose(closeRenameDialog)"
        />
        <div class="mt-5 flex justify-end gap-2">
          <button class="px-4 py-2 text-sm text-[var(--muted)]" type="button" @click="closeRenameDialog">{{ t("取消") }}</button>
          <button class="border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white" type="button" @click="submitRenameDialog()">{{ t("保存") }}</button>
        </div>
      </div>
    </div>

    <div
      v-if="moveDialog"
      class="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(18,16,13,0.26)] px-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestDialogQuickClose, closeMoveDialog)"
      @pointercancel="clearBackdropPointerStart"
    >
      <div class="w-full max-w-[460px] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[0_20px_44px_rgba(31,24,18,0.16)]">
        <p class="text-lg font-semibold text-[var(--ink)]">{{ moveDialogTitle() }}</p>
        <p class="mt-2 text-sm text-[var(--muted)]">{{ contextTargetName(moveDialog.target) }}</p>
        <select
          v-model="moveDialog.destination"
          class="mt-4 w-full border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[rgba(28,22,14,0.32)]"
        >
          <option v-for="option in moveDestinationOptions" :key="option.id" :value="option.value">
            {{ option.label }}
          </option>
        </select>
        <div class="mt-5 flex justify-end gap-2">
          <button class="px-4 py-2 text-sm text-[var(--muted)]" type="button" @click="closeMoveDialog">{{ t("取消") }}</button>
          <button class="border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white disabled:opacity-40" type="button" :disabled="!moveDialog.destination" @click="submitMoveDialog">{{ t("移动") }}</button>
        </div>
      </div>
    </div>

    <div
      v-if="deleteDialog"
      class="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(18,16,13,0.26)] px-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestDialogQuickClose, closeDeleteDialog)"
      @pointercancel="clearBackdropPointerStart"
    >
      <div class="actrl-hard-confirm-dialog w-full max-w-[460px] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[0_20px_44px_rgba(31,24,18,0.16)]">
        <p class="actrl-hard-confirm-title text-lg font-semibold text-[var(--ink)]">{{ deleteDialogTitle() }}</p>
        <label class="actrl-hard-confirm-check mt-4 flex items-center gap-3 border border-[var(--line)] bg-white/70 px-3 py-3">
          <input
            :checked="!deleteDialog.confirmEnabled"
            type="checkbox"
            class="actrl-hard-confirm-checkbox h-4 w-4 shrink-0 accent-[var(--ink)]"
            @change="updateDeleteDialogConfirmEnabled(!($event.target as HTMLInputElement).checked)"
          />
          <span class="text-sm font-semibold text-[var(--ink)]">{{ t("以后删除时不再显示确认窗口") }}</span>
        </label>
        <div class="actrl-hard-confirm-actions mt-5 flex justify-end gap-2">
          <button class="actrl-hard-confirm-button px-4 py-2 text-sm text-[var(--muted)]" type="button" @click="closeDeleteDialog">{{ t("取消") }}</button>
          <button class="actrl-hard-confirm-button actrl-hard-confirm-button-danger border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white" type="button" @click="submitDeleteDialog">{{ t("删除") }}</button>
        </div>
      </div>
    </div>

    <div
      v-if="permanentDeleteDialog"
      class="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(18,16,13,0.26)] px-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestDialogQuickClose, closePermanentDeleteDialog)"
      @pointercancel="clearBackdropPointerStart"
    >
      <div class="actrl-hard-confirm-dialog w-full max-w-[460px] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[0_20px_44px_rgba(31,24,18,0.16)]">
        <p class="actrl-hard-confirm-title text-lg font-semibold text-[var(--ink)]">{{ permanentDeleteDialogTitle() }}</p>
        <p class="mt-2 text-sm text-[var(--muted)]">{{ contextTargetName(permanentDeleteDialog.target) }}</p>
        <p class="mt-4 text-sm leading-6 text-[var(--ink)]">{{ permanentDeleteDialogMessage() }}</p>
        <label class="actrl-hard-confirm-check mt-4 flex items-center gap-3 border border-[var(--line)] bg-white/70 px-3 py-3">
          <input
            :checked="permanentDeleteDialog.confirmEnabled"
            type="checkbox"
            class="actrl-hard-confirm-checkbox h-4 w-4 shrink-0 accent-[var(--ink)]"
            @change="updatePermanentDeleteDialogConfirmEnabled(($event.target as HTMLInputElement).checked)"
          />
          <span class="text-sm font-semibold text-[var(--ink)]">{{ t("以后删除时二次确认") }}</span>
        </label>
        <p class="mt-2 text-xs text-[var(--muted)]">{{ t("可在设置中控制") }}</p>
        <div class="actrl-hard-confirm-actions mt-5 flex justify-end gap-2">
          <button class="actrl-hard-confirm-button px-4 py-2 text-sm text-[var(--muted)]" type="button" @click="closePermanentDeleteDialog">{{ t("取消") }}</button>
          <button class="actrl-hard-confirm-button actrl-hard-confirm-button-danger border border-[var(--line)] bg-[var(--danger,#b84c3d)] px-4 py-2 text-sm text-white" type="button" @click="submitPermanentDeleteDialog">{{ t("确认") }}</button>
        </div>
      </div>
    </div>

    <div
      v-if="emptyTrashDialog"
      class="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(18,16,13,0.26)] px-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestDialogQuickClose, closeEmptyTrashDialog)"
      @pointercancel="clearBackdropPointerStart"
    >
      <div class="actrl-hard-confirm-dialog w-full max-w-[460px] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[0_20px_44px_rgba(31,24,18,0.16)]">
        <p class="actrl-hard-confirm-title text-lg font-semibold text-[var(--ink)]">{{ t("立刻清空回收站") }}</p>
        <p class="mt-4 text-sm leading-6 text-[var(--ink)]">{{ t("确定要立刻清空回收站吗？此操作不能撤销。") }}</p>
        <div class="actrl-hard-confirm-actions mt-5 flex justify-end gap-2">
          <button class="actrl-hard-confirm-button px-4 py-2 text-sm text-[var(--muted)]" type="button" @click="closeEmptyTrashDialog">{{ t("取消") }}</button>
          <button class="actrl-hard-confirm-button actrl-hard-confirm-button-danger border border-[var(--line)] bg-[var(--danger,#b84c3d)] px-4 py-2 text-sm text-white" type="button" @click="submitEmptyTrashDialog">{{ t("确认") }}</button>
        </div>
      </div>
    </div>

    <div
      v-if="restoreTrashDialog"
      class="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(18,16,13,0.26)] px-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestDialogQuickClose, closeRestoreTrashDialog)"
      @pointercancel="clearBackdropPointerStart"
    >
      <div class="w-full max-w-[460px] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[0_20px_44px_rgba(31,24,18,0.16)]">
        <p class="text-lg font-semibold text-[var(--ink)]">{{ restoreTrashDialogTitle() }}</p>
        <p class="mt-4 text-sm leading-6 text-[var(--ink)]">{{ restoreTrashDialogMessage() }}</p>
        <div class="mt-5 flex justify-end gap-2">
          <button class="px-4 py-2 text-sm text-[var(--muted)]" type="button" @click="closeRestoreTrashDialog">{{ t("取消") }}</button>
          <button class="border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white" type="button" @click="submitRestoreTrashDialog">{{ t("确认") }}</button>
        </div>
      </div>
    </div>

    <div
      v-if="duplicateDetectionDeleteDialog"
      class="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(18,16,13,0.26)] px-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestDialogQuickClose, closeDuplicateDetectionDeleteDialog)"
      @pointercancel="clearBackdropPointerStart"
    >
      <div class="actrl-hard-confirm-dialog w-full max-w-[460px] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[0_20px_44px_rgba(31,24,18,0.16)]">
        <p class="actrl-hard-confirm-title text-lg font-semibold text-[var(--ink)]">{{ t("确认删除重复项目") }}</p>
        <p class="mt-2 text-sm text-[var(--muted)]">{{ duplicateDetectionDeleteDialogRecordName() }}</p>
        <p class="mt-4 text-sm leading-6 text-[var(--ink)]">{{ t("确定删除该重复项目吗？") }}</p>
        <label class="actrl-hard-confirm-check mt-4 flex items-center gap-3 border border-[var(--line)] bg-white/70 px-3 py-3">
          <input
            :checked="duplicateDetectionDeleteDialog.confirmEnabled"
            type="checkbox"
            class="actrl-hard-confirm-checkbox h-4 w-4 shrink-0 accent-[var(--ink)]"
            @change="updateDuplicateDetectionDeleteDialogConfirmEnabled(($event.target as HTMLInputElement).checked)"
          />
          <span class="text-sm font-semibold text-[var(--ink)]">{{ t("以后删除时二次确认") }}</span>
        </label>
        <p class="mt-2 text-xs text-[var(--muted)]">{{ t("可在设置中控制") }}</p>
        <div class="actrl-hard-confirm-actions mt-5 flex justify-end gap-2">
          <button class="actrl-hard-confirm-button px-4 py-2 text-sm text-[var(--muted)]" type="button" @click="closeDuplicateDetectionDeleteDialog">{{ t("取消") }}</button>
          <button class="actrl-hard-confirm-button actrl-hard-confirm-button-danger border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white" type="button" @click="submitDuplicateDetectionDeleteDialog">{{ t("确认") }}</button>
        </div>
      </div>
    </div>
  </main>
</template>

<style>
html[data-appearance-preset="hardYellow"] .actrl-hard-context-menu {
  min-width: 176px;
  border: 2px solid #0f172a;
  border-radius: 0;
  background-color: #ffffff !important;
  box-shadow: 6px 6px 0 rgba(15, 23, 42, 0.18);
}

html[data-appearance-preset="hardYellow"] .actrl-hard-context-menu > div {
  padding: 0.5rem;
}

html[data-appearance-preset="hardYellow"] .actrl-hard-context-menu button {
  min-height: 2.5rem;
  border: 2px solid transparent;
  border-radius: 0;
  padding: 0.625rem 1rem;
  background-color: transparent;
  color: #0f172a;
  font-size: 0.875rem;
  font-weight: 700;
}

html[data-appearance-preset="hardYellow"] .actrl-hard-context-menu button:hover:not(:disabled) {
  border-color: #0f172a;
  background-color: #fef3c7 !important;
  color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-hard-context-menu button[class*="text-[var(--danger"] {
  color: #dc2626;
}

html[data-appearance-preset="hardYellow"] .actrl-hard-context-menu button[class*="text-[var(--danger"]:hover:not(:disabled) {
  border-color: #dc2626;
  background-color: #fef2f2 !important;
  color: #dc2626;
}

html[data-appearance-preset="hardYellow"] .actrl-hard-context-menu button:has(svg) {
  border-color: #0f172a;
  background-color: #fde68a !important;
  color: #0f172a;
  font-weight: 900;
}

html[data-appearance-preset="hardYellow"] .actrl-hard-context-menu button:disabled {
  opacity: 0.45;
}
</style>

<style>
html[data-appearance-preset="hardYellow"] .actrl-hard-confirm-dialog {
  max-width: 448px;
  border: 4px solid #0f172a;
  border-radius: 0;
  background: #fef3c7;
  color: #0f172a;
  box-shadow: 8px 8px 0 rgba(15, 23, 42, 0.18);
}

html[data-appearance-preset="hardYellow"] .actrl-hard-confirm-title {
  font-size: 1.5rem;
  line-height: 2rem;
  font-weight: 900;
  letter-spacing: 0;
  color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-hard-confirm-dialog p {
  color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-hard-confirm-check {
  justify-content: flex-start;
  gap: 0.75rem;
  border: 2px solid #0f172a;
  border-radius: 0;
  background: #ffffff;
  color: #1e293b;
}

html[data-appearance-preset="hardYellow"] .actrl-hard-confirm-check span {
  color: #1e293b;
}

html[data-appearance-preset="hardYellow"] .actrl-hard-confirm-checkbox {
  order: -1;
  accent-color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-hard-confirm-actions {
  gap: 0.75rem;
}

html[data-appearance-preset="hardYellow"] .actrl-hard-confirm-button {
  border: 2px solid #0f172a;
  border-radius: 0;
  background: #ffffff;
  color: #0f172a;
  font-weight: 900;
  box-shadow: 8px 8px 0 rgba(15, 23, 42, 0.18);
}

html[data-appearance-preset="hardYellow"] .actrl-hard-confirm-button-danger {
  background: #ef4444;
  color: #ffffff;
}
</style>
