<script setup lang="ts">
import { ChevronLeft, ChevronRight } from "lucide-vue-next";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import NavigationPanel from "./NavigationPanel.vue";
import ProjectTreePanel from "./ProjectTreePanel.vue";
import RecordGridPanel from "./RecordGridPanel.vue";
import InspectorPanel from "./InspectorPanel.vue";
import type { GenerationRecord, LibraryView } from "../types/library";
import type { AssetReuseGroup, AssetReuseOccurrence } from "../lib/assetReuse";
import type {
  AssetImportDisplayState,
  BrowseCardView,
  ContextEntityTarget,
  ContextEntityKind,
  FolderDropPosition,
  FolderDropState,
  FolderTreeNodeView,
  RecentProjectView,
  SecondColumnItemView,
  ToolbarScope,
  TreeDropPosition,
  TreeDropState,
  ResizablePane,
  WorkspacePaneId,
} from "../types/appUi";

const props = defineProps<{
  paneId: WorkspacePaneId;
  active: boolean;
  navCollapsed: boolean;
  secondCollapsed: boolean;
  navPaneWidth: number;
  secondPaneWidth: number;
  useOverlayPanes: boolean;
  secondPaneAvailable: boolean;
  activeView: LibraryView | null;
  viewOptions: Array<{ value: LibraryView; label: string; count?: number }>;
  navQuery: string;
  recentProjects: RecentProjectView[];
  folderTree: FolderTreeNodeView[];
  selectedFolderId: string | null;
  dimFolderHierarchy: boolean;
  itemQuery: string;
  secondColumnItems: SecondColumnItemView[];
  selectedCollectionId: string | null;
  selectedRecordId: string | null;
  expandedCollectionIds: string[];
  isFilterActive: boolean;
  showCreateActions: boolean;
  selectedRecord: GenerationRecord | null;
  folderPath: string;
  collectionTitle: string;
  canOpenCurrentProjectFolder: boolean;
  workspaceRootPath: string;
  formatFullDate: (value: string) => string;
  formatRelativeDate: (value: string) => string;
  detailOutlineDefaultOpen: boolean;
  assetReuseGroupsByOccurrenceId: Record<string, AssetReuseGroup>;
  assetImportStates: Record<string, AssetImportDisplayState>;
  browseCards: BrowseCardView[];
  allowDrag: boolean;
  draggedKind: ContextEntityKind | null;
  folderDropState: FolderDropState | null;
  treeDropState: TreeDropState | null;
  batchSelectionMode: boolean;
  selectedBatchKeys: string[];
}>();

const NAV_PANE_DEFAULT_WIDTH = 288;
const SECOND_PANE_DEFAULT_WIDTH = 340;
const MAIN_CONTENT_MIN_WIDTH = 320;
const OVERLAY_PANE_MIN_WIDTH = 120;
const COMPARE_NAV_PANE_MIN_WIDTH = OVERLAY_PANE_MIN_WIDTH;
const COMPARE_SECOND_PANE_MIN_WIDTH = OVERLAY_PANE_MIN_WIDTH;
const RESIZE_CONTROL_CLICK_THRESHOLD = 4;

const paneRootRef = ref<HTMLElement | null>(null);
const paneWidth = ref(0);
const resizeControlPointer = ref<{ pointerId: number; startX: number } | null>(null);
const suppressResizeControlClick = ref(false);
let paneResizeObserver: ResizeObserver | null = null;

const isSecondPaneVisible = computed(() => props.secondPaneAvailable && !props.secondCollapsed);
const isNavPaneVisible = computed(() => !props.navCollapsed);

const navPaneWidth = computed(() => {
  if (props.navCollapsed) {
    return 0;
  }

  const availableWidth = paneWidth.value || NAV_PANE_DEFAULT_WIDTH + SECOND_PANE_DEFAULT_WIDTH + MAIN_CONTENT_MIN_WIDTH;
  const reservedSecondWidth = isSecondPaneVisible.value ? COMPARE_SECOND_PANE_MIN_WIDTH : 0;
  return clampToAvailable(props.navPaneWidth, COMPARE_NAV_PANE_MIN_WIDTH, availableWidth - reservedSecondWidth);
});

