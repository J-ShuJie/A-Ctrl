<script setup lang="ts">
import { ChevronLeft, ChevronRight, ChevronsLeftRight, PanelRightClose, PanelRightOpen, Star } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useAppI18n } from "../lib/appLanguage";
import AssetInfoSidePanel from "./AssetInfoSidePanel.vue";
import AssetPreviewSurface from "./AssetPreviewSurface.vue";
import EntityIcon from "./EntityIcon.vue";
import { resolveEntityIconColor } from "../lib/entityColors";
import {
  buildEmbeddedAssetPreviewUrl,
  buildLocalAssetPreviewUrl,
  buildRecordAssetPreviewUrl,
  clampImportPercent,
  isRemoteUrl,
} from "../lib/assetImport";
import { elementAssetSlotLabel, groupElementAssets, type GroupedElementAssetItem } from "../lib/assetGrouping";
import {
  assetReuseOccurrenceId,
  type AssetReuseGroup,
  type AssetReuseLocation,
  type AssetReuseOccurrence,
} from "../lib/assetReuse";
import { timingStagesFromJsonPayload, timingStagesFromNodeFields } from "../lib/recordTiming";
import type { AssetImportDisplayState } from "../types/appUi";
import type { AssetAttachment, DetailLayoutItem, GenerationRecord, RecordField } from "../types/library";

const props = defineProps<{
  record: GenerationRecord | null;
  folderPath: string;
  collectionTitle: string;
  canOpenCurrentProjectFolder?: boolean;
  workspaceRootPath?: string;
  formatFullDate: (value: string) => string;
  formatRelativeDate: (value: string) => string;
  detailOutlineDefaultOpen?: boolean;
  assetReuseGroupsByOccurrenceId?: Record<string, AssetReuseGroup>;
  assetImportStates?: Record<string, AssetImportDisplayState>;
}>();

const emit = defineEmits<{
  openCurrentProjectFolder: [];
  openExport: [];
  toggleProjectStar: [];
  focusAssetReuseOccurrence: [occurrence: AssetReuseOccurrence];
}>();

const emptyLabel = "-";
const { t, label: knownLabel } = useAppI18n();
const emptyFileLabel = computed(() => t("无文件"));
const detailViewerRootRef = ref<HTMLElement | null>(null);
const detailViewerScrollRef = ref<HTMLElement | null>(null);
const detailViewerWidth = ref(0);
const isDetailOutlineCollapsed = ref(false);
const activeDetailViewerOutlineSectionId = ref("");
const manualDetailViewerOutlineSectionId = ref("");
const highlightedDetailViewerSectionId = ref("");
const expandedAssetReuseOccurrenceId = ref("");
const expandedAssetInfoKey = ref("");
const expandedHeaderTimingFieldId = ref("");
const detailFieldSearchQuery = ref("");
const headerFormFieldKeys = new Set(["datetime", "model"]);
let detailViewerHighlightTimer: ReturnType<typeof setTimeout> | null = null;
let detailViewerNavigationFrame: number | null = null;
let detailViewerResizeObserver: ResizeObserver | null = null;
const DETAIL_OUTLINE_WIDTH = 188;
const DETAIL_OUTLINE_HANDLE_WIDTH = 24;
const DETAIL_OUTLINE_OVERLAY_BREAKPOINT = 760;
const HEADER_TIMING_SEGMENT_BASE_REM = 6;
const HEADER_TIMING_LONG_SEGMENT_BASE_REM = 26.25;

const isDetailOutlineOverlay = computed(
  () => detailViewerWidth.value > 0 && detailViewerWidth.value < DETAIL_OUTLINE_OVERLAY_BREAKPOINT,
);
const detailOutlinePanelWidth = computed(() => {
  if (!isDetailOutlineOverlay.value) {
    return DETAIL_OUTLINE_WIDTH;
  }

  const minimumVisibleWidth = Math.min(detailViewerWidth.value, DETAIL_OUTLINE_HANDLE_WIDTH);
  return Math.min(
    DETAIL_OUTLINE_WIDTH,
    Math.max(minimumVisibleWidth, detailViewerWidth.value - DETAIL_OUTLINE_HANDLE_WIDTH),
  );
});
const detailOutlineAsideClass = computed(() =>
  isDetailOutlineOverlay.value
    ? "absolute inset-y-0 right-0 z-30 flex min-h-0 shrink-0 flex-col border-l border-[var(--line)] bg-[rgba(246,242,235,0.94)] px-3 py-5 shadow-[-18px_0_34px_rgba(31,24,18,0.12)]"
    : "relative flex min-h-0 shrink-0 flex-col border-l border-[var(--line)] bg-[rgba(246,242,235,0.72)] px-3 py-5",
);
const detailOutlineAsideStyle = computed(() => ({
  width: `${detailOutlinePanelWidth.value}px`,
}));
const detailOutlineExpandButtonClass =
  "group absolute right-0 top-1/2 z-40 flex h-20 w-6 -translate-y-1/2 items-center justify-center";
const detailOutlineCollapseButtonClass = computed(() =>
  isDetailOutlineOverlay.value
    ? "group absolute left-0 top-1/2 z-40 flex h-20 w-6 -translate-y-1/2 items-center justify-center"
    : "group absolute left-0 top-1/2 z-40 flex h-20 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center",
);

function textOrFallback(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : emptyLabel;
}

function fieldRenderKey(field: RecordField) {
  return `field:${field.id ?? field.key ?? field.label}`;
}

function assetHasStoredFile(asset: AssetAttachment) {
  return (
    !!asset.relativePath?.trim() ||
    !!asset.embeddedDataBase64?.trim() ||
    !!asset.embeddedBase64?.trim() ||
    (!!asset.source?.trim() && asset.storage === "internal" && !isRemoteUrl(asset.source))
  );
}

function assetPreviewUrl(asset: AssetAttachment) {
  const embeddedPreview =
    buildEmbeddedAssetPreviewUrl(asset.kind, asset.mimeType, asset.embeddedDataBase64 || asset.embeddedBase64) || "";

  if (embeddedPreview) {
    return embeddedPreview;
  }

  return (
    buildRecordAssetPreviewUrl(props.workspaceRootPath, props.record?.id, asset.relativePath) ||
    buildLocalAssetPreviewUrl(asset.source) ||
    ""
  );
}

function assetDisplayUrl(asset: AssetAttachment) {
  const originalSource = asset.originalSource?.trim();
  if (originalSource) {
    return originalSource;
  }

  return isRemoteUrl(asset.source) ? asset.source.trim() : "";
}

function assetImportState(asset: AssetAttachment) {
  return props.assetImportStates?.[asset.id] ?? null;
}

function assetFileLabel(asset: AssetAttachment) {
  if (asset.relativePath?.trim()) {
    return asset.relativePath.trim();
  }

  if (asset.embeddedDataBase64?.trim() || asset.embeddedBase64?.trim()) {
    return t("尚未保存");
  }

  if (asset.storage === "internal" && asset.source.trim() && !isRemoteUrl(asset.source)) {
    return asset.source.trim();
  }

  return emptyFileLabel.value;
}

function assetStatusLabel(asset: AssetAttachment) {
  const importState = assetImportState(asset);
  if (importState?.state === "running" && !assetHasStoredFile(asset)) {
    return assetImportProgressLabel(asset);
  }

  if (importState?.state === "error" && !assetHasStoredFile(asset)) {
    return t("导入失败");
  }

  return assetHasStoredFile(asset) ? t("导入成功") : emptyFileLabel.value;
}

