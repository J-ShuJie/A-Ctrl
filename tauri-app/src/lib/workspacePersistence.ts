import { invoke } from "@tauri-apps/api/core";
import type {
  DetailLayoutItem,
  GenerationRecord,
  ProjectPreset,
  ProjectPresetItemLayout,
  WorkspaceSnapshot,
  WorkspaceViewSettings,
} from "../types/library";
import { DEFAULT_APP_LANGUAGE, isAppLanguage } from "./appLanguage";
import { normalizeEntityIconColor, normalizeFavoriteEntityColors } from "./entityColors";
import { normalizeFavoriteEntityIcons } from "./entityIcons";
import { normalizeAppearanceSettings } from "./uiPack";
import { markStartup, measureStartup } from "./startupTiming";
import { workspaceSnapshotSchema, workspaceViewSettingsSchema } from "./workspaceSchemas";

const LOAD_WORKSPACE_COMMANDS = ["load_workspace_snapshot", "load_workspace"] as const;
const SAVE_WORKSPACE_COMMANDS = ["save_workspace_snapshot", "save_workspace"] as const;
const OPEN_RECORD_FOLDER_COMMANDS = ["open_record_item_folder"] as const;
const ENSURE_DEFAULT_EXPORT_DIR_COMMANDS = ["ensure_default_export_dir"] as const;
const CHECK_EXPORT_DIRECTORY_COMMANDS = ["check_export_directory_exists"] as const;
const EXPORT_RECORD_PACKAGE_COMMANDS = ["export_record_package"] as const;
const EXPORT_RECORD_MEDIA_COMMANDS = ["export_record_media"] as const;
const DEFAULT_TRASH_AUTO_DELETE_DAYS = 30;

type CommandKind =
  | "load"
  | "save"
  | "openRecordFolder"
  | "ensureDefaultExportDir"
  | "checkExportDirectory"
  | "exportRecordPackage"
  | "exportRecordMedia";

interface CommandResult<T> {
  ok: boolean;
  value?: T;
  unavailable: boolean;
  errorMessage?: string;
}

interface WorkspacePersistencePayload {
  snapshot?: WorkspaceSnapshot | null;
  viewSettings?: WorkspaceViewSettings | null;
  workspacePath?: string;
}

export interface WorkspaceLoadResult {
  snapshot: WorkspaceSnapshot | null;
  backendAvailable: boolean;
  viewSettings: WorkspaceViewSettings | null;
  workspacePath: string | null;
  shouldInitialize: boolean;
}

export interface WorkspaceSaveResult {
  saved: boolean;
  backendAvailable: boolean;
  snapshot: WorkspaceSnapshot | null;
  viewSettings: WorkspaceViewSettings | null;
  workspacePath: string | null;
}

export interface OpenRecordFolderResult {
  opened: boolean;
  backendAvailable: boolean;
  path: string | null;
}

export interface EnsureDefaultExportDirResult {
  prepared: boolean;
  backendAvailable: boolean;
  path: string | null;
}

export interface CheckExportDirectoryResult {
  available: boolean;
  backendAvailable: boolean;
}

export type ExportMediaScope = "outputs" | "inputs" | "all";
export type ExportPackageScope = "item" | "collection" | "folder" | "bundle";
export type ExportPackageEntityScope = Exclude<ExportPackageScope, "bundle">;

export interface ExportPackageTarget {
  scope: ExportPackageScope;
  targetId: string;
  targets?: Array<{
    scope: ExportPackageEntityScope;
    targetId: string;
  }>;
}

export interface ExportRecordPackageResult {
  exported: boolean;
  backendAvailable: boolean;
  path: string | null;
  errorMessage?: string;
}

export interface ExportRecordMediaResult {
  exported: boolean;
  backendAvailable: boolean;
  path: string | null;
  exportedFileCount: number;
  errorMessage?: string;
}

export interface DetailWordExportBlock {
  id: string;
  kind: "field" | "heading" | "preformatted" | "table";
  label: string;
  level?: number;
  value?: string;
  headers?: string[];
  rows?: string[][];
}

export interface DetailWordExportDocument {
  title: string;
  exportedAt: string;
  requiredBlockIds: string[];
  blocks: DetailWordExportBlock[];
}

