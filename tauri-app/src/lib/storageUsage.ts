import type { AssetAttachment, GenerationRecord } from "../types/library";

function textByteLength(value: string) {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(value).length;
  }

  return value.length;
}

function base64ByteLength(value?: string) {
  const normalized = (value ?? "")
    .replace(/^data:[^,]+,/, "")
    .replace(/\s+/g, "");
  if (!normalized) {
    return 0;
  }

  const padding = normalized.endsWith("==") ? 2 : normalized.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((normalized.length * 3) / 4) - padding);
}

function serializedByteLength(value: unknown) {
  try {
    return textByteLength(JSON.stringify(value));
  } catch {
    return 0;
  }
}

function assetStorageBytes(asset: AssetAttachment) {
  if (typeof asset.sizeBytes === "number" && Number.isFinite(asset.sizeBytes) && asset.sizeBytes > 0) {
    return Math.round(asset.sizeBytes);
  }

  const embeddedBytes = base64ByteLength(asset.embeddedDataBase64) || base64ByteLength(asset.embeddedBase64);
  if (embeddedBytes > 0) {
    return embeddedBytes;
  }

  return asset.embeddedText ? textByteLength(asset.embeddedText) : 0;
}

export function recordStorageBytes(record: GenerationRecord) {
  const assetBytes = [...record.inputs, ...record.outputs].reduce((total, asset) => total + assetStorageBytes(asset), 0);
  return assetBytes + serializedByteLength({
    ...record,
    inputs: record.inputs.map(({ embeddedBase64, embeddedDataBase64, embeddedText, ...asset }) => asset),
    outputs: record.outputs.map(({ embeddedBase64, embeddedDataBase64, embeddedText, ...asset }) => asset),
  });
}

export function formatStorageSize(bytes: number) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = Math.max(0, bytes);
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  if (unitIndex === 0) {
    return `${Math.round(value)} ${units[unitIndex]}`;
  }

  return `${value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[unitIndex]}`;
}
