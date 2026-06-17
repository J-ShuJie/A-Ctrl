<script setup lang="ts">
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview, type DragDropEvent } from "@tauri-apps/api/webview";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { minimalSetup } from "codemirror";
import { Compartment, EditorState, StateEffect, StateField, type Range } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, type DecorationSet } from "@codemirror/view";
import { Info, Trash2 } from "lucide-vue-next";
import { computed, h, nextTick, onBeforeUnmount, ref, render, watch } from "vue";
import { useAppI18n } from "../lib/appLanguage";
import {
  applyImportedProjectSource,
  importActrlPackageDrafts,
  importJsonFileDrafts,
  isFalShareUrl,
  isXiaoyunqueShareUrl,
  parseImportedProjectSource,
  splitImportedProjectSources,
  sourceTypeLabel,
  SUPPORTED_IMPORT_FORMATS,
  type ImportedAssetDraft,
  type ImportedCustomFieldDraft,
  type ImportedProjectDraft,
  type SplitImportSourceItem,
  type SplitImportSourceKind,
} from "../lib/projectImport";
import {
  clearBackdropPointerStart,
  markBackdropPointerStart,
  requestBackdropQuickClose,
  useDialogQuickCloseRequester,
} from "../lib/dialogQuickClose";
import {
  nearbyImportItemColors,
  nextAvailableImportItemColor,
  sourceTextRangeForImportItem,
  sourceTextWithoutImportItems,
} from "../lib/importQueueHelpers";
const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
  parsed: [drafts: ImportedProjectDraft[], options?: { keepImportDialogOpen?: boolean }];
}>();

const requestQuickClose = useDialogQuickCloseRequester();
const { t, language } = useAppI18n();

const sourceText = ref("");
const errorMessage = ref("");
const isInfoOpen = ref(false);
const isBusy = ref(false);
const isDragActive = ref(false);
const sourceEditorHostRef = ref<HTMLDivElement | null>(null);
type ImportQueueItemStatus = "ready" | "importing" | "success" | "error";
type ImportQueueItem = {
  id: string;
  sourceKind: "file" | SplitImportSourceKind;
  path?: string;
  spanStart?: number;
  spanEnd?: number;
  labelNumber?: number;
  color: string;
  name: string;
  extension: string;
  source: string;
  status: ImportQueueItemStatus;
  progress: number;
  message: string;
};
type NonstandardImportFileItem = {
  id: string;
  sourceItemId: string;
  path: string;
  name: string;
  extension: string;
  formatKey: string;
  kind: "video" | "image" | "json";
  projectNumber: string;
  textContent?: string;
};
type NonstandardImportReview = {
  files: NonstandardImportFileItem[];
  parsedDrafts: ImportedProjectDraft[];
  failedItemIds: string[];
  succeededItemIds: string[];
};
type ImportTextFilePayload = {
  content: string;
};

const importItems = ref<ImportQueueItem[]>([]);
const selectedImportItemId = ref<string | null>(null);
const nonstandardImportReview = ref<NonstandardImportReview | null>(null);
let importItemSequence = 0;
let sourceImportLabelSequence = 0;
const pendingRemovedImportItemIds = new Set<string>();
let isSourceTextSyncPaused = false;
let dragDropUnlisten: (() => void) | null = null;
let dragDropListenerPromise: Promise<void> | null = null;
let dragDropListenerVersion = 0;
let sourceEditorView: EditorView | null = null;
let isApplyingSourceEditorText = false;
const sourceEditorEditable = new Compartment();
const setSourceDecorationsEffect = StateEffect.define<DecorationSet>();
const sourceDecorationsField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, transaction) {
    let nextDecorations = decorations.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (effect.is(setSourceDecorationsEffect)) {
        nextDecorations = effect.value;
      }
    }
    return nextDecorations;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const activeImportItem = computed(() => {
  return importItems.value.find((item) => item.id === selectedImportItemId.value) ?? importItems.value[0] ?? null;
});

class SourceDividerWidget extends WidgetType {
  eq() {
    return true;
  }

  toDOM() {
    const divider = document.createElement("div");
    divider.className = "cm-import-source-divider";
    return divider;
  }

  ignoreEvent() {
    return true;
  }
}

class SourceDotWidget extends WidgetType {
  constructor(private readonly color: string) {
    super();
  }

  eq(widget: SourceDotWidget) {
    return widget.color === this.color;
  }

  toDOM() {
    const dot = document.createElement("span");
    dot.className = "cm-import-source-dot";
    dot.style.backgroundColor = this.color;
    return dot;
  }

  ignoreEvent() {
    return true;
  }
}

class SourceDeleteWidget extends WidgetType {
  constructor(
    private readonly itemId: string,
    private readonly disabled: boolean,
  ) {
    super();
  }

  eq(widget: SourceDeleteWidget) {
    return widget.itemId === this.itemId && widget.disabled === this.disabled;
  }

  toDOM() {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cm-import-source-delete";
    button.disabled = this.disabled;
    button.setAttribute("aria-label", t("删除"));
    const iconHost = document.createElement("span");
    iconHost.dataset.lucideIconHost = "true";
    render(h(Trash2, { "aria-hidden": "true", strokeWidth: 1.8 }), iconHost);
    button.append(iconHost);
    button.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!this.disabled) {
        removeImportItem(this.itemId);
      }
    });
    return button;
  }

  destroy(dom: HTMLElement) {
    const iconHost = dom.querySelector<HTMLElement>("[data-lucide-icon-host='true']");
    if (iconHost) {
      render(null, iconHost);
    }
  }

  ignoreEvent() {
    return false;
  }
}