export interface ExportDetailWordResult {
  exported: boolean;
  backendAvailable: boolean;
  path: string | null;
  errorMessage?: string;
}

interface RecordPackageExportPayload {
  outputPath: string;
}

interface RecordMediaExportPayload {
  outputPath: string;
  exportedFileCount: number;
}

interface DetailWordExportPayload {
  outputPath: string;
}

interface DefaultExportDirPayload {
  path: string;
}

let resolvedLoadCommand: string | null | undefined;
let resolvedSaveCommand: string | null | undefined;
let resolvedOpenRecordFolderCommand: string | null | undefined;
let resolvedEnsureDefaultExportDirCommand: string | null | undefined;
let resolvedCheckExportDirectoryCommand: string | null | undefined;
let resolvedExportRecordPackageCommand: string | null | undefined;
let resolvedExportRecordMediaCommand: string | null | undefined;

function normalizeCustomExportDirectory(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed || null;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }

  return String(error);
}

function isBackendUnavailableError(error: unknown) {
  const message = getErrorMessage(error).toLowerCase();

  return [
    "not found",
    "unknown command",
    "ipc",
    "__tauri_internals__",
    "tauri",
    "failed to fetch",
  ].some((part) => message.includes(part));
}

function isWorkspaceSnapshot(value: unknown): value is WorkspaceSnapshot {
  return workspaceSnapshotSchema.safeParse(value).success;
}

function projectPresetItemLayoutKey(item: ProjectPresetItemLayout) {
  return `custom:${item.targetId ?? item.id.replace(/^custom:/, "")}`;
}

function normalizeProjectPresetItemLayout(preset: ProjectPreset): ProjectPresetItemLayout[] | undefined {
  if (!Array.isArray(preset.itemLayout)) {
    return undefined;
  }

  const enabledFields = new Set(preset.enabledFields);
  const customFieldIds = new Set(preset.customFields.map((field) => field.id));
  const usedKeys = new Set<string>();
  const items: ProjectPresetItemLayout[] = [];

  for (const item of preset.itemLayout) {
    if (!item || typeof item !== "object") {
      continue;
    }

    if (item.kind === "customField") {
      if (!enabledFields.has("customFields") || !item.targetId || !customFieldIds.has(item.targetId)) {
        continue;
      }
    } else {
      continue;
    }

    const key = projectPresetItemLayoutKey(item);
    if (usedKeys.has(key)) {
      continue;
    }

    usedKeys.add(key);
    items.push({
      id: `custom:${item.targetId}`,
      kind: item.kind,
      targetId: item.targetId,
      order: Number.isFinite(item.order) ? item.order : items.length + 1,
    });
  }

  return items.length
    ? items
        .sort((left, right) => left.order - right.order)
        .map((item, index) => ({ ...item, order: index + 1 }))
    : undefined;
}

function normalizeProjectPresetEnabledFields(fields: ProjectPreset["enabledFields"]): ProjectPreset["enabledFields"] {
  const requiredFields: ProjectPreset["enabledFields"] = ["datetime", "model", "resultAssets", "customFields"];
  const validFields = new Set<ProjectPreset["enabledFields"][number]>(requiredFields);
  const usedFields = new Set<ProjectPreset["enabledFields"][number]>();

  return [...requiredFields, ...fields].filter((field) => {
    if (!validFields.has(field) || usedFields.has(field)) {
      return false;
    }

    usedFields.add(field);
    return true;
  });
}

function normalizeProjectPresets(value: unknown): ProjectPreset[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is ProjectPreset => {
    if (!item || typeof item !== "object") {
      return false;
    }

    const preset = item as Partial<ProjectPreset>;
    return (
      typeof preset.id === "string" &&
      typeof preset.name === "string" &&
      Array.isArray(preset.enabledFields) &&
      !!preset.defaults &&
      typeof preset.defaults === "object" &&
      Array.isArray(preset.customFields)
    );
  }).map((preset) => {
    const customFields = normalizeProjectPresetCustomFields(preset.customFields);
    const normalizedPreset = {
      ...preset,
      enabledFields: normalizeProjectPresetEnabledFields(preset.enabledFields),
      customFields,
    };

    return {
      ...normalizedPreset,
      itemLayout: normalizeProjectPresetItemLayout(normalizedPreset),
    };
  });
}

