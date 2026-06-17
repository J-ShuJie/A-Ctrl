<script setup lang="ts">
import { ChevronRight } from "lucide-vue-next";
import { onBeforeUnmount } from "vue";
import EntityIcon from "./EntityIcon.vue";
import { resolveEntityIconColor, type EntityIconColor } from "../lib/entityColors";

defineOptions({ name: "FolderTreeNode" });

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

type FolderDropPosition = "before" | "inside" | "after";
type PendingFolderDrag = {
  pointerId: number;
  startX: number;
  startY: number;
  started: boolean;
};

const POINTER_DRAG_START_DISTANCE = 4;

const props = withDefaults(
  defineProps<{
    node: FolderTreeNodeView;
    selectedFolderId: string | null;
    depth?: number;
    isDimmed?: boolean;
    draggedKind?: "folder" | "collection" | "project" | null;
    allowDrag?: boolean;
    dropState?: { folderId: string; position: FolderDropPosition } | null;
    batchSelectionMode?: boolean;
    selectedBatchKeys?: string[];
  }>(),
  {
    depth: 0,
    isDimmed: false,
    draggedKind: null,
    allowDrag: false,
    dropState: null,
    batchSelectionMode: false,
    selectedBatchKeys: () => [],
  },
);

let pendingFolderDrag: PendingFolderDrag | null = null;

const emit = defineEmits<{
  focusFolder: [folderId: string];
  toggleFolderExpanded: [folderId: string];
  openFolderContextMenu: [payload: { folderId: string; clientX: number; clientY: number }];
  startFolderDrag: [folderId: string];
  finishDrag: [];
  previewFolderDrop: [payload: { folderId: string; position: FolderDropPosition }];
  applyFolderDrop: [payload: { folderId: string; position: FolderDropPosition }];
  toggleBatchSelection: [payload: { kind: "folder"; id: string }];
}>();

function rowClass(isSelected: boolean) {
  if (props.node.isVirtual) {
    return isSelected
      ? "bg-[rgba(209,138,68,0.14)] font-semibold italic text-[var(--accent)] shadow-[inset_2px_0_0_var(--accent)]"
      : "font-semibold italic text-[var(--accent)] hover:bg-[rgba(209,138,68,0.08)]";
  }

  if (isSelected) {
    return "bg-[rgba(28,22,14,0.08)] text-[var(--ink)]";
  }

  if (props.depth === 0) {
    return "font-semibold text-[var(--ink)] hover:bg-white/60";
  }

  if (props.node.isLeaf) {
    return "text-[var(--muted)] hover:bg-white/60 hover:text-[var(--ink)]";
  }

  return "text-[var(--ink)] hover:bg-white/60";
}

function rowPadding(depth: number) {
  return `${12 + depth * 12}px`;
}

function batchSelectionKey() {
  return `folder:${props.node.id}`;
}

function isBatchSelected() {
  return props.selectedBatchKeys.includes(batchSelectionKey());
}

function canBatchSelect() {
  return props.batchSelectionMode && !props.node.isVirtual;
}

function selectionCircleClass() {
  return isBatchSelected()
    ? "border-[#2f9e62] bg-[#2f9e62] shadow-[inset_0_0_0_3px_white]"
    : "border-[rgba(28,22,14,0.28)] bg-white";
}

function toggleBatchSelection() {
  if (!canBatchSelect()) {
    return;
  }

  emit("toggleBatchSelection", { kind: "folder", id: props.node.id });
}

function isDraggingSource() {
  return pendingFolderDrag?.started === true;
}

function canDragFolder() {
  return props.allowDrag && !props.node.isVirtual;
}

function handleContextMenu(event: MouseEvent) {
  emit("openFolderContextMenu", {
    folderId: props.node.id,
    clientX: event.clientX,
    clientY: event.clientY,
  });
}

function isPointerDragActive() {
  return props.draggedKind !== null || pendingFolderDrag?.started === true;
}

function shouldIgnoreDragPointer(event: PointerEvent) {
  const target = event.target;
  return target instanceof Element && !!target.closest("[data-drag-ignore='true']");
}

