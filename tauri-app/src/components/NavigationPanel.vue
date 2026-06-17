<script setup lang="ts">
// UI rule from user: do not add explanatory/help cards unless the user explicitly requests them.
import type { LibraryView } from "../types/library";
import { House, Inbox, Star, Trash2 } from "lucide-vue-next";
import type { Component } from "vue";
import EntityIcon from "./EntityIcon.vue";
import FolderTreeNode from "./FolderTreeNode.vue";
import { useAppI18n } from "../lib/appLanguage";
import { resolveEntityIconColor, type EntityIconColor } from "../lib/entityColors";

interface ViewOption {
  value: LibraryView;
  label: string;
  count?: number;
}

interface RecentProjectView {
  id: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
}

interface FolderTreeNodeView {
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

const props = defineProps<{
  activeView: LibraryView | null;
  viewOptions: ViewOption[];
  navQuery: string;
  isFilterActive: boolean;
  recentProjects: RecentProjectView[];
  folders: FolderTreeNodeView[];
  selectedFolderId: string | null;
  dimFolderHierarchy?: boolean;
  allowDrag?: boolean;
  draggedKind?: "folder" | "collection" | "project" | null;
  dropState?: { folderId: string; position: "before" | "inside" | "after" } | null;
  batchSelectionMode?: boolean;
  selectedBatchKeys?: string[];
}>();

const emit = defineEmits<{
  "update:navQuery": [value: string];
  toggleFilter: [];
  selectView: [value: LibraryView];
  focusFolder: [folderId: string];
  toggleFolderExpanded: [folderId: string];
  focusRecentProject: [recordId: string];
  createFolder: [];
  clearSelection: [];
  openTrashContextMenu: [payload: { clientX: number; clientY: number }];
  openFolderContextMenu: [payload: { folderId: string; clientX: number; clientY: number }];
  openBlankContextMenu: [payload: { clientX: number; clientY: number }];
  startFolderDrag: [folderId: string];
  finishDrag: [];
  previewFolderDrop: [payload: { folderId: string; position: "before" | "inside" | "after" }];
  applyFolderDrop: [payload: { folderId: string; position: "before" | "inside" | "after" }];
  previewRootDrop: [];
  applyRootDrop: [];
  toggleBatchSelection: [payload: { kind: "folder"; id: string }];
}>();

const { t } = useAppI18n();

const viewOptionIcons: Record<LibraryView, { component: Component; color: string; fill?: string }> = {
  all: { component: House, color: "var(--actrl-entity-auto-color, var(--accent))" },
  starred: { component: Star, color: "var(--accent)", fill: "var(--accent)" },
  uncategorized: { component: Inbox, color: "var(--actrl-entity-auto-color, var(--accent))" },
  trash: { component: Trash2, color: "var(--danger, #b84c3d)" },
};

function handleBlankPointer(event: MouseEvent) {
  const target = event.target;
  if (target instanceof Element && target.closest("[data-nav-item='true']")) {
    return;
  }

  emit("clearSelection");
}

function handleBlankContextMenu(event: MouseEvent) {
  const target = event.target;
  if (target instanceof Element && target.closest("[data-nav-item='true']")) {
    return;
  }

  event.preventDefault();
  emit("openBlankContextMenu", {
    clientX: event.clientX,
    clientY: event.clientY,
  });
}

function handleViewContextMenu(event: MouseEvent, value: LibraryView) {
  if (value !== "trash") {
    return;
  }

  event.preventDefault();
  emit("openTrashContextMenu", {
    clientX: event.clientX,
    clientY: event.clientY,
  });
}

function isPointerDragActive() {
  return props.draggedKind !== null;
}

function handleFolderBlankPointerMove(event: PointerEvent) {
  if (!isPointerDragActive()) {
    return;
  }

  const target = event.target;
  if (target instanceof Element && target.closest("[data-nav-item='true']")) {
    return;
  }

  event.preventDefault();
  emit("previewRootDrop");
}

function handleFolderBlankPointerUp(event: PointerEvent) {
  if (!isPointerDragActive()) {
    return;
  }

  const target = event.target;
  if (target instanceof Element && target.closest("[data-nav-item='true']")) {
    return;
  }

  event.preventDefault();
  emit("applyRootDrop");
}
</script>

<template>
  <aside class="flex min-h-0 w-full shrink-0 flex-col border-r border-[var(--line)] bg-[var(--pane-bg-strong)]">
    <div class="panel-scroll nav-scroll-hidden flex-1 overflow-y-auto overflow-x-hidden" @click="handleBlankPointer" @contextmenu="handleBlankContextMenu">
      <nav class="px-2 py-2">
        <button
          v-for="option in viewOptions"
          :key="option.value"
          type="button"
          data-nav-item="true"
          class="actrl-control-radius flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition"
          :class="
            activeView === option.value
              ? 'bg-[rgba(28,22,14,0.08)] text-[var(--ink)]'
              : 'text-[var(--muted)] hover:bg-white/60 hover:text-[var(--ink)]'
          "
          @click="emit('selectView', option.value)"
          @contextmenu="handleViewContextMenu($event, option.value)"
        >
          <span class="flex min-w-0 items-center gap-2">
            <component
              :is="viewOptionIcons[option.value].component"
              aria-hidden="true"
              class="h-4 w-4 shrink-0"
              :style="{
                color: viewOptionIcons[option.value].color,
                fill: viewOptionIcons[option.value].fill ?? 'none',
              }"
            />
            <span class="truncate">{{ option.label }}</span>
          </span>
          <span
            v-if="option.count !== undefined"
            class="shrink-0 text-xs tabular-nums text-[var(--muted)]"
          >
            {{ option.count }}
          </span>
        </button>
      </nav>

      <div class="border-t border-[var(--line)]"></div>

      <section class="px-2 py-2">
        <div class="px-3 pb-1 text-xs font-semibold tracking-[0.18em] text-[var(--muted)]">
          {{ t("最近项目") }}
        </div>
        <div class="space-y-px">
          <button
            v-for="project in recentProjects"
            :key="project.id"
            type="button"
            data-nav-item="true"
            class="flex w-full items-center px-3 py-2 text-left text-sm text-[var(--ink)] transition hover:bg-white/60"
            @click="emit('focusRecentProject', project.id)"
          >
            <EntityIcon :name="project.icon" kind="project" class="mr-2 h-4 w-4 shrink-0" :color="resolveEntityIconColor(project.iconColor, 'project', project.id)" />
            <span class="truncate">{{ project.title }}</span>
          </button>
        </div>
      </section>

      <div class="border-t border-[var(--line)]"></div>

      <section class="px-2 py-2">
        <div class="px-3 pb-1 text-xs font-semibold tracking-[0.18em] text-[var(--muted)]">
          {{ activeView === "trash" ? t("回收站分类") : t("文件夹体系") }}
        </div>
        <div class="space-y-px">
          <FolderTreeNode
            v-for="folder in folders"
            :key="folder.id"
            :node="folder"
            :selected-folder-id="selectedFolderId"
            :is-dimmed="dimFolderHierarchy"
            :allow-drag="allowDrag"
            :dragged-kind="draggedKind"
            :drop-state="dropState"
            :batch-selection-mode="batchSelectionMode"
            :selected-batch-keys="selectedBatchKeys"
            @focus-folder="emit('focusFolder', $event)"
            @toggle-folder-expanded="emit('toggleFolderExpanded', $event)"
            @open-folder-context-menu="emit('openFolderContextMenu', $event)"
            @start-folder-drag="emit('startFolderDrag', $event)"
            @finish-drag="emit('finishDrag')"
            @preview-folder-drop="emit('previewFolderDrop', $event)"
            @apply-folder-drop="emit('applyFolderDrop', $event)"
            @toggle-batch-selection="emit('toggleBatchSelection', $event)"
          />
        </div>
        <div class="min-h-10" @pointermove="handleFolderBlankPointerMove" @pointerup="handleFolderBlankPointerUp"></div>
      </section>
    </div>
  </aside>
</template>