function normalizeProjectPresetCustomFields(fields: ProjectPreset["customFields"], level = 0): ProjectPreset["customFields"] {
  return fields
    .filter((field) => field && typeof field === "object" && typeof field.id === "string" && typeof field.label === "string")
    .map((field) => {
      const children = level === 0 && Array.isArray(field.children)
        ? normalizeProjectPresetCustomFields(field.children, level + 1)
        : [];

      return {
        id: field.id,
        label: field.label,
        value: children.length ? "" : String(field.value ?? ""),
        children: children.length ? children : undefined,
      };
    });
}

function normalizedDetailLayoutKey(item: DetailLayoutItem) {
  if (item.kind === "field") {
    return `field:${item.targetId || item.id.replace(/^field:/, "")}`;
  }

  return item.kind;
}

function normalizeRecordDetailLayout(record: GenerationRecord): DetailLayoutItem[] | undefined {
  if (!Array.isArray(record.detailLayout)) {
    return undefined;
  }

  const fieldIds = new Set(
    (record.formFields?.length ? record.formFields : record.extraFields)
      .filter((field) => field.key !== "datetime" && field.key !== "model")
      .map((field) => field.id || field.key)
      .filter((value): value is string => !!value),
  );
  const usedKeys = new Set<string>();
  const items: DetailLayoutItem[] = [];

  for (const item of record.detailLayout) {
    if (!item || typeof item !== "object") {
      continue;
    }

    if (item.kind === "inputs") {
      if (!record.inputs.length) {
        continue;
      }
    } else if (item.kind === "field") {
      if (!item.targetId || !fieldIds.has(item.targetId)) {
        continue;
      }
    } else if (item.kind !== "timing") {
      continue;
    }

    const key = normalizedDetailLayoutKey(item);
    if (usedKeys.has(key)) {
      continue;
    }

    usedKeys.add(key);
    items.push({
      id: item.kind === "field" ? `field:${item.targetId}` : item.kind,
      kind: item.kind,
      targetId: item.kind === "field" ? item.targetId : undefined,
      order: Number.isFinite(item.order) ? item.order : items.length + 1,
    });
  }

  return items.length
    ? items
        .sort((left, right) => left.order - right.order)
        .map((item, index) => ({ ...item, order: index + 1 }))
    : undefined;
}

function normalizeRecords(records: WorkspaceSnapshot["records"]): WorkspaceSnapshot["records"] {
  return records.map((record) => {
    const detailLayout = normalizeRecordDetailLayout(record);
    return {
      ...record,
      iconColor: normalizeEntityIconColor(record.iconColor),
      detailLayout,
    };
  });
}

function normalizeWorkspaceSnapshot(snapshot: WorkspaceSnapshot): WorkspaceSnapshot {
  return {
    ...snapshot,
    folders: snapshot.folders.map((folder) => ({
      ...folder,
      iconColor: normalizeEntityIconColor(folder.iconColor),
    })),
    sessions: snapshot.sessions.map((session) => ({
      ...session,
      iconColor: normalizeEntityIconColor(session.iconColor),
    })),
    records: normalizeRecords(snapshot.records),
    presets: normalizeProjectPresets((snapshot as { presets?: unknown }).presets),
  };
}