const secondPaneWidth = computed(() => {
  if (!isSecondPaneVisible.value) {
    return 0;
  }

  const availableWidth = paneWidth.value || NAV_PANE_DEFAULT_WIDTH + SECOND_PANE_DEFAULT_WIDTH + MAIN_CONTENT_MIN_WIDTH;
  const reservedNavWidth = props.navCollapsed ? 0 : navPaneWidth.value;
  return clampToAvailable(props.secondPaneWidth, COMPARE_SECOND_PANE_MIN_WIDTH, availableWidth - reservedNavWidth);
});

const needsOverlayPanes = computed(() => {
  return props.useOverlayPanes && (isNavPaneVisible.value || isSecondPaneVisible.value);
});

function clampToAvailable(value: number, min: number, max: number) {
  const safeMax = Math.max(0, max);
  if (safeMax <= min) {
    return safeMax;
  }

  return Math.min(Math.max(value, min), safeMax);
}

const overlayNavPaneWidth = computed(() => {
  if (!isNavPaneVisible.value) {
    return 0;
  }

  const width = paneWidth.value || props.navPaneWidth;
  if (!isSecondPaneVisible.value) {
    return clampToAvailable(props.navPaneWidth, COMPARE_NAV_PANE_MIN_WIDTH, width);
  }

  return clampToAvailable(props.navPaneWidth, COMPARE_NAV_PANE_MIN_WIDTH, width - COMPARE_SECOND_PANE_MIN_WIDTH);
});

const overlaySecondPaneWidth = computed(() => {
  if (!isSecondPaneVisible.value) {
    return 0;
  }

  const width = paneWidth.value || props.secondPaneWidth;
  const left = isNavPaneVisible.value ? overlayNavPaneWidth.value : 0;
  const availableWidth = Math.max(0, width - left);
  return clampToAvailable(
    props.secondPaneWidth,
    COMPARE_SECOND_PANE_MIN_WIDTH,
    availableWidth,
  );
});

const visibleNavPaneWidth = computed(() => (needsOverlayPanes.value ? overlayNavPaneWidth.value : navPaneWidth.value));
const visibleSecondPaneWidth = computed(() =>
  needsOverlayPanes.value ? overlaySecondPaneWidth.value : secondPaneWidth.value,
);

const leadingHandleStackStyle = computed(() => ({
  left: props.navCollapsed ? "0px" : `${visibleNavPaneWidth.value}px`,
}));

const isNavPaneAtOuterEdge = computed(() =>
  !needsOverlayPanes.value
  && paneWidth.value > 0
  && visibleNavPaneWidth.value >= paneWidth.value - 1,
);

const leadingHandleStackClass = computed(() => {
  if (props.navCollapsed) {
    return "";
  }

  return isNavPaneAtOuterEdge.value ? "-translate-x-full" : "-translate-x-1/2";
});

const navPaneClass = computed(() =>
  needsOverlayPanes.value
    ? "absolute inset-y-0 left-0 z-50 flex min-h-0 overflow-hidden shadow-[18px_0_34px_rgba(31,24,18,0.12)]"
    : "relative flex min-h-0 shrink-0",
);

const navPaneStyle = computed(() => ({
  width: `${visibleNavPaneWidth.value}px`,
}));

const secondPaneClass = computed(() =>
  needsOverlayPanes.value
    ? "absolute inset-y-0 z-50 flex min-h-0 overflow-hidden shadow-[18px_0_34px_rgba(31,24,18,0.12)]"
    : "relative flex min-h-0 shrink-0",
);

const secondPaneStyle = computed(() => ({
  width: `${visibleSecondPaneWidth.value}px`,
  ...(needsOverlayPanes.value ? { left: `${isNavPaneVisible.value ? visibleNavPaneWidth.value : 0}px` } : {}),
}));

const navResizeHandleStyle = computed(() => ({
  left: `${Math.max(0, visibleNavPaneWidth.value - 6)}px`,
}));

const secondResizeHandleStyle = computed(() => ({
  left: `${Math.max(0, visibleNavPaneWidth.value + visibleSecondPaneWidth.value - 6)}px`,
}));

