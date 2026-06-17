<script setup lang="ts">
import { X } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useAppI18n } from "../lib/appLanguage";
import {
  PROJECT_PRESET_ENTRY_TEMPLATES,
  PROJECT_PRESET_FIELDS,
  cloneProjectPreset,
  normalizeProjectPreset,
} from "../lib/projectPresets";
import {
  clearBackdropPointerStart,
  markBackdropPointerStart,
  requestBackdropQuickClose,
  useDialogQuickCloseRequester,
} from "../lib/dialogQuickClose";
import type { ProjectPresetEntryTemplateKey } from "../lib/projectPresets";
import type { ProjectPreset, ProjectPresetCustomField, ProjectPresetFieldKey, ProjectPresetItemLayout } from "../types/library";

type PresetOrderDropPlacement = "before" | "after";

const PRESET_ENTRY_FIELD_ID_PREFIX = "preset-entry:";

const props = defineProps<{
  open: boolean;
  initialValue: ProjectPreset | null;
}>();

const emit = defineEmits<{
  close: [];
  submit: [preset: ProjectPreset];
}>();

const requestQuickClose = useDialogQuickCloseRequester();
const { t, label: knownLabel } = useAppI18n();

const presetDraft = ref<ProjectPreset | null>(null);
const presetEditorScrollRef = ref<HTMLElement | null>(null);
const isPresetOrderDialogOpen = ref(false);
const isPresetEntrySectionOpen = ref(false);
const draggedPresetOrderItemId = ref<string | null>(null);
const activePresetOrderPointerId = ref<number | null>(null);
const presetOrderDropIndex = ref<number | null>(null);
const activePresetOutlineSectionId = ref("");
const manualPresetOutlineSectionId = ref("");
const highlightedPresetEditorSectionId = ref("");
const dialogTitle = computed(() => t("预案"));
const defaultPresetFields = computed(() =>
  PROJECT_PRESET_FIELDS.filter((field) => field.key !== "customFields").map((field) => ({
    ...field,
    label: knownLabel(field.label),
  })),
);
let presetEditorHighlightTimer: ReturnType<typeof setTimeout> | null = null;
let presetEditorNavigationFrame: number | null = null;

function close() {
  emit("close");
}

watch(
  () => [props.open, props.initialValue] as const,
  ([open]) => {
    if (!open || !props.initialValue) {
      stopPresetOrderPointerDrag();
      isPresetOrderDialogOpen.value = false;
      isPresetEntrySectionOpen.value = false;
      clearPresetEditorNavigationTimers();
      activePresetOutlineSectionId.value = "";
      manualPresetOutlineSectionId.value = "";
      highlightedPresetEditorSectionId.value = "";
      presetDraft.value = null;
      return;
    }

    clearPresetEditorNavigationTimers();
    manualPresetOutlineSectionId.value = "";
    highlightedPresetEditorSectionId.value = "";
    presetDraft.value = cloneProjectPreset(props.initialValue);
    isPresetEntrySectionOpen.value = false;
    syncPresetItemLayout();
    void nextTick(updatePresetActiveOutlineSection);
  },
  { immediate: true },
);