function normalizeWorkspaceViewSettings(value: unknown): WorkspaceViewSettings | null {
  const parsedSettings = workspaceViewSettingsSchema.safeParse(value);
  if (!parsedSettings.success) {
    return null;
  }

  const settings = parsedSettings.data;
  const deleteConfirmEnabled =
    settings.deleteConfirmEnabled ?? settings.duplicateDetectionDeleteConfirmEnabled;

  return {
    folderSortMode: settings.folderSortMode as WorkspaceViewSettings["folderSortMode"],
    itemSortMode: settings.itemSortMode as WorkspaceViewSettings["itemSortMode"],
    language:
      typeof settings.language === "string" && isAppLanguage(settings.language)
        ? settings.language
        : DEFAULT_APP_LANGUAGE,
    trashAutoDeleteDays:
      typeof settings.trashAutoDeleteDays === "number" &&
      Number.isFinite(settings.trashAutoDeleteDays) &&
      settings.trashAutoDeleteDays > 0
        ? Math.round(settings.trashAutoDeleteDays)
        : DEFAULT_TRASH_AUTO_DELETE_DAYS,
    customExportDirectory: normalizeCustomExportDirectory(settings.customExportDirectory),
    dialogQuickCloseEnabled: settings.dialogQuickCloseEnabled === true,
    dialogQuickClosePrompted: settings.dialogQuickClosePrompted === true,
    detailOutlineDefaultOpen: settings.detailOutlineDefaultOpen !== false,
    deleteConfirmEnabled: deleteConfirmEnabled !== false,
    appearance: normalizeAppearanceSettings(settings.appearance).settings,
    favoriteIcons: normalizeFavoriteEntityIcons(settings.favoriteIcons),
    favoriteColors: normalizeFavoriteEntityColors(settings.favoriteColors),
  };
}

async function invokeWorkspaceCommand<T>(
  kind: CommandKind,
  payload?: Record<string, unknown>,
): Promise<CommandResult<T>> {
  const cachedCommand =
    kind === "load"
      ? resolvedLoadCommand
      : kind === "save"
        ? resolvedSaveCommand
        : kind === "openRecordFolder"
          ? resolvedOpenRecordFolderCommand
          : kind === "ensureDefaultExportDir"
            ? resolvedEnsureDefaultExportDirCommand
            : kind === "checkExportDirectory"
              ? resolvedCheckExportDirectoryCommand
              : kind === "exportRecordPackage"
                ? resolvedExportRecordPackageCommand
                : resolvedExportRecordMediaCommand;
  if (cachedCommand === null) {
    return { ok: false, unavailable: true };
  }

  const commands = cachedCommand
    ? [cachedCommand]
    : kind === "load"
      ? [...LOAD_WORKSPACE_COMMANDS]
      : kind === "save"
        ? [...SAVE_WORKSPACE_COMMANDS]
        : kind === "openRecordFolder"
          ? [...OPEN_RECORD_FOLDER_COMMANDS]
          : kind === "ensureDefaultExportDir"
            ? [...ENSURE_DEFAULT_EXPORT_DIR_COMMANDS]
            : kind === "checkExportDirectory"
              ? [...CHECK_EXPORT_DIRECTORY_COMMANDS]
              : kind === "exportRecordPackage"
                ? [...EXPORT_RECORD_PACKAGE_COMMANDS]
                : [...EXPORT_RECORD_MEDIA_COMMANDS];

  let lastError: unknown;
  let sawUnavailableError = false;

  for (const command of commands) {
    try {
      const value = await invoke<T>(command, payload);

      if (kind === "load") {
        resolvedLoadCommand = command;
      } else if (kind === "save") {
        resolvedSaveCommand = command;
      } else if (kind === "openRecordFolder") {
        resolvedOpenRecordFolderCommand = command;
      } else if (kind === "ensureDefaultExportDir") {
        resolvedEnsureDefaultExportDirCommand = command;
      } else if (kind === "checkExportDirectory") {
        resolvedCheckExportDirectoryCommand = command;
      } else if (kind === "exportRecordPackage") {
        resolvedExportRecordPackageCommand = command;
      } else {
        resolvedExportRecordMediaCommand = command;
      }

      return { ok: true, value, unavailable: false };
    } catch (error) {
      lastError = error;

      if (isBackendUnavailableError(error)) {
        sawUnavailableError = true;
        continue;
      }

      console.warn(`[workspacePersistence] ${kind} command failed`, error);
      return { ok: false, unavailable: false, errorMessage: getErrorMessage(error) };
    }
  }

  if (kind === "load") {
    resolvedLoadCommand = null;
  } else if (kind === "save") {
    resolvedSaveCommand = null;
  } else if (kind === "openRecordFolder") {
    resolvedOpenRecordFolderCommand = null;
  } else if (kind === "ensureDefaultExportDir") {
    resolvedEnsureDefaultExportDirCommand = null;
  } else if (kind === "checkExportDirectory") {
    resolvedCheckExportDirectoryCommand = null;
  } else if (kind === "exportRecordPackage") {
    resolvedExportRecordPackageCommand = null;
  } else {
    resolvedExportRecordMediaCommand = null;
  }

  if (lastError) {
    console.warn(`[workspacePersistence] ${kind} command unavailable`, lastError);
  }

  return { ok: false, unavailable: sawUnavailableError, errorMessage: lastError ? getErrorMessage(lastError) : undefined };
}