function assetStatusClass(asset: AssetAttachment) {
  const importState = assetImportState(asset);
  if (importState?.state === "running" && !assetHasStoredFile(asset)) {
    return "border-[rgba(76,108,176,0.24)] bg-[rgba(76,108,176,0.12)] text-[#2f4f8b]";
  }

  return assetHasStoredFile(asset)
    ? "border-[rgba(54,120,84,0.24)] bg-[rgba(54,120,84,0.12)] text-[#27593f]"
    : "border-[rgba(192,86,79,0.2)] bg-[rgba(192,86,79,0.12)] text-[#9d4139]";
}

function assetImportProgressValue(asset: AssetAttachment) {
  return clampImportPercent(assetImportState(asset)?.progress);
}

function assetImportProgressLabel(asset: AssetAttachment) {
  const state = assetImportState(asset);
  if (state?.state !== "running") {
    return "";
  }

  const progress = clampImportPercent(state.progress);
  return progress > 0 ? t("导入中 {progress}%", { progress: Math.round(progress) }) : t("导入中");
}

function assetImportErrorLabel(asset: AssetAttachment) {
  return assetImportState(asset)?.message?.trim() || t("导入失败，未获取到远程文件。");
}

function assetPreviewEmptyLabel(asset: AssetAttachment) {
  const state = assetImportState(asset);
  if (state?.state === "running") {
    return assetImportProgressLabel(asset);
  }

  if (state?.state === "error") {
    return assetImportErrorLabel(asset);
  }

  return emptyFileLabel.value;
}

function attachmentMeta(asset: AssetAttachment) {
  return [asset.size, asset.duration, asset.resolution].filter(Boolean).join(" / ");
}

function assetTextValue(asset: AssetAttachment) {
  return asset.embeddedText?.trim() || "";
}

function fieldValue(field: RecordField) {
  if (field.fieldType === "datetime" || field.key === "datetime") {
    return field.value.trim() ? props.formatFullDate(field.value) : emptyLabel;
  }

  return textOrFallback(field.value);
}

function fieldHasContent(field: RecordField): boolean {
  return !!field.value.trim() || !!field.assets?.length || (field.children ?? []).some((child) => fieldHasContent(child));
}

function assetTitle(sectionLabel: string, value: string) {
  const title = textOrFallback(value);
  return title === emptyLabel ? sectionLabel : t("{label}：{value}", { label: sectionLabel, value: title });
}

function assetReuseFieldId(field?: RecordField) {
  return field?.id?.trim() || field?.key?.trim() || field?.label.trim() || "";
}

function assetReuseKey(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  if (!props.record) {
    return "";
  }

  return assetReuseOccurrenceId(props.record.id, location, asset.id, assetReuseFieldId(field));
}

function assetReuseGroup(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  const key = assetReuseKey(location, asset, field);
  return key ? props.assetReuseGroupsByOccurrenceId?.[key] ?? null : null;
}

function hasAssetReuse(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  return !!assetReuseGroup(location, asset, field);
}

function assetReuseButtonLabel(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  const group = assetReuseGroup(location, asset, field);
  return group ? t("复用 {count}", { count: group.occurrenceCount }) : "";
}

function isAssetReuseExpanded(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  return !!expandedAssetReuseOccurrenceId.value && expandedAssetReuseOccurrenceId.value === assetReuseKey(location, asset, field);
}

function toggleAssetReuse(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  const key = assetReuseKey(location, asset, field);
  if (!key || !assetReuseGroup(location, asset, field)) {
    return;
  }

  expandedAssetReuseOccurrenceId.value = expandedAssetReuseOccurrenceId.value === key ? "" : key;
}

function assetReuseCardClass(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  return isAssetReuseExpanded(location, asset, field)
    ? "border-[rgba(209,138,68,0.58)] bg-[rgba(255,248,239,0.92)] shadow-[0_12px_28px_rgba(31,24,18,0.08)]"
    : "";
}

function assetReuseOccurrences(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  return assetReuseGroup(location, asset, field)?.occurrences ?? [];
}

function assetInfoKey(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  return assetReuseKey(location, asset, field);
}

function isAssetInfoExpanded(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  const key = assetInfoKey(location, asset, field);
  return !!key && expandedAssetInfoKey.value === key;
}

function toggleAssetInfo(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  const key = assetInfoKey(location, asset, field);
  if (!key) {
    return;
  }

  expandedAssetInfoKey.value = expandedAssetInfoKey.value === key ? "" : key;
}

function assetInfoButtonClass(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  return isAssetInfoExpanded(location, asset, field)
    ? "border-[rgba(209,138,68,0.46)] bg-[rgba(209,138,68,0.12)] text-[var(--accent)]"
    : "border-transparent text-[var(--muted)] hover:border-[rgba(209,138,68,0.28)] hover:bg-[rgba(209,138,68,0.08)] hover:text-[var(--accent)]";
}

function assetInfoLayoutClass(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  return isAssetInfoExpanded(location, asset, field)
    ? "md:grid-cols-[minmax(0,1fr)_minmax(15rem,22rem)]"
    : "";
}

function assetInfoPanelProps(location: AssetReuseLocation, asset: AssetAttachment, field?: RecordField) {
  const importState = assetImportState(asset);
  const hasStoredFile = assetHasStoredFile(asset);

  return {
    statusLabel: assetStatusLabel(asset),
    statusClass: assetStatusClass(asset),
    fileLabel: assetFileLabel(asset),
    displayUrl: assetDisplayUrl(asset),
    attachmentMeta: attachmentMeta(asset),
    textValue: assetTextValue(asset),
    isImporting: importState?.state === "running" && !hasStoredFile,
    importProgressValue: assetImportProgressValue(asset),
    importProgressLabel: assetImportProgressLabel(asset),
    importFailed: importState?.state === "error" && !hasStoredFile,
    importErrorLabel: assetImportErrorLabel(asset),
    hasReuse: hasAssetReuse(location, asset, field),
    reuseButtonLabel: assetReuseButtonLabel(location, asset, field),
    reuseExpanded: isAssetReuseExpanded(location, asset, field),
    occurrences: assetReuseOccurrences(location, asset, field),
    formatRelativeDate: props.formatRelativeDate,
  };
}