const sourceEditorTheme = EditorView.theme({
  "&": {
    height: "100%",
    minHeight: "260px",
    border: "1px solid var(--line)",
    background: "rgba(255, 255, 255, 0.7)",
  },
  "&.cm-focused": {
    outline: "none",
  },
  ".cm-scroller": {
    fontFamily: "inherit",
    lineHeight: "1.5rem",
    overflow: "auto",
  },
  ".cm-content": {
    minHeight: "100%",
    padding: "0.75rem 3rem 0.75rem 1rem",
    color: "var(--ink)",
    fontFamily: "inherit",
    fontSize: "0.875rem",
  },
  ".cm-line": {
    padding: "0",
  },
  ".cm-import-source-divider": {
    borderTop: "1px solid rgba(31, 24, 18, 0.14)",
    height: "0",
    margin: "0.35rem 0",
  },
  ".cm-import-source-selected": {
    background: "color-mix(in srgb, var(--import-source-color) 14%, transparent)",
    boxShadow: "0 0 0 1px color-mix(in srgb, var(--import-source-color) 18%, transparent)",
    borderRadius: "0.2rem",
  },
  ".cm-import-source-dot": {
    display: "inline-block",
    width: "0.75rem",
    height: "0.75rem",
    borderRadius: "999px",
    marginRight: "0.75rem",
    verticalAlign: "-0.05rem",
  },
  ".cm-import-source-delete": {
    display: "inline-grid",
    placeItems: "center",
    width: "1.75rem",
    height: "1.75rem",
    marginLeft: "0.75rem",
    border: "1px solid var(--line)",
    background: "rgba(255, 255, 255, 0.9)",
    color: "#b84c3d",
    boxShadow: "0 1px 3px rgba(31, 24, 18, 0.14)",
    verticalAlign: "middle",
  },
  ".cm-import-source-delete:disabled": {
    cursor: "not-allowed",
    opacity: "0.5",
  },
  ".cm-import-source-delete svg": {
    width: "0.875rem",
    height: "0.875rem",
  },
});

watch(
  () => props.open,
  (open) => {
    if (!open) {
      stopDragDropListener();
      destroySourceEditor();
      return;
    }

    sourceText.value = "";
    errorMessage.value = "";
    isInfoOpen.value = false;
    isBusy.value = false;
    isDragActive.value = false;
    nonstandardImportReview.value = null;
    importItems.value = [];
    selectedImportItemId.value = null;
    importItemSequence = 0;
    sourceImportLabelSequence = 0;
    pendingRemovedImportItemIds.clear();
    void ensureDragDropListener();
    void nextTick(() => {
      ensureSourceEditor();
      syncSourceEditorDecorations();
    });
  },
  { immediate: true },
);

watch(
  importItems,
  (items) => {
    if (!items.length) {
      selectedImportItemId.value = null;
      syncSourceEditorDecorations();
      return;
    }

    if (!items.some((item) => item.id === selectedImportItemId.value)) {
      selectedImportItemId.value = items[0].id;
    }
    syncSourceEditorDecorations();
  },
  { deep: true },
);

watch(selectedImportItemId, () => {
  syncSourceEditorDecorations();
});

watch(isBusy, () => {
  syncSourceEditorEditable();
  syncSourceEditorDecorations();
});

onBeforeUnmount(() => {
  stopDragDropListener();
  destroySourceEditor();
});

function close() {
  emit("close");
}

function destroySourceEditor() {
  sourceEditorView?.destroy();
  sourceEditorView = null;
}

function ensureSourceEditor() {
  if (sourceEditorView || !sourceEditorHostRef.value) {
    return;
  }

  sourceEditorView = new EditorView({
    parent: sourceEditorHostRef.value,
    state: EditorState.create({
      doc: sourceText.value,
      extensions: [
        minimalSetup,
        EditorView.lineWrapping,
        sourceEditorTheme,
        sourceDecorationsField,
        sourceEditorEditable.of(EditorView.editable.of(!isBusy.value)),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged || isApplyingSourceEditorText) {
            return;
          }

          const nextSourceText = update.state.doc.toString();
          if (sourceText.value !== nextSourceText) {
            sourceText.value = nextSourceText;
          }
        }),
      ],
    }),
  });
}

function syncSourceEditorText(value: string) {
  const editor = sourceEditorView;
  if (!editor || editor.state.doc.toString() === value) {
    return;
  }

  isApplyingSourceEditorText = true;
  editor.dispatch({
    changes: {
      from: 0,
      to: editor.state.doc.length,
      insert: value,
    },
  });
  isApplyingSourceEditorText = false;
}

function buildSourceEditorDecorations() {
  const editor = sourceEditorView;
  const ranges: Range<Decoration>[] = [];
  if (!editor) {
    return Decoration.none;
  }

  const docLength = editor.state.doc.length;
  const rangedItems = importItems.value
    .filter((item) => item.sourceKind !== "file")
    .map((item) => ({
      item,
      range: sourceTextRangeForItem(item),
    }))
    .filter((entry): entry is { item: ImportQueueItem; range: { start: number; end: number } } => !!entry.range)
    .map((entry) => ({
      item: entry.item,
      from: Math.max(0, Math.min(entry.range.start, docLength)),
      to: Math.max(0, Math.min(entry.range.end, docLength)),
    }))
    .sort((left, right) => left.from - right.from || left.to - right.to);

  rangedItems.forEach((entry, index) => {
    if (entry.item.id === activeImportItem.value?.id && entry.from < entry.to) {
      ranges.push(
        Decoration.mark({
          class: "cm-import-source-selected",
          attributes: {
            style: `--import-source-color: ${entry.item.color};`,
          },
        }).range(entry.from, entry.to),
      );
    }
    if (index > 0) {
      ranges.push(Decoration.widget({ widget: new SourceDividerWidget(), block: true }).range(entry.from));
    }
    ranges.push(Decoration.widget({ widget: new SourceDotWidget(entry.item.color), side: -1 }).range(entry.from));
    ranges.push(Decoration.widget({ widget: new SourceDeleteWidget(entry.item.id, isBusy.value), side: 1 }).range(entry.to));
  });

  return Decoration.set(ranges, true);
}

function syncSourceEditorDecorations() {
  const editor = sourceEditorView;
  if (!editor) {
    return;
  }

  editor.dispatch({
    effects: setSourceDecorationsEffect.of(buildSourceEditorDecorations()),
  });
}

function syncSourceEditorEditable() {
  const editor = sourceEditorView;
  if (!editor) {
    return;
  }

  editor.dispatch({
    effects: sourceEditorEditable.reconfigure(EditorView.editable.of(!isBusy.value)),
  });
}

function errorText(error: unknown, fallback: string) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  return message.trim() ? translateImportError(message) : fallback;
}

function translateImportError(message: string) {
  const trimmed = message.trim();
  const readFailurePrefix = "读取导入文件失败：";

  if (trimmed.startsWith(readFailurePrefix)) {
    return t("读取导入文件失败：{error}", { error: trimmed.slice(readFailurePrefix.length) });
  }

  return t(trimmed);
}