export function cloneWorkspaceSnapshot(snapshot: WorkspaceSnapshot): WorkspaceSnapshot {
  return normalizeWorkspaceSnapshot(cloneJson(snapshot));
}

export async function loadPersistedWorkspace(): Promise<WorkspaceLoadResult> {
  markStartup("workspace-load:start");
  const result = await invokeWorkspaceCommand<WorkspacePersistencePayload>("load");
  markStartup("workspace-load:command-end");
  measureStartup("workspace load command", "workspace-load:start", "workspace-load:command-end");
  const resultViewSettings = normalizeWorkspaceViewSettings(result.value?.viewSettings);
  if (!result.ok) {
    markStartup("workspace-load:end");
    measureStartup("workspace load total", "workspace-load:start", "workspace-load:end");
    return {
      snapshot: null,
      backendAvailable: false,
      viewSettings: null,
      workspacePath: null,
      shouldInitialize: false,
    };
  }

  if (!result.value?.snapshot) {
    markStartup("workspace-load:end");
    measureStartup("workspace load total", "workspace-load:start", "workspace-load:end");
    return {
      snapshot: null,
      backendAvailable: true,
      viewSettings: resultViewSettings ? cloneJson(resultViewSettings) : null,
      workspacePath: result.value?.workspacePath?.trim() || null,
      shouldInitialize: true,
    };
  }

  if (!isWorkspaceSnapshot(result.value.snapshot)) {
    console.warn("[workspacePersistence] load command returned an invalid workspace snapshot");
    markStartup("workspace-load:end");
    measureStartup("workspace load total", "workspace-load:start", "workspace-load:end");
    return {
      snapshot: null,
      backendAvailable: false,
      viewSettings: resultViewSettings ? cloneJson(resultViewSettings) : null,
      workspacePath: result.value?.workspacePath?.trim() || null,
      shouldInitialize: false,
    };
  }

  const loadedWorkspace = {
    snapshot: cloneWorkspaceSnapshot(result.value.snapshot),
    backendAvailable: true,
    viewSettings: resultViewSettings ? cloneJson(resultViewSettings) : null,
    workspacePath: result.value?.workspacePath?.trim() || null,
    shouldInitialize: false,
  };
  markStartup("workspace-load:end");
  measureStartup("workspace load total", "workspace-load:start", "workspace-load:end");
  return loadedWorkspace;
}

export async function savePersistedWorkspace(
  snapshot: WorkspaceSnapshot,
  viewSettings: WorkspaceViewSettings,
): Promise<WorkspaceSaveResult> {
  const result = await invokeWorkspaceCommand<WorkspacePersistencePayload>("save", { snapshot, viewSettings });
  if (!result.ok) {
    return {
      saved: false,
      backendAvailable: !result.unavailable,
      snapshot: null,
      viewSettings: null,
      workspacePath: null,
    };
  }

  const nextSnapshot =
    result.value?.snapshot && isWorkspaceSnapshot(result.value.snapshot)
      ? cloneWorkspaceSnapshot(result.value.snapshot)
      : cloneWorkspaceSnapshot(snapshot);
  const nextViewSettings =
    normalizeWorkspaceViewSettings(result.value?.viewSettings) ?? cloneJson(viewSettings);

  return {
    saved: true,
    backendAvailable: true,
    snapshot: nextSnapshot,
    viewSettings: nextViewSettings,
    workspacePath: result.value?.workspacePath?.trim() || null,
  };
}

export async function openPersistedRecordFolder(recordId: string): Promise<OpenRecordFolderResult> {
  const result = await invokeWorkspaceCommand<string>("openRecordFolder", { recordId });
  if (!result.ok) {
    return {
      opened: false,
      backendAvailable: !result.unavailable,
      path: null,
    };
  }

  return {
    opened: true,
    backendAvailable: true,
    path: result.value ?? null,
  };
}

