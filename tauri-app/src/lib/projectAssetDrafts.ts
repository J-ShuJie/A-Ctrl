import { isRemoteUrl } from "./assetImport";

export type ProjectAssetTransferState = "idle" | "running" | "success" | "error";
export type ProjectAssetKind = "video" | "image" | "json";
export type ProjectAssetSourceType = "file" | "url" | "text";

export type ProjectAssetDraft = {
  id: string;
  name: string;
  kind: ProjectAssetKind;
  source: string;
  originalSource?: string;
  sourceType: ProjectAssetSourceType;
  size?: string;
  sizeBytes?: number;
  duration?: string;
  resolution?: string;
  mimeType?: string;
  originalFileName?: string;
  checksum?: string;
  embeddedText?: string;
  embeddedBase64?: string;
  embeddedDataBase64?: string;
  relativePath?: string;
  localSourcePath?: string;
  warning?: string;
  transferState?: ProjectAssetTransferState;
  transferProgress?: number;
  transferMessage?: string;
  previewUrl?: string;
};

export function inferAssetKind(value: string, fallback: ProjectAssetKind = "image") {
  const lower = value.toLowerCase();

  if (/\.(mp4|mov|webm|mkv)$/i.test(lower)) {
    return "video";
  }

  if (/\.json$/i.test(lower)) {
    return "json";
  }

  if (/\.(png|jpg|jpeg|webp)$/i.test(lower)) {
    return "image";
  }

  return fallback;
}

export function resultAssetNameFromSource(source: string) {
  const normalized = source.replace(/\\/g, "/");
  const segments = normalized.split("/").filter(Boolean);
  const lastSegment = segments[segments.length - 1] || source;
  return lastSegment.split(/[?#]/, 1)[0] || lastSegment;
}

export function resultSourceType(source: string): ProjectAssetSourceType {
  if (isRemoteUrl(source)) {
    return "url";
  }

  if (/^[a-zA-Z]:[\\/]/.test(source) || source.startsWith("\\\\") || source.startsWith("/") || /[\\/]/.test(source)) {
    return "file";
  }

  if (/\.(mp4|mov|webm|mkv|json|png|jpg|jpeg|webp)$/i.test(source)) {
    return "file";
  }

  return "text";
}

export function isAssetSourceText(value: string) {
  return isRemoteUrl(value) || resultSourceType(value) === "file";
}

export function partitionAssetSourcesFromText(value: string) {
  const assetSources: string[] = [];
  const textLines: string[] = [];

  for (const line of value.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) {
      textLines.push(line);
      continue;
    }

    if (isAssetSourceText(trimmed)) {
      assetSources.push(trimmed);
    } else {
      textLines.push(line);
    }
  }

  return {
    assetSources,
    text: textLines.join("\n").trim(),
  };
}

export function splitDroppedText(value: string) {
  return value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter((item) => item && !item.startsWith("#"));
}

export function appendPlainTextValues(currentValue: string, values: string[]) {
  const additions = values.map((value) => value.trim()).filter(Boolean);
  if (!additions.length) {
    return currentValue;
  }

  const current = currentValue.trimEnd();
  return current ? `${current}\n${additions.join("\n")}` : additions.join("\n");
}

export function hasImportedFile(
  asset: Pick<
    ProjectAssetDraft,
    | "embeddedText"
    | "embeddedDataBase64"
    | "embeddedBase64"
    | "relativePath"
    | "source"
    | "originalSource"
    | "localSourcePath"
    | "sourceType"
  >,
) {
  const localImportedSource =
    !!asset.localSourcePath?.trim() ||
    (!!asset.source?.trim() && asset.sourceType === "file" && !isRemoteUrl(asset.source)) ||
    (!!asset.originalSource?.trim() && !!asset.source?.trim() && !isRemoteUrl(asset.source));
  return (
    !!asset.embeddedDataBase64?.trim() ||
    !!asset.embeddedBase64?.trim() ||
    !!asset.embeddedText?.trim() ||
    !!asset.relativePath?.trim() ||
    localImportedSource
  );
}

export function toSubmitAssetDraft(asset: ProjectAssetDraft): ProjectAssetDraft {
  const localSourcePath = asset.localSourcePath?.trim();
  const source = localSourcePath || asset.source;
  const originalSource = localSourcePath
    ? asset.originalSource?.trim() || asset.source.trim() || undefined
    : asset.originalSource;

  return {
    id: asset.id,
    name: asset.name,
    kind: asset.kind,
    source,
    originalSource,
    sourceType: asset.sourceType,
    size: asset.size,
    sizeBytes: asset.sizeBytes,
    duration: asset.duration,
    resolution: asset.resolution,
    mimeType: asset.mimeType,
    originalFileName: asset.originalFileName,
    checksum: asset.checksum,
    embeddedText: asset.embeddedText,
    embeddedBase64: asset.embeddedBase64,
    embeddedDataBase64: asset.embeddedDataBase64,
    relativePath: asset.relativePath,
    warning: asset.warning,
  };
}