function formatRequiredFields(fields: string[]) {
  return fields.join(language.value === "zh-CN" ? "、" : ", ");
}

function fileNameFromPath(filePath: string) {
  return filePath.trim().split(/[\\/]/).pop() || filePath.trim();
}

function fileExtension(filePath: string) {
  const fileName = fileNameFromPath(filePath);
  const match = /\.([A-Za-z0-9]+)$/.exec(fileName);
  return match?.[1]?.toLowerCase() ?? "";
}

function supportedStructuredImportExtension(extension: string) {
  return extension === "actrl" || extension === "json";
}

function isStructuredImportFilePath(filePath: string) {
  return supportedStructuredImportExtension(fileExtension(filePath));
}

function isNonstandardFileImportItem(item: ImportQueueItem) {
  return item.sourceKind === "file" && !isStructuredImportFilePath(item.path ?? item.source);
}

function isJsonFileImportItem(item: ImportQueueItem) {
  return item.sourceKind === "file" && fileExtension(item.path ?? item.source) === "json";
}

function formatKeyForFilePath(filePath: string) {
  return fileExtension(filePath) || "file";
}

function inferLocalFileAssetKind(filePath: string): "video" | "image" | "json" {
  const extension = fileExtension(filePath);
  if (["mp4", "mov", "webm", "mkv"].includes(extension)) {
    return "video";
  }
  if (["png", "jpg", "jpeg", "webp"].includes(extension)) {
    return "image";
  }
  return "json";
}

function isReadableTextImportFilePath(filePath: string) {
  return [
    "txt",
    "md",
    "markdown",
    "csv",
    "tsv",
    "json",
    "jsonl",
    "log",
    "srt",
    "vtt",
    "xml",
    "html",
    "htm",
    "css",
    "js",
    "ts",
    "py",
    "yaml",
    "yml",
    "toml",
    "docx",
  ].includes(fileExtension(filePath));
}

function defaultNonstandardProjectNumbers(files: Array<{ formatKey: string }>) {
  if (files.length <= 1) {
    return [1];
  }

  const allFormatsAreDifferent = new Set(files.map((file) => file.formatKey)).size === files.length;
  return files.map((_, index) => (allFormatsAreDifferent ? 1 : index + 1));
}

function makeNonstandardFileItem(item: ImportQueueItem, projectNumber: number): NonstandardImportFileItem {
  const path = item.path ?? item.source;
  return {
    id: `local-file-${item.id}`,
    sourceItemId: item.id,
    path,
    name: fileNameFromPath(path),
    extension: fileExtension(path).toUpperCase() || t("文件"),
    formatKey: formatKeyForFilePath(path),
    kind: inferLocalFileAssetKind(path),
    projectNumber: String(projectNumber),
  };
}

async function readImportTextFile(filePath: string) {
  const payload = await invoke<ImportTextFilePayload>("read_import_text_file", {
    path: filePath,
  });
  return payload.content.trim();
}

async function makeNonstandardFileItems(items: ImportQueueItem[]) {
  const fileSeeds = items.map((item) => {
    const path = item.path ?? item.source;
    return {
      item,
      formatKey: formatKeyForFilePath(path),
    };
  });
  const projectNumbers = defaultNonstandardProjectNumbers(fileSeeds);
  const files = fileSeeds.map(({ item }, index) => makeNonstandardFileItem(item, projectNumbers[index] ?? index + 1));
  return Promise.all(
    files.map(async (file) => {
      if (!isReadableTextImportFilePath(file.path)) {
        return file;
      }

      try {
        const textContent = await readImportTextFile(file.path);
        return textContent ? { ...file, textContent } : file;
      } catch {
        return file;
      }
    }),
  );
}

