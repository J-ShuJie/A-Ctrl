import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { AssetKind } from "../types/library";

export const IMPORT_ASSET_PROGRESS_EVENT = "import-asset-progress";

export interface ImportAssetProgressPayload {
  taskId: string;
  source: string;
  phase: string;
  percent: number;
  current: number;
  total: number;
}

export interface ImportedRemoteAssetPayload {
  source: string;
  base64Data?: string;
  mimeType?: string | null;
  sizeBytes?: number | null;
  fileName?: string | null;
  resolution?: string | null;
  localPath?: string | null;
}

function fallbackMimeTypeForKind(kind: AssetKind | "image" | "video" | "json") {
  if (kind === "video") {
    return "video/mp4";
  }

  if (kind === "json") {
    return "application/json";
  }

  return "image/png";
}

function joinPath(basePath: string, ...segments: string[]) {
  const separator = basePath.includes("\\") ? "\\" : "/";
  const normalizedBase = basePath.replace(/[\\/]+$/g, "");
  const normalizedSegments = segments
    .map((segment) => segment.replace(/^[\\/]+|[\\/]+$/g, ""))
    .filter(Boolean);

  return [normalizedBase, ...normalizedSegments].join(separator);
}

export function isRemoteUrl(value?: string | null) {
  return /^https?:\/\//i.test(value?.trim() ?? "");
}

export function clampImportPercent(value?: number | null) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(100, value));
}

export function formatAssetSize(sizeBytes?: number | null) {
  if (typeof sizeBytes !== "number" || !Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return undefined;
  }

  const units = ["B", "KB", "MB", "GB"];
  let index = 0;
  let size = sizeBytes;

  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }

  const digits = size >= 100 || index === 0 ? 0 : size >= 10 ? 1 : 2;
  return `${size.toFixed(digits)} ${units[index]}`;
}

export function buildEmbeddedAssetPreviewUrl(
  kind: AssetKind | "image" | "video" | "json",
  mimeType?: string | null,
  dataBase64?: string | null,
) {
  const normalizedData = dataBase64?.trim();
  if (!normalizedData || kind === "json") {
    return "";
  }

  return `data:${mimeType?.trim() || fallbackMimeTypeForKind(kind)};base64,${normalizedData}`;
}

export function buildRecordAssetPreviewUrl(
  workspaceRootPath?: string | null,
  recordId?: string | null,
  relativePath?: string | null,
) {
  const workspacePath = workspaceRootPath?.trim();
  const normalizedRecordId = recordId?.trim();
  const normalizedRelativePath = relativePath?.trim();

  if (!workspacePath || !normalizedRecordId || !normalizedRelativePath) {
    return "";
  }

  try {
    return convertFileSrc(joinPath(workspacePath, "items", normalizedRecordId, normalizedRelativePath));
  } catch (_error) {
    return "";
  }
}

export function buildLocalAssetPreviewUrl(source?: string | null) {
  const normalizedSource = source?.trim();
  const isLocalPath =
    /^file:\/\//i.test(normalizedSource ?? "") ||
    /^[a-zA-Z]:[\\/]/.test(normalizedSource ?? "") ||
    /^\\\\/.test(normalizedSource ?? "") ||
    /^\//.test(normalizedSource ?? "");
  if (!normalizedSource || isRemoteUrl(normalizedSource) || !isLocalPath) {
    return "";
  }

  try {
    return convertFileSrc(normalizedSource);
  } catch (_error) {
    return "";
  }
}

export async function importRemoteAsset(
  source: string,
  taskId: string,
  onProgress?: (payload: ImportAssetProgressPayload) => void,
) {
  const unlisten = await listen<ImportAssetProgressPayload>(IMPORT_ASSET_PROGRESS_EVENT, (event) => {
    if (event.payload.taskId !== taskId) {
      return;
    }

    onProgress?.({
      ...event.payload,
      percent: clampImportPercent(event.payload.percent),
    });
  });

  try {
    return await invoke<ImportedRemoteAssetPayload>("import_remote_asset", {
      source,
      taskId,
    });
  } finally {
    unlisten();
  }
}

export async function discardTempImportAsset(localPath?: string | null) {
  const trimmedPath = localPath?.trim();
  if (!trimmedPath) {
    return;
  }

  await invoke("discard_temp_import_asset", {
    localPath: trimmedPath,
  });
}
