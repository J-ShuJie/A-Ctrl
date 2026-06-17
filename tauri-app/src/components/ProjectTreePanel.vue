<script setup lang="ts">
// UI rule from user: do not add explanatory/help cards unless the user explicitly requests them.
import { ChevronRight, Star } from "lucide-vue-next";
import { onBeforeUnmount } from "vue";
import EntityIcon from "./EntityIcon.vue";
import { useAppI18n } from "../lib/appLanguage";
import { resolveEntityIconColor, type EntityIconColor } from "../lib/entityColors";

interface CollectionChildView {
  id: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
  starred: boolean;
  createdLabel: string;
  model: string;
  trashCountdownLabel?: string;
}

interface CollectionItemView {
  kind: "collection";
  id: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
  createdLabel: string;
  model: string;
  trashCountdownLabel?: string;
  projectCount: number;
  projects: CollectionChildView[];
}

interface ProjectItemView {
  kind: "project";
  id: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
  starred: boolean;
  createdLabel: string;
  model: string;
  trashCountdownLabel?: string;
}

type SecondColumnItemView = CollectionItemView | ProjectItemView;
type TreeDropTarget = { kind: "collection" | "project"; id: string };
type TreeDropPosition = "before" | "inside" | "after";
type PendingItemDrag = {
  pointerId: number;
  startX: number;
  startY: number;
  payload: TreeDropTarget;
  started: boolean;
};

const POINTER_DRAG_START_DISTANCE = 4;

const props = withDefaults(
  defineProps<{
    itemQuery: string;
    items: SecondColumnItemView[];
    selectedCollectionId: string | null;
    selectedRecordId: string | null;
    expandedCollectionIds: string[];
    isFilterActive: boolean;
    showCreateActions: boolean;
    allowDrag?: boolean;
    draggedKind?: "folder" | "collection" | "project" | null;
    dropState?: { kind: "collection" | "project"; id: string; position: TreeDropPosition } | null;
    batchSelectionMode?: boolean;
    selectedBatchKeys?: string[];
  }>(),
  {
    allowDrag: false,
    draggedKind: null,
    dropState: null,
    batchSelectionMode: false,
    selectedBatchKeys: () => [],
  },
);

const emit = defineEmits<{
  "update:itemQuery": [value: string];
  toggleFilter: [];
  focusCollection: [collectionId: string];
  toggleCollectionExpanded: [collectionId: string];
  focusRecord: [recordId: string];
  createProject: [];
  clearSelection: [];
  openItemContextMenu: [
    payload: { kind: "collection" | "project"; id: string; clientX: number; clientY: number },
  ];
  openBlankContextMenu: [payload: { clientX: number; clientY: number }];
  startItemDrag: [payload: { kind: "collection" | "project"; id: string }];
  finishDrag: [];
  previewTreeDrop: [payload: { kind: "collection" | "project"; id: string; position: TreeDropPosition }];
  applyTreeDrop: [payload: { kind: "collection" | "project"; id: string; position: TreeDropPosition }];
  previewBlankDrop: [];
  applyBlankDrop: [];
  toggleBatchSelection: [payload: { kind: "collection" | "project"; id: string }];
}>();

const { t } = useAppI18n();
const SECOND_COLUMN_ROW_CLASS =
  "actrl-control-radius flex h-16 w-full flex-col items-stretch justify-center px-3 py-2 text-left transition hover:bg-white/50";
const SECOND_COLUMN_COLLECTION_ROW_CLASS = `${SECOND_COLUMN_ROW_CLASS} outline-none`;
let pendingItemDrag: PendingItemDrag | null = null;

function handleBlankPointer(event: MouseEvent) {
  const target = event.target;
  if (target instanceof Element && target.closest("[data-tree-item='true']")) {
    return;
  }

  emit("clearSelection");
}

function handleBlankContextMenu(event: MouseEvent) {
  const target = event.target;
  if (target instanceof Element && target.closest("[data-tree-item='true']")) {
    return;
  }

  event.preventDefault();
  emit("openBlankContextMenu", {
    clientX: event.clientX,
    clientY: event.clientY,
  });
}

function canDragItem() {
  return props.allowDrag;
}