function removePendingFolderDragListeners() {
  window.removeEventListener("pointermove", handlePendingFolderPointerMove);
  window.removeEventListener("pointerup", handlePendingFolderPointerEnd);
  window.removeEventListener("pointercancel", handlePendingFolderPointerCancel);
}

function resetPendingFolderDrag(shouldFinish: boolean) {
  const didStart = pendingFolderDrag?.started === true;
  pendingFolderDrag = null;
  removePendingFolderDragListeners();
  if (shouldFinish && didStart) {
    emit("finishDrag");
  }
}

function handlePendingFolderPointerMove(event: PointerEvent) {
  const pending = pendingFolderDrag;
  if (!pending || event.pointerId !== pending.pointerId) {
    return;
  }

  if (event.buttons === 0) {
    resetPendingFolderDrag(true);
    return;
  }

  const distance = Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY);
  if (!pending.started) {
    if (distance < POINTER_DRAG_START_DISTANCE) {
      return;
    }

    pending.started = true;
    emit("startFolderDrag", props.node.id);
  }

  event.preventDefault();
}

function handlePendingFolderPointerEnd(event: PointerEvent) {
  const pending = pendingFolderDrag;
  if (!pending || event.pointerId !== pending.pointerId) {
    return;
  }

  if (pending.started) {
    event.preventDefault();
  }
  resetPendingFolderDrag(true);
}

function handlePendingFolderPointerCancel(event: PointerEvent) {
  const pending = pendingFolderDrag;
  if (!pending || event.pointerId !== pending.pointerId) {
    return;
  }

  resetPendingFolderDrag(true);
}

function handleFolderPointerDown(event: PointerEvent) {
  if (!props.allowDrag || props.node.isVirtual || event.button !== 0 || shouldIgnoreDragPointer(event)) {
    return;
  }

  resetPendingFolderDrag(false);
  pendingFolderDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    started: false,
  };
  window.addEventListener("pointermove", handlePendingFolderPointerMove);
  window.addEventListener("pointerup", handlePendingFolderPointerEnd);
  window.addEventListener("pointercancel", handlePendingFolderPointerCancel);
}

function resolveDropPosition(event: PointerEvent) {
  const currentTarget = event.currentTarget;
  if (!(currentTarget instanceof HTMLElement)) {
    return "inside" as const;
  }

  const rect = currentTarget.getBoundingClientRect();
  const offsetY = event.clientY - rect.top;
  const slotHeight = Math.min(10, Math.max(6, rect.height * 0.22));

  if (offsetY <= slotHeight) {
    return "before" as const;
  }

  if (rect.height - offsetY <= slotHeight) {
    return "after" as const;
  }

  return "inside" as const;
}

function handleFolderPointerMove(event: PointerEvent) {
  if (!isPointerDragActive()) {
    return;
  }

  if (props.node.isVirtual) {
    return;
  }

  event.preventDefault();
  emit("previewFolderDrop", {
    folderId: props.node.id,
    position: resolveDropPosition(event),
  });
}

function handleFolderPointerUp(event: PointerEvent) {
  if (!isPointerDragActive()) {
    return;
  }

  if (props.node.isVirtual) {
    return;
  }

  event.preventDefault();
  emit("applyFolderDrop", {
    folderId: props.node.id,
    position: resolveDropPosition(event),
  });
}

function isDropActive(position: FolderDropPosition) {
  return props.dropState?.folderId === props.node.id && props.dropState.position === position;
}

function dropIndicatorClass(position: "before" | "after") {
  const edgeClass = position === "before" ? "top-0" : "bottom-0";
  const colorClass =
    props.draggedKind === "project" || props.draggedKind === "collection"
      ? "bg-[var(--actrl-entity-auto-color)] shadow-[0_0_0_1px_var(--actrl-entity-auto-color),0_0_10px_var(--actrl-entity-auto-color)]"
      : "bg-[var(--accent)] shadow-[0_0_0_1px_rgba(209,138,68,0.18),0_0_10px_rgba(209,138,68,0.32)]";

  return ["pointer-events-none absolute left-2 right-2 z-[2] h-1 rounded-full", edgeClass, colorClass];
}