const secondCollapseButtonStyle = computed(() => {
  const edge = visibleNavPaneWidth.value + visibleSecondPaneWidth.value;
  const isOuterEdge =
    !needsOverlayPanes.value
    && paneWidth.value > 0
    && edge >= paneWidth.value - 1;
  return {
    left: `${Math.max(0, edge - (needsOverlayPanes.value || isOuterEdge ? 24 : 12))}px`,
  };
});

function updatePaneWidth() {
  const element = paneRootRef.value;
  if (!element) {
    return;
  }

  paneWidth.value = element.getBoundingClientRect().width;
}

onMounted(() => {
  updatePaneWidth();
  if (typeof ResizeObserver === "undefined") {
    return;
  }

  paneResizeObserver = new ResizeObserver(updatePaneWidth);
  if (paneRootRef.value) {
    paneResizeObserver.observe(paneRootRef.value);
  }
});

const emit = defineEmits<{
  activatePane: [paneId: WorkspacePaneId];
  activatePaneScope: [payload: { paneId: WorkspacePaneId; scope: ToolbarScope }];
  toggleNavCollapsed: [paneId: WorkspacePaneId];
  toggleSecondCollapsed: [paneId: WorkspacePaneId];
  startPaneResize: [payload: { paneId: WorkspacePaneId; pane: ResizablePane; event: PointerEvent; startWidth: number }];
  updateNavQuery: [payload: { paneId: WorkspacePaneId; value: string }];
  updateItemQuery: [payload: { paneId: WorkspacePaneId; value: string }];
  selectView: [payload: { paneId: WorkspacePaneId; value: LibraryView }];
  clearFolderSelection: [paneId: WorkspacePaneId];
  clearTreeSelection: [paneId: WorkspacePaneId];
  focusFolder: [payload: { paneId: WorkspacePaneId; folderId: string }];
  focusRecentProject: [payload: { paneId: WorkspacePaneId; recordId: string }];
  focusCollection: [payload: { paneId: WorkspacePaneId; collectionId: string }];
  focusRecord: [payload: { paneId: WorkspacePaneId; recordId: string }];
  openTrashContextMenu: [payload: { paneId: WorkspacePaneId; clientX: number; clientY: number }];
  openFolderContextMenu: [payload: { paneId: WorkspacePaneId; folderId: string; clientX: number; clientY: number }];
  openNavBlankContextMenu: [payload: { paneId: WorkspacePaneId; clientX: number; clientY: number }];
  openTreeBlankContextMenu: [payload: { paneId: WorkspacePaneId; clientX: number; clientY: number }];
  openItemContextMenu: [
    payload: { paneId: WorkspacePaneId; kind: "collection" | "project"; id: string; clientX: number; clientY: number },
  ];
  toggleFolderExpanded: [folderId: string];
  toggleCollectionExpanded: [collectionId: string];
  createFolder: [paneId: WorkspacePaneId];
  createProject: [paneId: WorkspacePaneId];
  startFolderDrag: [folderId: string];
  startItemDrag: [payload: { kind: "collection" | "project"; id: string }];
  finishDrag: [];
  previewFolderDrop: [payload: { folderId: string; position: FolderDropPosition }];
  applyFolderDrop: [payload: { folderId: string; position: FolderDropPosition }];
  previewRootDrop: [];
  applyRootDrop: [];
  previewTreeDrop: [payload: { kind: "collection" | "project"; id: string; position: TreeDropPosition }];
  applyTreeDrop: [payload: { kind: "collection" | "project"; id: string; position: TreeDropPosition }];
  previewBlankDrop: [];
  applyBlankDrop: [];
  toggleBatchSelection: [payload: { paneId: WorkspacePaneId; target: ContextEntityTarget }];
  openProjectFolder: [payload: { paneId: WorkspacePaneId; recordId: string }];
  openProjectExport: [payload: { paneId: WorkspacePaneId; recordId: string }];
  toggleProjectStar: [payload: { paneId: WorkspacePaneId; recordId: string }];
  focusAssetReuseOccurrence: [payload: { paneId: WorkspacePaneId; occurrence: AssetReuseOccurrence }];
}>();