function isDraggingSource(payload: TreeDropTarget) {
  return (
    pendingItemDrag?.started === true &&
    pendingItemDrag.payload.kind === payload.kind &&
    pendingItemDrag.payload.id === payload.id
  );
}

function isPointerDragActive() {
  return props.draggedKind !== null || pendingItemDrag?.started === true;
}

function shouldIgnoreDragPointer(event: PointerEvent) {
  const target = event.target;
  return target instanceof Element && !!target.closest("[data-drag-ignore='true']");
}

function removePendingItemDragListeners() {
  window.removeEventListener("pointermove", handlePendingItemPointerMove);
  window.removeEventListener("pointerup", handlePendingItemPointerEnd);
  window.removeEventListener("pointercancel", handlePendingItemPointerCancel);
}

function resetPendingItemDrag(shouldFinish: boolean) {
  const didStart = pendingItemDrag?.started === true;
  pendingItemDrag = null;
  removePendingItemDragListeners();
  if (shouldFinish && didStart) {
    emit("finishDrag");
  }
}

function handlePendingItemPointerMove(event: PointerEvent) {
  const pending = pendingItemDrag;
  if (!pending || event.pointerId !== pending.pointerId) {
    return;
  }

  if (event.buttons === 0) {
    resetPendingItemDrag(true);
    return;
  }

  const distance = Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY);
  if (!pending.started) {
    if (distance < POINTER_DRAG_START_DISTANCE) {
      return;
    }

    pending.started = true;
    emit("startItemDrag", pending.payload);
  }

  event.preventDefault();
}

function handlePendingItemPointerEnd(event: PointerEvent) {
  const pending = pendingItemDrag;
  if (!pending || event.pointerId !== pending.pointerId) {
    return;
  }

  if (pending.started) {
    event.preventDefault();
  }
  resetPendingItemDrag(true);
}

function handlePendingItemPointerCancel(event: PointerEvent) {
  const pending = pendingItemDrag;
  if (!pending || event.pointerId !== pending.pointerId) {
    return;
  }

  resetPendingItemDrag(true);
}

function handleItemPointerDown(event: PointerEvent, payload: TreeDropTarget) {
  if (!props.allowDrag || event.button !== 0 || shouldIgnoreDragPointer(event)) {
    return;
  }

  resetPendingItemDrag(false);
  pendingItemDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    payload,
    started: false,
  };
  window.addEventListener("pointermove", handlePendingItemPointerMove);
  window.addEventListener("pointerup", handlePendingItemPointerEnd);
  window.addEventListener("pointercancel", handlePendingItemPointerCancel);
}

function handleBlankPointerMove(event: PointerEvent) {
  if (!isPointerDragActive()) {
    return;
  }

  const target = event.target;
  if (target instanceof Element && target.closest("[data-tree-item='true']")) {
    return;
  }

  event.preventDefault();
  emit("previewBlankDrop");
}

