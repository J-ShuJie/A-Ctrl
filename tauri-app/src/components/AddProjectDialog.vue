<script setup lang="ts">
// UI rule from user: do not add explanatory/help cards unless the user explicitly requests them.
import { getCurrentWebview, type DragDropEvent } from "@tauri-apps/api/webview";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { ChevronDown, Trash2 } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from "vue";
import AssetPreviewSurface from "./AssetPreviewSurface.vue";
import EntityIconPicker from "./EntityIconPicker.vue";
import { useAppI18n } from "../lib/appLanguage";
import { normalizeEntityIconColor, type EntityIconColor } from "../lib/entityColors";
import { DEFAULT_ENTITY_ICONS, normalizeEntityIconName } from "../lib/entityIcons";
import {
  BASIC_PROJECT_PRESET,
  isProjectPresetFieldEnabled,
} from "../lib/projectPresets";
import {
  buildDetailLayoutCandidates,
  detailLayoutKey,
  fieldLayoutItemId,
  normalizeDetailLayoutItems as normalizeProjectDetailLayoutItems,
  type DetailLayoutItemDraft,
  type DetailLayoutKind,
} from "../lib/projectDetailLayout";
import {
  appendPlainTextValues,
  hasImportedFile,
  inferAssetKind,
  partitionAssetSourcesFromText,
  resultAssetNameFromSource,
  resultSourceType,
  splitDroppedText,
  toSubmitAssetDraft,
  type ProjectAssetDraft,
} from "../lib/projectAssetDrafts";
import {
  initialProjectTargetBrowserFolderId,
  projectTargetBrowserTargets,
  selectedProjectTargetLabel,
  selectedProjectTargetOption,
} from "../lib/projectTargets";
import {
  buildEmbeddedAssetPreviewUrl,
  buildLocalAssetPreviewUrl,
  buildRecordAssetPreviewUrl,
  clampImportPercent,
  discardTempImportAsset,
  formatAssetSize,
  importRemoteAsset,
  isRemoteUrl,
} from "../lib/assetImport";
import { elementAssetSlotLabel, groupElementAssets } from "../lib/assetGrouping";
import {
  duplicateProjectFromPayload,
  findExactDuplicateMatches,
  type DuplicateProjectCandidate,
} from "../lib/projectDuplicates";
import {
  clearBackdropPointerStart,
  markBackdropPointerStart,
  requestBackdropQuickClose,
  requestEscapeQuickClose,
  useDialogQuickCloseRequester,
} from "../lib/dialogQuickClose";
import {
  TIMING_NODE_FIELD_TYPE,
  TIMING_PRIMARY_NODE_FIELD_TYPE,
  timingStagesFromJsonPayload,
  type TimingStage,
} from "../lib/recordTiming";
import type { AddProjectSubmitPayload, ProjectTargetOption } from "../types/appUi";
import type { ProjectPreset, ProjectPresetFieldKey, ProjectPresetItemLayout } from "../types/library";

type AssetDraft = ProjectAssetDraft;

type CustomFieldDraft = {
  id: string;
  key?: string;
  fieldType?: string;
  order?: number;
  label: string;
  value: string;
  originalValue?: string;
  assets?: AssetDraft[];
  children?: CustomFieldDraft[];
};

type TimeNodeDraft = {
  id: string;
  label: string;
  value: string;
  primary: boolean;
};

type DetailLayoutDraft = DetailLayoutItemDraft;

type DetailLayoutDropPlacement = "before" | "after";

type MetadataFieldKey =
  | "requestId"
  | "prompt"
  | "duration"
  | "platform"
  | "generationElapsed"
  | "sourceAccount"
  | "jsonPayload"
  | "costLabel"
  | "endpoint"
  | "statusCode"
  | "runnerId"
  | "authMethod";

const METADATA_CUSTOM_FIELD_LABELS: Record<MetadataFieldKey, string[]> = {
  requestId: ["请求编号"],
  prompt: ["提示词"],
  duration: ["时长"],
  platform: ["平台"],
  generationElapsed: ["生成耗时"],
  sourceAccount: ["来源账户", "生成时账户"],
  jsonPayload: ["请求详情 JSON"],
  costLabel: ["花费"],
  endpoint: ["接口端点"],
  statusCode: ["状态码"],
  runnerId: ["运行编号"],
  authMethod: ["鉴权方式"],
};

const CUSTOM_CONTROLLED_METADATA_KEYS = new Set<MetadataFieldKey>([
  "requestId",
  "prompt",
  "duration",
  "platform",
  "generationElapsed",
  "sourceAccount",
  "jsonPayload",
  "costLabel",
  "endpoint",
  "statusCode",
  "runnerId",
  "authMethod",
]);

type EditableFieldLabels = {
  resultFiles: string;
};

type SubmitPayload = {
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
  resultAssets: AssetDraft[];
  promptAssets: AssetDraft[];
  detailLayout?: DetailLayoutDraft[];
  formFields?: CustomFieldDraft[];
  customFields: CustomFieldDraft[];
  fieldLabels: Record<string, string>;
  costUsd?: number;
  costLabel?: string;
  endpoint?: string;
  statusCode?: string;
  runnerId?: string;
  authMethod?: string;
  importSource?: string;
  pendingAssetImports?: PendingAssetImport[];
};

type DialogMode = "create" | "edit";
type AssetImportRole = "output" | "input";
type PendingAssetImport = {
  role: AssetImportRole;
  assetId: string;
  source: string;
  taskId?: string;
  task: Promise<AssetDraft | null>;
};
type AssetImportTaskEntry = PendingAssetImport & {
  generation: number;
  submitted: boolean;
  cleanupQueued: boolean;
};
type DialogInitialValue = Omit<SubmitPayload, "fieldLabels"> & {
  fieldLabels?: Partial<EditableFieldLabels> | Record<string, string>;
};

type BatchImportItemView = {
  id: string;
  title: string;
  hierarchy?: string[];
  depth?: number;
  index: number;
  total: number;
  duplicateCount?: number;
};

type DuplicateProjectNotice = {
  id: string;
  title: string;
  path?: string;
};

type FolderPathOption = ProjectTargetOption;

const props = defineProps<{
  open: boolean;
  folderPath: string;
  mode?: DialogMode;
  initialValue?: DialogInitialValue | null;
  hydrateKey?: string | number | null;
  selectedTargetValue?: string | null;
  targetOptions?: FolderPathOption[];
  browserFolderOptions?: FolderPathOption[];
  browserTargetOptions?: FolderPathOption[];
  workspaceRootPath?: string;
  previewRecordId?: string | null;
  presets?: ProjectPreset[];
  selectedPresetId?: string | null;
  favoriteIcons?: string[];
  favoriteColors?: string[];
  batchImportItems?: BatchImportItemView[];
  activeBatchImportItemId?: string | null;
  duplicateProjectId?: string | null;
  duplicateWorkspaceCandidates?: DuplicateProjectCandidate[];
  duplicateQueueCandidates?: DuplicateProjectCandidate[];
  showDuplicateProjectStatus?: boolean;
}>();

const emit = defineEmits<{
  close: [];
  openImport: [];
  submit: [payload: SubmitPayload];
  submitBatch: [];
  openIconSettings: [];
  selectBatchImportItem: [itemId: string];
  removeBatchImportItem: [itemId: string];
  "update:selectedTargetValue": [value: string];
  "update:selectedPresetId": [presetId: string];
}>();

const requestQuickClose = useDialogQuickCloseRequester();
const { t, label: knownLabel } = useAppI18n();
const duplicateProjectCurrentId = computed(() => props.duplicateProjectId?.trim() || "incoming-import");
const displayedDuplicateProjectNotices = computed(() => {
  if (!props.showDuplicateProjectStatus) {
    return [];
  }

  const candidate = duplicateProjectFromPayload(
    duplicateProjectCurrentId.value,
    buildPayloadFromCurrentState() as AddProjectSubmitPayload,
  );
  const workspaceMatches = findExactDuplicateMatches(candidate, props.duplicateWorkspaceCandidates ?? []);
  const matches = workspaceMatches.length
    ? workspaceMatches
    : findExactDuplicateMatches(candidate, props.duplicateQueueCandidates ?? []).slice(0, 1);
  return matches.map(duplicateProjectNoticeFromCandidate);
});
const duplicateProjectNoticeCount = computed(() => displayedDuplicateProjectNotices.value.length);
const duplicateProjectStatusClass = computed(() =>
  duplicateProjectNoticeCount.value
    ? "border-[rgba(184,76,61,0.28)] bg-[rgba(184,76,61,0.07)]"
    : "border-[rgba(80,142,92,0.28)] bg-[rgba(80,142,92,0.08)]",
);
const duplicateProjectStatusTextClass = computed(() =>
  duplicateProjectNoticeCount.value
    ? "text-[var(--danger,#b84c3d)]"
    : "text-[rgb(64,123,76)]",
);

function duplicateProjectNoticeFromCandidate(candidate: DuplicateProjectCandidate): DuplicateProjectNotice {
  return {
    id: candidate.id,
    title: candidate.title,
    path: candidate.folderPath || candidate.collectionTitle,
  };
}

const editableLabels = reactive<EditableFieldLabels>({
  resultFiles: t("结果"),
});

const form = reactive({
  projectName: t("未命名项目"),
  icon: DEFAULT_ENTITY_ICONS.project,
  iconColor: { mode: "auto" } as EntityIconColor,
  datetime: "",
  model: "",
});

const metadata = reactive({
  requestId: "",
  prompt: "",
  duration: "",
  platform: "",
  generationElapsed: "",
  sourceAccount: "",
  jsonPayload: "",
  costUsd: undefined as number | undefined,
  costLabel: "",
  endpoint: "",
  statusCode: "",
  runnerId: "",
  authMethod: "",
});

const resultAssets = ref<AssetDraft[]>([]);
const resultSourceText = ref("");
const promptAssets = ref<AssetDraft[]>([]);
const timeNodes = ref<TimeNodeDraft[]>([]);
const customFields = ref<CustomFieldDraft[]>([]);
const detailLayout = ref<DetailLayoutDraft[]>([]);
const resultFileInput = ref<HTMLInputElement | null>(null);
const detailEditorScrollRef = ref<HTMLElement | null>(null);
const customFieldChildTransferDialog = ref<{ fieldId: string; value: string; assets: AssetDraft[] } | null>(null);
const isDetailOrderDialogOpen = ref(false);
const draggedDetailOrderItemId = ref<string | null>(null);
const activeDetailOrderPointerId = ref<number | null>(null);
const detailOrderDropIndex = ref<number | null>(null);
const activeDetailOutlineSectionId = ref("");
const manualDetailOutlineSectionId = ref("");
const highlightedDetailEditorSectionId = ref("");
const isTimeNodesExpanded = ref(false);
const isFileDragActive = ref(false);
const activeFileDropTargetId = ref<string | null>(null);
const isSubmitting = ref(false);
const isTargetQuickMenuOpen = ref(false);
const isTargetBrowserOpen = ref(false);
const browserSelectedFolderId = ref<string | null>(null);
let detailEditorHighlightTimer: ReturnType<typeof setTimeout> | null = null;
let detailEditorNavigationFrame: number | null = null;
const dialogMode = computed<DialogMode>(() => props.mode ?? "create");
const isBatchImportMode = computed(() => dialogMode.value === "create" && (props.batchImportItems?.length ?? 0) > 0);
const showFolderSelector = computed(() => dialogMode.value === "create" && (props.targetOptions?.length ?? 0) > 0);
const selectedTargetOption = computed(() =>
  selectedProjectTargetOption(props.selectedTargetValue, props.targetOptions, props.browserTargetOptions),
);
const selectedTargetLabel = computed(() => selectedProjectTargetLabel(selectedTargetOption.value, props.folderPath));
const browserTargetsForSelectedFolder = computed(() =>
  projectTargetBrowserTargets(browserSelectedFolderId.value, props.browserTargetOptions),
);
const availablePresets = computed(() => props.presets?.length ? props.presets : [BASIC_PROJECT_PRESET]);
const activePreset = computed(() => availablePresets.value.find((preset) => preset.id === props.selectedPresetId) ?? availablePresets.value[0] ?? BASIC_PROJECT_PRESET);
const isPresetControlled = computed(() => dialogMode.value === "create" && !props.initialValue);
const showDateModelSection = computed(() => !isPresetControlled.value || presetFieldEnabled("datetime") || presetFieldEnabled("model"));
const showResultAssetsSection = computed(() => !isPresetControlled.value || presetFieldEnabled("resultAssets") || resultAssets.value.length > 0);
const showCustomFieldsSection = computed(() => !isPresetControlled.value || presetFieldEnabled("customFields") || customFields.value.length > 0);
let assetImportGeneration = 0;
let assetImportTasks = new Map<string, AssetImportTaskEntry>();
const retainedTempImportPaths = new Set<string>();
let dragDropUnlisten: (() => void) | null = null;
let dragDropListenerPromise: Promise<void> | null = null;
let dragDropListenerVersion = 0;
const RESULT_DROP_TARGET_ID = "result";

const groupedPromptAssets = computed(() => groupElementAssets(promptAssets.value));
function detailLayoutCandidates() {
  return buildDetailLayoutCandidates({
    hasInputs: promptAssets.value.length > 0,
    hasTiming: false,
    fields: customFields.value,
  });
}

function normalizeDetailLayoutItems(source: DetailLayoutDraft[] = detailLayout.value) {
  return normalizeProjectDetailLayoutItems(source, detailLayoutCandidates());
}

function syncDetailLayout() {
  detailLayout.value = normalizeDetailLayoutItems();
  syncCustomFieldsOrderFromDetailLayout(detailLayout.value);
}

function detailLayoutLabel(item: DetailLayoutDraft) {
  if (item.kind === "inputs") {
    return t("输入素材");
  }

  if (item.kind === "timing") {
    return "Timing";
  }

  const field = customFields.value.find((candidate) => candidate.id === item.targetId);
  return knownLabel(field?.label.trim() || t("未命名字段"));
}

const detailOrderRows = computed(() =>
  normalizeDetailLayoutItems().map((item, index) => ({
    ...item,
    displayOrder: index + 1,
    label: detailLayoutLabel(item),
  })),
);

const detailEditOrderByKey = computed(() => {
  const orderByKey = new Map<string, number>();
  normalizeDetailLayoutItems().forEach((item, index) => {
    orderByKey.set(detailLayoutKey(item), index + 1);
  });
  return orderByKey;
});

const hasDetailOrderRows = computed(() => detailOrderRows.value.length > 0);