function handlePanePointerDownCapture(event: PointerEvent) {
  const target = event.target;
  if (target instanceof Element && target.closest("[data-pane-resize-control], [data-pane-resize-handle]")) {
    return;
  }

  emit("activatePane", props.paneId);
}

function startPaneResizeFromControl(pane: ResizablePane, event: PointerEvent, startWidth: number) {
  if (event.button !== 0) {
    return;
  }

  resizeControlPointer.value = {
    pointerId: event.pointerId,
    startX: event.clientX,
  };
  suppressResizeControlClick.value = false;
  emit("startPaneResize", { paneId: props.paneId, pane, event, startWidth });
}

function trackResizeControlPointer(event: PointerEvent) {
  const pointer = resizeControlPointer.value;
  if (!pointer || pointer.pointerId !== event.pointerId) {
    return;
  }

  if (Math.abs(event.clientX - pointer.startX) > RESIZE_CONTROL_CLICK_THRESHOLD) {
    suppressResizeControlClick.value = true;
  }
}

function releaseResizeControlPointer(event: PointerEvent, clearSuppressedClick = false) {
  const pointer = resizeControlPointer.value;
  if (!pointer || pointer.pointerId !== event.pointerId) {
    return;
  }

  resizeControlPointer.value = null;
  if (clearSuppressedClick) {
    suppressResizeControlClick.value = false;
  }
}

function shouldRunResizeControlClick(event: MouseEvent) {
  if (!suppressResizeControlClick.value) {
    return true;
  }

  event.preventDefault();
  event.stopPropagation();
  suppressResizeControlClick.value = false;
  return false;
}

function toggleNavFromResizeControl(event: MouseEvent) {
  if (!shouldRunResizeControlClick(event)) {
    return;
  }

  emit("toggleNavCollapsed", props.paneId);
}

function toggleSecondFromResizeControl(event: MouseEvent) {
  if (!shouldRunResizeControlClick(event)) {
    return;
  }

  emit("toggleSecondCollapsed", props.paneId);
}

onBeforeUnmount(() => {
  paneResizeObserver?.disconnect();
  paneResizeObserver = null;
});
</script>