function handleBlankPointerUp(event: PointerEvent) {
  if (!isPointerDragActive()) {
    return;
  }

  const target = event.target;
  if (target instanceof Element && target.closest("[data-tree-item='true']")) {
    return;
  }

  event.preventDefault();
  emit("applyBlankDrop");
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

function handleTreePointerMove(event: PointerEvent, payload: TreeDropTarget) {
  if (!isPointerDragActive()) {
    return;
  }

  event.preventDefault();
  emit("previewTreeDrop", {
    ...payload,
    position: resolveDropPosition(event),
  });
}

function handleTreePointerUp(event: PointerEvent, payload: TreeDropTarget) {
  if (!isPointerDragActive()) {
    return;
  }

  event.preventDefault();
  emit("applyTreeDrop", {
    ...payload,
    position: resolveDropPosition(event),
  });
}

function isDropActive(kind: "collection" | "project", id: string, position: TreeDropPosition) {
  return props.dropState?.kind === kind && props.dropState.id === id && props.dropState.position === position;
}

function batchSelectionKey(kind: "collection" | "project", id: string) {
  return `${kind}:${id}`;
}

function isBatchSelected(kind: "collection" | "project", id: string) {
  return props.selectedBatchKeys.includes(batchSelectionKey(kind, id));
}

function selectionCircleClass(kind: "collection" | "project", id: string) {
  return isBatchSelected(kind, id)
    ? "border-[#2f9e62] bg-[#2f9e62] shadow-[inset_0_0_0_3px_white]"
    : "border-[rgba(28,22,14,0.28)] bg-white";
}

function dropIndicatorClass(kind: "collection" | "project", position: "before" | "after") {
  const edgeClass = position === "before" ? "top-0" : "bottom-0";
  const colorClass =
    kind === "collection"
      ? "bg-[var(--actrl-entity-auto-color)] shadow-[0_0_0_1px_var(--actrl-entity-auto-color),0_0_10px_var(--actrl-entity-auto-color)]"
      : "bg-[var(--accent)] shadow-[0_0_0_1px_rgba(209,138,68,0.18),0_0_10px_rgba(209,138,68,0.30)]";

  return ["pointer-events-none absolute left-2 right-2 z-[2] h-1 rounded-full", edgeClass, colorClass];
}

function insideDropClass(kind: "collection" | "project", id: string) {
  if (!isDropActive(kind, id, "inside")) {
    return "";
  }

  if (kind === "collection") {
    return "bg-[var(--actrl-color-selected)] shadow-[inset_4px_0_0_var(--actrl-entity-auto-color),inset_0_0_0_2px_var(--actrl-color-selected)]";
  }

  return "bg-[rgba(209,138,68,0.15)] shadow-[inset_4px_0_0_var(--accent),inset_0_0_0_2px_rgba(209,138,68,0.34)]";
}

onBeforeUnmount(() => {
  resetPendingItemDrag(true);
});
</script>

<template>
  <section class="flex min-h-0 w-full shrink-0 flex-col border-r border-[var(--line)] bg-[var(--pane-bg)]">
    <div class="panel-scroll flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden" @click="handleBlankPointer" @contextmenu="handleBlankContextMenu">
      <div class="px-2 py-2">
        <div v-for="item in items" :key="item.id" class="border-b border-[var(--line)] last:border-b-0">
          <template v-if="item.kind === 'collection'">
            <div
              class="relative"
              data-tree-item="true"
              @pointermove="handleTreePointerMove($event, { kind: 'collection', id: item.id })"
              @pointerup="handleTreePointerUp($event, { kind: 'collection', id: item.id })"
            >
              <div
                v-if="isDropActive('collection', item.id, 'before')"
                :class="dropIndicatorClass('collection', 'before')"
              ></div>
              <div
                v-if="isDropActive('collection', item.id, 'after')"
                :class="dropIndicatorClass('collection', 'after')"
              ></div>

              <div
                data-tree-item="true"
                role="button"
                tabindex="0"
                :class="[
                  SECOND_COLUMN_COLLECTION_ROW_CLASS,
                  selectedCollectionId === item.id && !selectedRecordId ? 'bg-[rgba(28,22,14,0.08)]' : '',
                  insideDropClass('collection', item.id),
                  canDragItem() ? 'cursor-grab touch-none select-none active:cursor-grabbing' : '',
                  isDraggingSource({ kind: 'collection', id: item.id }) ? 'opacity-60' : '',
                  batchSelectionMode ? 'pr-12' : '',
                ]"
                @click="emit('focusCollection', item.id)"
                @pointerdown="handleItemPointerDown($event, { kind: 'collection', id: item.id })"
                @keydown.enter.prevent="emit('focusCollection', item.id)"
                @keydown.space.prevent="emit('focusCollection', item.id)"
                @contextmenu.prevent="
                  emit('openItemContextMenu', {
                    kind: 'collection',
                    id: item.id,
                    clientX: $event.clientX,
                    clientY: $event.clientY,
                  })
                "
              >
                <div class="flex items-center gap-2">
                  <EntityIcon :name="item.icon" kind="collection" class="h-4 w-4 shrink-0" :color="resolveEntityIconColor(item.iconColor, 'collection', item.id)" />
                  <span class="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--ink)]">{{ item.title }}</span>
                  <span class="shrink-0 text-xs text-[var(--muted)]">{{ item.projectCount }}</span>
                  <button
                    v-if="item.projects.length"
                    type="button"
                    data-drag-ignore="true"
                    class="flex h-5 w-5 shrink-0 items-center justify-center text-[var(--muted)] opacity-70 transition hover:opacity-100"
                    :aria-label="t('切换集合')"
                    @click.stop="emit('toggleCollectionExpanded', item.id)"
                    @contextmenu.prevent.stop="
                      emit('openItemContextMenu', {
                        kind: 'collection',
                        id: item.id,
                        clientX: $event.clientX,
                        clientY: $event.clientY,
                      })
                    "
                  >
                    <ChevronRight
                      class="h-3.5 w-3.5 transition-transform"
                      :class="expandedCollectionIds.includes(item.id) ? 'rotate-90' : ''"
                      aria-hidden="true"
                    />
                  </button>
                </div>
                <div class="mt-1 flex items-center justify-between gap-3 text-xs text-[var(--muted)]">
                  <span class="truncate">{{ item.createdLabel }}</span>
                  <span class="shrink-0 truncate text-right">{{ item.trashCountdownLabel || item.model }}</span>
                </div>
              </div>
              <button
                v-if="batchSelectionMode"
                type="button"
                data-drag-ignore="true"
                class="absolute right-1 top-1/2 z-[3] flex h-9 w-9 -translate-y-1/2 items-center justify-center"
                :aria-pressed="isBatchSelected('collection', item.id)"
                @click.stop="emit('toggleBatchSelection', { kind: 'collection', id: item.id })"
                @pointerdown.stop
                @contextmenu.prevent.stop="
                  emit('openItemContextMenu', {
                    kind: 'collection',
                    id: item.id,
                    clientX: $event.clientX,
                    clientY: $event.clientY,
                  })
                "
              >
                <span
                  class="h-4 w-4 rounded-full border transition"
                  :class="selectionCircleClass('collection', item.id)"
                ></span>
              </button>
            </div>

            <div v-if="item.projects.length && expandedCollectionIds.includes(item.id)" class="relative pl-4">
              <div
                v-for="project in item.projects"
                :key="project.id"
                class="relative"
                data-tree-item="true"
                @pointermove="handleTreePointerMove($event, { kind: 'project', id: project.id })"
                @pointerup="handleTreePointerUp($event, { kind: 'project', id: project.id })"
              >
                <div
                  v-if="isDropActive('project', project.id, 'before')"
                  :class="dropIndicatorClass('project', 'before')"
                ></div>
                <div
                  v-if="isDropActive('project', project.id, 'after')"
                  :class="dropIndicatorClass('project', 'after')"
                ></div>

                <button
                  type="button"
                  data-tree-item="true"
                  :class="[
                    SECOND_COLUMN_ROW_CLASS,
                    selectedRecordId === project.id ? 'bg-[rgba(28,22,14,0.08)]' : '',
                    insideDropClass('project', project.id),
                    canDragItem() ? 'cursor-grab touch-none select-none active:cursor-grabbing' : '',
                    isDraggingSource({ kind: 'project', id: project.id }) ? 'opacity-60' : '',
                    batchSelectionMode ? 'pr-12' : '',
                  ]"
                  @click="emit('focusRecord', project.id)"
                  @pointerdown="handleItemPointerDown($event, { kind: 'project', id: project.id })"
                  @contextmenu.prevent="
                    emit('openItemContextMenu', {
                      kind: 'project',
                      id: project.id,
                      clientX: $event.clientX,
                      clientY: $event.clientY,
                    })
                  "
                >
                  <div class="flex items-center justify-between gap-3">
                    <EntityIcon :name="project.icon" kind="project" class="h-4 w-4 shrink-0" :color="resolveEntityIconColor(project.iconColor, 'project', project.id)" />
                    <span class="min-w-0 flex-1 truncate text-sm text-[var(--ink)]">{{ project.title }}</span>
                    <Star
                      v-if="project.starred"
                      class="h-3.5 w-3.5 shrink-0 fill-[var(--accent)] text-[var(--accent)]"
                      aria-hidden="true"
                    />
                    <span v-if="project.trashCountdownLabel" class="shrink-0 text-xs text-[var(--muted)]">
                      {{ project.trashCountdownLabel }}
                    </span>
                  </div>
                  <div class="mt-1 flex items-center justify-between gap-3 text-xs text-[var(--muted)]">
                    <span class="truncate">{{ project.createdLabel }}</span>
                    <span class="max-w-[150px] shrink-0 truncate text-right">{{ project.model }}</span>
                  </div>
                </button>
                <button
                  v-if="batchSelectionMode"
                  type="button"
                  data-drag-ignore="true"
                  class="absolute right-1 top-1/2 z-[3] flex h-9 w-9 -translate-y-1/2 items-center justify-center"
                  :aria-pressed="isBatchSelected('project', project.id)"
                  @click.stop="emit('toggleBatchSelection', { kind: 'project', id: project.id })"
                  @pointerdown.stop
                  @contextmenu.prevent.stop="
                    emit('openItemContextMenu', {
                      kind: 'project',
                      id: project.id,
                      clientX: $event.clientX,
                      clientY: $event.clientY,
                    })
                  "
                >
                  <span
                    class="h-4 w-4 rounded-full border transition"
                    :class="selectionCircleClass('project', project.id)"
                  ></span>
                </button>
              </div>
            </div>
          </template>

          <div
            v-else
            class="relative"
            data-tree-item="true"
            @pointermove="handleTreePointerMove($event, { kind: 'project', id: item.id })"
            @pointerup="handleTreePointerUp($event, { kind: 'project', id: item.id })"
          >
            <div
              v-if="isDropActive('project', item.id, 'before')"
              :class="dropIndicatorClass('project', 'before')"
            ></div>
            <div
              v-if="isDropActive('project', item.id, 'after')"
              :class="dropIndicatorClass('project', 'after')"
            ></div>

            <button
              type="button"
              data-tree-item="true"
              :class="[
                SECOND_COLUMN_ROW_CLASS,
                selectedRecordId === item.id ? 'bg-[rgba(28,22,14,0.08)]' : '',
                insideDropClass('project', item.id),
                canDragItem() ? 'cursor-grab touch-none select-none active:cursor-grabbing' : '',
                isDraggingSource({ kind: 'project', id: item.id }) ? 'opacity-60' : '',
                batchSelectionMode ? 'pr-12' : '',
              ]"
              @click="emit('focusRecord', item.id)"
              @pointerdown="handleItemPointerDown($event, { kind: 'project', id: item.id })"
              @contextmenu.prevent="
                emit('openItemContextMenu', {
                  kind: 'project',
                  id: item.id,
                  clientX: $event.clientX,
                  clientY: $event.clientY,
                })
              "
            >
              <div class="flex items-center justify-between gap-3">
                <EntityIcon :name="item.icon" kind="project" class="h-4 w-4 shrink-0" :color="resolveEntityIconColor(item.iconColor, 'project', item.id)" />
                <span class="min-w-0 flex-1 truncate text-sm text-[var(--ink)]">{{ item.title }}</span>
                <Star
                  v-if="item.starred"
                  class="h-3.5 w-3.5 shrink-0 fill-[var(--accent)] text-[var(--accent)]"
                  aria-hidden="true"
                />
                <span v-if="item.trashCountdownLabel" class="shrink-0 text-xs text-[var(--muted)]">
                  {{ item.trashCountdownLabel }}
                </span>
              </div>
              <div class="mt-1 flex items-center justify-between gap-3 text-xs text-[var(--muted)]">
                <span class="truncate">{{ item.createdLabel }}</span>
                <span class="max-w-[150px] shrink-0 truncate text-right">{{ item.model }}</span>
              </div>
            </button>
            <button
              v-if="batchSelectionMode"
              type="button"
              data-drag-ignore="true"
              class="absolute right-1 top-1/2 z-[3] flex h-9 w-9 -translate-y-1/2 items-center justify-center"
              :aria-pressed="isBatchSelected('project', item.id)"
              @click.stop="emit('toggleBatchSelection', { kind: 'project', id: item.id })"
              @pointerdown.stop
              @contextmenu.prevent.stop="
                emit('openItemContextMenu', {
                  kind: 'project',
                  id: item.id,
                  clientX: $event.clientX,
                  clientY: $event.clientY,
                })
              "
            >
              <span
                class="h-4 w-4 rounded-full border transition"
                :class="selectionCircleClass('project', item.id)"
              ></span>
            </button>
          </div>
        </div>
        <div class="min-h-10" @pointermove="handleBlankPointerMove" @pointerup="handleBlankPointerUp"></div>
      </div>
    </div>
  </section>
</template>