const detailOutlineRows = computed(() => {
  const rows: Array<{ id: string; label: string; sectionId: string }> = [];

  if (presetFieldEnabled("datetime")) {
    rows.push({ id: "datetime", label: t("日期和时间"), sectionId: "datetime" });
  }

  if (presetFieldEnabled("model")) {
    rows.push({ id: "model", label: t("生成模型"), sectionId: "model" });
  }

  if (showResultAssetsSection.value) {
    rows.push({ id: "resultAssets", label: editableLabels.resultFiles, sectionId: "resultAssets" });
  }

  detailOrderRows.value.forEach((item) => {
    rows.push({ id: item.id, label: item.label, sectionId: item.id });
  });

  return rows;
});

function detailEditRowOrderStyle(kind: DetailLayoutKind, targetId?: string) {
  const key = kind === "field" ? fieldLayoutItemId(targetId || "") : kind;
  const order = detailEditOrderByKey.value.get(key);
  return order === undefined ? undefined : { order };
}

function detailOutlineButtonClass(sectionId: string) {
  return activeDetailOutlineSectionId.value === sectionId
    ? "border-[rgba(209,138,68,0.52)] bg-[rgba(209,138,68,0.14)] text-[var(--ink)]"
    : "border-transparent text-[var(--ink)] hover:border-[var(--line)] hover:bg-white/70";
}

function detailEditorSectionClass(sectionId: string) {
  const highlightFrame =
    "actrl-highlight-frame relative before:pointer-events-none before:absolute before:-inset-2 before:border-2 before:border-[rgba(209,138,68,0.82)] before:bg-[rgba(209,138,68,0.04)] before:content-[''] before:transition-opacity before:duration-150";
  return highlightedDetailEditorSectionId.value === sectionId
    ? `${highlightFrame} before:opacity-100`
    : `${highlightFrame} before:opacity-0`;
}

function detailEditorSections() {
  const root = detailEditorScrollRef.value;
  return root ? Array.from(root.querySelectorAll<HTMLElement>("[data-detail-editor-section-id]")) : [];
}

function findDetailEditorSection(sectionId: string) {
  return detailEditorSections().find((element) => element.dataset.detailEditorSectionId === sectionId) ?? null;
}

function detailOutlineSectionExists(sectionId: string) {
  return detailOutlineRows.value.some((row) => row.sectionId === sectionId);
}

function releaseDetailManualOutlineSelection() {
  manualDetailOutlineSectionId.value = "";
}

function cancelDetailEditorArrivalWatch() {
  if (detailEditorNavigationFrame !== null) {
    cancelAnimationFrame(detailEditorNavigationFrame);
    detailEditorNavigationFrame = null;
  }
}