export async function ensureDefaultExportDirectory(): Promise<EnsureDefaultExportDirResult> {
  const result = await invokeWorkspaceCommand<DefaultExportDirPayload>("ensureDefaultExportDir");
  if (!result.ok) {
    return {
      prepared: false,
      backendAvailable: !result.unavailable,
      path: null,
    };
  }

  return {
    prepared: true,
    backendAvailable: true,
    path: result.value?.path?.trim() || null,
  };
}

export async function checkExportDirectoryExists(path: string): Promise<CheckExportDirectoryResult> {
  const result = await invokeWorkspaceCommand<boolean>("checkExportDirectory", { path });
  if (!result.ok) {
    return {
      available: false,
      backendAvailable: !result.unavailable,
    };
  }

  return {
    available: result.value === true,
    backendAvailable: true,
  };
}

export async function prepareUniqueExportDirectory(
  baseDirectory: string,
  directoryName: string,
): Promise<EnsureDefaultExportDirResult> {
  try {
    const result = await invoke<DefaultExportDirPayload>("prepare_unique_export_directory", {
      baseDir: baseDirectory,
      directoryName,
    });

    return {
      prepared: true,
      backendAvailable: true,
      path: result.path?.trim() || null,
    };
  } catch (error) {
    const unavailable = isBackendUnavailableError(error);
    if (!unavailable) {
      console.warn("[workspacePersistence] prepare unique export directory command failed", error);
    }

    return {
      prepared: false,
      backendAvailable: !unavailable,
      path: null,
    };
  }
}

export async function exportPersistedRecordPackage(
  recordId: string,
  outputPath: string,
  taskId?: string,
): Promise<ExportRecordPackageResult> {
  return exportPersistedEntityPackage({ scope: "item", targetId: recordId }, outputPath, taskId);
}

export async function exportPersistedEntityPackage(
  target: ExportPackageTarget,
  outputPath: string,
  taskId?: string,
): Promise<ExportRecordPackageResult> {
  const result = await invokeWorkspaceCommand<RecordPackageExportPayload>("exportRecordPackage", {
    recordId: target.targetId,
    scope: target.scope,
    rootId: target.targetId,
    packageTargets: target.targets ?? null,
    outputPath,
    taskId,
  });
  if (!result.ok) {
    return {
      exported: false,
      backendAvailable: !result.unavailable,
      path: null,
      errorMessage: result.errorMessage,
    };
  }

  return {
    exported: true,
    backendAvailable: true,
    path: result.value?.outputPath ?? null,
  };
}

export async function exportPersistedRecordMedia(
  recordId: string,
  mediaScope: ExportMediaScope,
  outputDir: string,
  taskId?: string,
): Promise<ExportRecordMediaResult> {
  const result = await invokeWorkspaceCommand<RecordMediaExportPayload>("exportRecordMedia", {
    recordId,
    mediaScope,
    outputDir,
    taskId,
  });
  if (!result.ok) {
    return {
      exported: false,
      backendAvailable: !result.unavailable,
      path: null,
      exportedFileCount: 0,
      errorMessage: result.errorMessage,
    };
  }

  return {
    exported: true,
    backendAvailable: true,
    path: result.value?.outputPath ?? null,
    exportedFileCount: result.value?.exportedFileCount ?? 0,
  };
}

export async function exportDetailWordDocument(
  document: DetailWordExportDocument,
  outputPath: string,
): Promise<ExportDetailWordResult> {
  try {
    const result = await invoke<DetailWordExportPayload>("export_detail_word_document", {
      document,
      outputPath,
    });

    return {
      exported: true,
      backendAvailable: true,
      path: result.outputPath?.trim() || outputPath,
    };
  } catch (error) {
    const unavailable = isBackendUnavailableError(error);
    if (!unavailable) {
      console.warn("[workspacePersistence] export detail word command failed", error);
    }

    return {
      exported: false,
      backendAvailable: !unavailable,
      path: null,
      errorMessage: getErrorMessage(error),
    };
  }
}