<template>
  <section
    ref="paneRootRef"
    class="relative flex h-full min-h-0 min-w-0 flex-1 overflow-hidden border-r border-[var(--line)] bg-[var(--surface)] last:border-r-0"
    :class="active ? 'shadow-[inset_0_0_0_1px_rgba(209,138,68,0.38)]' : ''"
    @pointerdown.capture="handlePanePointerDownCapture"
  >
    <div class="pointer-events-none absolute inset-y-0 left-0 z-[60]">
      <div
        class="absolute top-1/2 flex -translate-y-1/2 flex-col items-center gap-3"
        :class="leadingHandleStackClass"
        :style="leadingHandleStackStyle"
      >
        <button
          v-if="navCollapsed"
          class="pointer-events-auto group flex h-20 w-6 items-center justify-center"
          type="button"
          aria-label="Expand first column"
          @click.stop="emit('toggleNavCollapsed', paneId)"
        >
          <span class="pointer-events-none flex h-14 w-4 items-center justify-center rounded-full border border-[var(--line)] bg-white/94 text-[var(--muted)] shadow-[0_10px_24px_rgba(31,24,18,0.12)] transition group-hover:text-[var(--ink)]">
            <ChevronRight class="h-3 w-3" aria-hidden="true" />
          </span>
        </button>

        <button
          v-if="!navCollapsed"
          data-pane-resize-control
          class="pointer-events-auto group flex h-20 w-6 touch-none items-center justify-center"
          type="button"
          aria-label="Collapse first column"
          @pointerdown.stop="startPaneResizeFromControl('nav', $event, visibleNavPaneWidth)"
          @pointermove="trackResizeControlPointer"
          @pointerup="releaseResizeControlPointer"
          @pointercancel="releaseResizeControlPointer($event, true)"
          @click.stop="toggleNavFromResizeControl"
        >
          <span class="pointer-events-none flex h-14 w-4 items-center justify-center rounded-full border border-[var(--line)] bg-white/94 text-[var(--muted)] shadow-[0_10px_24px_rgba(31,24,18,0.12)] transition group-hover:text-[var(--ink)]">
            <ChevronLeft class="h-3 w-3" aria-hidden="true" />
          </span>
        </button>

        <button
          v-if="secondPaneAvailable && secondCollapsed"
          class="pointer-events-auto group flex h-20 w-6 items-center justify-center"
          type="button"
          aria-label="Expand second column"
          @click.stop="emit('toggleSecondCollapsed', paneId)"
        >
          <span class="pointer-events-none flex h-14 w-4 items-center justify-center rounded-full border border-[var(--line)] bg-white/94 text-[var(--muted)] shadow-[0_10px_24px_rgba(31,24,18,0.12)] transition group-hover:text-[var(--ink)]">
            <ChevronRight class="h-3 w-3" aria-hidden="true" />
          </span>
        </button>
      </div>
    </div>

    <div
      v-if="!navCollapsed"
      data-pane-resize-handle
      class="pointer-events-auto absolute inset-y-0 z-[55] w-3 cursor-col-resize touch-none"
      :style="navResizeHandleStyle"
      role="separator"
      aria-orientation="vertical"
      @pointerdown.stop.prevent="emit('startPaneResize', { paneId, pane: 'nav', event: $event, startWidth: visibleNavPaneWidth })"
    ></div>

    <div
      v-if="secondPaneAvailable && !secondCollapsed"
      data-pane-resize-handle
      class="pointer-events-auto absolute inset-y-0 z-[55] w-3 cursor-col-resize touch-none"
      :style="secondResizeHandleStyle"
      role="separator"
      aria-orientation="vertical"
      @pointerdown.stop.prevent="emit('startPaneResize', { paneId, pane: 'tree', event: $event, startWidth: visibleSecondPaneWidth })"
    ></div>

    <button
      v-if="secondPaneAvailable && !secondCollapsed"
      data-pane-resize-control
      class="group absolute top-1/2 z-[60] flex h-20 w-6 touch-none -translate-y-1/2 items-center justify-center"
      :style="secondCollapseButtonStyle"
      type="button"
      aria-label="Collapse second column"
      @pointerdown.stop="startPaneResizeFromControl('tree', $event, visibleSecondPaneWidth)"
      @pointermove="trackResizeControlPointer"
      @pointerup="releaseResizeControlPointer"
      @pointercancel="releaseResizeControlPointer($event, true)"
      @click.stop="toggleSecondFromResizeControl"
    >
      <span class="pointer-events-none flex h-14 w-4 items-center justify-center rounded-full border border-[var(--line)] bg-white/94 text-[var(--muted)] shadow-[0_10px_24px_rgba(31,24,18,0.12)] transition group-hover:text-[var(--ink)]">
        <ChevronLeft class="h-3 w-3" aria-hidden="true" />
      </span>
    </button>

    <div
      v-if="!navCollapsed"
      :class="navPaneClass"
      :style="navPaneStyle"
    >
      <NavigationPanel
        @pointerdown.capture="emit('activatePaneScope', { paneId, scope: 'nav' })"
        :active-view="activeView"
        :view-options="viewOptions"
        :nav-query="navQuery"
        :is-filter-active="false"
        :recent-projects="recentProjects"
        :folders="folderTree"
        :selected-folder-id="selectedFolderId"
        :dim-folder-hierarchy="dimFolderHierarchy"
        :allow-drag="allowDrag"
        :dragged-kind="draggedKind"
        :drop-state="folderDropState"
        :batch-selection-mode="batchSelectionMode"
        :selected-batch-keys="selectedBatchKeys"
        @update:nav-query="emit('updateNavQuery', { paneId, value: $event })"
        @select-view="emit('selectView', { paneId, value: $event })"
        @clear-selection="emit('clearFolderSelection', paneId)"
        @focus-folder="emit('focusFolder', { paneId, folderId: $event })"
        @toggle-folder-expanded="emit('toggleFolderExpanded', $event)"
        @focus-recent-project="emit('focusRecentProject', { paneId, recordId: $event })"
        @create-folder="emit('createFolder', paneId)"
        @open-trash-context-menu="emit('openTrashContextMenu', { paneId, ...$event })"
        @open-folder-context-menu="emit('openFolderContextMenu', { paneId, ...$event })"
        @open-blank-context-menu="emit('openNavBlankContextMenu', { paneId, ...$event })"
        @start-folder-drag="emit('startFolderDrag', $event)"
        @finish-drag="emit('finishDrag')"
        @preview-folder-drop="emit('previewFolderDrop', $event)"
        @apply-folder-drop="emit('applyFolderDrop', $event)"
        @preview-root-drop="emit('previewRootDrop')"
        @apply-root-drop="emit('applyRootDrop')"
        @toggle-batch-selection="emit('toggleBatchSelection', { paneId, target: $event })"
      />
    </div>

    <div
      v-if="secondPaneAvailable && !secondCollapsed"
      :class="secondPaneClass"
      :style="secondPaneStyle"
    >
      <ProjectTreePanel
        @pointerdown.capture="emit('activatePaneScope', { paneId, scope: 'tree' })"
        :item-query="itemQuery"
        :items="secondColumnItems"
        :selected-collection-id="selectedCollectionId"
        :selected-record-id="selectedRecordId"
        :expanded-collection-ids="expandedCollectionIds"
        :is-filter-active="isFilterActive"
        :show-create-actions="showCreateActions"
        :allow-drag="allowDrag"
        :dragged-kind="draggedKind"
        :drop-state="treeDropState"
        :batch-selection-mode="batchSelectionMode"
        :selected-batch-keys="selectedBatchKeys"
        @update:item-query="emit('updateItemQuery', { paneId, value: $event })"
        @clear-selection="emit('clearTreeSelection', paneId)"
        @focus-collection="emit('focusCollection', { paneId, collectionId: $event })"
        @toggle-collection-expanded="emit('toggleCollectionExpanded', $event)"
        @focus-record="emit('focusRecord', { paneId, recordId: $event })"
        @create-project="emit('createProject', paneId)"
        @open-item-context-menu="emit('openItemContextMenu', { paneId, ...$event })"
        @open-blank-context-menu="emit('openTreeBlankContextMenu', { paneId, ...$event })"
        @start-item-drag="emit('startItemDrag', $event)"
        @finish-drag="emit('finishDrag')"
        @preview-tree-drop="emit('previewTreeDrop', $event)"
        @apply-tree-drop="emit('applyTreeDrop', $event)"
        @preview-blank-drop="emit('previewBlankDrop')"
        @apply-blank-drop="emit('applyBlankDrop')"
        @toggle-batch-selection="emit('toggleBatchSelection', { paneId, target: $event })"
      />
    </div>

    <section
      class="flex min-h-0 min-w-0 flex-1 overflow-hidden bg-[var(--canvas-bg)]"
      @pointerdown.capture="emit('activatePaneScope', { paneId, scope: 'tree' })"
    >
      <InspectorPanel
        v-if="selectedRecord"
        :record="selectedRecord"
        :folder-path="folderPath"
        :collection-title="collectionTitle"
        :can-open-current-project-folder="canOpenCurrentProjectFolder"
        :workspace-root-path="workspaceRootPath"
        :format-full-date="formatFullDate"
        :format-relative-date="formatRelativeDate"
        :detail-outline-default-open="detailOutlineDefaultOpen"
        :asset-reuse-groups-by-occurrence-id="assetReuseGroupsByOccurrenceId"
        :asset-import-states="assetImportStates"
        @open-current-project-folder="emit('openProjectFolder', { paneId, recordId: selectedRecord.id })"
        @open-export="emit('openProjectExport', { paneId, recordId: selectedRecord.id })"
        @toggle-project-star="emit('toggleProjectStar', { paneId, recordId: selectedRecord.id })"
        @focus-asset-reuse-occurrence="emit('focusAssetReuseOccurrence', { paneId, occurrence: $event })"
      />

      <RecordGridPanel
        v-else
        :cards="browseCards"
        @focus-record="emit('focusRecord', { paneId, recordId: $event })"
      />
    </section>
  </section>
</template>