function nonstandardProjectNumberValue(value: string) {
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function maxNonstandardProjectNumber(files: NonstandardImportFileItem[], excludedId?: string) {
  return files.reduce((max, file) => {
    if (file.id === excludedId) {
      return max;
    }

    return Math.max(max, nonstandardProjectNumberValue(file.projectNumber) ?? 0);
  }, 0);
}

function updateNonstandardProjectNumber(fileId: string, value: string) {
  const review = nonstandardImportReview.value;
  if (!review) {
    return;
  }

  nonstandardImportReview.value = {
    ...review,
    files: review.files.map((file) => (file.id === fileId ? { ...file, projectNumber: value } : file)),
  };
}

function updateNonstandardProjectNumberFromEvent(fileId: string, event: Event) {
  updateNonstandardProjectNumber(fileId, (event.target as HTMLInputElement).value);
}

function assignAllNonstandardFilesToProjectOne() {
  const review = nonstandardImportReview.value;
  if (!review) {
    return;
  }

  nonstandardImportReview.value = {
    ...review,
    files: review.files.map((file) => ({ ...file, projectNumber: "1" })),
  };
}

function normalizeNonstandardProjectNumber(fileId: string) {
  const review = nonstandardImportReview.value;
  if (!review) {
    return;
  }

  const target = review.files.find((file) => file.id === fileId);
  if (!target) {
    return;
  }

  const currentValue = nonstandardProjectNumberValue(target.projectNumber);
  const nextValue = currentValue ?? maxNonstandardProjectNumber(review.files, fileId) + 1;
  updateNonstandardProjectNumber(fileId, String(nextValue));
}

function normalizedNonstandardFiles(files: NonstandardImportFileItem[]) {
  let nextFallback = maxNonstandardProjectNumber(files);
  return files.map((file) => {
    const currentValue = nonstandardProjectNumberValue(file.projectNumber);
    if (currentValue) {
      return {
        ...file,
        projectNumber: String(currentValue),
      };
    }

    nextFallback += 1;
    return {
      ...file,
      projectNumber: String(nextFallback),
    };
  });
}

function nonstandardAssetDraft(file: NonstandardImportFileItem): ImportedAssetDraft {
  return {
    id: `asset-${file.id}`,
    name: file.name,
    kind: file.kind,
    source: file.path,
    sourceType: "file",
    originalFileName: file.name,
    warning: "",
  };
}

function nonstandardFileRole(file: NonstandardImportFileItem, groupFiles: NonstandardImportFileItem[]) {
  if (file.kind === "video") {
    return "result";
  }

  if (file.kind === "image") {
    return groupFiles.some((candidate) => candidate.kind === "video") ? "input" : "result";
  }

  return "field";
}

function nonstandardFieldDraft(file: NonstandardImportFileItem): ImportedCustomFieldDraft {
  if (file.textContent?.trim()) {
    return {
      id: `field-${file.id}`,
      label: "",
      value: file.textContent.trim(),
    };
  }

  return {
    id: `field-${file.id}`,
    label: "",
    value: "",
    assets: [nonstandardAssetDraft(file)],
  };
}

function emptyImportedProjectDraft(): ImportedProjectDraft {
  return {
    title: "",
    icon: "",
    createdAt: "",
    requestId: "",
    prompt: "",
    duration: "",
    model: "",
    platform: "",
    generationElapsed: "",
    sourceAccount: "",
    jsonPayload: "",
    resultAssets: [],
    promptAssets: [],
    customFields: [],
    fieldLabels: {},
    costUsd: undefined,
    costLabel: "",
    endpoint: undefined,
    statusCode: undefined,
    runnerId: undefined,
    authMethod: undefined,
  };
}

function nonstandardFilesToDraft(files: NonstandardImportFileItem[]): ImportedProjectDraft {
  const draft = emptyImportedProjectDraft();
  draft.importSource = files.map((file) => file.path.trim()).filter(Boolean).join("\n") || undefined;

  for (const file of files) {
    const role = nonstandardFileRole(file, files);
    if (role === "result") {
      draft.resultAssets.push(nonstandardAssetDraft(file));
    } else if (role === "input") {
      draft.promptAssets.push(nonstandardAssetDraft(file));
    } else {
      draft.customFields.push(nonstandardFieldDraft(file));
    }
  }

  return draft;
}

function nonstandardFilesToDrafts(files: NonstandardImportFileItem[]) {
  const groups = new Map<number, NonstandardImportFileItem[]>();
  for (const file of normalizedNonstandardFiles(files)) {
    const projectNumber = nonstandardProjectNumberValue(file.projectNumber) ?? maxNonstandardProjectNumber(files) + 1;
    groups.set(projectNumber, [...(groups.get(projectNumber) ?? []), file]);
  }

  return [...groups.entries()]
    .sort(([left], [right]) => left - right)
    .map(([, groupFiles]) => nonstandardFilesToDraft(groupFiles));
}

function nextImportItemId() {
  importItemSequence += 1;
  return `import-item-${Date.now()}-${importItemSequence}`;
}

function nextSourceImportLabelNumber() {
  sourceImportLabelSequence += 1;
  return sourceImportLabelSequence;
}

function sourceKindName(kind: "file" | SplitImportSourceKind) {
  if (kind === "file") {
    return t("文件");
  }
  if (kind === "url" || kind === "unsupported-url") {
    return t("链接");
  }
  if (kind === "json") {
    return "JSON";
  }
  return t("文本");
}

function sourceKindDetail(kind: "file" | SplitImportSourceKind, fallback = "", source = "") {
  if (kind === "url") {
    if (isXiaoyunqueShareUrl(source)) {
      return t("小云雀分享链接");
    }
    if (isFalShareUrl(source)) {
      return t("Fal 分享链接");
    }
    return t("Fal 分享链接");
  }
  if (kind === "unsupported-url") {
    return t("不支持的链接");
  }
  return fallback || sourceKindName(kind);
}

function makeSourceImportItem(
  sourceItem: SplitImportSourceItem,
  usedColors: Set<string>,
  colorContextItems: ImportQueueItem[],
  previousItem?: ImportQueueItem,
): ImportQueueItem {
  const kind = sourceItem.kind;
  const label = sourceKindName(kind);
  const isUnsupportedUrl = kind === "unsupported-url";
  const labelNumber = previousItem?.labelNumber ?? nextSourceImportLabelNumber();
  const color = previousItem?.color ?? nextAvailableImportItemColor(usedColors, nearbyImportItemColors(labelNumber, colorContextItems));
  usedColors.add(color);
  return {
    id: previousItem?.id ?? nextImportItemId(),
    sourceKind: kind,
    spanStart: sourceItem.start,
    spanEnd: sourceItem.end,
    labelNumber,
    color,
    name: `${label} ${labelNumber}`,
    extension: sourceKindDetail(kind, label.toUpperCase(), sourceItem.source),
    source: sourceItem.source,
    status: isUnsupportedUrl ? "error" : "ready",
    progress: 0,
    message: isUnsupportedUrl ? t("不支持的链接") : t("等待解析"),
  };
}

function reusableSourceImportItem(
  sourceItem: SplitImportSourceItem,
  index: number,
  previousItems: ImportQueueItem[],
  usedItemIds: Set<string>,
  allowIndexFallback: boolean,
) {
  const canReuseItem = (item: ImportQueueItem | undefined): item is ImportQueueItem =>
    !!item && !usedItemIds.has(item.id) && !pendingRemovedImportItemIds.has(item.id);
  const fallbackItem = allowIndexFallback
    ? previousItems.slice(index).find((item) => canReuseItem(item))
    : undefined;
  if (fallbackItem) {
    usedItemIds.add(fallbackItem.id);
    return fallbackItem;
  }

  const matchedItem = previousItems.find(
    (item) => canReuseItem(item) && item.sourceKind === sourceItem.kind && item.source === sourceItem.source,
  );
  if (matchedItem) {
    usedItemIds.add(matchedItem.id);
  }

  return matchedItem;
}

function makeFileImportItem(filePath: string): ImportQueueItem {
  const extension = fileExtension(filePath).toUpperCase() || "FILE";
  const usedColors = new Set(importItems.value.map((item) => item.color));
  return {
    id: nextImportItemId(),
    sourceKind: "file",
    path: filePath,
    color: nextAvailableImportItemColor(usedColors),
    name: fileNameFromPath(filePath),
    extension,
    source: filePath,
    status: "ready",
    progress: 0,
    message: t("等待解析"),
  };
}

function syncTextImportItems() {
  const fileItems = importItems.value.filter((item) => item.sourceKind === "file");
  const previousSourceItems = importItems.value.filter((item) => item.sourceKind !== "file");
  const usedItemIds = new Set<string>();
  const splitSourceItems = splitImportedProjectSources(sourceText.value);
  if (!splitSourceItems.length) {
    sourceImportLabelSequence = 0;
  }
  const allowIndexFallback =
    pendingRemovedImportItemIds.size > 0 || splitSourceItems.length <= previousSourceItems.length;
  const usedColors = new Set(
    [...fileItems, ...previousSourceItems.filter((item) => !pendingRemovedImportItemIds.has(item.id))].map(
      (item) => item.color,
    ),
  );
  const colorContextItems = [
    ...fileItems,
    ...previousSourceItems.filter((item) => !pendingRemovedImportItemIds.has(item.id)),
  ];
  const sourceItems: ImportQueueItem[] = [];
  splitSourceItems.forEach((item, index) => {
    const sourceItem = makeSourceImportItem(
      item,
      usedColors,
      [...colorContextItems, ...sourceItems],
      reusableSourceImportItem(item, index, previousSourceItems, usedItemIds, allowIndexFallback),
    );
    sourceItems.push(sourceItem);
  });
  importItems.value = [...fileItems, ...sourceItems];
  pendingRemovedImportItemIds.clear();
}

watch(sourceText, () => {
  syncSourceEditorText(sourceText.value);
  if (isSourceTextSyncPaused) {
    isSourceTextSyncPaused = false;
    return;
  }

  syncTextImportItems();
});

function setSourceTextSilently(value: string) {
  if (sourceText.value === value) {
    return;
  }

  isSourceTextSyncPaused = true;
  sourceText.value = value;
}

function sourceTextRangeForItem(item: ImportQueueItem) {
  return sourceTextRangeForImportItem(sourceText.value, item);
}

function sourceTextWithoutItems(items: ImportQueueItem[]) {
  return sourceTextWithoutImportItems(sourceText.value, items);
}

function removeSourceImportItemFromText(item: ImportQueueItem) {
  const range = sourceTextRangeForItem(item);
  if (!range) {
    importItems.value = importItems.value.filter((candidate) => candidate.id !== item.id);
    return;
  }

  pendingRemovedImportItemIds.add(item.id);
  sourceText.value = `${sourceText.value.slice(0, range.start)}${sourceText.value.slice(range.end)}`;
}

function removeImportItem(itemId: string) {
  const item = importItems.value.find((candidate) => candidate.id === itemId);
  if (!item) {
    return;
  }

  errorMessage.value = "";
  if (item.sourceKind === "file") {
    importItems.value = importItems.value.filter((candidate) => candidate.id !== itemId);
    return;
  }

  removeSourceImportItemFromText(item);
}

function selectImportItem(itemId: string) {
  selectedImportItemId.value = itemId;
  syncSourceEditorDecorations();
}

function clearImportItems() {
  importItems.value = [];
  selectedImportItemId.value = null;
  sourceImportLabelSequence = 0;
  pendingRemovedImportItemIds.clear();
  sourceText.value = "";
  errorMessage.value = "";
  isDragActive.value = false;
}

function updateImportItem(
  itemId: string,
  status: ImportQueueItemStatus,
  progress: number,
  message: string,
) {
  importItems.value = importItems.value.map((item) =>
    item.id === itemId
      ? {
          ...item,
          status,
          progress,
          message,
        }
      : item,
  );
}

function progressBarClass(item: ImportQueueItem) {
  if (item.status === "error") {
    return "bg-[#c0564f]";
  }
  if (item.status === "success") {
    return "bg-[#3f7d55]";
  }
  return "bg-[var(--accent)]";
}

function retainImportItems(itemIds: Set<string>) {
  const removedSourceItems = importItems.value.filter((item) => !itemIds.has(item.id) && item.sourceKind !== "file");
  const retainedItems = importItems.value.filter((item) => itemIds.has(item.id));
  importItems.value = retainedItems;
  setSourceTextSilently(sourceTextWithoutItems(removedSourceItems));
}

function firstImportErrorMessage(itemIds: Set<string>) {
  return importItems.value.find((item) => itemIds.has(item.id) && item.message.trim())?.message ?? t("无法解析内容。");
}

function hasImportItems() {
  return importItems.value.length > 0;
}

function finishImportItemsAfterParsed(completedItemIds: Set<string>, failedItemIds: Set<string>) {
  if (failedItemIds.size) {
    retainImportItems(failedItemIds);
    return;
  }

  retainImportItems(
    new Set(importItems.value.filter((item) => !completedItemIds.has(item.id)).map((item) => item.id)),
  );
}

function openNonstandardImportReview(
  files: NonstandardImportFileItem[],
  parsedDrafts: ImportedProjectDraft[],
  failedItemIds: Set<string>,
  succeededItemIds: Set<string>,
) {
  destroySourceEditor();
  nonstandardImportReview.value = {
    files,
    parsedDrafts,
    failedItemIds: [...failedItemIds],
    succeededItemIds: [...succeededItemIds],
  };
}

function cancelNonstandardImportReview() {
  const review = nonstandardImportReview.value;
  if (review) {
    const fileItemIds = new Set(review.files.map((file) => file.sourceItemId));
    for (const itemId of fileItemIds) {
      updateImportItem(itemId, "ready", 0, t("可新建项目"));
    }
  }
  nonstandardImportReview.value = null;
  void nextTick(() => {
    ensureSourceEditor();
    syncSourceEditorText(sourceText.value);
    syncSourceEditorDecorations();
  });
}

function confirmNonstandardImportReview() {
  const review = nonstandardImportReview.value;
  if (!review) {
    return;
  }

  const files = normalizedNonstandardFiles(review.files);
  nonstandardImportReview.value = {
    ...review,
    files,
  };
  const nonstandardDrafts = nonstandardFilesToDrafts(files);
  const drafts = [...review.parsedDrafts, ...nonstandardDrafts];
  const completedItemIds = new Set([...review.succeededItemIds, ...files.map((file) => file.sourceItemId)]);
  const failedItemIds = new Set(review.failedItemIds);
  finishImportItemsAfterParsed(completedItemIds, failedItemIds);
  nonstandardImportReview.value = null;
  emit("parsed", drafts, { keepImportDialogOpen: failedItemIds.size > 0 });
}

async function draftsFromFilePath(filePath: string) {
  const extension = fileExtension(filePath);
  if (extension === "actrl") {
    return applyImportedProjectSource(await importActrlPackageDrafts(filePath), filePath);
  }
  if (extension === "json") {
    return applyImportedProjectSource(await importJsonFileDrafts(filePath), filePath);
  }

  throw new Error(t("仅支持 .actrl 和 .json 文件。"));
}

async function draftsFromImportItem(item: ImportQueueItem) {
  if (item.sourceKind === "file") {
    return draftsFromFilePath(item.path ?? item.source);
  }
  if (item.sourceKind === "unsupported-url") {
    throw new Error(t("不支持的链接"));
  }

  return applyImportedProjectSource([await parseImportedProjectSource(item.source)], item.source);
}

function loadFilePath(filePath: string) {
  const trimmedPath = filePath.trim();
  if (!trimmedPath || importItems.value.some((item) => item.sourceKind === "file" && item.path === trimmedPath)) {
    return;
  }

  errorMessage.value = "";
  const item = makeFileImportItem(trimmedPath);
  if (!isStructuredImportFilePath(trimmedPath)) {
    item.message = t("可新建项目");
  }
  importItems.value = [...importItems.value, item];
}

function importDroppedPaths(paths: string[]) {
  const selectedPaths = paths.filter((path) => path.trim());
  if (!selectedPaths.length) {
    errorMessage.value = t("文件识别失败。");
    return;
  }

  selectedPaths.forEach(loadFilePath);
}

function handleDragDropPayload(payload: DragDropEvent) {
  if (!props.open) {
    return;
  }

  if (payload.type === "enter" || payload.type === "over") {
    isDragActive.value = true;
    return;
  }

  isDragActive.value = false;
  if (payload.type === "drop") {
    importDroppedPaths(payload.paths);
  }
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

async function submitParse() {
  if (isBusy.value) {
    return;
  }

  try {
    isBusy.value = true;
    errorMessage.value = "";
    syncTextImportItems();

    if (!importItems.value.length) {
      throw new Error(t("请输入内容。"));
    }

    const drafts: ImportedProjectDraft[] = [];
    const failedItemIds = new Set<string>();
    const succeededItemIds = new Set<string>();
    const nonstandardFileItems: ImportQueueItem[] = [];
    const pendingItems = [...importItems.value];

    for (const item of pendingItems) {
      if (isNonstandardFileImportItem(item)) {
        nonstandardFileItems.push(item);
        succeededItemIds.add(item.id);
        updateImportItem(item.id, "success", 100, t("等待确认"));
        continue;
      }

      updateImportItem(item.id, "importing", 12, t("正在解析"));
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      updateImportItem(item.id, "importing", 52, t("正在解析"));
      try {
        const itemDrafts = await draftsFromImportItem(item);
        drafts.push(...itemDrafts);
        succeededItemIds.add(item.id);
        updateImportItem(item.id, "success", 100, t("解析完成"));
      } catch (error) {
        if (isJsonFileImportItem(item)) {
          nonstandardFileItems.push(item);
          succeededItemIds.add(item.id);
          updateImportItem(item.id, "success", 100, t("等待确认"));
          continue;
        }

        const message = errorText(error, t("文件识别失败。"));
        updateImportItem(item.id, "error", 100, message);
        failedItemIds.add(item.id);
      }
    }

    if (nonstandardFileItems.length) {
      openNonstandardImportReview(
        await makeNonstandardFileItems(nonstandardFileItems),
        drafts,
        failedItemIds,
        succeededItemIds,
      );
      return;
    }

    finishImportItemsAfterParsed(succeededItemIds, failedItemIds);

    if (!drafts.length) {
      errorMessage.value = firstImportErrorMessage(failedItemIds);
      return;
    }

    emit("parsed", drafts, { keepImportDialogOpen: failedItemIds.size > 0 });
  } catch (error) {
    const message = errorText(error, hasImportItems() ? t("文件识别失败。") : t("无法解析内容。"));
    errorMessage.value = message;
  } finally {
    isBusy.value = false;
  }
}

function toggleInfo() {
  isInfoOpen.value = !isInfoOpen.value;
}

async function browseImportFile() {
  if (isBusy.value) {
    return;
  }

  try {
    isBusy.value = true;
    errorMessage.value = "";
    const selectedPath = await openDialog({
      title: t("导入文件"),
      multiple: true,
      directory: false,
    });
    const filePaths = Array.isArray(selectedPath) ? selectedPath : selectedPath ? [selectedPath] : [];
    if (!filePaths.length) {
      return;
    }

    filePaths.forEach(loadFilePath);
  } catch (error) {
    const message = errorText(error, t("文件识别失败。"));
    errorMessage.value = message;
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="actrl-import-backdrop fixed inset-0 z-[90] bg-[rgba(18,16,13,0.26)] px-3 py-3 backdrop-blur-[2px] sm:py-6"
      @pointerdown="markBackdropPointerStart"
      @pointerup="requestBackdropQuickClose($event, requestQuickClose, close)"
      @pointercancel="clearBackdropPointerStart"
      @dragover.prevent
      @drop.prevent
    >
      <div
        class="actrl-import-dialog mx-auto flex h-full max-h-full w-full max-w-[820px] min-h-0 flex-col overflow-hidden border border-[var(--line)] bg-[var(--surface)]"
        :class="[
          isDragActive ? 'ring-2 ring-[rgba(209,138,68,0.55)]' : '',
          importItems.length || nonstandardImportReview ? 'actrl-import-dialog--wide' : 'actrl-import-dialog--compact',
        ]"
      >
        <header class="actrl-import-header relative flex items-center justify-between gap-4 border-b border-[var(--line)] px-5 py-4">
          <p class="actrl-import-title text-xl font-semibold text-[var(--ink)]">{{ t("导入") }}</p>
          <button
            type="button"
            class="actrl-import-icon-button grid h-7 w-7 place-items-center rounded-full border border-[var(--line)] bg-white/70 text-sm font-semibold text-[var(--ink)]"
            @click="toggleInfo"
          >
            <span class="actrl-import-info-letter">i</span>
            <Info class="actrl-import-info-icon hidden h-4 w-4" :stroke-width="2" aria-hidden="true" />
          </button>

          <div
            v-if="isInfoOpen"
            class="actrl-import-info-panel absolute right-5 top-[calc(100%+8px)] z-10 max-h-[min(520px,calc(100vh-140px))] w-[min(720px,calc(100vw-40px))] overflow-auto border border-[var(--line)] bg-[var(--surface)] p-4 shadow-[0_16px_42px_rgba(31,24,18,0.18)]"
          >
            <div class="mb-3 flex items-center justify-between gap-3">
              <p class="text-sm font-semibold text-[var(--ink)]">{{ t("目前支持的格式") }}</p>
              <button type="button" class="text-sm text-[var(--muted)]" @click="isInfoOpen = false">{{ t("关闭") }}</button>
            </div>
            <div class="space-y-3">
              <div
                v-for="format in SUPPORTED_IMPORT_FORMATS"
                :key="`${format.sourceType}:${format.endpoint}`"
                class="actrl-import-info-card border border-[var(--line)] bg-white/70 px-3 py-3"
              >
                <p class="text-sm font-semibold text-[var(--ink)]">{{ sourceTypeLabel(format.sourceType) }}</p>
                <p class="mt-1 break-all text-xs leading-5 text-[var(--ink)]">{{ format.endpoint }}</p>
                <p class="mt-2 break-all text-xs leading-5 text-[var(--muted)]">
                  {{ t("必要字段：{fields}", { fields: formatRequiredFields(format.requiredFields) }) }}
                </p>
              </div>
              <div class="actrl-import-info-card border border-[var(--line)] bg-white/70 px-3 py-3">
                <p class="text-sm font-semibold text-[var(--ink)]">{{ t("其他 Fal SDK 代码片段") }}</p>
                <p class="mt-2 text-xs leading-5 text-[var(--muted)]">
                  {{ t("会尝试读取常见字段，未对应内容保存到自定义字段，原文保存为“导入代码”。") }}
                </p>
              </div>
            </div>
          </div>
        </header>

        <div class="actrl-import-body min-h-0 flex-1 overflow-hidden px-5 py-5">
          <div v-if="nonstandardImportReview" class="flex h-full min-h-0 flex-col gap-4">
            <div class="actrl-import-review-banner shrink-0 border border-[rgba(209,138,68,0.30)] bg-[rgba(209,138,68,0.10)] px-4 py-3">
              <p class="text-sm font-semibold text-[var(--ink)]">{{ t("用这些文件新建项目") }}</p>
              <p class="mt-2 text-sm leading-6 text-[var(--ink)]">
                {{
                  nonstandardImportReview.files.length > 1
                    ? t("同一项目编号的文件会放入同一个新建项目；不同编号会进入批量新建。")
                    : t("这个文件不是可直接解析的导入文件。确认后会先进入新建项目，由你检查字段和素材。")
                }}
              </p>
            </div>

            <div class="actrl-import-review-list min-h-0 flex-1 overflow-y-auto border border-[var(--line)] bg-white/50">
              <div
                v-for="file in nonstandardImportReview.files"
                :key="file.id"
                class="grid gap-3 border-b border-[var(--line)] px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_150px]"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-semibold text-[var(--ink)]">{{ file.name }}</p>
                  <p class="mt-1 text-xs text-[var(--muted)]">{{ file.extension }}</p>
                </div>
                <label class="flex items-center gap-2 text-sm text-[var(--ink)]">
                  <span class="shrink-0">{{ t("项目") }}</span>
                  <input
                    :value="file.projectNumber"
                    inputmode="numeric"
                    class="min-w-0 flex-1 border border-[var(--line)] bg-white/80 px-2 py-2 text-sm text-[var(--ink)] outline-none"
                    @input="updateNonstandardProjectNumberFromEvent(file.id, $event)"
                    @blur="normalizeNonstandardProjectNumber(file.id)"
                  />
                </label>
              </div>
            </div>
          </div>

          <div v-else class="actrl-import-main flex h-full min-h-0 gap-4">
            <aside v-if="importItems.length" class="actrl-import-source-list w-[220px] shrink-0 overflow-y-auto border-r border-[var(--line)] pr-3">
              <div class="space-y-1">
                <div
                  v-for="item in importItems"
                  :key="item.id"
                  class="actrl-import-source-item flex w-full items-stretch border text-left text-sm transition"
                  :class="[
                    activeImportItem?.id === item.id ? 'border-[rgba(209,138,68,0.46)] bg-[rgba(209,138,68,0.12)] text-[var(--ink)]' : 'border-transparent text-[var(--muted)] hover:border-[var(--line)] hover:bg-white/70',
                    item.status === 'error' ? 'text-[#c0564f]' : '',
                  ]"
                >
                  <button
                    type="button"
                    class="min-w-0 flex-1 px-2 py-2 text-left"
                    @click="selectImportItem(item.id)"
                  >
                    <span class="flex min-w-0 items-center gap-2">
                      <span class="h-2.5 w-2.5 shrink-0 rounded-full" :style="{ backgroundColor: item.color }" />
                      <span class="block truncate font-semibold">{{ item.name }}</span>
                    </span>
                    <span class="mt-1 flex items-center justify-between gap-2 text-xs">
                      <span class="truncate">{{ item.extension }}</span>
                      <span class="shrink-0">{{ item.message }}</span>
                    </span>
                    <span v-if="item.status === 'importing' || item.progress > 0" class="mt-2 block h-1 overflow-hidden bg-[rgba(31,24,18,0.10)]">
                      <span
                        class="block h-full transition-all duration-200"
                        :class="progressBarClass(item)"
                        :style="{ width: `${item.progress}%` }"
                      />
                    </span>
                  </button>
                  <button
                    type="button"
                    class="grid w-8 shrink-0 place-items-center border-l border-[rgba(31,24,18,0.08)] text-[#b84c3d] opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
                    :aria-label="t('删除')"
                    :disabled="isBusy"
                    @click.stop="removeImportItem(item.id)"
                  >
                    <Trash2 class="h-3.5 w-3.5" :stroke-width="1.8" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </aside>
            <section class="actrl-import-editor-section flex min-w-0 flex-1 flex-col">
              <div class="min-h-0 flex-1">
                <div ref="sourceEditorHostRef" class="h-full" />
              </div>
              <p
                v-if="errorMessage && !nonstandardImportReview"
                class="mt-3 max-h-24 shrink-0 overflow-auto break-words text-sm leading-5 text-[#c0564f]"
              >
                {{ errorMessage }}
              </p>
            </section>
          </div>
        </div>

        <footer class="actrl-import-footer flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] px-5 py-4">
          <template v-if="nonstandardImportReview">
            <span class="text-sm text-[var(--muted)]">{{ t("文件归属") }}</span>
            <div class="flex flex-wrap justify-end gap-2">
              <button
                v-if="nonstandardImportReview.files.length > 1"
                type="button"
                class="actrl-import-button border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--ink)]"
                @click="assignAllNonstandardFilesToProjectOne"
              >
                {{ t("全部归到项目1") }}
              </button>
              <button
                type="button"
                class="actrl-import-button border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--ink)]"
                @click="cancelNonstandardImportReview"
              >
                {{ t("取消") }}
              </button>
              <button
                type="button"
                class="actrl-import-button actrl-import-button-primary border border-[rgba(209,138,68,0.42)] bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
                @click="confirmNonstandardImportReview"
              >
                {{ nonstandardImportReview.files.length > 1 ? t("确认分组") : t("用它新建项目") }}
              </button>
            </div>
          </template>

          <template v-else>
            <button
              type="button"
              class="actrl-import-button border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="isBusy"
              @click="browseImportFile"
            >
              {{ t("浏览") }}
            </button>
            <div class="flex flex-wrap justify-end gap-2">
              <button
                v-if="importItems.length"
                type="button"
                class="actrl-import-button border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-60"
                :disabled="isBusy"
                @click="clearImportItems"
              >
                {{ t("清空") }}
              </button>
              <button
                type="button"
                class="actrl-import-button border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-60"
                :disabled="isBusy"
                @click="close"
              >
                {{ t("取消") }}
              </button>
              <button
                type="button"
                class="actrl-import-button actrl-import-button-primary border border-[rgba(209,138,68,0.42)] bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-70"
                :disabled="isBusy"
                @click="submitParse"
              >
                {{ t("解析") }}
              </button>
            </div>
          </template>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style>
html[data-appearance-preset="hardYellow"] .actrl-import-backdrop {
  display: grid;
  place-items: center;
  background:
    radial-gradient(circle at 18% 14%, rgba(250, 204, 21, 0.16), transparent 28%),
    radial-gradient(circle at 84% 18%, rgba(251, 191, 36, 0.12), transparent 24%),
    rgba(248, 245, 235, 0.9);
  backdrop-filter: none;
}

html[data-appearance-preset="hardYellow"] .actrl-import-dialog {
  height: auto;
  min-height: 370px;
  max-height: min(640px, calc(100vh - 48px));
  border: 2px solid #0f172a;
  border-radius: 26px;
  background: #ffe9a8;
  color: #0f172a;
  box-shadow: 8px 8px 0 rgba(15, 23, 42, 0.2);
}

html[data-appearance-preset="hardYellow"] .actrl-import-dialog--compact {
  max-width: 420px;
}

html[data-appearance-preset="hardYellow"] .actrl-import-dialog--wide {
  max-width: 860px;
}

html[data-appearance-preset="hardYellow"] .actrl-import-header,
html[data-appearance-preset="hardYellow"] .actrl-import-footer {
  border-color: #0f172a;
  background: #ffd54d;
}

html[data-appearance-preset="hardYellow"] .actrl-import-title {
  font-size: 1.5rem;
  font-weight: 900;
  letter-spacing: 0;
  color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-import-icon-button,
html[data-appearance-preset="hardYellow"] .actrl-import-button,
html[data-appearance-preset="hardYellow"] .actrl-import-source-item,
html[data-appearance-preset="hardYellow"] .actrl-import-info-card,
html[data-appearance-preset="hardYellow"] .actrl-import-review-banner,
html[data-appearance-preset="hardYellow"] .actrl-import-review-list input {
  border: 2px solid #0f172a;
  border-radius: 12px;
}

html[data-appearance-preset="hardYellow"] .actrl-import-icon-button {
  width: 2.25rem;
  height: 2.25rem;
  background: #fff1ad;
  color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-import-info-letter {
  display: none;
}

html[data-appearance-preset="hardYellow"] .actrl-import-info-icon {
  display: block;
}

html[data-appearance-preset="hardYellow"] .actrl-import-body {
  background: #ffe9a8;
}

html[data-appearance-preset="hardYellow"] .actrl-import-main {
  min-height: 180px;
}

html[data-appearance-preset="hardYellow"] .actrl-import-editor-section {
  min-height: 180px;
}

html[data-appearance-preset="hardYellow"] .actrl-import-button {
  background: #ffffff;
  color: #1e293b;
  font-weight: 700;
}

html[data-appearance-preset="hardYellow"] .actrl-import-button-primary {
  background: #facc15;
  color: #0f172a;
  font-weight: 900;
}

html[data-appearance-preset="hardYellow"] .actrl-import-info-panel {
  border: 2px solid #0f172a;
  border-radius: 18px;
  background: #ffe9a8;
  box-shadow: 8px 8px 0 rgba(15, 23, 42, 0.18);
}

html[data-appearance-preset="hardYellow"] .actrl-import-info-card,
html[data-appearance-preset="hardYellow"] .actrl-import-review-list,
html[data-appearance-preset="hardYellow"] .actrl-import-review-list input {
  background: #fff9e8;
}

html[data-appearance-preset="hardYellow"] .actrl-import-review-banner {
  background: #fff1ad;
}

html[data-appearance-preset="hardYellow"] .actrl-import-source-list {
  border-color: #0f172a;
}

html[data-appearance-preset="hardYellow"] .actrl-import-source-item {
  background: #fff9e8;
}

html[data-appearance-preset="hardYellow"] .actrl-import-editor-section .cm-editor {
  min-height: 180px;
  border: 2px solid #0f172a !important;
  border-radius: 16px;
  background: #fff9e8 !important;
  color: #1e293b;
}

html[data-appearance-preset="hardYellow"] .actrl-import-editor-section .cm-content {
  color: #1e293b !important;
  line-height: 1.75rem;
}

html[data-appearance-preset="hardYellow"] .actrl-import-editor-section .cm-scroller {
  border-radius: 14px;
}
</style>