function insideDropClass() {
  if (!isDropActive("inside")) {
    return "";
  }

  if (props.draggedKind === "project" || props.draggedKind === "collection") {
    return "bg-[var(--actrl-color-selected)] text-[var(--ink)] shadow-[inset_4px_0_0_var(--actrl-entity-auto-color),inset_0_0_0_2px_var(--actrl-color-selected)]";
  }

  return "bg-[rgba(209,138,68,0.14)] text-[var(--ink)] shadow-[inset_4px_0_0_var(--accent),inset_0_0_0_2px_rgba(209,138,68,0.34)]";
}

onBeforeUnmount(() => {
  resetPendingFolderDrag(true);
});
</script>

<template>
  <div>
    <div
      class="relative"
      data-nav-item="true"
      @pointermove="handleFolderPointerMove"
      @pointerup="handleFolderPointerUp"
    >
      <div
        v-if="isDropActive('before')"
        :class="dropIndicatorClass('before')"
      ></div>
      <div
        v-if="isDropActive('after')"
        :class="dropIndicatorClass('after')"
      ></div>

      <button
        type="button"
        data-nav-item="true"
        data-folder-node="true"
        class="actrl-control-radius flex w-full items-center py-2 pr-2 text-left text-sm transition"
        :class="[
          rowClass(selectedFolderId === node.id),
          insideDropClass(),
          canDragFolder() ? 'cursor-grab touch-none select-none active:cursor-grabbing' : '',
          isDraggingSource() ? 'opacity-60' : '',
          isDimmed && !node.isVirtual ? 'opacity-45 hover:opacity-70' : '',
          canBatchSelect() ? 'pr-10' : '',
        ]"
        :style="{ paddingLeft: rowPadding(depth) }"
        @click="emit('focusFolder', node.id)"
        @pointerdown="handleFolderPointerDown"
        @contextmenu.prevent="handleContextMenu"
      >
        <EntityIcon
          :name="node.icon"
          kind="folder"
          class="mr-2 h-4 w-4 shrink-0"
          :color="node.isVirtual ? 'var(--actrl-entity-auto-color, var(--accent))' : resolveEntityIconColor(node.iconColor, 'folder', node.id)"
        />
        <span class="min-w-0 flex-1 truncate">{{ node.name }}</span>
        <span v-if="node.trashCountdownLabel" class="ml-3 shrink-0 text-xs text-[var(--muted)]">
          {{ node.trashCountdownLabel }}
        </span>
        <button
          v-if="node.hasChildren"
          type="button"
          data-drag-ignore="true"
          class="ml-2 flex h-5 w-5 shrink-0 items-center justify-center text-[var(--muted)] opacity-70 transition hover:opacity-100"
          @click.stop="emit('toggleFolderExpanded', node.id)"
          @contextmenu.prevent.stop="handleContextMenu"
        >
          <ChevronRight
            class="h-3.5 w-3.5 transition-transform"
            :class="node.isExpanded ? 'rotate-90' : ''"
            aria-hidden="true"
          />
        </button>
      </button>
      <button
        v-if="canBatchSelect()"
        type="button"
        data-drag-ignore="true"
        class="absolute right-1 top-1/2 z-[3] flex h-9 w-9 -translate-y-1/2 items-center justify-center"
        :aria-pressed="isBatchSelected()"
        @click.stop="toggleBatchSelection"
        @pointerdown.stop
        @contextmenu.prevent.stop="handleContextMenu"
      >
        <span
          class="h-4 w-4 rounded-full border transition"
          :class="selectionCircleClass()"
        ></span>
      </button>
    </div>

    <div v-if="node.isExpanded && node.children.length" class="relative">
      <FolderTreeNode
        v-for="child in node.children"
        :key="child.id"
        :node="child"
        :selected-folder-id="selectedFolderId"
        :depth="depth + 1"
        :is-dimmed="isDimmed"
        :dragged-kind="draggedKind"
        :allow-drag="allowDrag"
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
  </div>
</template>