function isBetterDetailOutlineCandidate(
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

function updateDetailActiveOutlineSection() {
  if (manualDetailOutlineSectionId.value) {
    if (detailOutlineSectionExists(manualDetailOutlineSectionId.value)) {
      activeDetailOutlineSectionId.value = manualDetailOutlineSectionId.value;
      return;
    }

    manualDetailOutlineSectionId.value = "";
  }

  const root = detailEditorScrollRef.value;
  if (!root) {
    return;
  }

  const rootRect = root.getBoundingClientRect();
  const axisY = rootRect.top + rootRect.height * 0.5;
  let best: { id: string; centerDistance: number; visibleRatio: number; height: number } | null = null;

  for (const section of detailEditorSections()) {
    const rect = section.getBoundingClientRect();
    if (rect.bottom <= rootRect.top || rect.top >= rootRect.bottom) {
      continue;
    }

    const id = section.dataset.detailEditorSectionId ?? "";
    if (!id) {
      continue;
    }

    const visibleHeight = Math.max(0, Math.min(rect.bottom, rootRect.bottom) - Math.max(rect.top, rootRect.top));
    const visibleRatio = visibleHeight / Math.max(1, Math.min(rect.height, rootRect.height));
    const containsAxis = rect.top <= axisY && rect.bottom >= axisY;
    const centerDistance = containsAxis ? 0 : Math.min(Math.abs(rect.top - axisY), Math.abs(rect.bottom - axisY));
    const candidate = { id, centerDistance, visibleRatio, height: rect.height };

    if (isBetterDetailOutlineCandidate(candidate, best)) {
      best = candidate;
    }
  }

  if (best) {
    activeDetailOutlineSectionId.value = best.id;
  }
}

function scrollDetailEditorSectionIntoView(section: HTMLElement) {
  const root = detailEditorScrollRef.value;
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

function detailEditorSectionVisibleRatio(section: HTMLElement) {
  const root = detailEditorScrollRef.value;
  if (!root) {
    return 1;
  }

  const rootRect = root.getBoundingClientRect();
  const rect = section.getBoundingClientRect();
  const visibleHeight = Math.max(0, Math.min(rect.bottom, rootRect.bottom) - Math.max(rect.top, rootRect.top));
  return visibleHeight / Math.max(1, Math.min(rect.height, rootRect.height));
}

function watchDetailEditorArrival(
  sectionId: string,
  section: HTMLElement,
  targetTop: number | null,
  previousScrollTop: number,
  stableFrames: number,
) {
  const root = detailEditorScrollRef.value;
  if (!root || manualDetailOutlineSectionId.value !== sectionId || !detailOutlineSectionExists(sectionId)) {
    detailEditorNavigationFrame = null;
    return;
  }

  const currentScrollTop = root.scrollTop;
  const nextStableFrames = Math.abs(currentScrollTop - previousScrollTop) < 0.5 ? stableFrames + 1 : 0;
  const scrollReached = targetTop === null || Math.abs(currentScrollTop - targetTop) < 1.5;
  const sectionVisible = detailEditorSectionVisibleRatio(section) >= 0.35;

  if ((scrollReached && nextStableFrames >= 1) || (sectionVisible && nextStableFrames >= 3)) {
    flashDetailEditorSection(sectionId);
    detailEditorNavigationFrame = null;
    return;
  }

  detailEditorNavigationFrame = requestAnimationFrame(() => {
    watchDetailEditorArrival(sectionId, section, targetTop, currentScrollTop, nextStableFrames);
  });
}

function clearDetailEditorNavigationTimers() {
  if (detailEditorHighlightTimer) {
    clearTimeout(detailEditorHighlightTimer);
    detailEditorHighlightTimer = null;
  }

  cancelDetailEditorArrivalWatch();
}

function flashDetailEditorSection(sectionId: string) {
  if (detailEditorHighlightTimer) {
    clearTimeout(detailEditorHighlightTimer);
  }

  highlightedDetailEditorSectionId.value = sectionId;
  detailEditorHighlightTimer = setTimeout(() => {
    highlightedDetailEditorSectionId.value = "";
    detailEditorHighlightTimer = null;
  }, 900);
}

function scrollToDetailEditorSection(sectionId: string) {
  const section = findDetailEditorSection(sectionId);
  if (!section) {
    return;
  }

  manualDetailOutlineSectionId.value = sectionId;
  activeDetailOutlineSectionId.value = sectionId;
  cancelDetailEditorArrivalWatch();

  const targetTop = scrollDetailEditorSectionIntoView(section);
  const root = detailEditorScrollRef.value;
  watchDetailEditorArrival(sectionId, section, targetTop, root?.scrollTop ?? 0, 0);
}

function toggleDetailOrderDialog() {
  if (isDetailOrderDialogOpen.value) {
    closeDetailOrderDialog();
    return;
  }

  openDetailOrderDialog();
}

function openDetailOrderDialog() {
  syncDetailLayout();
  isDetailOrderDialogOpen.value = true;
}

function closeDetailOrderDialog() {
  stopDetailOrderPointerDrag();
  syncDetailLayout();
  isDetailOrderDialogOpen.value = false;
}

function applyDetailLayoutItems(items: DetailLayoutDraft[]) {
  const orderedItems = items.map((item, index) => ({
    ...item,
    order: index + 1,
  }));
  detailLayout.value = orderedItems;
  syncCustomFieldsOrderFromDetailLayout(orderedItems);
}

function syncCustomFieldsOrderFromDetailLayout(items: DetailLayoutDraft[]) {
  const fieldsById = new Map(customFields.value.map((field) => [field.id, field]));
  const orderedFields: CustomFieldDraft[] = [];
  const usedIds = new Set<string>();

  items
    .filter((item) => item.kind === "field" && item.targetId)
    .forEach((item) => {
      const fieldId = item.targetId;
      if (!fieldId || usedIds.has(fieldId)) {
        return;
      }

      const field = fieldsById.get(fieldId);
      if (!field) {
        return;
      }

      usedIds.add(fieldId);
      orderedFields.push(field);
    });

  customFields.value.forEach((field) => {
    if (!usedIds.has(field.id)) {
      orderedFields.push(field);
    }
  });

  customFields.value = orderedFields;
}

function moveDetailLayoutItemToIndex(sourceId: string, targetIndex: number) {
  const items = normalizeDetailLayoutItems();
  const sourceIndex = items.findIndex((item) => item.id === sourceId);
  if (sourceIndex < 0) {
    return;
  }

  const [source] = items.splice(sourceIndex, 1);
  const nextIndex = Math.min(Math.max(targetIndex, 0), items.length);
  items.splice(nextIndex, 0, source);
  applyDetailLayoutItems(items);
}

function updateDetailLayoutOrder(itemId: string, value: string) {
  const trimmedValue = value.trim();
  if (!trimmedValue) {
    syncDetailLayout();
    return;
  }

  const position = Math.round(Number(trimmedValue));
  if (!Number.isFinite(position)) {
    syncDetailLayout();
    return;
  }

  const boundedPosition = Math.min(Math.max(position, 1), detailOrderRows.value.length);
  moveDetailLayoutItemToIndex(itemId, boundedPosition - 1);
}

function updateDetailLayoutOrderFromEvent(itemId: string, event: Event) {
  const input = event.target as HTMLInputElement;
  updateDetailLayoutOrder(itemId, input.value);
  const row = detailOrderRows.value.find((item) => item.id === itemId);
  if (row) {
    input.value = String(row.displayOrder);
  }
}

function detailLayoutDropPlacement(event: PointerEvent, target: HTMLElement): DetailLayoutDropPlacement {
  const rect = target.getBoundingClientRect();
  return event.clientY >= rect.top + rect.height / 2 ? "after" : "before";
}

function detailLayoutTargetRowAtPointer(event: PointerEvent) {
  if (typeof document === "undefined") {
    return null;
  }

  return document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-detail-order-item-id]") ?? null;
}

function detailLayoutInsertionIndexAtPointer(event: PointerEvent) {
  const target = detailLayoutTargetRowAtPointer(event);
  if (!target) {
    return null;
  }

  const targetId = target.dataset.detailOrderItemId || "";
  const targetIndex = detailOrderRows.value.findIndex((item) => item.id === targetId);
  if (targetIndex < 0) {
    return null;
  }

  return detailLayoutDropPlacement(event, target) === "after" ? targetIndex + 1 : targetIndex;
}

function updateDetailLayoutDropIndexAtPointer(event: PointerEvent) {
  const insertionIndex = detailLayoutInsertionIndexAtPointer(event);
  if (insertionIndex === null) {
    return;
  }

  detailOrderDropIndex.value = Math.min(Math.max(insertionIndex, 0), detailOrderRows.value.length);
}

function applyDetailLayoutDropIndex() {
  const sourceId = draggedDetailOrderItemId.value;
  const insertionIndex = detailOrderDropIndex.value;
  if (!sourceId || insertionIndex === null) {
    return;
  }

  const items = normalizeDetailLayoutItems();
  const sourceIndex = items.findIndex((item) => item.id === sourceId);
  if (sourceIndex < 0) {
    return;
  }

  const targetIndex = sourceIndex < insertionIndex ? insertionIndex - 1 : insertionIndex;
  moveDetailLayoutItemToIndex(sourceId, targetIndex);
}

function detailOrderRowPreviewStyle(index: number) {
  if (!draggedDetailOrderItemId.value || detailOrderDropIndex.value === null) {
    return undefined;
  }

  const lastIndex = detailOrderRows.value.length - 1;
  if (detailOrderDropIndex.value === index) {
    return { boxShadow: "inset 0 2px 0 rgba(209, 138, 68, 0.9)" };
  }
  if (detailOrderDropIndex.value === detailOrderRows.value.length && index === lastIndex) {
    return { boxShadow: "inset 0 -2px 0 rgba(209, 138, 68, 0.9)" };
  }

  return undefined;
}

function stopDetailOrderPointerDrag() {
  if (typeof window !== "undefined") {
    window.removeEventListener("pointermove", handleDetailOrderPointerMove);
    window.removeEventListener("pointerup", handleDetailOrderPointerEnd);
    window.removeEventListener("pointercancel", handleDetailOrderPointerEnd);
  }

  activeDetailOrderPointerId.value = null;
  draggedDetailOrderItemId.value = null;
  detailOrderDropIndex.value = null;
}

function handleDetailOrderPointerDown(event: PointerEvent, itemId: string) {
  if (event.pointerType === "mouse" && event.button !== 0) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  draggedDetailOrderItemId.value = itemId;
  activeDetailOrderPointerId.value = event.pointerId;
  detailOrderDropIndex.value = detailOrderRows.value.findIndex((item) => item.id === itemId);

  if (typeof window !== "undefined") {
    window.addEventListener("pointermove", handleDetailOrderPointerMove);
    window.addEventListener("pointerup", handleDetailOrderPointerEnd);
    window.addEventListener("pointercancel", handleDetailOrderPointerEnd);
  }
}

function handleDetailOrderPointerMove(event: PointerEvent) {
  if (activeDetailOrderPointerId.value !== null && event.pointerId !== activeDetailOrderPointerId.value) {
    return;
  }

  event.preventDefault();
  updateDetailLayoutDropIndexAtPointer(event);
}

function handleDetailOrderPointerEnd(event: PointerEvent) {
  if (activeDetailOrderPointerId.value !== null && event.pointerId !== activeDetailOrderPointerId.value) {
    return;
  }

  event.preventDefault();
  updateDetailLayoutDropIndexAtPointer(event);
  applyDetailLayoutDropIndex();
  stopDetailOrderPointerDrag();
}

function timingStageMarkerClass(key: string) {
  if (key === "warm-start") {
    return "border-[#e4c7a0] bg-[#fff6eb] text-[#b76b1b]";
  }

  if (key === "execution-started" || key === "first-byte") {
    return "border-[#ddd4ff] bg-[#f6f0ff] text-[#6f57d7]";
  }

  if (key === "execution-finished") {
    return "border-[#cde9d2] bg-[#ecfbef] text-[#2e8b57]";
  }

  return "border-[rgba(31,24,18,0.08)] bg-[rgba(31,24,18,0.06)] text-[var(--ink)]";
}

function timingStageLineClass(key: string) {
  if (key === "warm-start") {
    return "bg-[#f2dfc5]";
  }

  if (key === "execution-started" || key === "first-byte") {
    return "bg-[#e3dafc]";
  }

  if (key === "execution-finished") {
    return "bg-[#d7eedb]";
  }

  return "bg-[rgba(31,24,18,0.08)]";
}

function customFieldForMetadata(key: MetadataFieldKey) {
  const labels = new Set(METADATA_CUSTOM_FIELD_LABELS[key].map((label) => label.trim().toLowerCase()));
  return flattenCustomFields(customFields.value).find((field) => labels.has(field.label.trim().toLowerCase()));
}

function metadataSubmitValue(key: MetadataFieldKey) {
  if (key === "authMethod") {
    return "";
  }

  const field = customFieldForMetadata(key);
  if (field) {
    return field.value;
  }

  return CUSTOM_CONTROLLED_METADATA_KEYS.has(key) ? "" : metadata[key];
}

function materializeMetadataCustomFields(fields: CustomFieldDraft[]) {
  const nextFields = fields.map((field) => cloneCustomFieldDraft(field));
  const existingLabels = new Set(
    flattenCustomFields(nextFields).map((field) => field.label.trim().toLowerCase()).filter(Boolean),
  );

  for (const key of CUSTOM_CONTROLLED_METADATA_KEYS) {
    if (key === "authMethod") {
      continue;
    }

    const value = metadata[key].trim();
    if (!value) {
      continue;
    }

    const labels = METADATA_CUSTOM_FIELD_LABELS[key];
    if (labels.some((label) => existingLabels.has(label.trim().toLowerCase()))) {
      continue;
    }

    const label = labels[0];
    nextFields.push({
      id: makeId("field"),
      label,
      value,
    });
    existingLabels.add(label.trim().toLowerCase());
  }

  return nextFields;
}

function isAuthMethodCustomField(field: CustomFieldDraft) {
  const key = field.key?.trim().toLowerCase();
  const label = field.label.trim().toLowerCase();
  return label === "鉴权方式" || label === "auth method" || key === "auth_method" || key === "authmethod";
}

function withoutAuthMethodCustomFields(fields: CustomFieldDraft[]): CustomFieldDraft[] {
  return fields
    .filter((field) => !isAuthMethodCustomField(field))
    .map((field) => ({
      ...field,
      children: field.children ? withoutAuthMethodCustomFields(field.children) : undefined,
    }));
}

function cloneCustomFieldDraft(field: CustomFieldDraft): CustomFieldDraft {
  const children = (field.children ?? []).map((child) => ({
    ...child,
    assets: (child.assets ?? []).map((asset) => toEditableAssetDraft(asset)),
    children: undefined,
  }));
  const assets = children.length ? [] : (field.assets ?? []).map((asset) => toEditableAssetDraft(asset));

  return {
    ...field,
    value: children.length ? "" : field.value,
    assets: assets.length ? assets : undefined,
    children: children.length ? children : undefined,
  };
}

function customFieldDraftForSubmit(field: CustomFieldDraft): CustomFieldDraft {
  const children = (field.children ?? []).map((child) => ({
    ...child,
    assets: (child.assets ?? []).map((asset) => toSubmitAssetDraft(asset)),
    children: undefined,
  }));
  const assets = children.length ? [] : (field.assets ?? []).map((asset) => toSubmitAssetDraft(asset));

  return {
    ...field,
    value: children.length ? "" : field.value,
    assets: assets.length ? assets : undefined,
    children: children.length ? children : undefined,
  };
}

function buildFormFieldsForSubmit(createdAt: string, customFieldDrafts: CustomFieldDraft[]) {
  const fields: CustomFieldDraft[] = [];

  if (presetFieldEnabled("datetime")) {
    fields.push({
      id: "form-datetime",
      key: "datetime",
      fieldType: "datetime",
      order: 10,
      label: t("日期和时间"),
      value: createdAt,
      children: timeNodeFieldsForSubmit(createdAt),
    });
  }

  if (presetFieldEnabled("model")) {
    fields.push({
      id: "form-model",
      key: "model",
      fieldType: "text",
      order: 20,
      label: t("生成模型"),
      value: form.model.trim(),
    });
  }

  return [
    ...fields,
    ...customFieldDrafts.map((field, index) => ({
      ...field,
      order: field.order ?? (index + 3) * 10,
    })),
  ];
}

function flattenCustomFields(fields: CustomFieldDraft[]) {
  return fields.flatMap((field) => [field, ...(field.children ?? [])]);
}

function flattenCustomFieldAssets(fields: CustomFieldDraft[]) {
  return flattenCustomFields(fields).flatMap((field) => field.assets ?? []);
}

function dataTransferFiles(event: DragEvent) {
  return Array.from(event.dataTransfer?.files ?? []);
}

type DragDropPosition = Extract<DragDropEvent, { position: unknown }>["position"];

function customFieldDropTargetId(fieldId: string, childId?: string) {
  return childId ? `custom:${fieldId}:${childId}` : `custom:${fieldId}`;
}

function fileDropTargetClass(targetId: string) {
  if (!isFileDragActive.value) {
    return "";
  }

  return activeFileDropTargetId.value === targetId
    ? "border-[#2e8b57] bg-[#ecfbef] ring-2 ring-[rgba(46,139,87,0.30)]"
    : "border-[#2e8b57] bg-[rgba(236,251,239,0.56)]";
}

function hasDraggedFiles(event: DragEvent) {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

function clearFileDragState() {
  isFileDragActive.value = false;
  activeFileDropTargetId.value = null;
}

function fileDropTargetIdAtPosition(position: DragDropPosition) {
  if (typeof document === "undefined") {
    return null;
  }

  const scale = window.devicePixelRatio || 1;
  const candidates = scale === 1
    ? [{ x: position.x, y: position.y }]
    : [
        { x: position.x / scale, y: position.y / scale },
        { x: position.x, y: position.y },
      ];

  for (const candidate of candidates) {
    const element = document.elementFromPoint(candidate.x, candidate.y);
    const target = element?.closest("[data-project-file-drop-target]") as HTMLElement | null;
    const targetId = target?.dataset.projectFileDropTarget?.trim();
    if (targetId) {
      return targetId;
    }
  }

  return null;
}

function applyDroppedFilePathsToTarget(targetId: string | null, paths: string[]) {
  const cleanPaths = paths.map((path) => path.trim()).filter(Boolean);
  if (!targetId || !cleanPaths.length) {
    return;
  }

  if (targetId === RESULT_DROP_TARGET_ID) {
    addResultPaths(cleanPaths);
    return;
  }

  const [, fieldId = "", childId] = targetId.split(":");
  if (fieldId) {
    applyCustomFieldFileValues(fieldId, cleanPaths, childId);
  }
}

function onFileDropTargetDragOver(event: DragEvent, targetId: string) {
  if (!hasDraggedFiles(event)) {
    return;
  }

  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = "copy";
  }
  isFileDragActive.value = true;
  activeFileDropTargetId.value = targetId;
}

function droppedTextValues(event: DragEvent) {
  const uriList = event.dataTransfer?.getData("text/uri-list").trim() || "";
  if (uriList) {
    return splitDroppedText(uriList);
  }

  const text = event.dataTransfer?.getData("text/plain").trim() || "";
  return text ? [text] : [];
}

function fileFieldValue(file: File) {
  return (file as File & { path?: string }).path?.trim() || file.name;
}

function findCustomField(fieldId: string) {
  return customFields.value.find((item) => item.id === fieldId) ?? null;
}

function findCustomFieldChild(field: CustomFieldDraft, childId: string) {
  return (field.children ?? []).find((item) => item.id === childId) ?? null;
}

function addCustomFieldAssets(target: CustomFieldDraft, sources: string[]) {
  const assets = sources.map((source) => source.trim()).filter(Boolean).map((source) => createCustomFieldAssetFromSource(source));
  if (!assets.length) {
    return;
  }

  target.assets = [...(target.assets ?? []), ...assets];
}

function applyCustomFieldFileValues(fieldId: string, values: string[], childId?: string) {
  const field = findCustomField(fieldId);
  if (!field || !values.some((value) => value.trim())) {
    return;
  }

  if (childId) {
    const child = findCustomFieldChild(field, childId);
    if (child) {
      addCustomFieldAssets(child, values);
    }
    return;
  }

  if (!field.children?.length) {
    addCustomFieldAssets(field, values);
  }
}

function customFieldValueTarget(fieldId: string, childId?: string) {
  const field = findCustomField(fieldId);
  if (!field) {
    return null;
  }

  return childId ? findCustomFieldChild(field, childId) : field;
}

function consumeCustomFieldText(fieldId: string, childId?: string) {
  const target = customFieldValueTarget(fieldId, childId);
  if (!target) {
    return;
  }

  const { assetSources, text } = partitionAssetSourcesFromText(target.value);
  target.value = text;
  addCustomFieldAssets(target, assetSources);
}

function appendDroppedTextToCustomField(event: DragEvent, fieldId: string, childId?: string) {
  const target = customFieldValueTarget(fieldId, childId);
  if (!target) {
    return;
  }

  target.value = appendPlainTextValues(target.value, droppedTextValues(event));
  consumeCustomFieldText(fieldId, childId);
}

function applyProjectTarget(value: string, closePanels: boolean) {
  if (!value) {
    return;
  }

  emit("update:selectedTargetValue", value);
  if (closePanels) {
    isTargetQuickMenuOpen.value = false;
    isTargetBrowserOpen.value = false;
  }
}

function selectProjectTarget(value: string) {
  applyProjectTarget(value, true);
}

function toggleTargetQuickMenu() {
  isTargetQuickMenuOpen.value = !isTargetQuickMenuOpen.value;
}

function closeTargetQuickMenu() {
  isTargetQuickMenuOpen.value = false;
}

function openTargetBrowser() {
  browserSelectedFolderId.value = initialProjectTargetBrowserFolderId(
    selectedTargetOption.value,
    props.browserFolderOptions,
  );
  isTargetQuickMenuOpen.value = false;
  isTargetBrowserOpen.value = true;
}

function closeTargetBrowser() {
  isTargetBrowserOpen.value = false;
}

function selectBrowserFolder(option: FolderPathOption) {
  if (!option.folderId || !option.selectable) {
    return;
  }

  browserSelectedFolderId.value = option.folderId;
  applyProjectTarget(option.value, false);
}

watch(
  [() => props.open, () => props.hydrateKey, () => props.mode, () => props.selectedPresetId],
  ([open]) => {
    if (!open) {
      stopDetailOrderPointerDrag();
      clearFileDragState();
      stopDragDropListener();
      clearDetailEditorNavigationTimers();
      activeDetailOutlineSectionId.value = "";
      manualDetailOutlineSectionId.value = "";
      highlightedDetailEditorSectionId.value = "";
      isTargetQuickMenuOpen.value = false;
      isTargetBrowserOpen.value = false;
      return;
    }

    void ensureDragDropListener();
    clearDetailEditorNavigationTimers();
    manualDetailOutlineSectionId.value = "";
    highlightedDetailEditorSectionId.value = "";

    if (open) {
      if (dialogMode.value === "edit" || props.initialValue) {
        hydrateForm(props.initialValue);
      } else {
        resetForm();
      }
      void nextTick(updateDetailActiveOutlineSection);
    }
  },
  { immediate: true },
);

watch(
  () => [props.open, detailOutlineRows.value.map((row) => row.sectionId).join("|")] as const,
  ([open]) => {
    if (open) {
      void nextTick(updateDetailActiveOutlineSection);
    }
  },
);

watch(
  () => [props.workspaceRootPath, props.previewRecordId],
  () => {
    for (const asset of resultAssets.value) {
      syncAssetPreview(asset);
    }

    for (const asset of promptAssets.value) {
      syncAssetPreview(asset);
    }

    for (const asset of flattenCustomFieldAssets(customFields.value)) {
      syncAssetPreview(asset);
    }
  },
);

watch(
  () => form.datetime,
  () => {
    syncPrimaryTimeNodeFromMainTime();
  },
);

function handleDragDropPayload(payload: DragDropEvent) {
  if (!props.open) {
    return;
  }

  if (payload.type === "enter" || payload.type === "over") {
    isFileDragActive.value = true;
    activeFileDropTargetId.value = fileDropTargetIdAtPosition(payload.position);
    return;
  }

  if (payload.type === "leave") {
    clearFileDragState();
    return;
  }

  const targetId = fileDropTargetIdAtPosition(payload.position) ?? activeFileDropTargetId.value;
  clearFileDragState();
  applyDroppedFilePathsToTarget(targetId, payload.paths);
}

function stopDragDropListener() {
  dragDropListenerVersion += 1;
  dragDropUnlisten?.();
  dragDropUnlisten = null;
  dragDropListenerPromise = null;
}

function ensureDragDropListener() {
  if (dragDropUnlisten || dragDropListenerPromise) {
    return dragDropListenerPromise ?? Promise.resolve();
  }

  const listenerVersion = dragDropListenerVersion;
  dragDropListenerPromise = getCurrentWebview()
    .onDragDropEvent((event) => {
      handleDragDropPayload(event.payload);
    })
    .then((unlisten) => {
      if (props.open && listenerVersion === dragDropListenerVersion) {
        dragDropUnlisten = unlisten;
      } else {
        unlisten();
      }
    })
    .catch(() => {
      dragDropUnlisten = null;
    })
    .finally(() => {
      dragDropListenerPromise = null;
    });

  return dragDropListenerPromise;
}

function resetEditableLabels() {
  editableLabels.resultFiles = t("结果");
}

function applyFieldLabels(_fieldLabels?: Record<string, string>) {
  resetEditableLabels();
}

function makeId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function presetFieldEnabled(field: ProjectPresetFieldKey) {
  return !isPresetControlled.value || isProjectPresetFieldEnabled(activePreset.value, field);
}

function presetItemLayoutKey(item: ProjectPresetItemLayout) {
  return `custom:${item.targetId ?? item.id.replace(/^custom:/, "")}`;
}

function presetCustomFields(preset: ProjectPreset) {
  const candidates: Array<{ key: string; draft: () => CustomFieldDraft }> = [];

  if (isProjectPresetFieldEnabled(preset, "customFields")) {
    preset.customFields.forEach((field) => {
      candidates.push({
        key: `custom:${field.id}`,
        draft: () => cloneCustomFieldDraft(field),
      });
    });
  }

  const candidatesByKey = new Map(candidates.map((item) => [item.key, item]));
  const usedKeys = new Set<string>();
  const orderedFields: CustomFieldDraft[] = [];

  [...(preset.itemLayout ?? [])]
    .sort((left, right) => left.order - right.order)
    .forEach((item) => {
      const key = presetItemLayoutKey(item);
      const candidate = candidatesByKey.get(key);
      if (!candidate || usedKeys.has(key)) {
        return;
      }

      usedKeys.add(key);
      orderedFields.push(candidate.draft());
    });

  candidates.forEach((candidate) => {
    if (usedKeys.has(candidate.key)) {
      return;
    }

    usedKeys.add(candidate.key);
    orderedFields.push(candidate.draft());
  });

  return orderedFields;
}

function onPresetSelect(event: Event) {
  emit("update:selectedPresetId", (event.target as HTMLSelectElement).value);
}

function toLocalDateTime(value: string) {
  const date = new Date(value);
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  return formatLocalDateTimeInput(safe);
}

function toOptionalLocalDateTime(value?: string | null) {
  const trimmed = value?.trim();
  if (!trimmed) {
    return "";
  }

  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return formatLocalDateTimeInput(date);
}

function formatLocalDateTimeInput(date: Date) {
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function toSubmitDateTimeValue(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function defaultPrimaryTimeNode(value = form.datetime): TimeNodeDraft {
  return {
    id: makeId("time"),
    label: t("完成"),
    value,
    primary: true,
  };
}

function primaryTimeNode() {
  return timeNodes.value.find((node) => node.primary) ?? null;
}

function ensurePrimaryTimeNode() {
  if (!timeNodes.value.length) {
    timeNodes.value = [defaultPrimaryTimeNode()];
    return;
  }

  const primaryIndex = timeNodes.value.findIndex((node) => node.primary);
  timeNodes.value = timeNodes.value.map((node, index) => ({
    ...node,
    primary: primaryIndex >= 0 ? index === primaryIndex : index === timeNodes.value.length - 1,
  }));
}

function syncPrimaryTimeNodeFromMainTime() {
  const primary = primaryTimeNode();
  if (primary) {
    primary.value = form.datetime;
  }
}

function setPrimaryTimeNode(nodeId: string) {
  const selected = timeNodes.value.find((node) => node.id === nodeId);
  if (!selected) {
    return;
  }

  if (!selected.value.trim()) {
    selected.value = form.datetime;
  } else {
    form.datetime = selected.value;
  }

  timeNodes.value = timeNodes.value.map((node) => ({
    ...node,
    primary: node.id === nodeId,
  }));
}

function addTimeNode() {
  timeNodes.value.push({
    id: makeId("time"),
    label: t("未命名时间"),
    value: "",
    primary: !timeNodes.value.length,
  });
  ensurePrimaryTimeNode();
}

function removeTimeNode(nodeId: string) {
  const removedNode = timeNodes.value.find((node) => node.id === nodeId);
  timeNodes.value = timeNodes.value.filter((node) => node.id !== nodeId);
  if (removedNode?.primary && timeNodes.value.length) {
    timeNodes.value[timeNodes.value.length - 1].primary = true;
    form.datetime = timeNodes.value[timeNodes.value.length - 1].value || form.datetime;
  }

  ensurePrimaryTimeNode();
}

function onTimeNodeValueInput(node: TimeNodeDraft) {
  if (node.primary) {
    form.datetime = node.value;
  }
}

function timeNodeMarkerKey(node: TimeNodeDraft, index: number) {
  if (node.primary) {
    return "execution-finished";
  }

  if (index === 1) {
    return "warm-start";
  }

  if (index === 2 || index === 3) {
    return "execution-started";
  }

  return "submitted";
}

function timeNodesFromStages(stages: TimingStage[]) {
  const nodes = stages.map((stage) => ({
    id: makeId("time"),
    label: stage.label,
    value: toOptionalLocalDateTime(stage.timestamp),
    primary: !!stage.primary || stage.key === "execution-finished",
  }));

  if (!nodes.length) {
    return [];
  }

  const primaryIndex = nodes.findIndex((node) => node.primary);
  return nodes.map((node, index) => ({
    ...node,
    primary: primaryIndex >= 0 ? index === primaryIndex : index === nodes.length - 1,
  }));
}

function timeNodesFromFormFields(fields?: CustomFieldDraft[]) {
  const dateTimeField = fields?.find((field) => field.key === "datetime" || field.fieldType === "datetime");
  const nodes = (dateTimeField?.children ?? [])
    .filter((field) => field.fieldType === TIMING_NODE_FIELD_TYPE || field.fieldType === TIMING_PRIMARY_NODE_FIELD_TYPE)
    .sort((left, right) => (left.order ?? 0) - (right.order ?? 0))
    .map((field) => ({
      id: field.id || makeId("time"),
      label: field.label,
      value: toOptionalLocalDateTime(field.value),
      primary: field.fieldType === TIMING_PRIMARY_NODE_FIELD_TYPE,
    }));

  if (!nodes.length) {
    return [];
  }

  const primaryIndex = nodes.findIndex((node) => node.primary);
  return nodes.map((node, index) => ({
    ...node,
    primary: primaryIndex >= 0 ? index === primaryIndex : index === nodes.length - 1,
  }));
}

function initialTimeNodes(initialValue?: DialogInitialValue | null) {
  const formFieldNodes = timeNodesFromFormFields(initialValue?.formFields);
  if (formFieldNodes.length) {
    return formFieldNodes;
  }

  const jsonStages = timingStagesFromJsonPayload(metadataSubmitValue("jsonPayload"));
  const importedNodes = timeNodesFromStages(jsonStages);
  if (importedNodes.length) {
    return importedNodes;
  }

  return [defaultPrimaryTimeNode()];
}

function timeNodeFieldsForSubmit(createdAt: string): CustomFieldDraft[] {
  const nodes = timeNodes.value.length ? timeNodes.value : [defaultPrimaryTimeNode(form.datetime)];
  const primaryIndex = nodes.findIndex((node) => node.primary);
  return nodes
    .map((node, index) => {
      const isPrimary = primaryIndex >= 0 ? index === primaryIndex : index === nodes.length - 1;
      const value = toSubmitDateTimeValue(isPrimary ? form.datetime : node.value);
      const label = node.label.trim() || t("未命名时间");
      return {
        id: node.id,
        key: isPrimary ? "primary-time" : "time-node",
        fieldType: isPrimary ? TIMING_PRIMARY_NODE_FIELD_TYPE : TIMING_NODE_FIELD_TYPE,
        order: (index + 1) * 10,
        label,
        value: value || (isPrimary ? createdAt : ""),
      };
    })
    .filter((node) => node.fieldType === TIMING_PRIMARY_NODE_FIELD_TYPE || node.value.trim());
}

function close() {
  resetAssetImportTracking();
  customFieldChildTransferDialog.value = null;
  stopDetailOrderPointerDrag();
  clearFileDragState();
  stopDragDropListener();
  emit("close");
}

function onWindowKeydown(event: KeyboardEvent) {
  if (!props.open) {
    return;
  }

  if (isTargetBrowserOpen.value) {
    requestEscapeQuickClose(event, requestQuickClose, closeTargetBrowser);
    return;
  }

  if (isDetailOrderDialogOpen.value) {
    requestEscapeQuickClose(event, requestQuickClose, closeDetailOrderDialog);
    return;
  }

  if (customFieldChildTransferDialog.value) {
    requestEscapeQuickClose(event, requestQuickClose, () => resolveCustomFieldChildTransfer("cancel"));
    return;
  }

  requestEscapeQuickClose(event, requestQuickClose, close);
}

if (typeof window !== "undefined") {
  window.addEventListener("keydown", onWindowKeydown);
}

onBeforeUnmount(() => {
  resetAssetImportTracking();
  stopDetailOrderPointerDrag();
  stopDragDropListener();
  clearDetailEditorNavigationTimers();

  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", onWindowKeydown);
  }
});

function nextImportGeneration() {
  resetAssetImportTracking();
  return assetImportGeneration;
}

function resetAssetImportTracking() {
  discardUnsubmittedAssetImports();
  discardDraftTempImportAssets();
  assetImportGeneration += 1;
  assetImportTasks = new Map();
}

function createAssetImportTaskId(assetId: string) {
  return `${assetId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function isLocalTempImportSource(source?: string | null) {
  const trimmedSource = source?.trim();
  return trimmedSource ? !isRemoteUrl(trimmedSource) : false;
}

function retainTempImportPath(source?: string | null) {
  const trimmedSource = source?.trim();
  if (trimmedSource && isLocalTempImportSource(trimmedSource)) {
    retainedTempImportPaths.add(trimmedSource);
  }
}

function discardTempImportPath(source?: string | null) {
  const trimmedSource = source?.trim();
  if (!trimmedSource || !isLocalTempImportSource(trimmedSource) || retainedTempImportPaths.has(trimmedSource)) {
    return;
  }

  void discardTempImportAsset(trimmedSource).catch(() => undefined);
}

function discardCompletedImportAsset(asset: AssetDraft | null) {
  discardTempImportPath(asset?.source);
}

function discardDraftTempImportAssets() {
  for (const asset of [...resultAssets.value, ...promptAssets.value, ...flattenCustomFieldAssets(customFields.value)]) {
    discardTempImportPath(asset.localSourcePath);
  }
}

function discardUnsubmittedAssetImports() {
  for (const entry of assetImportTasks.values()) {
    if (entry.submitted || entry.cleanupQueued) {
      continue;
    }

    entry.cleanupQueued = true;
    entry.task.then(discardCompletedImportAsset).catch(() => undefined);
  }
}

function syncAssetPreview(asset: AssetDraft) {
  asset.previewUrl =
    buildEmbeddedAssetPreviewUrl(asset.kind, asset.mimeType, asset.embeddedDataBase64 || asset.embeddedBase64) ||
    buildRecordAssetPreviewUrl(props.workspaceRootPath, props.previewRecordId, asset.relativePath) ||
    buildLocalAssetPreviewUrl(asset.localSourcePath) ||
    buildLocalAssetPreviewUrl(asset.source) ||
    undefined;
}

function toEditableAssetDraft(asset: Partial<AssetDraft>) {
  const draft: AssetDraft = {
    id: asset.id?.trim() || makeId("asset"),
    name: asset.name?.trim() || "",
    kind: asset.kind ?? inferAssetKind(asset.source?.trim() || asset.originalFileName?.trim() || "", "image"),
    source: asset.source?.trim() || "",
    originalSource: asset.originalSource?.trim() || undefined,
    sourceType: asset.sourceType ?? (isRemoteUrl(asset.source) ? "url" : "text"),
    size: asset.size?.trim() || undefined,
    sizeBytes: asset.sizeBytes,
    duration: asset.duration?.trim() || undefined,
    resolution: asset.resolution?.trim() || undefined,
    mimeType: asset.mimeType?.trim() || undefined,
    originalFileName: asset.originalFileName?.trim() || undefined,
    checksum: asset.checksum?.trim() || undefined,
    embeddedText: asset.embeddedText,
    embeddedBase64: asset.embeddedBase64,
    embeddedDataBase64: asset.embeddedDataBase64,
    relativePath: asset.relativePath?.trim() || undefined,
    localSourcePath: asset.localSourcePath?.trim() || undefined,
    warning: asset.warning?.trim() || "",
    transferState: "idle",
    transferProgress: 0,
    transferMessage: "",
    previewUrl: undefined,
  };

  syncAssetPreview(draft);

  if (isRemoteUrl(draft.source) && hasImportedFile(draft)) {
    draft.transferState = "success";
    draft.transferProgress = 100;
    draft.transferMessage = t("导入成功");
  }

  return draft;
}

function createResultAssetFromSource(source: string) {
  const name = resultAssetNameFromSource(source);
  const draft: AssetDraft = {
    id: makeId("result"),
    name,
    kind: inferAssetKind(source, "video"),
    source,
    sourceType: resultSourceType(source),
    originalFileName: name,
    warning: "",
    transferState: "idle",
    transferProgress: 0,
    transferMessage: "",
    previewUrl: undefined,
  };
  syncAssetPreview(draft);
  return draft;
}

function createCustomFieldAssetFromSource(source: string) {
  const name = resultAssetNameFromSource(source);
  const draft: AssetDraft = {
    id: makeId("field-asset"),
    name,
    kind: inferAssetKind(source, "image"),
    source,
    sourceType: resultSourceType(source),
    originalFileName: name,
    warning: "",
    transferState: "idle",
    transferProgress: 0,
    transferMessage: "",
    previewUrl: undefined,
  };
  syncAssetPreview(draft);
  return draft;
}

function resultTextAssetName(value: string) {
  return value.split(/\r?\n/).map((line) => line.trim()).find(Boolean)?.slice(0, 40) || t("文字结果");
}

function createResultTextAssetFromText(value: string) {
  const text = value.trim();
  const draft: AssetDraft = {
    id: makeId("result-text"),
    name: resultTextAssetName(text),
    kind: "json",
    source: text,
    sourceType: "text",
    embeddedText: text,
    warning: "",
    transferState: "idle",
    transferProgress: 0,
    transferMessage: "",
    previewUrl: undefined,
  };
  return draft;
}

function resultTextAssetsForSubmit() {
  const text = resultSourceText.value.trim();
  return text ? [createResultTextAssetFromText(text)] : [];
}

function syncResultAssetsFromSourceText() {
  const { assetSources, text } = partitionAssetSourcesFromText(resultSourceText.value);
  resultSourceText.value = text;
  addResultPaths(assetSources);
}

function addResultPaths(paths: string[]) {
  const cleanPaths = paths.map((path) => path.trim()).filter(Boolean);
  if (!cleanPaths.length) {
    return;
  }

  resultAssets.value.push(...cleanPaths.map((path) => createResultAssetFromSource(path)));
  refreshWarnings();
}

function assetStatusLabel(asset: AssetDraft) {
  if (asset.transferState === "success" && hasImportedFile(asset)) {
    return t("导入成功");
  }

  if (isRemoteUrl(asset.source)) {
    if (asset.transferState === "running") {
      return t("导入中");
    }

    if (asset.transferState === "error") {
      return t("导入失败");
    }

    if (hasImportedFile(asset)) {
      return t("导入成功");
    }
  }

  if (hasImportedFile(asset)) {
    return t("已载入");
  }

  return t("无文件");
}

function assetStatusClass(asset: AssetDraft) {
  if ((asset.transferState === "success" && hasImportedFile(asset)) || (asset.transferState !== "error" && hasImportedFile(asset))) {
    return "border-[rgba(54,120,84,0.24)] bg-[rgba(54,120,84,0.12)] text-[#27593f]";
  }

  if (asset.transferState === "running") {
    return "border-[rgba(76,108,176,0.24)] bg-[rgba(76,108,176,0.12)] text-[#2f4f8b]";
  }

  return "border-[rgba(192,86,79,0.2)] bg-[rgba(192,86,79,0.12)] text-[#9d4139]";
}

function assetDisplayUrl(asset: AssetDraft) {
  const originalSource = asset.originalSource?.trim();
  if (originalSource) {
    return originalSource;
  }

  return isRemoteUrl(asset.source) ? asset.source.trim() : "";
}

function assetFileLabel(asset: AssetDraft) {
  if (asset.relativePath?.trim()) {
    return asset.relativePath.trim();
  }

  if (asset.sourceType === "file" && asset.source.trim() && !isRemoteUrl(asset.source)) {
    return asset.source.trim();
  }

  if (asset.embeddedText?.trim()) {
    return t("文本");
  }

  if (hasImportedFile(asset)) {
    return t("尚未保存");
  }

  return t("无文件");
}

function assetMeta(asset: AssetDraft) {
  return [asset.size, asset.duration, asset.resolution].filter(Boolean).join(" / ");
}

function assetProgressValue(asset: AssetDraft) {
  if (asset.transferState !== "running") {
    return 0;
  }

  const progress = clampImportPercent(asset.transferProgress);
  return progress > 0 ? progress : 12;
}

function assetProgressLabel(asset: AssetDraft) {
  if (asset.transferState !== "running") {
    return "";
  }

  const progress = clampImportPercent(asset.transferProgress);
  return progress > 0 ? t("导入中 {progress}%", { progress: Math.round(progress) }) : t("导入中");
}

function findAssetById(assetId: string) {
  return resultAssets.value.find((item) => item.id === assetId) ?? promptAssets.value.find((item) => item.id === assetId) ?? null;
}

function assetImportErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message.trim() : String(error).trim();
  return message ? t("导入失败，{message}", { message }) : t("导入失败，未获取到远程文件。");
}

function setAssetWarning(asset: AssetDraft, emptyMessage: string) {
  const source = asset.source.trim();
  const importedSource = asset.originalSource?.trim();
  if (asset.localSourcePath?.trim() && importedSource && source !== importedSource) {
    asset.localSourcePath = undefined;
    asset.originalSource = undefined;
    asset.transferState = "idle";
    asset.transferProgress = 0;
    asset.transferMessage = "";
  }
  syncAssetPreview(asset);

  if (!source) {
    asset.warning = emptyMessage;
    return;
  }

  if (hasImportedFile(asset)) {
    asset.warning = "";
    if (asset.transferState !== "running") {
      asset.transferState = "success";
      asset.transferProgress = 100;
      asset.transferMessage = asset.transferMessage?.trim() || t("导入成功");
    }
    return;
  }

  if (isRemoteUrl(source)) {
    if (asset.transferState === "error") {
      asset.warning = asset.transferMessage?.trim() || t("导入失败，未获取到远程文件。");
      return;
    }

    asset.warning = "";
    return;
  }

  if (asset.transferState !== "running") {
    asset.transferState = "idle";
    asset.transferProgress = 0;
    asset.transferMessage = "";
  }
  asset.warning = "";
}

function onAssetSourceInput(asset: AssetDraft) {
  const source = asset.source.trim();
  const importedSource = asset.originalSource?.trim();
  if (importedSource && source !== importedSource) {
    asset.originalSource = undefined;
    asset.localSourcePath = undefined;
    asset.relativePath = undefined;
    asset.transferState = "idle";
    asset.transferProgress = 0;
    asset.transferMessage = "";
    asset.previewUrl = undefined;
  }

  refreshWarnings();
}

function refreshWarnings() {
  for (const asset of resultAssets.value) {
    setAssetWarning(asset, t("缺少结果文件或来源。"));
  }

  for (const asset of promptAssets.value) {
    setAssetWarning(asset, t("缺少输入文件或来源。"));
  }
}

function registerAssetImport(
  role: AssetImportRole,
  assetId: string,
  source: string,
  generation: number,
  taskKey: string,
  task: Promise<AssetDraft | null>,
) {
  assetImportTasks.set(taskKey, {
    role,
    assetId,
    source,
    taskId: taskKey,
    task,
    generation,
    submitted: false,
    cleanupQueued: false,
  });
  task.finally(() => {
    if (generation === assetImportGeneration && assetImportTasks.get(taskKey)?.task === task) {
      assetImportTasks.delete(taskKey);
    }
  });
}

function pendingAssetImports(): PendingAssetImport[] {
  const entries = Array.from(assetImportTasks.values());
  for (const entry of entries) {
    entry.submitted = true;
  }

  return entries.map(({ role, assetId, source, taskId, task }) => ({
    role,
    assetId,
    source,
    taskId,
    task,
  }));
}

function shouldImportRemoteAsset(asset: AssetDraft) {
  return isRemoteUrl(asset.source) && !hasImportedFile(asset) && asset.transferState !== "running";
}

function syncCompletedRemoteAsset(currentAsset: AssetDraft, completedAsset: AssetDraft, emptyMessage: string) {
  Object.assign(currentAsset, completedAsset);
  syncAssetPreview(currentAsset);
  setAssetWarning(currentAsset, emptyMessage);
}

async function importAsset(role: AssetImportRole, assetId: string, emptyMessage: string, generation = assetImportGeneration) {
  const asset = findAssetById(assetId);
  if (!asset || generation !== assetImportGeneration || !shouldImportRemoteAsset(asset)) {
    return null;
  }

  const source = asset.source.trim();
  const sourceAsset: AssetDraft = {
    ...asset,
    originalSource: asset.originalSource?.trim() || source,
  };
  const taskId = createAssetImportTaskId(assetId);
  asset.transferState = "running";
  asset.transferProgress = 0;
  asset.transferMessage = t("导入中");
  asset.warning = "";

  const task = importRemoteAsset(source, taskId, (payload) => {
    if (generation !== assetImportGeneration) {
      return;
    }

    const currentAsset = findAssetById(assetId);
    if (!currentAsset) {
      return;
    }
    if (currentAsset.source.trim() !== source) {
      return;
    }

    currentAsset.transferState = "running";
    currentAsset.transferProgress = clampImportPercent(payload.percent);
    currentAsset.transferMessage = assetProgressLabel(currentAsset);
  })
    .then((result) => {
      const localPath = result.localPath?.trim();
      const base64Data = result.base64Data?.trim();
      if (!localPath && !base64Data) {
        throw new Error(t("未获取到远程文件。"));
      }

      const completedAsset: AssetDraft = {
        ...sourceAsset,
        originalSource: sourceAsset.originalSource?.trim() || source,
        mimeType: result.mimeType?.trim() || sourceAsset.mimeType,
        sizeBytes: typeof result.sizeBytes === "number" ? result.sizeBytes : sourceAsset.sizeBytes,
        originalFileName: result.fileName?.trim() || sourceAsset.originalFileName,
        resolution: result.resolution?.trim() || sourceAsset.resolution,
        warning: "",
        transferState: "success",
        transferProgress: 100,
        transferMessage: t("导入成功"),
      };
      completedAsset.size = formatAssetSize(completedAsset.sizeBytes) || sourceAsset.size;
      if (localPath) {
        completedAsset.localSourcePath = localPath;
        completedAsset.embeddedDataBase64 = undefined;
        completedAsset.embeddedBase64 = undefined;
        completedAsset.relativePath = undefined;
      } else {
        completedAsset.embeddedDataBase64 = base64Data;
        completedAsset.embeddedBase64 = undefined;
        completedAsset.localSourcePath = undefined;
      }

      const currentAsset = findAssetById(assetId);
      if (generation === assetImportGeneration && currentAsset && currentAsset.source.trim() === source) {
        syncCompletedRemoteAsset(currentAsset, completedAsset, emptyMessage);
      }

      return toSubmitAssetDraft(completedAsset);
    })
    .catch((error) => {
      const currentAsset = findAssetById(assetId);
      if (generation === assetImportGeneration && currentAsset && currentAsset.source.trim() === source) {
        currentAsset.transferState = "error";
        currentAsset.transferProgress = 0;
        currentAsset.transferMessage = assetImportErrorMessage(error);
        currentAsset.previewUrl = undefined;
        setAssetWarning(currentAsset, emptyMessage);
      }

      return null;
    });

  registerAssetImport(role, assetId, source, generation, taskId, task);
  return task;
}

function queueRemoteImports(generation: number) {
  for (const asset of resultAssets.value) {
    if (shouldImportRemoteAsset(asset)) {
      void importAsset("output", asset.id, t("缺少结果文件或来源。"), generation);
    }
  }

  for (const asset of promptAssets.value) {
    if (shouldImportRemoteAsset(asset)) {
      void importAsset("input", asset.id, t("缺少输入文件或来源。"), generation);
    }
  }
}

function removeResultAsset(assetId: string) {
  resultAssets.value = resultAssets.value.filter((item) => item.id !== assetId);
}

function addCustomField() {
  customFields.value.push({
    id: makeId("custom"),
    label: t("自定义字段"),
    value: "",
  });
}

function addCustomFieldChild(fieldId: string) {
  const field = findCustomField(fieldId);
  if (!field) {
    return;
  }

  const existingValue = field.value.trim();
  const existingAssets = field.assets ?? [];
  if ((existingValue || existingAssets.length) && !(field.children?.length)) {
    customFieldChildTransferDialog.value = {
      fieldId,
      value: existingValue,
      assets: existingAssets.map((asset) => toEditableAssetDraft(asset)),
    };
    return;
  }

  appendCustomFieldChild(field, t("子条目"), "");
}

function appendCustomFieldChild(field: CustomFieldDraft, label: string, value: string, assets: AssetDraft[] = []) {
  field.value = "";
  field.assets = undefined;
  field.children = [
    ...(field.children ?? []),
    {
      id: makeId("custom-child"),
      label,
      value,
      assets: assets.length ? assets.map((asset) => toEditableAssetDraft(asset)) : undefined,
    },
  ];
}

function resolveCustomFieldChildTransfer(action: "convert" | "clear" | "cancel") {
  const dialog = customFieldChildTransferDialog.value;
  customFieldChildTransferDialog.value = null;
  if (!dialog || action === "cancel") {
    return;
  }

  const field = findCustomField(dialog.fieldId);
  if (!field) {
    return;
  }

  if (action === "convert") {
    appendCustomFieldChild(field, t("内容"), dialog.value, dialog.assets);
    return;
  }

  appendCustomFieldChild(field, t("子条目"), "");
}

function removeCustomField(fieldId: string) {
  customFields.value = customFields.value.filter((item) => item.id !== fieldId);
}

function removeCustomFieldChild(fieldId: string, childId: string) {
  const field = customFields.value.find((item) => item.id === fieldId);
  if (!field) {
    return;
  }

  const children = (field.children ?? []).filter((item) => item.id !== childId);
  field.children = children.length ? children : undefined;
}

function removeCustomFieldAsset(fieldId: string, assetId: string, childId?: string) {
  const field = findCustomField(fieldId);
  if (!field) {
    return;
  }

  const target = childId ? findCustomFieldChild(field, childId) : field;
  if (!target) {
    return;
  }

  target.assets = (target.assets ?? []).filter((asset) => asset.id !== assetId);
  if (!target.assets.length) {
    target.assets = undefined;
  }
}

function pickResultFiles() {
  resultFileInput.value?.click();
}

async function browseCustomFieldFile(fieldId: string, childId?: string) {
  const selected = await openDialog({
    directory: false,
    multiple: true,
  });
  const values = (Array.isArray(selected) ? selected : [selected]).filter((value): value is string => typeof value === "string");
  applyCustomFieldFileValues(fieldId, values, childId);
}

function onCustomFieldFileDrop(event: DragEvent, fieldId: string, childId?: string) {
  const files = dataTransferFiles(event);
  if (files.length) {
    applyCustomFieldFileValues(fieldId, files.map((file) => fileFieldValue(file)), childId);
  } else {
    appendDroppedTextToCustomField(event, fieldId, childId);
  }
  clearFileDragState();
}

function readFileAsBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => {
      reject(reader.error ?? new Error("Failed to read file."));
    };

    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const [, base64 = ""] = dataUrl.split(",", 2);
      resolve(base64);
    };

    reader.readAsDataURL(file);
  });
}

async function onResultFileChange(event: Event) {
  const files = Array.from((event.target as HTMLInputElement).files ?? []);
  await addResultFiles(files);

  (event.target as HTMLInputElement).value = "";
}

async function onResultFileDrop(event: DragEvent) {
  const files = dataTransferFiles(event);
  if (files.length) {
    await addResultFiles(files);
    clearFileDragState();
    return;
  }

  resultSourceText.value = appendPlainTextValues(resultSourceText.value, droppedTextValues(event));
  syncResultAssetsFromSourceText();
  clearFileDragState();
}

async function addResultFiles(files: File[]) {
  for (const file of files) {
    let embeddedDataBase64 = "";

    try {
      embeddedDataBase64 = await readFileAsBase64(file);
    } catch (error) {
      console.warn("[AddProjectDialog] Failed to embed selected result file", error);
    }

    const source = fileFieldValue(file);
    resultAssets.value.push({
      id: makeId("result"),
      name: file.name,
      kind: inferAssetKind(file.name, "video"),
      source,
      sourceType: "file",
      size: formatAssetSize(file.size),
      sizeBytes: file.size,
      mimeType: file.type || undefined,
      originalFileName: file.name,
      embeddedDataBase64: embeddedDataBase64 || undefined,
      warning: "",
      transferState: "idle",
      transferProgress: 0,
      transferMessage: "",
      previewUrl: buildEmbeddedAssetPreviewUrl(inferAssetKind(file.name, "video"), file.type || undefined, embeddedDataBase64) || undefined,
    });
  }

  refreshWarnings();
}

function resetForm() {
  nextImportGeneration();
  customFieldChildTransferDialog.value = null;
  applyFieldLabels();
  const preset = activePreset.value;
  form.projectName = t("未命名项目");
  form.icon = DEFAULT_ENTITY_ICONS.project;
  form.iconColor = { mode: "auto" };
  form.datetime = toLocalDateTime(preset.defaults?.datetime || new Date().toISOString());
  form.model = preset.defaults?.model?.trim() || "";
  metadata.requestId = "";
  metadata.prompt = "";
  metadata.duration = "";
  metadata.platform = "";
  metadata.generationElapsed = "";
  metadata.sourceAccount = "";
  metadata.jsonPayload = "";
  metadata.costUsd = undefined;
  metadata.costLabel = "";
  metadata.endpoint = "";
  metadata.statusCode = "";
  metadata.runnerId = "";
  metadata.authMethod = "";
  resultAssets.value = [];
  resultSourceText.value = "";
  promptAssets.value = [];
  customFields.value = [
    ...presetCustomFields(preset),
  ];
  timeNodes.value = initialTimeNodes();
  isTimeNodesExpanded.value = false;
  detailLayout.value = normalizeDetailLayoutItems([]);
  syncCustomFieldsOrderFromDetailLayout(detailLayout.value);
  isDetailOrderDialogOpen.value = false;
  isSubmitting.value = false;
}

function hydrateForm(initialValue?: DialogInitialValue | null) {
  const generation = nextImportGeneration();
  customFieldChildTransferDialog.value = null;
  applyFieldLabels(initialValue?.fieldLabels);
  form.projectName = initialValue?.title?.trim() || t("未命名项目");
  form.icon = normalizeEntityIconName(initialValue?.icon, "project");
  form.iconColor = normalizeEntityIconColor(initialValue?.iconColor);
  form.datetime = toLocalDateTime(initialValue?.createdAt || new Date().toISOString());
  form.model = initialValue?.model?.trim() || "";
  metadata.requestId = initialValue?.requestId?.trim() || "";
  metadata.prompt = initialValue?.prompt?.trim() || "";
  metadata.duration = initialValue?.duration?.trim() || "";
  metadata.platform = initialValue?.platform?.trim() || "";
  metadata.generationElapsed = initialValue?.generationElapsed?.trim() || "";
  metadata.sourceAccount = initialValue?.sourceAccount?.trim() || "";
  metadata.jsonPayload = initialValue?.jsonPayload?.trim() || "";
  metadata.costUsd = initialValue?.costUsd;
  metadata.costLabel = initialValue?.costLabel?.trim() || "";
  metadata.endpoint = initialValue?.endpoint?.trim() || "";
  metadata.statusCode = initialValue?.statusCode?.trim() || "";
  metadata.runnerId = initialValue?.runnerId?.trim() || "";
  metadata.authMethod = initialValue?.authMethod?.trim() || "";
  resultAssets.value = (initialValue?.resultAssets ?? []).map((item) => toEditableAssetDraft(item));
  resultSourceText.value = "";
  promptAssets.value = (initialValue?.promptAssets ?? []).map((item) => toEditableAssetDraft(item));
  customFields.value = materializeMetadataCustomFields(
    withoutAuthMethodCustomFields((initialValue?.customFields ?? []).map((item) => ({ ...item }))),
  );
  timeNodes.value = initialTimeNodes(initialValue);
  const primaryNode = primaryTimeNode();
  if (primaryNode?.value.trim()) {
    form.datetime = primaryNode.value;
  }
  ensurePrimaryTimeNode();
  isTimeNodesExpanded.value = false;
  detailLayout.value = normalizeDetailLayoutItems(initialValue?.detailLayout ?? []);
  syncCustomFieldsOrderFromDetailLayout(detailLayout.value);
  isDetailOrderDialogOpen.value = false;
  isSubmitting.value = false;
  refreshWarnings();
  queueRemoteImports(generation);
}

function buildCurrentPayload(): SubmitPayload {
  syncResultAssetsFromSourceText();
  refreshWarnings();
  return buildPayloadFromCurrentState();
}

function buildPayloadFromCurrentState(): SubmitPayload {
  const createdDate = new Date(presetFieldEnabled("datetime") ? form.datetime : new Date().toISOString());
  const submittedCreatedAt = Number.isNaN(createdDate.getTime()) ? new Date().toISOString() : createdDate.toISOString();
  const submittedCostLabel = metadataSubmitValue("costLabel");
  const resultAssetDrafts = presetFieldEnabled("resultAssets")
    ? [...resultAssets.value, ...resultTextAssetsForSubmit()].map((item) => toSubmitAssetDraft(item))
    : [];
  const promptAssetDrafts = promptAssets.value.map((item) => toSubmitAssetDraft(item));
  const customFieldDrafts = withoutAuthMethodCustomFields(customFields.value).map((item) => customFieldDraftForSubmit(item));
  const formFieldDrafts = buildFormFieldsForSubmit(submittedCreatedAt, customFieldDrafts);
  const detailLayoutDrafts = normalizeDetailLayoutItems();

  return {
    title: form.projectName.trim() || t("未命名项目"),
    icon: normalizeEntityIconName(form.icon, "project"),
    iconColor: normalizeEntityIconColor(form.iconColor),
    createdAt: submittedCreatedAt,
    requestId: metadataSubmitValue("requestId"),
    prompt: metadataSubmitValue("prompt"),
    duration: metadataSubmitValue("duration"),
    model: presetFieldEnabled("model") ? form.model.trim() : "",
    platform: metadataSubmitValue("platform"),
    generationElapsed: metadataSubmitValue("generationElapsed"),
    sourceAccount: metadataSubmitValue("sourceAccount"),
    jsonPayload: metadataSubmitValue("jsonPayload"),
    resultAssets: resultAssetDrafts,
    promptAssets: promptAssetDrafts,
    detailLayout: detailLayoutDrafts,
    formFields: formFieldDrafts,
    customFields: customFieldDrafts,
    fieldLabels: {},
    costUsd: submittedCostLabel === metadata.costLabel ? metadata.costUsd : undefined,
    costLabel: submittedCostLabel,
    endpoint: metadataSubmitValue("endpoint"),
    statusCode: metadataSubmitValue("statusCode"),
    runnerId: metadataSubmitValue("runnerId"),
    authMethod: metadataSubmitValue("authMethod"),
    importSource: props.initialValue?.importSource,
  };
}

function captureDraft() {
  return buildCurrentPayload();
}

async function submit() {
  isSubmitting.value = true;

  try {
    queueRemoteImports(assetImportGeneration);
    const payload = buildCurrentPayload();
    const customFieldAssetDrafts = flattenCustomFieldAssets(payload.customFields);
    for (const asset of [...payload.resultAssets, ...payload.promptAssets, ...customFieldAssetDrafts]) {
      if (asset.sourceType === "file") {
        retainTempImportPath(asset.source);
      }
    }
    const pendingImports = pendingAssetImports();
    assetImportGeneration += 1;
    assetImportTasks = new Map();

    emit("submit", {
      ...payload,
      pendingAssetImports: pendingImports,
    });
  } finally {
    isSubmitting.value = false;
  }
}

defineExpose({
  captureDraft,
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-[90] bg-[rgba(18,16,13,0.26)] px-3 py-3 backdrop-blur-[2px]"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestQuickClose, close)"
      @pointercancel="clearBackdropPointerStart"
    >
      <div class="mx-auto flex h-full w-full max-w-[1180px] flex-col overflow-hidden border border-[var(--line)] bg-[var(--surface)]">
        <header class="flex items-start justify-between gap-4 border-b border-[var(--line)] px-5 py-4">
          <div class="min-w-0 flex-1">
            <p class="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--muted)]">
              {{ dialogMode === "edit" ? t("编辑项目") : t("添加项目") }}
            </p>
            <div class="mt-2 flex items-center gap-3">
              <EntityIconPicker
                v-model="form.icon"
                v-model:color-value="form.iconColor"
                kind="project"
                :favorite-icons="favoriteIcons"
                :favorite-colors="favoriteColors"
                :color-seed="form.projectName"
                @open-icon-settings="emit('openIconSettings')"
              />
              <input
                v-model="form.projectName"
                class="min-w-0 flex-1 border border-[var(--line)] bg-white/70 px-3 py-2 text-xl font-semibold text-[var(--ink)] outline-none transition focus:border-[rgba(209,138,68,0.46)]"
              />
            </div>
            <div v-if="showFolderSelector" class="mt-2 flex flex-wrap items-center gap-2">
              <div class="relative min-w-[320px] max-w-full flex-1">
                <button
                  type="button"
                  class="flex w-full items-center gap-3 border border-[var(--line)] bg-white/70 px-3 py-2 text-left text-sm text-[var(--ink)] outline-none transition hover:bg-white"
                  @click="toggleTargetQuickMenu"
                  @keydown.escape.stop="closeTargetQuickMenu"
                >
                  <span class="min-w-0 flex-1 truncate">{{ selectedTargetLabel }}</span>
                  <ChevronDown
                    class="h-4 w-4 shrink-0 text-[var(--muted)] transition-transform"
                    :class="isTargetQuickMenuOpen ? 'rotate-180' : ''"
                    aria-hidden="true"
                  />
                </button>
                <div
                  v-if="isTargetQuickMenuOpen"
                  class="absolute left-0 right-0 top-[calc(100%+4px)] z-[70] max-h-[260px] overflow-y-auto border border-[var(--line)] bg-[var(--surface)] shadow-[0_18px_50px_rgba(28,22,14,0.16)]"
                >
                  <button
                    v-for="option in props.targetOptions ?? []"
                    :key="option.value"
                    type="button"
                    class="actrl-control-radius flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-[var(--ink)] transition hover:bg-white/70"
                    :class="props.selectedTargetValue === option.value ? 'bg-[rgba(209,138,68,0.12)]' : ''"
                    @click="selectProjectTarget(option.value)"
                  >
                    <span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
                    <span v-if="option.tags?.length" class="flex shrink-0 items-center gap-1">
                      <span
                        v-for="tag in option.tags"
                        :key="tag"
                        class="border border-[rgba(209,138,68,0.28)] bg-[rgba(209,138,68,0.1)] px-1.5 py-0.5 text-xs text-[var(--accent)]"
                      >
                        {{ tag }}
                      </span>
                    </span>
                  </button>
                </div>
              </div>
              <button
                type="button"
                class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] transition"
                @click="openTargetBrowser"
              >
                {{ t("浏览") }}
              </button>
            </div>
            <p v-else class="mt-2 truncate text-sm text-[var(--muted)]">{{ folderPath }}</p>
          </div>
          <div class="flex shrink-0 flex-col items-end gap-2">
            <div class="flex items-center gap-2">
              <select
                v-if="isPresetControlled"
                :value="activePreset.id"
                class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                :disabled="isSubmitting"
                @change="onPresetSelect"
              >
                <option v-for="preset in availablePresets" :key="preset.id" :value="preset.id">
                  {{ knownLabel(preset.name) }}
                </option>
              </select>
              <button
                v-if="dialogMode === 'create'"
                type="button"
                class="border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-white"
                :disabled="isSubmitting"
                @click="emit('openImport')"
              >
                {{ t("导入") }}
              </button>
              <button
                type="button"
                class="border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--ink)]"
                :class="hasDetailOrderRows ? '' : 'cursor-not-allowed opacity-50'"
                :disabled="!hasDetailOrderRows"
                @click="toggleDetailOrderDialog"
              >
                {{ isDetailOrderDialogOpen ? t("完成") : t("排序") }}
              </button>
              <button
                type="button"
                class="border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--ink)]"
                :class="isSubmitting ? 'cursor-not-allowed opacity-60' : ''"
                :disabled="isSubmitting"
                @click="close"
              >
                {{ t("取消") }}
              </button>
              <button
                v-if="isBatchImportMode"
                type="button"
                class="border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--ink)]"
                :class="isSubmitting ? 'cursor-not-allowed opacity-60' : ''"
                :disabled="isSubmitting"
                @click="emit('submitBatch')"
              >
                {{ t("全部导入") }}
              </button>
              <button
                type="button"
                class="border border-[rgba(209,138,68,0.42)] bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
                :class="isSubmitting ? 'cursor-not-allowed opacity-70' : ''"
                :disabled="isSubmitting"
                @click="submit"
              >
                {{ isSubmitting ? t("处理中...") : dialogMode === "edit" ? t("保存修改") : isBatchImportMode ? t("导入当前") : t("创建项目") }}
              </button>
            </div>
            <section
              v-if="props.showDuplicateProjectStatus"
              class="w-[380px] max-w-full border px-3 py-2 text-sm text-[var(--ink)]"
              :class="duplicateProjectStatusClass"
            >
              <p class="font-semibold" :class="duplicateProjectStatusTextClass">
                {{ duplicateProjectNoticeCount ? t("检测到重复项目") : t("未检测到重复项目") }}
              </p>
              <div v-if="duplicateProjectNoticeCount" class="mt-2 max-h-20 space-y-1 overflow-y-auto">
                <p v-for="notice in displayedDuplicateProjectNotices" :key="notice.id" class="truncate text-xs text-[var(--muted)]">
                  {{ notice.path ? `${notice.title} · ${notice.path}` : notice.title }}
                </p>
              </div>
            </section>
          </div>
        </header>

        <div class="min-h-0 flex-1 px-5 py-5">
          <div class="flex h-full min-h-0 gap-4">
            <aside
              v-if="isBatchImportMode"
              class="w-[240px] shrink-0 overflow-y-auto border-r border-[var(--line)] pr-3"
            >
              <p class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("导入队列") }}</p>
              <div class="space-y-1">
                <div
                  v-for="item in props.batchImportItems ?? []"
                  :key="item.id"
                  role="button"
                  tabindex="0"
                  class="block w-full border px-2 py-2 text-left text-sm transition"
                  :style="{ paddingLeft: `${8 + Math.min(item.depth ?? 0, 5) * 14}px` }"
                  :class="props.activeBatchImportItemId === item.id ? 'border-[rgba(209,138,68,0.46)] bg-[rgba(209,138,68,0.12)] text-[var(--ink)]' : 'border-transparent text-[var(--muted)] hover:border-[var(--line)] hover:bg-white/70'"
                  @click="emit('selectBatchImportItem', item.id)"
                  @keydown.enter.prevent="emit('selectBatchImportItem', item.id)"
                  @keydown.space.prevent="emit('selectBatchImportItem', item.id)"
                >
                  <span v-if="item.hierarchy?.length" class="mb-1 block truncate text-xs text-[var(--muted)]">
                    {{ item.hierarchy.join(" / ") }}
                  </span>
                  <span class="flex min-w-0 items-center gap-2">
                    <span class="min-w-0 flex-1 truncate font-semibold">{{ item.title || t("未命名项目") }}</span>
                    <span v-if="item.duplicateCount" class="shrink-0 border border-[rgba(184,76,61,0.24)] bg-[rgba(184,76,61,0.08)] px-1.5 py-0.5 text-[11px] text-[var(--danger,#b84c3d)]">
                      {{ t("重复") }}
                    </span>
                    <button
                      type="button"
                      class="shrink-0 border border-transparent p-1 text-[var(--muted)] transition hover:border-[rgba(184,76,61,0.24)] hover:bg-[rgba(184,76,61,0.08)] hover:text-[var(--danger,#b84c3d)]"
                      :aria-label="t('删除')"
                      @click.stop="emit('removeBatchImportItem', item.id)"
                      @keydown.stop
                    >
                      <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </span>
                  <span class="mt-1 block text-xs text-[var(--muted)]">{{ item.index }} / {{ item.total }}</span>
                </div>
              </div>
            </aside>
            <aside class="w-[220px] shrink-0 overflow-y-auto border-r border-[var(--line)] pr-3">
              <p class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("大纲") }}</p>
              <div v-if="isDetailOrderDialogOpen" class="space-y-2">
                <div
                  v-for="(item, index) in detailOrderRows"
                  :key="item.id"
                  :data-detail-order-item-id="item.id"
                  class="grid grid-cols-[28px_minmax(0,1fr)_56px] items-center gap-2 border border-[var(--line)] bg-white/70 px-2 py-2"
                  :class="draggedDetailOrderItemId === item.id ? 'opacity-70' : ''"
                  :style="detailOrderRowPreviewStyle(index)"
                >
                  <span
                    class="cursor-move touch-none select-none text-center text-lg leading-none text-[var(--muted)]"
                    @pointerdown="handleDetailOrderPointerDown($event, item.id)"
                  >
                    ≡
                  </span>
                  <p class="min-w-0 truncate text-sm text-[var(--ink)]">{{ item.label }}</p>
                  <input
                    :value="item.displayOrder"
                    type="number"
                    min="1"
                    :max="detailOrderRows.length"
                    class="w-full border border-[var(--line)] bg-white px-2 py-1 text-sm text-[var(--ink)] outline-none"
                    @change="updateDetailLayoutOrderFromEvent(item.id, $event)"
                  />
                </div>
              </div>
              <div v-else class="space-y-1">
                <button
                  v-for="item in detailOutlineRows"
                  :key="item.id"
                  type="button"
                  class="block w-full truncate border px-2 py-2 text-left text-sm transition"
                  :class="detailOutlineButtonClass(item.sectionId)"
                  @click="scrollToDetailEditorSection(item.sectionId)"
                >
                  {{ item.label }}
                </button>
              </div>
            </aside>
            <div
              ref="detailEditorScrollRef"
              class="panel-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden pr-1"
              @pointerdown="releaseDetailManualOutlineSelection"
              @scroll="updateDetailActiveOutlineSection"
              @touchstart.passive="releaseDetailManualOutlineSelection"
              @wheel.passive="releaseDetailManualOutlineSelection"
            >
              <div class="flex flex-col gap-6 px-2 py-2">
                <section v-if="showDateModelSection" class="space-y-4 border-b border-[var(--line)] pb-5">
                  <div
                    v-if="presetFieldEnabled('datetime')"
                    class="space-y-2"
                    :class="detailEditorSectionClass('datetime')"
                    data-detail-editor-section-id="datetime"
                  >
                    <div class="flex items-center justify-between gap-3">
                      <p class="text-sm font-semibold text-[var(--ink)]">{{ t("日期和时间") }}</p>
                      <button
                        type="button"
                        class="flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--line)] bg-white/70 text-[var(--muted)] transition hover:bg-white"
                        :class="isTimeNodesExpanded ? 'border-[rgba(209,138,68,0.48)] bg-[rgba(209,138,68,0.12)] text-[var(--accent)]' : ''"
                        :aria-label="t('时间节点')"
                        :aria-expanded="isTimeNodesExpanded"
                        @click="isTimeNodesExpanded = !isTimeNodesExpanded"
                      >
                        <ChevronDown class="h-4 w-4 transition" :class="isTimeNodesExpanded ? 'rotate-180' : ''" aria-hidden="true" />
                      </button>
                    </div>
                    <input
                      v-model="form.datetime"
                      type="datetime-local"
                      step="1"
                      class="w-full border border-[var(--line)] bg-white/70 px-3 py-3 text-sm text-[var(--ink)] outline-none"
                    />
                    <div v-if="isTimeNodesExpanded" class="border border-[var(--line)] bg-white/70 px-4 py-4">
                      <div class="flex items-center justify-between gap-3">
                        <p class="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">{{ t("时间节点") }}</p>
                        <button
                          type="button"
                          class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
                          @click="addTimeNode"
                        >
                          {{ t("添加条目") }}
                        </button>
                      </div>

                      <div class="mt-4 space-y-5">
                        <div
                          v-for="(node, index) in timeNodes"
                          :key="node.id"
                          class="grid grid-cols-[40px_minmax(0,1fr)_auto] gap-4"
                        >
                          <div class="relative flex justify-center">
                            <div
                              v-if="index < timeNodes.length - 1"
                              class="absolute left-1/2 top-8 w-[2px] -translate-x-1/2"
                              :class="timingStageLineClass(timeNodeMarkerKey(node, index))"
                              style="height: calc(100% + 20px);"
                            />
                            <div
                              class="relative z-[1] flex h-10 w-10 items-center justify-center rounded-[10px] border text-sm font-semibold"
                              :class="timingStageMarkerClass(timeNodeMarkerKey(node, index))"
                            >
                              {{ index + 1 }}
                            </div>
                          </div>

                          <div class="grid min-w-0 gap-2 md:grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)]">
                            <input
                              v-model="node.label"
                              class="min-w-0 border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                            />
                            <input
                              v-model="node.value"
                              type="datetime-local"
                              step="1"
                              class="min-w-0 border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                              @input="onTimeNodeValueInput(node)"
                            />
                          </div>

                          <div class="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              class="border px-3 py-2 text-sm font-medium transition"
                              :class="node.primary ? 'border-[rgba(46,139,87,0.34)] bg-[#ecfbef] text-[#2e8b57]' : 'border-[var(--line)] bg-white/70 text-[var(--muted)] hover:text-[var(--ink)]'"
                              @click="setPrimaryTimeNode(node.id)"
                            >
                              {{ t("主") }}
                            </button>
                            <button
                              type="button"
                              class="flex h-10 w-10 items-center justify-center border border-[var(--line)] bg-white/70 text-[var(--muted)] transition hover:text-[var(--ink)]"
                              @click="removeTimeNode(node.id)"
                            >
                              <Trash2 class="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

              <div
                v-if="presetFieldEnabled('model')"
                class="space-y-2"
                :class="detailEditorSectionClass('model')"
                data-detail-editor-section-id="model"
              >
                <p class="text-sm font-semibold text-[var(--ink)]">{{ t("生成模型") }}</p>
                <input
                  v-model="form.model"
                  class="w-full border border-[var(--line)] bg-white/70 px-3 py-3 text-sm text-[var(--ink)] outline-none"
                />
              </div>
            </section>

            <section
              v-if="showResultAssetsSection"
              class="space-y-3 border-b border-[var(--line)] pb-5"
              :class="detailEditorSectionClass('resultAssets')"
              data-detail-editor-section-id="resultAssets"
            >
              <div class="flex items-center justify-between gap-3">
                <p class="w-full border-b border-[var(--line)] bg-transparent pb-2 text-sm font-semibold text-[var(--ink)]">
                  {{ editableLabels.resultFiles }}
                </p>
                <div class="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
                    @click="pickResultFiles"
                  >
                    {{ t("浏览") }}
                  </button>
                </div>
              </div>

              <input ref="resultFileInput" type="file" multiple class="hidden" @change="onResultFileChange" />

              <textarea
                v-model="resultSourceText"
                rows="4"
                class="w-full resize-y border border-dashed border-[var(--line)] bg-white/50 px-3 py-3 text-sm leading-6 text-[var(--ink)] outline-none transition hover:bg-white/70"
                :class="fileDropTargetClass(RESULT_DROP_TARGET_ID)"
                :data-project-file-drop-target="RESULT_DROP_TARGET_ID"
                :placeholder="t('拖入文件')"
                @dragover="onFileDropTargetDragOver($event, RESULT_DROP_TARGET_ID)"
                @drop.prevent="onResultFileDrop"
                @change="syncResultAssetsFromSourceText"
              ></textarea>

              <div class="space-y-3">
                <div
                  v-for="asset in resultAssets"
                  :key="asset.id"
                  class="space-y-4 border border-[var(--line)] bg-[rgba(255,255,255,0.46)] px-3 py-3"
                >
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold text-[var(--ink)]">
                        {{ asset.name || asset.originalFileName || t("未命名结果") }}
                      </p>
                      <p class="mt-1 break-all text-xs text-[var(--muted)]">{{ asset.kind.toUpperCase() }}</p>
                    </div>
                    <span class="shrink-0 border px-2 py-1 text-xs font-medium" :class="assetStatusClass(asset)">
                      {{ assetStatusLabel(asset) }}
                    </span>
                  </div>

                  <AssetPreviewSurface
                    :kind="asset.kind"
                    :src="asset.previewUrl"
                    :alt="asset.name || asset.originalFileName || t('导入图片')"
                  />

                  <div v-if="asset.transferState === 'running'" class="space-y-2">
                    <div class="h-2 overflow-hidden bg-[rgba(31,24,18,0.08)]">
                      <div
                        class="h-full bg-[var(--accent)] transition-all duration-200"
                        :style="{ width: `${assetProgressValue(asset)}%` }"
                      ></div>
                    </div>
                    <p class="text-xs text-[var(--muted)]">{{ assetProgressLabel(asset) }}</p>
                  </div>

                  <div class="space-y-1 text-xs leading-5 text-[var(--muted)]">
                    <p v-if="assetDisplayUrl(asset)" class="break-all">
                      <span class="text-[var(--ink)]">URL</span>
                      {{ assetDisplayUrl(asset) }}
                    </p>
                    <p class="break-all">
                      <span class="text-[var(--ink)]">{{ t("文件") }}</span>
                      {{ assetFileLabel(asset) }}
                    </p>
                    <p v-if="assetMeta(asset)" class="break-all">{{ assetMeta(asset) }}</p>
                  </div>

                  <input
                    v-model="asset.name"
                    class="w-full border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                    :placeholder="t('结果名称')"
                  />
                  <select
                    v-model="asset.kind"
                    class="w-full border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                    @change="refreshWarnings"
                  >
                    <option value="video">{{ t("视频") }}</option>
                    <option value="image">{{ t("图片") }}</option>
                    <option value="json">JSON</option>
                  </select>
                  <input
                    v-model="asset.source"
                    class="w-full border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                    :placeholder="t('本地路径或 URL')"
                    @input="onAssetSourceInput(asset)"
                  />
                  <div class="flex justify-end">
                    <button
                      type="button"
                      class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
                      @click="removeResultAsset(asset.id)"
                    >
                      {{ t("删除") }}
                    </button>
                  </div>
                  <p v-if="asset.transferState === 'error'" class="text-xs text-[#c0564f]">{{ asset.transferMessage }}</p>
                  <p v-else-if="asset.warning" class="text-xs text-[#c0564f]">{{ asset.warning }}</p>
                  <p v-else-if="asset.transferMessage && asset.transferState !== 'running'" class="text-xs text-[#27593f]">
                    {{ asset.transferMessage }}
                  </p>
                </div>
              </div>
            </section>

            <section
              v-if="promptAssets.length"
              class="space-y-3 border-b border-[var(--line)] pb-5"
              :class="detailEditorSectionClass('inputs')"
              data-detail-editor-section-id="inputs"
              :style="detailEditRowOrderStyle('inputs')"
            >
              <div class="flex items-center justify-between gap-3">
                <p class="w-full border-b border-[var(--line)] bg-transparent pb-2 text-sm font-semibold text-[var(--ink)]">
                  {{ t("输入素材") }}
                </p>
              </div>

              <div class="space-y-3">
                <div
                  v-for="item in groupedPromptAssets"
                  :key="item.id"
                  class="space-y-4 border border-[var(--line)] bg-[rgba(255,255,255,0.46)] px-3 py-3"
                >
                  <template v-if="item.type === 'asset'">
                    <div class="flex items-start justify-between gap-3">
                      <div class="min-w-0">
                        <p class="truncate text-sm font-semibold text-[var(--ink)]">
                          {{ item.asset.name || item.asset.originalFileName || t("未命名素材") }}
                        </p>
                        <p class="mt-1 break-all text-xs text-[var(--muted)]">{{ item.asset.kind.toUpperCase() }}</p>
                      </div>
                      <span class="shrink-0 border px-2 py-1 text-xs font-medium" :class="assetStatusClass(item.asset)">
                        {{ assetStatusLabel(item.asset) }}
                      </span>
                    </div>

                    <AssetPreviewSurface
                      :kind="item.asset.kind"
                      :src="item.asset.previewUrl"
                      :alt="item.asset.name || item.asset.originalFileName || t('导入图片')"
                    />

                    <div v-if="item.asset.transferState === 'running'" class="space-y-2">
                      <div class="h-2 overflow-hidden bg-[rgba(31,24,18,0.08)]">
                        <div
                          class="h-full bg-[var(--accent)] transition-all duration-200"
                          :style="{ width: `${assetProgressValue(item.asset)}%` }"
                        ></div>
                      </div>
                      <p class="text-xs text-[var(--muted)]">{{ assetProgressLabel(item.asset) }}</p>
                    </div>

                    <div class="space-y-1 text-xs leading-5 text-[var(--muted)]">
                      <p v-if="assetDisplayUrl(item.asset)" class="break-all">
                        <span class="text-[var(--ink)]">URL</span>
                        {{ assetDisplayUrl(item.asset) }}
                      </p>
                      <p class="break-all">
                        <span class="text-[var(--ink)]">{{ t("文件") }}</span>
                        {{ assetFileLabel(item.asset) }}
                      </p>
                      <p v-if="assetMeta(item.asset)" class="break-all">{{ assetMeta(item.asset) }}</p>
                    </div>

                    <p v-if="item.asset.transferState === 'error'" class="text-xs text-[#c0564f]">{{ item.asset.transferMessage }}</p>
                    <p v-else-if="item.asset.warning" class="text-xs text-[#c0564f]">{{ item.asset.warning }}</p>
                    <p
                      v-else-if="item.asset.transferMessage && item.asset.transferState !== 'running'"
                      class="text-xs text-[#27593f]"
                    >
                      {{ item.asset.transferMessage }}
                    </p>
                  </template>

                  <template v-else>
                    <p class="truncate text-sm font-semibold text-[var(--ink)]">{{ item.groupName }}</p>

                    <div
                      v-for="asset in item.assets"
                      :key="asset.id"
                      class="space-y-4 border-t border-[var(--line)] pt-3 first:border-t-0 first:pt-0"
                    >
                      <div class="flex items-start justify-between gap-3">
                        <div class="min-w-0">
                          <p class="truncate text-sm font-semibold text-[var(--ink)]">
                            {{ knownLabel(elementAssetSlotLabel(asset.name)) || asset.originalFileName || t("未命名素材") }}
                          </p>
                          <p class="mt-1 break-all text-xs text-[var(--muted)]">{{ asset.kind.toUpperCase() }}</p>
                        </div>
                        <span class="shrink-0 border px-2 py-1 text-xs font-medium" :class="assetStatusClass(asset)">
                          {{ assetStatusLabel(asset) }}
                        </span>
                      </div>

                      <AssetPreviewSurface
                        :kind="asset.kind"
                        :src="asset.previewUrl"
                        :alt="asset.name || asset.originalFileName || t('导入图片')"
                      />

                      <div v-if="asset.transferState === 'running'" class="space-y-2">
                        <div class="h-2 overflow-hidden bg-[rgba(31,24,18,0.08)]">
                          <div
                            class="h-full bg-[var(--accent)] transition-all duration-200"
                            :style="{ width: `${assetProgressValue(asset)}%` }"
                          ></div>
                        </div>
                        <p class="text-xs text-[var(--muted)]">{{ assetProgressLabel(asset) }}</p>
                      </div>

                      <div class="space-y-1 text-xs leading-5 text-[var(--muted)]">
                        <p v-if="assetDisplayUrl(asset)" class="break-all">
                          <span class="text-[var(--ink)]">URL</span>
                          {{ assetDisplayUrl(asset) }}
                        </p>
                        <p class="break-all">
                          <span class="text-[var(--ink)]">{{ t("文件") }}</span>
                          {{ assetFileLabel(asset) }}
                        </p>
                        <p v-if="assetMeta(asset)" class="break-all">{{ assetMeta(asset) }}</p>
                      </div>

                      <p v-if="asset.transferState === 'error'" class="text-xs text-[#c0564f]">{{ asset.transferMessage }}</p>
                      <p v-else-if="asset.warning" class="text-xs text-[#c0564f]">{{ asset.warning }}</p>
                      <p v-else-if="asset.transferMessage && asset.transferState !== 'running'" class="text-xs text-[#27593f]">
                        {{ asset.transferMessage }}
                      </p>
                    </div>
                  </template>
                </div>
              </div>
            </section>

            <section v-if="showCustomFieldsSection && presetFieldEnabled('customFields')" class="flex justify-end pb-2">
              <button
                type="button"
                class="shrink-0 border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
                @click="addCustomField"
              >
                {{ t("添加字段") }}
              </button>
            </section>

            <section
              v-for="field in customFields"
              :key="field.id"
              class="space-y-3 border border-[var(--line)] px-3 py-3"
              :class="detailEditorSectionClass(fieldLayoutItemId(field.id))"
              :data-detail-editor-section-id="fieldLayoutItemId(field.id)"
              :style="detailEditRowOrderStyle('field', field.id)"
            >
                  <input
                    v-model="field.label"
                    class="w-full border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                    :placeholder="t('字段名称')"
                  />
                  <textarea
                    v-if="!(field.children?.length)"
                    v-model="field.value"
                    rows="4"
                    class="w-full resize-y border border-dashed border-[var(--line)] bg-white/70 px-3 py-2 text-sm leading-6 text-[var(--ink)] outline-none"
                    :class="fileDropTargetClass(customFieldDropTargetId(field.id))"
                    :data-project-file-drop-target="customFieldDropTargetId(field.id)"
                    :placeholder="t('字段内容')"
                    @dragover="onFileDropTargetDragOver($event, customFieldDropTargetId(field.id))"
                    @drop.prevent="onCustomFieldFileDrop($event, field.id)"
                    @change="consumeCustomFieldText(field.id)"
                  ></textarea>
                  <div v-if="!(field.children?.length) && field.assets?.length" class="space-y-3">
                    <div
                      v-for="asset in field.assets"
                      :key="asset.id"
                      class="space-y-3 border border-[var(--line)] bg-white/60 px-3 py-3"
                    >
                      <div class="flex items-start justify-between gap-3">
                        <div class="min-w-0">
                          <p class="truncate text-sm font-semibold text-[var(--ink)]">{{ asset.name || asset.originalFileName || t("未命名文件") }}</p>
                          <p class="mt-1 break-all text-xs text-[var(--muted)]">{{ asset.kind.toUpperCase() }}</p>
                        </div>
                        <span class="shrink-0 border px-2 py-1 text-xs font-medium" :class="assetStatusClass(asset)">
                          {{ assetStatusLabel(asset) }}
                        </span>
                      </div>
                      <AssetPreviewSurface
                        :kind="asset.kind"
                        :src="asset.previewUrl"
                        :alt="asset.name || asset.originalFileName || t('文件')"
                      />
                      <div class="space-y-1 text-xs leading-5 text-[var(--muted)]">
                        <p v-if="assetDisplayUrl(asset)" class="break-all">
                          <span class="text-[var(--ink)]">URL</span>
                          {{ assetDisplayUrl(asset) }}
                        </p>
                        <p class="break-all">
                          <span class="text-[var(--ink)]">{{ t("文件") }}</span>
                          {{ assetFileLabel(asset) }}
                        </p>
                        <p v-if="assetMeta(asset)" class="break-all">{{ assetMeta(asset) }}</p>
                      </div>
                      <input
                        v-model="asset.name"
                        class="w-full border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                        :placeholder="t('文件名称')"
                      />
                      <select
                        v-model="asset.kind"
                        class="w-full border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                        @change="refreshWarnings"
                      >
                        <option value="video">{{ t("视频") }}</option>
                        <option value="image">{{ t("图片") }}</option>
                        <option value="json">JSON</option>
                      </select>
                      <input
                        v-model="asset.source"
                        class="w-full border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                        :placeholder="t('本地路径或 URL')"
                        @input="onAssetSourceInput(asset)"
                      />
                      <div class="flex justify-end">
                        <button
                          type="button"
                          class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
                          @click="removeCustomFieldAsset(field.id, asset.id)"
                        >
                          {{ t("删除") }}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div v-if="!(field.children?.length)" class="flex justify-end">
                    <button
                      type="button"
                      class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
                      @click="browseCustomFieldFile(field.id)"
                    >
                      {{ t("浏览") }}
                    </button>
                  </div>
                  <div v-if="field.children?.length" class="space-y-3 border border-[var(--line)] bg-white/40 px-3 py-3">
                    <div v-for="child in field.children" :key="child.id" class="space-y-3 border border-[var(--line)] bg-white/60 px-3 py-3">
                      <input
                        v-model="child.label"
                        class="w-full border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                        :placeholder="t('子条目名称')"
                      />
                      <textarea
                        v-model="child.value"
                        rows="3"
                        class="w-full resize-y border border-dashed border-[var(--line)] bg-white/70 px-3 py-2 text-sm leading-6 text-[var(--ink)] outline-none"
                        :class="fileDropTargetClass(customFieldDropTargetId(field.id, child.id))"
                        :data-project-file-drop-target="customFieldDropTargetId(field.id, child.id)"
                        :placeholder="t('子条目内容')"
                        @dragover="onFileDropTargetDragOver($event, customFieldDropTargetId(field.id, child.id))"
                        @drop.prevent="onCustomFieldFileDrop($event, field.id, child.id)"
                        @change="consumeCustomFieldText(field.id, child.id)"
                      ></textarea>
                      <div v-if="child.assets?.length" class="space-y-3">
                        <div
                          v-for="asset in child.assets"
                          :key="asset.id"
                          class="space-y-3 border border-[var(--line)] bg-white/60 px-3 py-3"
                        >
                          <div class="flex items-start justify-between gap-3">
                            <div class="min-w-0">
                              <p class="truncate text-sm font-semibold text-[var(--ink)]">{{ asset.name || asset.originalFileName || t("未命名文件") }}</p>
                              <p class="mt-1 break-all text-xs text-[var(--muted)]">{{ asset.kind.toUpperCase() }}</p>
                            </div>
                            <span class="shrink-0 border px-2 py-1 text-xs font-medium" :class="assetStatusClass(asset)">
                              {{ assetStatusLabel(asset) }}
                            </span>
                          </div>
                          <AssetPreviewSurface
                            :kind="asset.kind"
                            :src="asset.previewUrl"
                            :alt="asset.name || asset.originalFileName || t('文件')"
                          />
                          <div class="space-y-1 text-xs leading-5 text-[var(--muted)]">
                            <p v-if="assetDisplayUrl(asset)" class="break-all">
                              <span class="text-[var(--ink)]">URL</span>
                              {{ assetDisplayUrl(asset) }}
                            </p>
                            <p class="break-all">
                          <span class="text-[var(--ink)]">{{ t("文件") }}</span>
                              {{ assetFileLabel(asset) }}
                            </p>
                            <p v-if="assetMeta(asset)" class="break-all">{{ assetMeta(asset) }}</p>
                          </div>
                          <input
                            v-model="asset.name"
                            class="w-full border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                        :placeholder="t('文件名称')"
                          />
                          <select
                            v-model="asset.kind"
                            class="w-full border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                            @change="refreshWarnings"
                          >
                        <option value="video">{{ t("视频") }}</option>
                        <option value="image">{{ t("图片") }}</option>
                            <option value="json">JSON</option>
                          </select>
                          <input
                            v-model="asset.source"
                            class="w-full border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] outline-none"
                        :placeholder="t('本地路径或 URL')"
                            @input="onAssetSourceInput(asset)"
                          />
                          <div class="flex justify-end">
                            <button
                              type="button"
                              class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
                              @click="removeCustomFieldAsset(field.id, asset.id, child.id)"
                            >
                              {{ t("删除") }}
                            </button>
                          </div>
                        </div>
                      </div>
                      <div class="flex justify-end">
                        <button
                          type="button"
                          class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
                          @click="browseCustomFieldFile(field.id, child.id)"
                        >
                          {{ t("浏览") }}
                        </button>
                      </div>
                      <div class="flex justify-end">
                        <button
                          type="button"
                          class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
                          @click="removeCustomFieldChild(field.id, child.id)"
                        >
                          {{ t("删除") }}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div class="flex justify-end gap-2">
                    <button
                      type="button"
                      class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
                      @click="addCustomFieldChild(field.id)"
                    >
                      {{ t("添加子条目") }}
                    </button>
                    <button
                      type="button"
                      class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
                      @click="removeCustomField(field.id)"
                    >
                      {{ t("删除") }}
                    </button>
                  </div>
            </section>
          </div>
          </div>
        </div>
      </div>
      </div>
    </div>

    <div
      v-if="open && isTargetBrowserOpen"
      class="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(18,16,13,0.22)] px-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestQuickClose, closeTargetBrowser)"
      @pointercancel="clearBackdropPointerStart"
      @keydown.escape.stop="requestEscapeQuickClose($event, requestQuickClose, closeTargetBrowser)"
    >
      <section class="flex max-h-[78vh] w-full max-w-[860px] flex-col border border-[var(--line)] bg-[var(--surface)] shadow-[0_24px_70px_rgba(31,24,18,0.2)]">
        <header class="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <h3 class="text-base font-semibold text-[var(--ink)]">{{ t("浏览") }}</h3>
          <button
            type="button"
            class="flex h-9 w-9 items-center justify-center text-2xl leading-none text-[var(--muted)] transition hover:bg-white/60 hover:text-[var(--ink)]"
            @click="closeTargetBrowser"
          >
            ×
          </button>
        </header>
        <div class="grid min-h-0 flex-1 grid-cols-[minmax(240px,0.95fr)_minmax(280px,1.05fr)]">
          <div class="panel-scroll min-h-0 overflow-y-auto border-r border-[var(--line)] px-2 py-2">
            <div class="px-2 pb-2 text-sm font-semibold text-[var(--ink)]">{{ t("文件夹") }}</div>
            <button
              v-for="option in props.browserFolderOptions ?? []"
              :key="option.value"
              type="button"
              class="actrl-control-radius flex w-full items-center gap-2 px-2 py-2 text-left text-sm transition"
              :class="[
                browserSelectedFolderId === option.folderId
                  ? 'bg-[rgba(209,138,68,0.12)] text-[var(--ink)]'
                  : 'text-[var(--ink)] hover:bg-white/60',
                option.selectable ? '' : 'cursor-default opacity-45 hover:bg-transparent',
              ]"
              :style="{ paddingLeft: `${8 + (option.depth ?? 0) * 16}px` }"
              @click="selectBrowserFolder(option)"
            >
              <span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
            </button>
          </div>
          <div class="panel-scroll min-h-0 overflow-y-auto px-2 py-2">
            <div class="px-2 pb-2 text-sm font-semibold text-[var(--ink)]">{{ t("位置") }}</div>
            <button
              v-for="option in browserTargetsForSelectedFolder"
              :key="option.value"
              type="button"
              class="actrl-control-radius flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm text-[var(--ink)] transition hover:bg-white/70"
              :class="props.selectedTargetValue === option.value ? 'bg-[rgba(209,138,68,0.12)]' : ''"
              @click="selectProjectTarget(option.value)"
            >
              <span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
              <span class="shrink-0 text-xs text-[var(--muted)]">{{ option.kind === "collection" ? t("集合") : t("路径") }}</span>
            </button>
          </div>
        </div>
      </section>
    </div>

    <div
      v-if="customFieldChildTransferDialog"
      class="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(18,16,13,0.28)] px-4"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestQuickClose, () => resolveCustomFieldChildTransfer('cancel'))"
      @pointercancel="clearBackdropPointerStart"
    >
      <section class="w-full max-w-[420px] border border-[var(--line)] bg-[var(--surface)] shadow-[0_20px_48px_rgba(31,24,18,0.18)]">
        <header class="border-b border-[var(--line)] px-4 py-3">
          <h3 class="text-base font-semibold text-[var(--ink)]">{{ t("添加子条目") }}</h3>
        </header>
        <div class="space-y-3 px-4 py-4">
          <p class="text-sm leading-6 text-[var(--muted)]">{{ t("这个字段已有内容。") }}</p>
          <div class="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
              @click="resolveCustomFieldChildTransfer('cancel')"
            >
              {{ t("取消") }}
            </button>
            <button
              type="button"
              class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)]"
              @click="resolveCustomFieldChildTransfer('clear')"
            >
              {{ t("清空内容") }}
            </button>
            <button
              type="button"
              class="border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-sm text-white"
              @click="resolveCustomFieldChildTransfer('convert')"
            >
              {{ t("转为子条目") }}
            </button>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>