function makePresetFieldId() {
  return `preset-field-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function presetEntryTemplateFieldId(key: ProjectPresetEntryTemplateKey) {
  return `${PRESET_ENTRY_FIELD_ID_PREFIX}${key}`;
}

function normalizedPresetEntryLabel(value: string) {
  return value.trim().toLowerCase();
}

function presetEntryTemplateField(key: ProjectPresetEntryTemplateKey) {
  const template = PROJECT_PRESET_ENTRY_TEMPLATES.find((item) => item.key === key);
  if (!template) {
    return null;
  }

  const label = normalizedPresetEntryLabel(template.label);
  return presetDraft.value?.customFields.find((field) => normalizedPresetEntryLabel(field.label) === label) ?? null;
}

function isPresetEntryTemplateEnabled(key: ProjectPresetEntryTemplateKey) {
  return !!presetEntryTemplateField(key);
}

function ensureCustomFieldsEnabled() {
  if (!presetDraft.value || presetDraft.value.enabledFields.includes("customFields")) {
    return;
  }

  presetDraft.value.enabledFields = [...presetDraft.value.enabledFields, "customFields"];
}

function customPresetLayoutItemId(fieldId: string) {
  return `custom:${fieldId}`;
}

function presetOrderItemKey(item: ProjectPresetItemLayout) {
  return customPresetLayoutItemId(item.targetId ?? item.id.replace(/^custom:/, ""));
}

function presetOrderCandidates() {
  if (!presetDraft.value) {
    return [];
  }

  const items: ProjectPresetItemLayout[] = [];

  presetDraft.value.customFields.forEach((field) => {
    items.push({
      id: customPresetLayoutItemId(field.id),
      kind: "customField",
      targetId: field.id,
      order: items.length + 1,
    });
  });

  return items;
}

function normalizePresetOrderItems(source: ProjectPresetItemLayout[] = presetDraft.value?.itemLayout ?? []) {
  const candidates = presetOrderCandidates();
  const candidatesByKey = new Map(candidates.map((item) => [presetOrderItemKey(item), item]));
  const usedKeys = new Set<string>();
  const orderedItems: ProjectPresetItemLayout[] = [];

  [...source]
    .sort((left, right) => left.order - right.order)
    .forEach((item) => {
      const key = presetOrderItemKey(item);
      const candidate = candidatesByKey.get(key);
      if (!candidate || usedKeys.has(key)) {
        return;
      }

      usedKeys.add(key);
      orderedItems.push(candidate);
    });

  for (const candidate of candidates) {
    const key = presetOrderItemKey(candidate);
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

function presetOrderLabel(item: ProjectPresetItemLayout) {
  const field = presetDraft.value?.customFields.find((candidate) => candidate.id === item.targetId);
  return knownLabel(field?.label.trim() || t("自定义条目"));
}

const presetOrderRows = computed(() =>
  normalizePresetOrderItems().map((item, index) => ({
    ...item,
    displayOrder: index + 1,
    label: presetOrderLabel(item),
  })),
);

const hasPresetOrderRows = computed(() => presetOrderRows.value.length > 0);

const presetOutlineRows = computed(() => {
  const rows = [
    { id: "name", label: t("名称"), sectionId: "name" },
    { id: "defaults", label: t("默认项"), sectionId: "defaults" },
    { id: "entryTemplates", label: t("预设条目"), sectionId: "entryTemplates" },
    { id: "customFields", label: t("自定义条目"), sectionId: "customFields" },
  ];

  presetOrderRows.value.forEach((item) => {
    rows.push({ id: item.id, label: item.label, sectionId: item.id });
  });

  return rows;
});

function presetOutlineButtonClass(sectionId: string) {
  return activePresetOutlineSectionId.value === sectionId
    ? "border-[rgba(209,138,68,0.52)] bg-[rgba(209,138,68,0.14)] text-[var(--ink)]"
    : "border-transparent text-[var(--ink)] hover:border-[var(--line)] hover:bg-white/70";
}

function presetEditorSectionClass(sectionId: string) {
  const highlightFrame =
    "actrl-highlight-frame relative before:pointer-events-none before:absolute before:-inset-2 before:border-2 before:border-[rgba(209,138,68,0.82)] before:bg-[rgba(209,138,68,0.04)] before:content-[''] before:transition-opacity before:duration-150";
  return highlightedPresetEditorSectionId.value === sectionId
    ? `${highlightFrame} before:opacity-100`
    : `${highlightFrame} before:opacity-0`;
}

function presetEditorSections() {
  const root = presetEditorScrollRef.value;
  return root ? Array.from(root.querySelectorAll<HTMLElement>("[data-preset-editor-section-id]")) : [];
}

function findPresetEditorSection(sectionId: string) {
  return presetEditorSections().find((element) => element.dataset.presetEditorSectionId === sectionId) ?? null;
}

function presetOutlineSectionExists(sectionId: string) {
  return presetOutlineRows.value.some((row) => row.sectionId === sectionId);
}

function releasePresetManualOutlineSelection() {
  manualPresetOutlineSectionId.value = "";
}

function cancelPresetEditorArrivalWatch() {
  if (presetEditorNavigationFrame !== null) {
    cancelAnimationFrame(presetEditorNavigationFrame);
    presetEditorNavigationFrame = null;
  }
}

function isBetterPresetOutlineCandidate(
  candidate: { id: string; centerDistance: number; visibleRatio: number; height: number },
  best: { id: string; centerDistance: number; visibleRatio: number; height: number } | null,
) {
  if (!best) {
    return true;
  }

  const centerDelta = candidate.centerDistance - best.centerDistance;
  if (Math.abs(centerDelta) > 48) {
    return centerDelta < 0;
  }

  const visibleDelta = candidate.visibleRatio - best.visibleRatio;
  if (Math.abs(visibleDelta) > 0.08) {
    return visibleDelta > 0;
  }

  return candidate.height < best.height;
}

function updatePresetActiveOutlineSection() {
  if (manualPresetOutlineSectionId.value) {
    if (presetOutlineSectionExists(manualPresetOutlineSectionId.value)) {
      activePresetOutlineSectionId.value = manualPresetOutlineSectionId.value;
      return;
    }

    manualPresetOutlineSectionId.value = "";
  }

  const root = presetEditorScrollRef.value;
  if (!root) {
    return;
  }

  const rootRect = root.getBoundingClientRect();
  const axisY = rootRect.top + rootRect.height * 0.5;
  let best: { id: string; centerDistance: number; visibleRatio: number; height: number } | null = null;

  for (const section of presetEditorSections()) {
    const rect = section.getBoundingClientRect();
    if (rect.bottom <= rootRect.top || rect.top >= rootRect.bottom) {
      continue;
    }

    const id = section.dataset.presetEditorSectionId ?? "";
    if (!id) {
      continue;
    }

    const visibleHeight = Math.max(0, Math.min(rect.bottom, rootRect.bottom) - Math.max(rect.top, rootRect.top));
    const visibleRatio = visibleHeight / Math.max(1, Math.min(rect.height, rootRect.height));
    const containsAxis = rect.top <= axisY && rect.bottom >= axisY;
    const centerDistance = containsAxis ? 0 : Math.min(Math.abs(rect.top - axisY), Math.abs(rect.bottom - axisY));
    const candidate = { id, centerDistance, visibleRatio, height: rect.height };

    if (isBetterPresetOutlineCandidate(candidate, best)) {
      best = candidate;
    }
  }

  if (best) {
    activePresetOutlineSectionId.value = best.id;
  }
}

function scrollPresetEditorSectionIntoView(section: HTMLElement) {
  const root = presetEditorScrollRef.value;
  if (!root) {
    section.scrollIntoView({ block: "center", behavior: "smooth" });
    return null;
  }

  const rootRect = root.getBoundingClientRect();
  const sectionRect = section.getBoundingClientRect();
  const sectionTop = sectionRect.top - rootRect.top + root.scrollTop;
  const maxTop = Math.max(0, root.scrollHeight - root.clientHeight);
  const targetTop = Math.min(maxTop, Math.max(0, sectionTop - root.clientHeight * 0.24));
  root.scrollTo({ top: targetTop, behavior: "smooth" });
  return targetTop;
}

function presetEditorSectionVisibleRatio(section: HTMLElement) {
  const root = presetEditorScrollRef.value;
  if (!root) {
    return 1;
  }

  const rootRect = root.getBoundingClientRect();
  const rect = section.getBoundingClientRect();
  const visibleHeight = Math.max(0, Math.min(rect.bottom, rootRect.bottom) - Math.max(rect.top, rootRect.top));
  return visibleHeight / Math.max(1, Math.min(rect.height, rootRect.height));
}

function watchPresetEditorArrival(
  sectionId: string,
  section: HTMLElement,
  targetTop: number | null,
  previousScrollTop: number,
  stableFrames: number,
) {
  const root = presetEditorScrollRef.value;
  if (!root || manualPresetOutlineSectionId.value !== sectionId || !presetOutlineSectionExists(sectionId)) {
    presetEditorNavigationFrame = null;
    return;
  }

  const currentScrollTop = root.scrollTop;
  const nextStableFrames = Math.abs(currentScrollTop - previousScrollTop) < 0.5 ? stableFrames + 1 : 0;
  const scrollReached = targetTop === null || Math.abs(currentScrollTop - targetTop) < 1.5;
  const sectionVisible = presetEditorSectionVisibleRatio(section) >= 0.35;

  if ((scrollReached && nextStableFrames >= 1) || (sectionVisible && nextStableFrames >= 3)) {
    flashPresetEditorSection(sectionId);
    presetEditorNavigationFrame = null;
    return;
  }

  presetEditorNavigationFrame = requestAnimationFrame(() => {
    watchPresetEditorArrival(sectionId, section, targetTop, currentScrollTop, nextStableFrames);
  });
}

function clearPresetEditorNavigationTimers() {
  if (presetEditorHighlightTimer) {
    clearTimeout(presetEditorHighlightTimer);
    presetEditorHighlightTimer = null;
  }

  cancelPresetEditorArrivalWatch();
}

function flashPresetEditorSection(sectionId: string) {
  if (presetEditorHighlightTimer) {
    clearTimeout(presetEditorHighlightTimer);
  }

  highlightedPresetEditorSectionId.value = sectionId;
  presetEditorHighlightTimer = setTimeout(() => {
    highlightedPresetEditorSectionId.value = "";
    presetEditorHighlightTimer = null;
  }, 900);
}

function scrollToPresetEditorSection(sectionId: string) {
  const section = findPresetEditorSection(sectionId);
  if (!section) {
    return;
  }

  manualPresetOutlineSectionId.value = sectionId;
  activePresetOutlineSectionId.value = sectionId;
  cancelPresetEditorArrivalWatch();

  const targetTop = scrollPresetEditorSectionIntoView(section);
  const root = presetEditorScrollRef.value;
  watchPresetEditorArrival(sectionId, section, targetTop, root?.scrollTop ?? 0, 0);
}

watch(
  () => [props.open, presetOutlineRows.value.map((row) => row.sectionId).join("|")] as const,
  ([open]) => {
    if (open) {
      void nextTick(updatePresetActiveOutlineSection);
    }
  },
);

function syncPresetCustomFieldOrderFromLayout(items: ProjectPresetItemLayout[]) {
  if (!presetDraft.value) {
    return;
  }

  const fieldsById = new Map(presetDraft.value.customFields.map((field) => [field.id, field]));
  const orderedFields: ProjectPresetCustomField[] = [];
  const usedIds = new Set<string>();

  items.forEach((item) => {
    if (item.kind !== "customField" || !item.targetId || usedIds.has(item.targetId)) {
      return;
    }

    const field = fieldsById.get(item.targetId);
    if (!field) {
      return;
    }

    usedIds.add(item.targetId);
    orderedFields.push(field);
  });

  presetDraft.value.customFields.forEach((field) => {
    if (!usedIds.has(field.id)) {
      orderedFields.push(field);
    }
  });

  presetDraft.value.customFields = orderedFields;
}

function applyPresetOrderItems(items: ProjectPresetItemLayout[]) {
  if (!presetDraft.value) {
    return;
  }

  const orderedItems = items.map((item, index) => ({
    ...item,
    order: index + 1,
  }));
  presetDraft.value.itemLayout = orderedItems;
  syncPresetCustomFieldOrderFromLayout(orderedItems);
}

function syncPresetItemLayout() {
  if (!presetDraft.value) {
    return;
  }

  const items = normalizePresetOrderItems();
  presetDraft.value.itemLayout = items;
  syncPresetCustomFieldOrderFromLayout(items);
}

function openPresetOrderDialog() {
  syncPresetItemLayout();
  isPresetOrderDialogOpen.value = true;
}

function closePresetOrderDialog() {
  stopPresetOrderPointerDrag();
  syncPresetItemLayout();
  isPresetOrderDialogOpen.value = false;
}

function togglePresetOrderDialog() {
  if (isPresetOrderDialogOpen.value) {
    closePresetOrderDialog();
    return;
  }

  openPresetOrderDialog();
}

function movePresetOrderItemToIndex(sourceId: string, targetIndex: number) {
  const items = normalizePresetOrderItems();
  const sourceIndex = items.findIndex((item) => item.id === sourceId);
  if (sourceIndex < 0) {
    return;
  }

  const [source] = items.splice(sourceIndex, 1);
  const nextIndex = Math.min(Math.max(targetIndex, 0), items.length);
  items.splice(nextIndex, 0, source);
  applyPresetOrderItems(items);
}

function updatePresetOrder(itemId: string, value: string) {
  const trimmedValue = value.trim();
  if (!trimmedValue) {
    syncPresetItemLayout();
    return;
  }

  const position = Math.round(Number(trimmedValue));
  if (!Number.isFinite(position)) {
    syncPresetItemLayout();
    return;
  }

  const boundedPosition = Math.min(Math.max(position, 1), presetOrderRows.value.length);
  movePresetOrderItemToIndex(itemId, boundedPosition - 1);
}

function updatePresetOrderFromEvent(itemId: string, event: Event) {
  const input = event.target as HTMLInputElement;
  updatePresetOrder(itemId, input.value);
  const row = presetOrderRows.value.find((item) => item.id === itemId);
  if (row) {
    input.value = String(row.displayOrder);
  }
}

function presetOrderDropPlacement(event: PointerEvent, target: HTMLElement): PresetOrderDropPlacement {
  const rect = target.getBoundingClientRect();
  return event.clientY >= rect.top + rect.height / 2 ? "after" : "before";
}

function presetOrderTargetRowAtPointer(event: PointerEvent) {
  if (typeof document === "undefined") {
    return null;
  }

  return document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-preset-order-item-id]") ?? null;
}

function presetOrderInsertionIndexAtPointer(event: PointerEvent) {
  const target = presetOrderTargetRowAtPointer(event);
  if (!target) {
    return null;
  }

  const targetId = target.dataset.presetOrderItemId || "";
  const targetIndex = presetOrderRows.value.findIndex((item) => item.id === targetId);
  if (targetIndex < 0) {
    return null;
  }

  return presetOrderDropPlacement(event, target) === "after" ? targetIndex + 1 : targetIndex;
}

function updatePresetOrderDropIndexAtPointer(event: PointerEvent) {
  const insertionIndex = presetOrderInsertionIndexAtPointer(event);
  if (insertionIndex === null) {
    return;
  }

  presetOrderDropIndex.value = Math.min(Math.max(insertionIndex, 0), presetOrderRows.value.length);
}

function applyPresetOrderDropIndex() {
  const sourceId = draggedPresetOrderItemId.value;
  const insertionIndex = presetOrderDropIndex.value;
  if (!sourceId || insertionIndex === null) {
    return;
  }

  const items = normalizePresetOrderItems();
  const sourceIndex = items.findIndex((item) => item.id === sourceId);
  if (sourceIndex < 0) {
    return;
  }

  const targetIndex = sourceIndex < insertionIndex ? insertionIndex - 1 : insertionIndex;
  movePresetOrderItemToIndex(sourceId, targetIndex);
}

function presetOrderRowPreviewStyle(index: number) {
  if (!draggedPresetOrderItemId.value || presetOrderDropIndex.value === null) {
    return undefined;
  }

  const lastIndex = presetOrderRows.value.length - 1;
  if (presetOrderDropIndex.value === index) {
    return { boxShadow: "inset 0 2px 0 rgba(209, 138, 68, 0.9)" };
  }
  if (presetOrderDropIndex.value === presetOrderRows.value.length && index === lastIndex) {
    return { boxShadow: "inset 0 -2px 0 rgba(209, 138, 68, 0.9)" };
  }

  return undefined;
}

function stopPresetOrderPointerDrag() {
  if (typeof window !== "undefined") {
    window.removeEventListener("pointermove", handlePresetOrderPointerMove);
    window.removeEventListener("pointerup", handlePresetOrderPointerEnd);
    window.removeEventListener("pointercancel", handlePresetOrderPointerEnd);
  }

  activePresetOrderPointerId.value = null;
  draggedPresetOrderItemId.value = null;
  presetOrderDropIndex.value = null;
}

function handlePresetOrderPointerDown(event: PointerEvent, itemId: string) {
  if (event.pointerType === "mouse" && event.button !== 0) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  draggedPresetOrderItemId.value = itemId;
  activePresetOrderPointerId.value = event.pointerId;
  presetOrderDropIndex.value = presetOrderRows.value.findIndex((item) => item.id === itemId);

  if (typeof window !== "undefined") {
    window.addEventListener("pointermove", handlePresetOrderPointerMove);
    window.addEventListener("pointerup", handlePresetOrderPointerEnd);
    window.addEventListener("pointercancel", handlePresetOrderPointerEnd);
  }
}

function handlePresetOrderPointerMove(event: PointerEvent) {
  if (activePresetOrderPointerId.value !== null && event.pointerId !== activePresetOrderPointerId.value) {
    return;
  }

  event.preventDefault();
  updatePresetOrderDropIndexAtPointer(event);
}

function handlePresetOrderPointerEnd(event: PointerEvent) {
  if (activePresetOrderPointerId.value !== null && event.pointerId !== activePresetOrderPointerId.value) {
    return;
  }

  event.preventDefault();
  updatePresetOrderDropIndexAtPointer(event);
  applyPresetOrderDropIndex();
  stopPresetOrderPointerDrag();
}

function updateDraftDefault(field: ProjectPresetFieldKey, value: string) {
  if (!presetDraft.value) {
    return;
  }

  presetDraft.value.defaults = {
    ...presetDraft.value.defaults,
    [field]: value,
  };
}

function togglePresetEntryTemplate(
  template: (typeof PROJECT_PRESET_ENTRY_TEMPLATES)[number],
  checked: boolean,
) {
  if (!presetDraft.value) {
    return;
  }

  const id = presetEntryTemplateFieldId(template.key);
  if (checked) {
    if (!presetEntryTemplateField(template.key)) {
      presetDraft.value.customFields.push({
        id,
        label: template.label,
        value: "",
      });
    }
    ensureCustomFieldsEnabled();
  } else {
    const label = normalizedPresetEntryLabel(template.label);
    presetDraft.value.customFields = presetDraft.value.customFields.filter(
      (field) => normalizedPresetEntryLabel(field.label) !== label,
    );
  }

  syncPresetItemLayout();
}

function updatePresetEntryTemplateValue(key: ProjectPresetEntryTemplateKey, value: string) {
  const field = presetEntryTemplateField(key);
  if (field) {
    field.value = value;
  }
}

function addDraftCustomField() {
  if (!presetDraft.value) {
    return;
  }

  ensureCustomFieldsEnabled();
  presetDraft.value.customFields.push({
    id: makePresetFieldId(),
    label: "",
    value: "",
  });
  syncPresetItemLayout();
}

function addDraftCustomFieldChild(field: ProjectPresetCustomField) {
  field.value = "";
  field.children = [
    ...(field.children ?? []),
    {
      id: makePresetFieldId(),
      label: "",
      value: "",
    },
  ];
}

function removeDraftCustomField(fieldId: string) {
  if (!presetDraft.value) {
    return;
  }

  presetDraft.value.customFields = presetDraft.value.customFields.filter((field) => field.id !== fieldId);
  syncPresetItemLayout();
}

function removeDraftCustomFieldChild(field: ProjectPresetCustomField, childId: string) {
  const children = (field.children ?? []).filter((child) => child.id !== childId);
  field.children = children.length ? children : undefined;
}

function submitPreset() {
  if (!presetDraft.value) {
    return;
  }

  if (presetDraft.value.customFields.length) {
    ensureCustomFieldsEnabled();
  }
  syncPresetItemLayout();
  emit("submit", normalizeProjectPreset({ ...presetDraft.value, builtin: undefined }));
}

onBeforeUnmount(() => {
  stopPresetOrderPointerDrag();
  clearPresetEditorNavigationTimers();
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open && presetDraft"
      class="fixed inset-0 z-[100] flex items-center justify-center bg-[rgba(18,16,13,0.28)] px-4 py-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestQuickClose, close)"
      @pointercancel="clearBackdropPointerStart"
    >
      <section class="flex h-[min(760px,calc(100vh-40px))] w-full max-w-[1040px] flex-col border border-[var(--line)] bg-[var(--surface)] shadow-[0_24px_60px_rgba(31,24,18,0.18)]">
        <header class="flex h-14 shrink-0 items-center justify-between border-b border-[var(--line)] px-5">
          <h2 class="text-lg font-semibold text-[var(--ink)]">{{ dialogTitle }}</h2>
          <div class="flex items-center gap-2">
            <button
              class="border border-[var(--line)] bg-white px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
              :class="hasPresetOrderRows ? '' : 'cursor-not-allowed opacity-50'"
              :disabled="!hasPresetOrderRows"
              type="button"
              @click="togglePresetOrderDialog"
            >
              {{ isPresetOrderDialogOpen ? t("完成") : t("排序") }}
            </button>
            <button
              class="grid h-8 w-8 place-items-center text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)]"
              type="button"
              @click="emit('close')"
            >
              <X class="h-4 w-4" :stroke-width="1.8" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div class="min-h-0 flex-1 p-5">
          <div class="flex h-full min-h-0 gap-4">
            <aside class="w-[220px] shrink-0 overflow-y-auto border-r border-[var(--line)] pr-3">
              <p class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("大纲") }}</p>
              <div v-if="isPresetOrderDialogOpen" class="space-y-2">
                <div
                  v-for="(item, index) in presetOrderRows"
                  :key="item.id"
                  :data-preset-order-item-id="item.id"
                  class="grid grid-cols-[28px_minmax(0,1fr)_56px] items-center gap-2 border border-[var(--line)] bg-white/70 px-2 py-2"
                  :class="draggedPresetOrderItemId === item.id ? 'opacity-70' : ''"
                  :style="presetOrderRowPreviewStyle(index)"
                >
                  <span
                    class="cursor-move touch-none select-none text-center text-lg leading-none text-[var(--muted)]"
                    @pointerdown="handlePresetOrderPointerDown($event, item.id)"
                  >
                    ≡
                  </span>
                  <p class="min-w-0 truncate text-sm text-[var(--ink)]">{{ item.label }}</p>
                  <input
                    :value="item.displayOrder"
                    type="number"
                    min="1"
                    :max="presetOrderRows.length"
                    class="w-full border border-[var(--line)] bg-white px-2 py-1 text-sm text-[var(--ink)] outline-none"
                    @change="updatePresetOrderFromEvent(item.id, $event)"
                  />
                </div>
              </div>
              <div v-else class="space-y-1">
                <button
                  v-for="item in presetOutlineRows"
                  :key="item.id"
                  type="button"
                  class="block w-full truncate border px-2 py-2 text-left text-sm transition"
                  :class="presetOutlineButtonClass(item.sectionId)"
                  @click="scrollToPresetEditorSection(item.sectionId)"
                >
                  {{ item.label }}
                </button>
              </div>
            </aside>
            <div
              ref="presetEditorScrollRef"
              class="min-h-0 flex-1 overflow-y-auto pr-1"
              @pointerdown="releasePresetManualOutlineSelection"
              @scroll="updatePresetActiveOutlineSection"
              @touchstart.passive="releasePresetManualOutlineSelection"
              @wheel.passive="releasePresetManualOutlineSelection"
            >
              <div class="space-y-5 px-2 py-2">
            <section
              class="border border-[var(--line)] bg-white/70 p-4"
              :class="presetEditorSectionClass('name')"
              data-preset-editor-section-id="name"
            >
              <div class="space-y-2">
                <div class="text-sm font-semibold text-[var(--ink)]">{{ t("名称") }}</div>
                <input
                  v-model="presetDraft.name"
                  class="w-full border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none"
                />
              </div>
            </section>

            <section
              class="border border-[var(--line)] bg-white/70 p-4"
              :class="presetEditorSectionClass('defaults')"
              data-preset-editor-section-id="defaults"
            >
              <div class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("默认项") }}</div>
              <div class="grid gap-2 lg:grid-cols-2">
                <label
                  v-for="field in defaultPresetFields"
                  :key="field.key"
                  class="grid gap-3 border border-[var(--line)] bg-white px-3 py-3"
                >
                  <span class="flex items-center gap-2 text-sm text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked
                      disabled
                    />
                    <span>{{ field.label }}</span>
                  </span>
                  <input
                    v-if="field.key !== 'resultAssets'"
                    :value="presetDraft.defaults[field.key] ?? ''"
                    class="min-w-0 border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none"
                    :placeholder="t('默认值')"
                    @input="updateDraftDefault(field.key, ($event.target as HTMLInputElement).value)"
                  />
                </label>
              </div>
            </section>

            <section
              class="border border-[var(--line)] bg-white/70 p-4"
              :class="presetEditorSectionClass('entryTemplates')"
              data-preset-editor-section-id="entryTemplates"
            >
              <button
                type="button"
                class="mb-3 flex w-full items-center justify-between text-left text-sm font-semibold text-[var(--ink)]"
                @click="isPresetEntrySectionOpen = !isPresetEntrySectionOpen"
              >
                <span>{{ t("预设条目") }}</span>
                <span class="text-[var(--muted)]">{{ isPresetEntrySectionOpen ? t("收起") : t("展开") }}</span>
              </button>
              <div v-if="isPresetEntrySectionOpen" class="grid gap-2 lg:grid-cols-2">
                <label
                  v-for="template in PROJECT_PRESET_ENTRY_TEMPLATES"
                  :key="template.key"
                  class="grid gap-3 border border-[var(--line)] bg-white px-3 py-3"
                >
                  <span class="flex items-center gap-2 text-sm text-[var(--ink)]">
                    <input
                      type="checkbox"
                      :checked="isPresetEntryTemplateEnabled(template.key)"
                      @change="togglePresetEntryTemplate(template, ($event.target as HTMLInputElement).checked)"
                    />
                    <span>{{ knownLabel(template.label) }}</span>
                  </span>
                  <div v-if="isPresetEntryTemplateEnabled(template.key)">
                    <input
                      :value="presetEntryTemplateField(template.key)?.value ?? ''"
                      class="w-full min-w-0 border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none"
                      :placeholder="t('内容')"
                      @input="updatePresetEntryTemplateValue(template.key, ($event.target as HTMLInputElement).value)"
                    />
                  </div>
                </label>
              </div>
            </section>

            <section
              class="border border-[var(--line)] bg-white/70 p-4"
              :class="presetEditorSectionClass('customFields')"
              data-preset-editor-section-id="customFields"
            >
              <div class="mb-3 flex items-center justify-between gap-3">
                <div class="text-sm font-semibold text-[var(--ink)]">{{ t("自定义条目") }}</div>
                <button
                  class="border border-[var(--line)] bg-white px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                  type="button"
                  @click="addDraftCustomField"
                >
                  {{ t("添加条目") }}
                </button>
              </div>

              <div class="space-y-3">
                <div
                  v-for="field in presetDraft.customFields"
                  :key="field.id"
                  class="space-y-3 border border-[var(--line)] bg-white px-3 py-3"
                  :class="presetEditorSectionClass(`custom:${field.id}`)"
                  :data-preset-editor-section-id="`custom:${field.id}`"
                >
                  <div class="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto_auto]">
                    <input
                      v-model="field.label"
                      class="min-w-0 border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none"
                      :placeholder="t('条目名')"
                    />
                    <input
                      v-if="!(field.children?.length)"
                      v-model="field.value"
                      class="min-w-0 border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none"
                      :placeholder="t('内容')"
                    />
                    <div v-else class="hidden lg:block"></div>
                    <button
                      class="border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                      type="button"
                      @click="addDraftCustomFieldChild(field)"
                    >
                      {{ t("添加子条目") }}
                    </button>
                    <button
                      class="border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                      type="button"
                      @click="removeDraftCustomField(field.id)"
                    >
                      {{ t("删除") }}
                    </button>
                  </div>

                  <div v-if="field.children?.length" class="space-y-2 border border-[var(--line)] bg-[rgba(28,22,14,0.03)] px-3 py-3">
                    <div
                      v-for="child in field.children"
                      :key="child.id"
                      class="grid gap-2 border border-[var(--line)] bg-white px-3 py-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto]"
                    >
                      <input
                        v-model="child.label"
                        class="min-w-0 border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none"
                        :placeholder="t('子条目')"
                      />
                      <input
                        v-model="child.value"
                        class="min-w-0 border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none"
                        :placeholder="t('内容')"
                      />
                      <button
                        class="border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                        type="button"
                        @click="removeDraftCustomFieldChild(field, child.id)"
                      >
                        {{ t("删除") }}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
        </div>
      </div>

        <footer class="flex shrink-0 justify-end gap-2 border-t border-[var(--line)] px-5 py-4">
          <button
            class="border border-[var(--line)] bg-white px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
            type="button"
            @click="emit('close')"
          >
            {{ t("取消") }}
          </button>
          <button
            class="border border-[var(--line)] bg-[var(--ink)] px-4 py-2 text-sm text-white transition hover:opacity-90"
            type="button"
            @click="submitPreset"
          >
            {{ t("保存") }}
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>