function focusAssetReuseOccurrence(occurrence: AssetReuseOccurrence) {
  emit("focusAssetReuseOccurrence", occurrence);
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

function headerTimingDurationSeconds(durationLabel: string) {
  const value = Number.parseFloat(durationLabel);
  return Number.isFinite(value) ? Math.max(0, value) : null;
}

function headerTimingSegmentStyle(durationLabel: string) {
  const durationSeconds = headerTimingDurationSeconds(durationLabel);
  const flexGrow = durationSeconds == null ? 0.001 : Math.max(durationSeconds, 0.001);
  const flexBasis =
    durationSeconds != null && durationSeconds >= 60
      ? HEADER_TIMING_LONG_SEGMENT_BASE_REM
      : HEADER_TIMING_SEGMENT_BASE_REM;

  return {
    flex: `${flexGrow} 1 ${flexBasis}rem`,
  };
}

function headerTimingNodeLabelStyle(index: number) {
  return index % 2 === 0 ? { top: "0" } : { bottom: "0" };
}

function headerTimingStemStyle(index: number) {
  return index % 2 === 0 ? { bottom: "calc(50% + 1.5rem)" } : { top: "calc(50% + 1.5rem)" };
}

function headerTimingTimestampRows(timestamp: string) {
  const trimmed = timestamp.trim();
  const separatorIndex = trimmed.indexOf("T");
  if (separatorIndex <= 0) {
    return trimmed ? [trimmed] : [];
  }

  return [trimmed.slice(0, separatorIndex), trimmed.slice(separatorIndex + 1)].filter(Boolean);
}

const projectTitle = computed(() => textOrFallback(props.record?.title));
function fallbackFormFields(record: GenerationRecord): RecordField[] {
  return [
    {
      id: "fallback-datetime",
      key: "datetime",
      fieldType: "datetime",
      order: 10,
      label: t("日期和时间"),
      value: record.createdAt,
    },
    {
      id: "fallback-model",
      key: "model",
      fieldType: "text",
      order: 20,
      label: t("生成模型"),
      value: record.model,
    },
    ...record.extraFields,
  ];
}

function normalizedFieldMatch(value?: string | null) {
  return value?.trim().toLowerCase() ?? "";
}

function matchingExtraField(field: RecordField, candidates: RecordField[]) {
  return candidates.find((candidate) => {
    if (field.id && candidate.id === field.id) {
      return true;
    }

    const fieldKey = normalizedFieldMatch(field.key);
    if (fieldKey && fieldKey === normalizedFieldMatch(candidate.key)) {
      return true;
    }

    return normalizedFieldMatch(field.label) === normalizedFieldMatch(candidate.label);
  });
}

function mergeFormFieldContent(field: RecordField, candidates: RecordField[]): RecordField {
  const matched = matchingExtraField(field, candidates);
  const matchedChildren = matched?.children ?? [];
  const children = field.children?.map((child) => mergeFormFieldContent(child, matchedChildren));

  return {
    ...field,
    assets: field.assets?.length ? field.assets : matched?.assets,
    children,
  };
}

const hasFormFieldSnapshot = computed(() => !!props.record?.formFields?.length);
const recordFormFields = computed(() => {
  if (!props.record) {
    return [];
  }

  return hasFormFieldSnapshot.value
    ? (props.record.formFields ?? []).map((field) => mergeFormFieldContent(field, props.record?.extraFields ?? []))
    : fallbackFormFields(props.record);
});

function isHeaderFormField(field: RecordField) {
  return !!field.key && headerFormFieldKeys.has(field.key);
}

function headerTimingFieldId(field: RecordField) {
  return field.id?.trim() || field.key?.trim() || field.label.trim();
}

function headerFieldTimingStages(field: RecordField) {
  if (field.key !== "datetime" && field.fieldType !== "datetime") {
    return [];
  }

  const nodeStages = timingStagesFromNodeFields(field.children ?? []);
  return nodeStages.length ? nodeStages : timingStagesFromJsonPayload(requestDetailsJson.value);
}

function isHeaderTimingExpanded(field: RecordField) {
  const fieldId = headerTimingFieldId(field);
  return !!fieldId && expandedHeaderTimingFieldId.value === fieldId;
}

function toggleHeaderTiming(field: RecordField) {
  const fieldId = headerTimingFieldId(field);
  if (!fieldId) {
    return;
  }

  expandedHeaderTimingFieldId.value = expandedHeaderTimingFieldId.value === fieldId ? "" : fieldId;
}

const headerMetaRows = computed(() => {
  if (!props.record) {
    return [];
  }

  return recordFormFields.value
    .filter((field) => isHeaderFormField(field))
    .map((field) => {
      const timingStages = headerFieldTimingStages(field);
      return {
        field,
        label: knownLabel(field.label),
        value: fieldValue(field),
        subValue: field.key === "datetime" && field.value.trim() ? props.formatRelativeDate(field.value) : "",
        timingStages,
      };
    });
});

function isHeaderMetaTimingExpanded(item: { field: RecordField; timingStages: readonly unknown[] }) {
  return item.timingStages.length > 0 && isHeaderTimingExpanded(item.field);
}

const requestDetailsJson = computed(() => {
  const requestDetailsField = recordFormFields.value.find(
    (field) => field.label.trim().toLowerCase() === "请求详情 json",
  );

  return requestDetailsField?.value ?? props.record?.jsonPayload ?? "";
});
const visibleExtraFields = computed(() => {
  const fields = recordFormFields.value.filter((field) => {
    if (isHeaderFormField(field)) {
      return false;
    }

    return hasFormFieldSnapshot.value || fieldHasContent(field);
  });

  if (hasFormFieldSnapshot.value) {
    return fields;
  }

  const elementFields = fields.filter((field) => /^element\d+$/i.test(field.label.trim()));
  const elementText = elementFields.map((field) => field.value).join("\n");

  return fields.filter((field) => {
    const label = field.label.trim();
    const value = field.value.trim();

    if (/^elements$/i.test(label) && elementFields.length) {
      return false;
    }

    if (
      elementFields.length &&
      value &&
      elementText.includes(value) &&
      /^(image_urls\[\d+\]|reference_image_urls\[\d+\]|reference_image|input_image|frontal_image_url|参考图\d+)$/i.test(label)
    ) {
      return false;
    }

    return true;
  });
});
const assetSections = computed(() => [
  {
    key: "outputs",
    label: t("结果"),
    items: groupElementAssets(props.record?.outputs ?? []),
  },
]);
function fieldDetailLayoutTargetId(field: RecordField) {
  return field.id || field.key || field.label;
}

function fieldDetailLayoutItemId(field: RecordField) {
  return `field:${fieldDetailLayoutTargetId(field)}`;
}

function detailLayoutKey(item: DetailLayoutItem) {
  if (item.kind === "field") {
    return `field:${item.targetId || item.id.replace(/^field:/, "")}`;
  }

  return item.kind;
}

type DetailMainRow =
  | {
      kind: "asset-section";
      id: string;
      label: string;
      items: GroupedElementAssetItem<AssetAttachment>[];
    }
  | { kind: "field"; id: string; field: RecordField };
type DetailViewerOutlineRow = {
  id: string;
  label: string;
  sectionId: string;
  searchLabels: string[];
};

const detailMainRows = computed(() => {
  if (!props.record) {
    return [];
  }

  const rows: DetailMainRow[] = [];

  if (props.record.inputs.length) {
    rows.push({
      kind: "asset-section",
      id: "inputs",
      label: t("输入素材"),
      items: groupElementAssets(props.record.inputs),
    });
  }

  for (const field of visibleExtraFields.value) {
    rows.push({
      kind: "field",
      id: fieldDetailLayoutItemId(field),
      field,
    });
  }

  const rowsById = new Map(rows.map((row) => [row.id, row]));
  const usedIds = new Set<string>();
  const orderedRows: typeof rows = [];
  const submittedLayout = [...(props.record.detailLayout ?? [])].sort((left, right) => left.order - right.order);

  for (const item of submittedLayout) {
    const row = rowsById.get(detailLayoutKey(item));
    if (!row || usedIds.has(row.id)) {
      continue;
    }

    usedIds.add(row.id);
    orderedRows.push(row);
  }

  if (hasFormFieldSnapshot.value && submittedLayout.length) {
    return orderedRows;
  }

  for (const row of rows) {
    if (!usedIds.has(row.id)) {
      orderedRows.push(row);
    }
  }

  return orderedRows;
});

function detailMainRowLabel(row: DetailMainRow) {
  if (row.kind === "asset-section") {
    return row.label;
  }

  return knownLabel(row.field.label);
}

function normalizeDetailFieldSearchText(value: string) {
  return value.trim().toLocaleLowerCase();
}

function compactDetailFieldSearchText(value: string) {
  return normalizeDetailFieldSearchText(value).replace(/\s+/g, "");
}

function isDetailFieldSearchSubsequence(needle: string, haystack: string) {
  if (!needle) {
    return true;
  }

  let haystackIndex = 0;
  for (const char of needle) {
    haystackIndex = haystack.indexOf(char, haystackIndex);
    if (haystackIndex < 0) {
      return false;
    }

    haystackIndex += char.length;
  }

  return true;
}

const detailFieldSearchTokens = computed(() =>
  detailFieldSearchQuery.value
    .trim()
    .split(/\s+/)
    .map((token) => compactDetailFieldSearchText(token))
    .filter(Boolean),
);
const isDetailFieldSearchActive = computed(() => detailFieldSearchTokens.value.length > 0);

function detailFieldNameMatchesSearch(label: string) {
  const tokens = detailFieldSearchTokens.value;
  if (!tokens.length) {
    return true;
  }

  const haystack = compactDetailFieldSearchText(label);
  if (!haystack) {
    return false;
  }

  return tokens.every((token) => haystack.includes(token) || isDetailFieldSearchSubsequence(token, haystack));
}

const detailViewerOutlineRows = computed<DetailViewerOutlineRow[]>(() => {
  if (!props.record) {
    return [];
  }

  const rows: DetailViewerOutlineRow[] = [
    { id: "summary", label: t("项目"), sectionId: "summary", searchLabels: [t("项目")] },
    ...assetSections.value.map((section) => ({
      id: section.key,
      label: section.label,
      sectionId: section.key,
      searchLabels: [section.label],
    })),
  ];

  detailMainRows.value.forEach((row) => {
    const label = detailMainRowLabel(row);
    rows.push({
      id: row.id,
      label,
      sectionId: row.id,
      searchLabels: row.kind === "field" ? [label, ...(row.field.children ?? []).map((child) => knownLabel(child.label))] : [label],
    });
  });

  return rows;
});

const visibleDetailViewerOutlineRows = computed(() =>
  isDetailFieldSearchActive.value
    ? detailViewerOutlineRows.value.filter((row) =>
        row.searchLabels.some((label) => detailFieldNameMatchesSearch(label)),
      )
    : detailViewerOutlineRows.value,
);

function detailViewerOutlineButtonClass(sectionId: string) {
  return activeDetailViewerOutlineSectionId.value === sectionId
    ? "border-[rgba(209,138,68,0.52)] bg-[rgba(209,138,68,0.14)] text-[var(--ink)]"
    : "border-transparent text-[var(--ink)] hover:border-[var(--line)] hover:bg-white/70";
}

function detailViewerSectionClass(sectionId: string) {
  const highlightFrame =
    "actrl-highlight-frame relative before:pointer-events-none before:absolute before:-inset-2 before:border-2 before:border-[rgba(209,138,68,0.82)] before:bg-[rgba(209,138,68,0.04)] before:content-[''] before:transition-opacity before:duration-150";
  return highlightedDetailViewerSectionId.value === sectionId
    ? `${highlightFrame} before:opacity-100`
    : `${highlightFrame} before:opacity-0`;
}

function detailViewerSections() {
  const root = detailViewerScrollRef.value;
  return root ? Array.from(root.querySelectorAll<HTMLElement>("[data-detail-viewer-section-id]")) : [];
}

function findDetailViewerSection(sectionId: string) {
  return detailViewerSections().find((element) => element.dataset.detailViewerSectionId === sectionId) ?? null;
}

function detailViewerOutlineSectionExists(sectionId: string) {
  return detailViewerOutlineRows.value.some((row) => row.sectionId === sectionId);
}

function releaseDetailViewerManualOutlineSelection() {
  manualDetailViewerOutlineSectionId.value = "";
}

function cancelDetailViewerArrivalWatch() {
  if (detailViewerNavigationFrame !== null) {
    cancelAnimationFrame(detailViewerNavigationFrame);
    detailViewerNavigationFrame = null;
  }
}

function isBetterDetailViewerOutlineCandidate(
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

function updateDetailViewerActiveOutlineSection() {
  if (manualDetailViewerOutlineSectionId.value) {
    if (detailViewerOutlineSectionExists(manualDetailViewerOutlineSectionId.value)) {
      activeDetailViewerOutlineSectionId.value = manualDetailViewerOutlineSectionId.value;
      return;
    }

    manualDetailViewerOutlineSectionId.value = "";
  }

  const root = detailViewerScrollRef.value;
  if (!root) {
    return;
  }

  const rootRect = root.getBoundingClientRect();
  const axisY = rootRect.top + rootRect.height * 0.5;
  let best: { id: string; centerDistance: number; visibleRatio: number; height: number } | null = null;

  for (const section of detailViewerSections()) {
    const rect = section.getBoundingClientRect();
    if (rect.bottom <= rootRect.top || rect.top >= rootRect.bottom) {
      continue;
    }

    const id = section.dataset.detailViewerSectionId ?? "";
    if (!id) {
      continue;
    }

    const visibleHeight = Math.max(0, Math.min(rect.bottom, rootRect.bottom) - Math.max(rect.top, rootRect.top));
    const visibleRatio = visibleHeight / Math.max(1, Math.min(rect.height, rootRect.height));
    const containsAxis = rect.top <= axisY && rect.bottom >= axisY;
    const centerDistance = containsAxis ? 0 : Math.min(Math.abs(rect.top - axisY), Math.abs(rect.bottom - axisY));
    const candidate = { id, centerDistance, visibleRatio, height: rect.height };

    if (isBetterDetailViewerOutlineCandidate(candidate, best)) {
      best = candidate;
    }
  }

  if (best) {
    activeDetailViewerOutlineSectionId.value = best.id;
  }
}

function scrollDetailViewerSectionIntoView(section: HTMLElement) {
  const root = detailViewerScrollRef.value;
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

function detailViewerSectionVisibleRatio(section: HTMLElement) {
  const root = detailViewerScrollRef.value;
  if (!root) {
    return 1;
  }

  const rootRect = root.getBoundingClientRect();
  const rect = section.getBoundingClientRect();
  const visibleHeight = Math.max(0, Math.min(rect.bottom, rootRect.bottom) - Math.max(rect.top, rootRect.top));
  return visibleHeight / Math.max(1, Math.min(rect.height, rootRect.height));
}

function watchDetailViewerArrival(
  sectionId: string,
  section: HTMLElement,
  targetTop: number | null,
  previousScrollTop: number,
  stableFrames: number,
) {
  const root = detailViewerScrollRef.value;
  if (!root || manualDetailViewerOutlineSectionId.value !== sectionId || !detailViewerOutlineSectionExists(sectionId)) {
    detailViewerNavigationFrame = null;
    return;
  }

  const currentScrollTop = root.scrollTop;
  const nextStableFrames = Math.abs(currentScrollTop - previousScrollTop) < 0.5 ? stableFrames + 1 : 0;
  const scrollReached = targetTop === null || Math.abs(currentScrollTop - targetTop) < 1.5;
  const sectionVisible = detailViewerSectionVisibleRatio(section) >= 0.35;

  if ((scrollReached && nextStableFrames >= 1) || (sectionVisible && nextStableFrames >= 3)) {
    flashDetailViewerSection(sectionId);
    detailViewerNavigationFrame = null;
    return;
  }

  detailViewerNavigationFrame = requestAnimationFrame(() => {
    watchDetailViewerArrival(sectionId, section, targetTop, currentScrollTop, nextStableFrames);
  });
}

function clearDetailViewerNavigationTimers() {
  if (detailViewerHighlightTimer) {
    clearTimeout(detailViewerHighlightTimer);
    detailViewerHighlightTimer = null;
  }

  cancelDetailViewerArrivalWatch();
}

function flashDetailViewerSection(sectionId: string) {
  if (detailViewerHighlightTimer) {
    clearTimeout(detailViewerHighlightTimer);
  }

  highlightedDetailViewerSectionId.value = sectionId;
  detailViewerHighlightTimer = setTimeout(() => {
    highlightedDetailViewerSectionId.value = "";
    detailViewerHighlightTimer = null;
  }, 900);
}

function scrollToDetailViewerSection(sectionId: string) {
  const section = findDetailViewerSection(sectionId);
  if (!section) {
    return;
  }

  manualDetailViewerOutlineSectionId.value = sectionId;
  activeDetailViewerOutlineSectionId.value = sectionId;
  cancelDetailViewerArrivalWatch();

  const targetTop = scrollDetailViewerSectionIntoView(section);
  const root = detailViewerScrollRef.value;
  watchDetailViewerArrival(sectionId, section, targetTop, root?.scrollTop ?? 0, 0);
}

function resetDetailViewerNavigationState() {
  clearDetailViewerNavigationTimers();
  activeDetailViewerOutlineSectionId.value = "";
  manualDetailViewerOutlineSectionId.value = "";
  highlightedDetailViewerSectionId.value = "";
}

function updateDetailViewerWidth() {
  const root = detailViewerRootRef.value;
  if (!root) {
    detailViewerWidth.value = 0;
    return;
  }

  detailViewerWidth.value = root.getBoundingClientRect().width;
}

function observeDetailViewerRoot() {
  detailViewerResizeObserver?.disconnect();
  detailViewerResizeObserver = null;
  updateDetailViewerWidth();

  const root = detailViewerRootRef.value;
  if (!root || typeof ResizeObserver === "undefined") {
    return;
  }

  detailViewerResizeObserver = new ResizeObserver(updateDetailViewerWidth);
  detailViewerResizeObserver.observe(root);
}

watch(
  () => props.record?.id ?? "",
  () => {
    detailFieldSearchQuery.value = "";
    isDetailOutlineCollapsed.value = props.detailOutlineDefaultOpen === false;
    expandedAssetReuseOccurrenceId.value = "";
    expandedAssetInfoKey.value = "";
    expandedHeaderTimingFieldId.value = "";
    resetDetailViewerNavigationState();
    void nextTick(() => {
      observeDetailViewerRoot();
      updateDetailViewerActiveOutlineSection();
    });
  },
  { immediate: true },
);

watch(
  () => detailViewerOutlineRows.value.map((row) => row.sectionId).join("|"),
  () => {
    void nextTick(updateDetailViewerActiveOutlineSection);
  },
);

watch(detailFieldSearchQuery, () => {
  manualDetailViewerOutlineSectionId.value = "";
  void nextTick(updateDetailViewerActiveOutlineSection);
});

onMounted(() => {
  observeDetailViewerRoot();
});

onBeforeUnmount(() => {
  clearDetailViewerNavigationTimers();
  detailViewerResizeObserver?.disconnect();
  detailViewerResizeObserver = null;
});
</script>

<template>
  <div
    v-if="record"
    ref="detailViewerRootRef"
    class="relative flex h-full min-h-0 min-w-0 flex-1 overflow-hidden bg-[var(--canvas-bg)]"
  >
    <div
      ref="detailViewerScrollRef"
      class="h-full min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden"
      @pointerdown="releaseDetailViewerManualOutlineSelection"
      @scroll="updateDetailViewerActiveOutlineSection"
      @touchstart.passive="releaseDetailViewerManualOutlineSelection"
      @wheel.passive="releaseDetailViewerManualOutlineSelection"
    >
    <div class="px-6 py-5">
      <header
        class="border-b border-[var(--line)] pb-5"
        :class="detailViewerSectionClass('summary')"
        data-detail-viewer-section-id="summary"
      >
        <div class="min-w-0">
          <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <div class="flex min-w-0 flex-1 items-center gap-3">
              <EntityIcon :name="record.icon" kind="project" class="h-5 w-5 shrink-0" :color="resolveEntityIconColor(record.iconColor, 'project', record.id)" />
              <p class="min-w-0 truncate text-xl font-semibold text-[var(--ink)]">{{ projectTitle }}</p>
              <button
                type="button"
                class="flex h-8 w-8 shrink-0 items-center justify-center border border-transparent text-[var(--muted)] transition hover:border-[rgba(209,138,68,0.28)] hover:bg-[rgba(209,138,68,0.08)] hover:text-[var(--accent)]"
                :aria-label="record.starredAt ? t('取消星标') : t('星标')"
                @click="emit('toggleProjectStar')"
              >
                <Star
                  class="h-4 w-4"
                  :class="record.starredAt ? 'fill-[var(--accent)] text-[var(--accent)]' : ''"
                  aria-hidden="true"
                />
              </button>
            </div>
            <div class="flex shrink-0 flex-wrap items-center gap-2">
              <button
                class="border border-[var(--line)] px-3 py-2 text-sm transition"
                type="button"
                :disabled="!canOpenCurrentProjectFolder"
                :class="
                  canOpenCurrentProjectFolder
                    ? 'bg-white/70 text-[var(--ink)] hover:bg-black/5'
                    : 'cursor-not-allowed bg-white/40 text-[var(--muted)] opacity-60'
                "
                @click="emit('openCurrentProjectFolder')"
              >
                {{ t("打开项目文件夹") }}
              </button>
              <button
                class="border border-[var(--line)] bg-white/70 px-3 py-2 text-sm text-[var(--ink)] transition hover:bg-black/5"
                type="button"
                @click="emit('openExport')"
              >
                {{ t("导出") }}
              </button>
            </div>
          </div>
          <p class="mt-1 break-all text-sm text-[var(--muted)]">{{ textOrFallback(folderPath) }}</p>
          <div class="mt-3 flex flex-wrap items-start gap-x-2 gap-y-2 text-sm">
              <div
                v-for="item in headerMetaRows"
                :key="item.label"
                class="min-w-0 border-l border-[var(--line)] pl-3"
                :class="
                  item.timingStages.length
                    ? isHeaderMetaTimingExpanded(item)
                      ? '!min-w-[min(52rem,100%)] flex-[1_1_52rem] max-w-full transition-[flex-basis,max-width] duration-[360ms] ease-out'
                      : 'flex-[0_0_13rem] max-w-full transition-[flex-basis,max-width] duration-[360ms] ease-out'
                    : expandedHeaderTimingFieldId
                      ? 'min-w-[18rem] flex-[0_0_24rem] self-stretch transition-[flex-basis,max-width] duration-[360ms] ease-out'
                      : 'min-w-[180px] flex-1'
                "
              >
                <template v-if="item.timingStages.length">
                  <div
                    class="relative grid min-w-0 items-stretch overflow-hidden"
                  >
                    <div
                      class="relative z-[3] col-start-1 row-start-1 flex min-w-0 items-center transition-[min-height,padding,gap] duration-300 ease-out"
                      :class="
                        isHeaderMetaTimingExpanded(item)
                          ? 'min-h-0 justify-end gap-0 px-0 py-7 pointer-events-none'
                          : 'min-h-[4.75rem] justify-start gap-[0.75rem] p-0'
                      "
                    >
                      <div
                        class="min-h-0 min-w-0 overflow-hidden transition-[width,height,max-width,max-height,opacity,transform] duration-300 ease-out"
                        :class="isHeaderMetaTimingExpanded(item) ? 'h-0 max-h-0 max-w-0 -translate-x-3 opacity-0 pointer-events-none' : 'h-auto max-h-[5rem] max-w-[20rem] translate-x-0 opacity-100'"
                      >
                        <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">{{ item.label }}</p>
                        <p
                          class="mt-1 break-words leading-5 text-[var(--ink)] transition-[opacity,transform] duration-200 ease-out"
                          :class="isHeaderMetaTimingExpanded(item) ? '-translate-x-2 opacity-0' : 'translate-x-0 opacity-100'"
                        >
                          {{ item.value }}
                        </p>
                        <p
                          v-if="item.subValue"
                          class="mt-0.5 max-h-8 break-words overflow-hidden text-xs leading-5 text-[var(--muted)] transition-[max-height,opacity,margin] duration-200 ease-out"
                          :class="isHeaderMetaTimingExpanded(item) ? 'mt-0 max-h-0 opacity-0' : 'opacity-100'"
                        >
                          {{ item.subValue }}
                        </p>
                      </div>
                      <button
                        type="button"
                        class="relative z-[4] pointer-events-auto grid h-8 w-8 shrink-0 place-items-center border border-[var(--line)] bg-white/70 text-[var(--muted)] transition hover:bg-white hover:text-[var(--accent)]"
                        :class="[
                          isHeaderTimingExpanded(item.field) ? 'border-[rgba(209,138,68,0.46)] bg-[rgba(209,138,68,0.12)] text-[var(--accent)]' : '',
                          isHeaderMetaTimingExpanded(item) ? '-translate-x-10' : 'translate-x-0',
                        ]"
                        :aria-label="t('时间节点')"
                        :aria-expanded="isHeaderTimingExpanded(item.field)"
                        @click="toggleHeaderTiming(item.field)"
                      >
                        <ChevronsLeftRight class="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div
                      class="relative z-[1] col-start-1 row-start-1 flex min-w-0 items-center overflow-hidden pl-0 pr-14 transition-[max-height,padding-top,padding-bottom,opacity,transform] duration-[360ms] ease-out"
                      :class="
                        isHeaderMetaTimingExpanded(item)
                          ? 'max-h-[18rem] translate-y-0 py-3 opacity-100 pointer-events-auto'
                          : 'pointer-events-none max-h-0 translate-y-1 py-0 opacity-0'
                      "
                    >
                      <div class="w-full overflow-x-auto overflow-y-hidden">
                        <div class="relative flex h-[12.5rem] w-full min-w-max items-center gap-0.5 px-[5.75rem]">
                          <div class="absolute left-[7.5rem] right-[7.5rem] top-1/2 z-0 h-1 -translate-y-1/2 rounded-full bg-[rgba(31,24,18,0.12)]" />
                          <template v-for="(stage, index) in item.timingStages" :key="stage.key">
                            <div class="relative flex h-full shrink-0 items-center justify-center">
                              <div
                                class="absolute left-1/2 z-[3] w-40 -translate-x-1/2 border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 text-center shadow-[0_10px_24px_rgba(31,24,18,0.08)]"
                                :style="headerTimingNodeLabelStyle(index)"
                              >
                                <p class="truncate text-xs font-semibold text-[var(--ink)]">{{ stage.label }}</p>
                                <p
                                  v-for="timestampRow in headerTimingTimestampRows(stage.timestamp)"
                                  :key="timestampRow"
                                  class="mt-1 break-words text-[11px] leading-4 text-[var(--muted)] first:mt-1"
                                >
                                  {{ timestampRow }}
                                </p>
                              </div>
                              <div
                                class="absolute left-1/2 z-[1] h-7 w-px -translate-x-1/2 bg-[var(--line)]"
                                :style="headerTimingStemStyle(index)"
                              />
                              <div
                                class="relative z-[2] grid h-12 w-[3.75rem] place-items-center rounded-[10px] border text-sm font-semibold shadow-[0_6px_14px_rgba(31,24,18,0.06)]"
                                :class="timingStageMarkerClass(stage.key)"
                              >
                                {{ index + 1 }}
                              </div>
                            </div>

                            <div
                              v-if="index < item.timingStages.length - 1"
                              class="relative z-[2] grid h-12 min-w-24 shrink place-items-center rounded-[10px] border border-[var(--line)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--muted)]"
                              :style="headerTimingSegmentStyle(stage.durationLabel)"
                            >
                              {{ stage.durationLabel }}
                            </div>
                          </template>
                        </div>
                      </div>
                    </div>
                  </div>
                </template>
                <template v-else>
                  <div class="flex items-center justify-between gap-2">
                    <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">{{ item.label }}</p>
                  </div>
                  <p class="mt-1 break-words leading-5 text-[var(--ink)]">{{ item.value }}</p>
                  <p v-if="item.subValue" class="mt-0.5 break-words text-xs leading-5 text-[var(--muted)]">{{ item.subValue }}</p>
                </template>
              </div>
            </div>
          </div>
      </header>

      <section class="pt-5">
        <div class="space-y-3">
          <div
            v-for="section in assetSections"
            :key="section.key"
            class="space-y-3"
            :class="detailViewerSectionClass(section.key)"
            :data-detail-viewer-section-id="section.key"
          >
            <div v-if="section.items.length" class="space-y-3">
              <div
                v-for="item in section.items"
                :key="item.id"
                class="border border-[var(--line)] bg-white/70 px-4 py-3"
                :class="item.type === 'asset' ? assetReuseCardClass('output', item.asset) : ''"
              >
                <template v-if="item.type === 'asset'">
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <p class="break-words text-sm font-medium leading-6 text-[var(--ink)]">
                        {{ assetTitle(section.label, item.asset.name) }}
                      </p>
                    </div>
                    <button
                      class="flex h-8 w-8 shrink-0 items-center justify-center border transition"
                      :class="assetInfoButtonClass('output', item.asset)"
                      type="button"
                      :aria-label="t('信息')"
                      :aria-pressed="isAssetInfoExpanded('output', item.asset)"
                      @click.stop="toggleAssetInfo('output', item.asset)"
                    >
                      <PanelRightClose v-if="isAssetInfoExpanded('output', item.asset)" class="h-4 w-4" aria-hidden="true" />
                      <PanelRightOpen v-else class="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div class="mt-3 grid gap-3" :class="assetInfoLayoutClass('output', item.asset)">
                    <div class="min-w-0">
                      <AssetPreviewSurface
                        :kind="item.asset.kind"
                        :src="assetPreviewUrl(item.asset)"
                        :alt="item.asset.name"
                        :empty-label="assetPreviewEmptyLabel(item.asset)"
                        :show-zoom-button="false"
                      />
                    </div>
                    <AssetInfoSidePanel
                      v-if="isAssetInfoExpanded('output', item.asset)"
                      v-bind="assetInfoPanelProps('output', item.asset)"
                      @toggle-reuse="toggleAssetReuse('output', item.asset)"
                      @focus-occurrence="focusAssetReuseOccurrence"
                    />
                  </div>
                </template>

                <template v-else>
                  <div class="min-w-0">
                    <p class="break-words text-sm font-medium leading-6 text-[var(--ink)]">
                      {{ assetTitle(section.label, item.groupName) }}
                    </p>
                  </div>

                  <div
                    v-for="asset in item.assets"
                    :key="asset.id"
                    class="mt-3 border-t border-[var(--line)] pt-3 first:border-t-0 first:pt-0"
                    :class="assetReuseCardClass('output', asset)"
                  >
                    <div class="flex items-start justify-between gap-3">
                      <div class="min-w-0">
                        <p class="break-words text-sm font-medium leading-6 text-[var(--ink)]">
                          {{ knownLabel(elementAssetSlotLabel(asset.name)) }}
                        </p>
                      </div>
                      <button
                        class="flex h-8 w-8 shrink-0 items-center justify-center border transition"
                        :class="assetInfoButtonClass('output', asset)"
                        type="button"
                        :aria-label="t('信息')"
                        :aria-pressed="isAssetInfoExpanded('output', asset)"
                        @click.stop="toggleAssetInfo('output', asset)"
                      >
                        <PanelRightClose v-if="isAssetInfoExpanded('output', asset)" class="h-4 w-4" aria-hidden="true" />
                        <PanelRightOpen v-else class="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div class="mt-3 grid gap-3" :class="assetInfoLayoutClass('output', asset)">
                      <div class="min-w-0">
                        <AssetPreviewSurface :kind="asset.kind" :src="assetPreviewUrl(asset)" :alt="asset.name" :empty-label="assetPreviewEmptyLabel(asset)" :show-zoom-button="false" />
                      </div>
                      <AssetInfoSidePanel
                        v-if="isAssetInfoExpanded('output', asset)"
                        v-bind="assetInfoPanelProps('output', asset)"
                        @toggle-reuse="toggleAssetReuse('output', asset)"
                        @focus-occurrence="focusAssetReuseOccurrence"
                      />
                    </div>
                  </div>
                </template>
              </div>
            </div>

            <div v-else class="border border-[var(--line)] bg-white/50 px-4 py-3">
              <p class="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">{{ section.label }}</p>
              <p class="mt-2 text-sm leading-6 text-[var(--muted)]">{{ emptyFileLabel }}</p>
            </div>
          </div>

          <div
            v-for="row in detailMainRows"
            :key="row.id"
            :class="detailViewerSectionClass(row.id)"
            :data-detail-viewer-section-id="row.id"
          >
            <div v-if="row.kind === 'asset-section'" class="space-y-3">
              <div v-if="row.items.length" class="space-y-3">
                <div
                  v-for="item in row.items"
                  :key="item.id"
                  class="border border-[var(--line)] bg-white/70 px-4 py-3"
                  :class="item.type === 'asset' ? assetReuseCardClass('input', item.asset) : ''"
                >
                  <template v-if="item.type === 'asset'">
                    <div class="flex items-start justify-between gap-3">
                      <div class="min-w-0">
                        <p class="break-words text-sm font-medium leading-6 text-[var(--ink)]">
                          {{ assetTitle(row.label, item.asset.name) }}
                        </p>
                      </div>
                      <button
                        class="flex h-8 w-8 shrink-0 items-center justify-center border transition"
                        :class="assetInfoButtonClass('input', item.asset)"
                        type="button"
                        :aria-label="t('信息')"
                        :aria-pressed="isAssetInfoExpanded('input', item.asset)"
                        @click.stop="toggleAssetInfo('input', item.asset)"
                      >
                        <PanelRightClose v-if="isAssetInfoExpanded('input', item.asset)" class="h-4 w-4" aria-hidden="true" />
                        <PanelRightOpen v-else class="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div class="mt-3 grid gap-3" :class="assetInfoLayoutClass('input', item.asset)">
                      <div class="min-w-0">
                        <AssetPreviewSurface
                          :kind="item.asset.kind"
                          :src="assetPreviewUrl(item.asset)"
                          :alt="item.asset.name"
                          :empty-label="assetPreviewEmptyLabel(item.asset)"
                          :show-zoom-button="false"
                        />
                      </div>
                      <AssetInfoSidePanel
                        v-if="isAssetInfoExpanded('input', item.asset)"
                        v-bind="assetInfoPanelProps('input', item.asset)"
                        @toggle-reuse="toggleAssetReuse('input', item.asset)"
                        @focus-occurrence="focusAssetReuseOccurrence"
                      />
                    </div>
                  </template>

                  <template v-else>
                    <div class="min-w-0">
                      <p class="break-words text-sm font-medium leading-6 text-[var(--ink)]">
                        {{ assetTitle(row.label, item.groupName) }}
                      </p>
                    </div>

                    <div
                      v-for="asset in item.assets"
                      :key="asset.id"
                      class="mt-3 border-t border-[var(--line)] pt-3 first:border-t-0 first:pt-0"
                      :class="assetReuseCardClass('input', asset)"
                    >
                      <div class="flex items-start justify-between gap-3">
                        <div class="min-w-0">
                          <p class="break-words text-sm font-medium leading-6 text-[var(--ink)]">
                            {{ knownLabel(elementAssetSlotLabel(asset.name)) }}
                          </p>
                        </div>
                        <button
                          class="flex h-8 w-8 shrink-0 items-center justify-center border transition"
                          :class="assetInfoButtonClass('input', asset)"
                          type="button"
                          :aria-label="t('信息')"
                          :aria-pressed="isAssetInfoExpanded('input', asset)"
                          @click.stop="toggleAssetInfo('input', asset)"
                        >
                          <PanelRightClose v-if="isAssetInfoExpanded('input', asset)" class="h-4 w-4" aria-hidden="true" />
                          <PanelRightOpen v-else class="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div class="mt-3 grid gap-3" :class="assetInfoLayoutClass('input', asset)">
                        <div class="min-w-0">
                          <AssetPreviewSurface :kind="asset.kind" :src="assetPreviewUrl(asset)" :alt="asset.name" :empty-label="assetPreviewEmptyLabel(asset)" :show-zoom-button="false" />
                        </div>
                        <AssetInfoSidePanel
                          v-if="isAssetInfoExpanded('input', asset)"
                          v-bind="assetInfoPanelProps('input', asset)"
                          @toggle-reuse="toggleAssetReuse('input', asset)"
                          @focus-occurrence="focusAssetReuseOccurrence"
                        />
                      </div>
                    </div>
                  </template>
                </div>
              </div>
            </div>

          <div v-else class="border border-[var(--line)] bg-white/70 px-4 py-3">
            <p class="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">{{ knownLabel(row.field.label) }}</p>
            <template v-if="!row.field.children?.length">
            <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--ink)]">
              {{ fieldValue(row.field) }}
            </p>
            <div v-if="row.field.assets?.length" class="mt-3 space-y-3">
              <div
                v-for="asset in row.field.assets"
                :key="asset.id"
                class="border border-[var(--line)] bg-white/50 px-3 py-3"
                :class="assetReuseCardClass('field', asset, row.field)"
              >
                <div class="flex items-start justify-between gap-3">
                  <p class="break-words text-sm font-medium leading-6 text-[var(--ink)]">{{ asset.name }}</p>
                  <button
                    class="flex h-8 w-8 shrink-0 items-center justify-center border transition"
                    :class="assetInfoButtonClass('field', asset, row.field)"
                    type="button"
                    :aria-label="t('信息')"
                    :aria-pressed="isAssetInfoExpanded('field', asset, row.field)"
                    @click.stop="toggleAssetInfo('field', asset, row.field)"
                  >
                    <PanelRightClose v-if="isAssetInfoExpanded('field', asset, row.field)" class="h-4 w-4" aria-hidden="true" />
                    <PanelRightOpen v-else class="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div class="mt-3 grid gap-3" :class="assetInfoLayoutClass('field', asset, row.field)">
                  <div class="min-w-0">
                    <AssetPreviewSurface :kind="asset.kind" :src="assetPreviewUrl(asset)" :alt="asset.name" :empty-label="assetPreviewEmptyLabel(asset)" :show-zoom-button="false" />
                  </div>
                  <AssetInfoSidePanel
                    v-if="isAssetInfoExpanded('field', asset, row.field)"
                    v-bind="assetInfoPanelProps('field', asset, row.field)"
                    @toggle-reuse="toggleAssetReuse('field', asset, row.field)"
                    @focus-occurrence="focusAssetReuseOccurrence"
                  />
                </div>
              </div>
            </div>
            </template>
            <div v-else class="mt-3 divide-y divide-[var(--line)] border border-[var(--line)] bg-white/50">
              <div v-for="child in row.field.children" :key="fieldRenderKey(child)" class="px-3 py-3">
                <p class="break-words text-sm font-medium leading-6 text-[var(--ink)]">{{ knownLabel(child.label) }}</p>
                <p class="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--muted)]">
                  {{ fieldValue(child) }}
                </p>
                <div v-if="child.assets?.length" class="mt-3 space-y-3">
                  <div
                    v-for="asset in child.assets"
                    :key="asset.id"
                    class="border border-[var(--line)] bg-white/50 px-3 py-3"
                    :class="assetReuseCardClass('field', asset, child)"
                  >
                    <div class="flex items-start justify-between gap-3">
                      <p class="break-words text-sm font-medium leading-6 text-[var(--ink)]">{{ asset.name }}</p>
                      <button
                        class="flex h-8 w-8 shrink-0 items-center justify-center border transition"
                        :class="assetInfoButtonClass('field', asset, child)"
                        type="button"
                        :aria-label="t('信息')"
                        :aria-pressed="isAssetInfoExpanded('field', asset, child)"
                        @click.stop="toggleAssetInfo('field', asset, child)"
                      >
                        <PanelRightClose v-if="isAssetInfoExpanded('field', asset, child)" class="h-4 w-4" aria-hidden="true" />
                        <PanelRightOpen v-else class="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <div class="mt-3 grid gap-3" :class="assetInfoLayoutClass('field', asset, child)">
                      <div class="min-w-0">
                        <AssetPreviewSurface :kind="asset.kind" :src="assetPreviewUrl(asset)" :alt="asset.name" :empty-label="assetPreviewEmptyLabel(asset)" :show-zoom-button="false" />
                      </div>
                      <AssetInfoSidePanel
                        v-if="isAssetInfoExpanded('field', asset, child)"
                        v-bind="assetInfoPanelProps('field', asset, child)"
                        @toggle-reuse="toggleAssetReuse('field', asset, child)"
                        @focus-occurrence="focusAssetReuseOccurrence"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        </div>
      </section>
    </div>
    </div>

    <button
      v-if="isDetailOutlineCollapsed"
      :class="detailOutlineExpandButtonClass"
      type="button"
      :aria-label="t('展开大纲')"
      @click="isDetailOutlineCollapsed = false"
    >
      <span class="pointer-events-none flex h-14 w-4 items-center justify-center rounded-full border border-[var(--line)] bg-white/94 text-[var(--muted)] shadow-[0_10px_24px_rgba(31,24,18,0.12)] transition group-hover:text-[var(--ink)]">
        <ChevronLeft class="h-3 w-3" aria-hidden="true" />
      </span>
    </button>

    <aside
      v-else
      :class="detailOutlineAsideClass"
      :style="detailOutlineAsideStyle"
    >
      <button
        :class="detailOutlineCollapseButtonClass"
        type="button"
        :aria-label="t('折叠大纲')"
        @click="isDetailOutlineCollapsed = true"
      >
        <span class="pointer-events-none flex h-14 w-4 items-center justify-center rounded-full border border-[var(--line)] bg-white/94 text-[var(--muted)] shadow-[0_10px_24px_rgba(31,24,18,0.12)] transition group-hover:text-[var(--ink)]">
          <ChevronRight class="h-3 w-3" aria-hidden="true" />
        </span>
      </button>

      <p class="mb-3 text-sm font-semibold text-[var(--ink)]">{{ t("大纲") }}</p>
      <div class="mb-3 space-y-2">
        <input
          v-model="detailFieldSearchQuery"
          class="w-full border border-[var(--line)] bg-white/76 px-2 py-2 text-sm text-[var(--ink)] outline-none transition focus:border-[rgba(28,22,14,0.32)]"
          type="search"
          :aria-label="t('字段名称')"
          :placeholder="t('字段名称')"
          @keydown.esc.stop.prevent="detailFieldSearchQuery = ''"
        />
        <button
          v-if="detailFieldSearchQuery.trim()"
          class="w-full border border-[var(--line)] bg-white/70 px-2 py-1.5 text-sm text-[var(--ink)] transition hover:bg-black/5"
          type="button"
          @click="detailFieldSearchQuery = ''"
        >
          {{ t("清空") }}
        </button>
      </div>
      <div class="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
        <button
          v-for="item in visibleDetailViewerOutlineRows"
          :key="item.id"
          type="button"
          class="block w-full truncate border px-2 py-2 text-left text-sm transition"
          :class="detailViewerOutlineButtonClass(item.sectionId)"
          @click="scrollToDetailViewerSection(item.sectionId)"
        >
          {{ item.label }}
        </button>
        <p v-if="isDetailFieldSearchActive && !visibleDetailViewerOutlineRows.length" class="px-2 py-2 text-sm text-[var(--muted)]">{{ t("无结果") }}</p>
      </div>
    </aside>
  </div>

  <div v-else class="flex h-full min-h-0 min-w-0 items-start justify-center bg-[var(--canvas-bg)] px-6 py-5">
    <div class="w-full border border-[var(--line)] bg-white/40 px-6 py-8 text-sm text-[var(--muted)]">
      {{ emptyLabel }}
    </div>
  </div>
</template>
